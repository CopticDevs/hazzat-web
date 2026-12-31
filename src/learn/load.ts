import { parseDocument, sourceOrder } from '../../vendor/learning/validate';
import type { Chanter, Label, Language, Playback, View } from '../../vendor/learning/model';
import { views, type Take } from '../../vendor/learning/practice';
import type { Paragraph } from '../../vendor/learning/renderer';
import type { IHymnInfo } from '../Providers/HymnsDataProvider/Models/IHymnInfo';
import { formatIds, validId, type Discovery, type Offer } from './discovery';
import { notation, plain } from './notation';

type Row = {
  id: string;
  chanterId: string;
  name?: Label;
  revisionId: string;
  formats: View[];
  audio: string;
  playback: string;
  bridges: string[];
};
type Session = { schemaVersion: number; id: string; language: Language; recordings: Row[] };
type Directory = { schemaVersion: number; chanters: Chanter[] };
type Verse = { isComment?: boolean; columns: { language: string; content: string }[] };
export type LearningTake = Take & { chanterId?: string };
export type Entry = { hymn: IHymnInfo; offer: Offer; takes: LearningTake[] };

async function hash(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function paragraphs(h: IHymnInfo, doc: Playback, view: View): Promise<Paragraph[] | undefined> {
  const source = doc.sources[view];
  if (!source) return;
  // Placement IDs can differ from library IDs. Check the actual bound content.
  const id = formatIds[view];
  const ref = h.learning!.formats[id]?.find((r) => r.contentId === source.contentId);
  const content = h.formats?.find((f) => f.id === id)?.variations?.find((v) => v.id === ref?.id)?.content;
  if (!content) return;
  if (view !== 'text') {
    const key = doc.language + (view === 'horizontal' ? 'Hazzat' : 'VerticalHazzat');
    const raw = (content as unknown as Record<string, string>)[key];
    if (raw && (await hash(raw)) === source.sha256) return notation(raw, view, doc.language === 'arabic');
    return;
  }
  const verses = (content as { paragraphs: Verse[] }).paragraphs;
  const lines = verses.map((v) =>
    v.isComment ? '' : (v.columns.find((c) => c.language.toLowerCase() === doc.language)?.content ?? ''),
  );
  if ((await hash(JSON.stringify(lines))) !== source.sha256) return;
  return verses.map((v, i) => {
    const translations = Object.fromEntries(
      v.columns.map((c) => [c.language.toLowerCase(), plain(c.content)]),
    );
    return {
      paragraph: i + 1,
      text: plain(lines[i]),
      translations: v.isComment ? {} : translations,
      instruction: v.isComment ? translations[doc.language] : undefined,
    };
  });
}

export function playbackPath(row: Row) {
  if (!validId(row.id) || !validId(row.revisionId)) throw Error('Invalid recording');
  const prefix = 'v6/learning/playback/' + row.id + '/' + row.revisionId + '-';
  if (!row.playback.startsWith(prefix) || !/^[a-f0-9]{64}\.json$/.test(row.playback.slice(prefix.length)))
    throw Error('Invalid playback path');
  return row.playback.slice(prefix.length, -5);
}

async function recording(
  h: IHymnInfo,
  offer: Offer,
  local: Offer['recordings'][number],
  row: Row,
  chanter: Chanter,
  base: string,
  signal: AbortSignal,
): Promise<LearningTake | undefined> {
  const digest = playbackPath(row);
  const response = await fetch(base + '/' + row.playback, { signal });
  if (!response.ok) throw Error('Playback unavailable');
  const raw = await response.text();
  if ((await hash(raw)) !== digest) throw Error('Playback changed');
  const data = JSON.parse(raw);
  if (data?.kind !== 'playback') throw Error('Expected playback');
  const doc = parseDocument(data);
  if (
    doc.kind !== 'playback' ||
    doc.recordingId !== row.id ||
    doc.revisionId !== row.revisionId ||
    doc.sessionId !== offer.sessionId ||
    doc.language !== offer.language
  )
    throw Error('Recording mismatch');
  const meta = h.learning!.index.audio[row.audio];
  if (
    !meta ||
    !validId(doc.audio.assetId) ||
    row.audio !== 'v6/audio/' + doc.audio.assetId + '.m4a' ||
    doc.audio.sha256 !== meta.sha256 ||
    doc.audio.durationMs !== meta.durationMs ||
    doc.audio.mimeType !== 'audio/mp4'
  )
    throw Error('Audio mismatch');
  const take: LearningTake = {
    chanterId: row.chanterId,
    url: base + '/' + row.audio,
    bridges: row.bridges,
    paragraphs: {},
    doc: { ...doc, sessionName: offer.title, chanterName: chanter.name, recordingName: row.name },
  };
  // The release authenticates dependencies outside this placement. When both
  // sources are local, don't show a derived score if its parent failed validation.
  for (const view of sourceOrder(doc)) {
    if (view === 'music' || !local.formats.includes(view) || !row.formats.includes(view)) continue;
    if (
      doc.sources[view]?.dependsOn?.some(
        (parent) => parent !== 'music' && local.formats.includes(parent) && !take.paragraphs[parent],
      )
    )
      continue;
    try {
      take.paragraphs[view] = await paragraphs(h, doc, view);
    } catch {
      /* A damaged score must not suppress other views. */
    }
  }
  return views(take).length ? take : undefined;
}

export async function loadEntries(
  hymns: IHymnInfo[],
  languages: Language[],
  origin: string,
  signal: AbortSignal,
) {
  const base = origin.replace(/\/$/, '');
  const cache = new Map<string, Promise<unknown>>();
  function read<T>(path: string) {
    if (!cache.has(path))
      cache.set(
        path,
        fetch(base + path, { signal }).then((r) => {
          if (!r.ok) throw Error('Unavailable');
          return r.json();
        }),
      );
    return cache.get(path) as Promise<T>;
  }
  const jobs = hymns.flatMap((h) => {
    const { offers, root } = h.learning as Discovery;
    return offers
      .filter((o) => languages.includes(o.language))
      .map(async (offer) => {
        const [session, dir] = await Promise.all([
          read<Session>(root + 'sessions/' + offer.sessionId + '.json'),
          read<Directory>(root + 'chanters.json'),
        ]);
        if (
          dir.schemaVersion !== 1 ||
          session.schemaVersion !== 1 ||
          session.id !== offer.sessionId ||
          session.language !== offer.language
        )
          throw Error('Invalid session');
        const takes = await Promise.all(
          offer.recordings.map(async (local) => {
            const row = session.recordings.find((r) => r.id === local.id);
            const chanter = dir.chanters.find((c) => c.id === row?.chanterId);
            if (row && chanter?.name.en)
              return recording(h, offer, local, row, chanter, base, signal).catch(() => undefined);
          }),
        );
        return { hymn: h, offer, takes: takes.filter((t): t is LearningTake => !!t) };
      });
  });
  const results = await Promise.allSettled(jobs);
  return results.flatMap((r) => (r.status === 'fulfilled' && r.value.takes.length ? [r.value] : []));
}
