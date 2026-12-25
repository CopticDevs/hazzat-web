import type { AudioAsset, ByFormat, Format, Playback, Recording, Session, Source, View } from './model';
import { sourceOrder } from './validate';

export interface Appearance {
  /** Applied to score ink and the active sung Text syllable. */
  accent: string;
  /** Mobile hosts resolve the existing user preferences before passing them in. */
  laser: { color: string; diameterCssPx: number };
}

export interface Availability {
  session: Session;
  enabledLanguages: readonly Session['language'][];
  /** Authoritative library metadata, including sources absent from this placement. */
  current: ByFormat<Pick<Source, 'contentId' | 'sha256'>>;
  placementId?: string;
  placement: ByFormat<readonly string[]>;
  verifiedAudio: AudioAsset;
  /** Explicit live pointer from discovery. A draft cannot substitute for it. */
  recording: Recording;
}

export const tabOrder: readonly View[] = ['text', 'horizontal', 'vertical'];

export function availableViews(doc: Playback, ctx: Availability): View[] {
  const { enabledLanguages, current, placement, verifiedAudio: audio } = ctx;
  const snapshot = ctx.session.publication;
  const entry = snapshot?.recordings.find(r => r.id === ctx.recording.id);
  if (snapshot && (!entry || ctx.recording.status === 'archived')) return [];
  const session = snapshot ? {...ctx.session, notations:snapshot.notations, placements:snapshot.placements} : ctx.session;
  const link = entry ? {sessionId:session.id, publishedRevisionId:entry.revisionId} : ctx.recording.associations
    ? ctx.recording.associations.find(a => !a.detached && a.sessionId === session.id)
    : ctx.recording;
  if (!matchesTune(session, placement, ctx.placementId) || !link || session.status !== 'published' || session.id !== doc.sessionId ||
      session.language !== doc.language || !enabledLanguages.includes(doc.language) ||
      (!entry && ctx.recording.status !== 'published') || link.sessionId !== session.id ||
      ctx.recording.id !== doc.recordingId || link.publishedRevisionId !== doc.revisionId ||
      doc.audio.mimeType !== 'audio/mp4' || audio.mimeType !== doc.audio.mimeType ||
      audio.assetId !== doc.audio.assetId || audio.sha256 !== doc.audio.sha256 ||
      audio.durationMs !== doc.audio.durationMs) return [];

  const fresh = new Set<Format>();
  for (const f of sourceOrder(doc)) {
    const saved = doc.sources[f]!;
    const live = current[f];
    if (session.notations[f] === saved.contentId && live?.contentId === saved.contentId &&
        live.sha256 === saved.sha256 && saved.dependsOn?.every(d => fresh.has(d)) !== false) {
      fresh.add(f);
    }
  }
  return tabOrder.filter(f => (!entry || entry.formats.includes(f)) && fresh.has(f) && placement[f]?.includes(doc.sources[f]!.contentId) &&
    doc.mappings.some(m => m.format === f));
}

export function preferredView(views: readonly View[], preferred?: View): View | undefined {
  if (preferred && views.includes(preferred)) return preferred;
  return (['horizontal', 'vertical', 'text'] as const).find(f => views.includes(f));
}

export function matchesTune(session: Session, placement: ByFormat<readonly string[]>, id?: string) {
  const { horizontal, vertical, text } = session.notations;
  return Boolean((horizontal && placement.horizontal?.includes(horizontal)) ||
    (vertical && placement.vertical?.includes(vertical)) ||
    (text && placement.text?.includes(text) && id && session.placements?.includes(id)));
}
