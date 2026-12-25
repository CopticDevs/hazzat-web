import type { Language, Playback, View } from './model';
import type { Paragraph } from './renderer';
import { tabOrder } from './discovery';

export const speeds = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export interface Take {
  doc: Playback;
  url: string;
  /** Only supply views authorized by discovery. */
  paragraphs: Partial<Record<View, readonly Paragraph[]>>;
  /** Outgoing mapping IDs with a verified consonant transition. */
  bridges?: readonly string[];
  /** Optional reviewed phrases, scoped to this recording's boundary IDs. */
  phrases?: readonly {name:string;start:string;end:string}[];
}

export function views(take: Take) {
  return tabOrder.filter(v => take.paragraphs[v]?.length && take.doc.mappings.some(m => m.format === v));
}

export function sessions(takes: readonly Take[], languages: readonly Language[]) {
  const groups = new Map<string, Take[]>();
  for (const take of takes) {
    const {sessionId,language} = take.doc;
    if (!languages.includes(language) || !views(take).length) continue;
    const group = groups.get(sessionId) ?? [];
    if (group.length && group[0]!.doc.language !== language) throw new Error('Mixed session languages');
    group.push(take);
    groups.set(sessionId,group);
  }
  return [...groups.values()].map(group => group.sort((a,b) =>
    a.doc.recordingOrder - b.doc.recordingOrder || a.doc.recordingId.localeCompare(b.doc.recordingId)));
}

export function timeline(doc: Playback, reviewed: Take['phrases'] = [], ui: 'english'|'arabic' = 'english') {
  const times = new Map(doc.boundaries.map(b => [b.id,b.timeMs]));
  const passages = doc.passages.map(p => ({
    id:p.id, name:p.name?.en, start:times.get(p.start)!, end:times.get(p.end)!
  }));
  const spots = doc.jumpSpots.map(j => ({...j, label:ui==='arabic' && j.name.ar || j.name.en, ms:times.get(j.boundaryId)!}))
    .sort((a,b) => a.ms-b.ms || a.id.localeCompare(b.id));
  const ranges = doc.mappings.map(m => ({view:m.format,start:times.get(m.start)!,end:times.get(m.end)!}));
  // Reviewed phrases remain available to hosts but do not create learner menu items.
  const phrases = reviewed.flatMap(p=>{
    const start = times.get(p.start), end = times.get(p.end);
    return start !== undefined && end !== undefined && end > start
      ? [{name:p.name,start,end}] : [];
  });
  // Keep the same order and localized names as Jump to. A manual spot inside
  // a passage must not shorten the automatic repeat for the full passage.
  const fromSpots = spots.map((spot,i) => {
    const start = spot.ms;
    const passage = spot.type === 'automatic' && passages.find(p=>p.id===spot.passageId);
    const end = passage ? passage.end : Math.min(doc.audio.durationMs,
      spots.slice(i+1).find(s=>s.ms>start)?.ms ?? Infinity,
      ...passages.flatMap(p=>[p.start,p.end]).filter(t=>t>start));
    return {name:spot.label,start,end};
  });
  return {
    passages, spots, phrases, fromSpots,
    /** Keep navigation anchored to the preceding verse during a breath. */
    index(ms: number) {
      const next = passages.findIndex(p => p.start > ms);
      return (next < 0 ? passages.length : next) - 1;
    },
    covers(view: View, index: number) {
      const p = passages[index];
      return !!p && ranges.some(r => r.view === view && r.start >= p.start && r.end <= p.end);
    }
  };
}

export function clockLabel(ms: number) {
  const s = Math.max(0,Math.floor(ms / 1000));
  return Math.floor(s / 60)+':'+String(s % 60).padStart(2,'0');
}
