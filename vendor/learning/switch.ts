import type { Mapping, Passage, Playback, View } from './model';

export type SwitchPlan =
  | { kind: 'match'; timeMs: number; view: View }
  | { kind: 'offer'; passage: Passage; timeMs: number; direction: 'next' | 'previous' }
  | { kind: 'unavailable' };

function address(mapping: Mapping): string {
  const t = mapping.target;
  switch (t.kind) {
    case 'stroke': return [mapping.format, t.group, t.stroke].join('/');
    case 'text': return ['text', t.paragraph, t.startOffset, t.endOffset].join('/');
    case 'music': throw new Error('Unsupported view');
  }
}

function index(doc: Playback, view: View) {
  const times = new Map(doc.boundaries.map(b => [b.id, b.timeMs]));
  let i = 0;
  return doc.mappings.filter(m => m.format === view).map(m => {
    const start = times.get(m.start)!;
    while (times.get(doc.passages[i]!.end)! <= start) i++;
    return { key: address(m), passage: doc.passages[i]!, start, end: times.get(m.end)! };
  });
}

/**
 * Compare validated playback documents after discovery. No side effects on audio,
 * chosen tab or loop state. An offer must be explicitly accepted before seeking.
 */
export function planSwitch(from: Playback, to: Playback, view: View, ms: number,
  sharedViews: readonly View[] = [view]): SwitchPlan {
  if (!sharedViews.includes(view)) return { kind: 'unavailable' };
  const reference = from.sources[view], other = to.sources[view];
  if (!Number.isFinite(ms) || ms < 0 || ms > from.audio.durationMs ||
      from.language !== to.language || from.sessionId !== to.sessionId ||
      !reference || reference.contentId !== other?.contentId || reference.sha256 !== other.sha256) {
    return { kind: 'unavailable' };
  }

  // Passage IDs, titles and absolute times are local to each recording.
  const source = index(from, view), destination = index(to, view);
  type Row = (typeof source)[number];
  function unique(rows: Row[]) {
    const addresses = new Map<string, Row | null>();
    for (const row of rows) addresses.set(row.key, addresses.has(row.key) ? null : row);
    return addresses;
  }
  const left = unique(source), right = unique(destination);
  const shared = (row: Row) => left.get(row.key) && right.get(row.key);
  const active = source.find(row => row.start <= ms && ms < row.end);
  const match = active && shared(active);
  if (active && match) {
    const fraction = (ms - active.start) / (active.end - active.start);
    return { kind: 'match', view, timeMs: match.start + fraction * (match.end - match.start) };
  }

  if (!active && view !== 'text' && sharedViews.includes('text')) {
    const text = planSwitch(from, to, 'text', ms);
    if (text.kind === 'match') return { ...text, view };
    if (text.kind === 'offer') return text;
  }

  // Choose by the current performance's sung order, even for reordered seasonal text.
  const times = new Map(from.boundaries.map(b => [b.id, b.timeMs]));
  let previous: Row | undefined;
  const visited = new Set<string>();
  for (const row of source) {
    const candidate = shared(row);
    if (!candidate || visited.has(row.passage.id)) continue;
    visited.add(row.passage.id);
    if (times.get(row.passage.start)! >= ms) {
      return { kind: 'offer', passage: candidate.passage, direction: 'next', timeMs: candidate.start };
    }
    if (times.get(row.passage.end)! <= ms) previous = candidate;
  }
  return previous
    ? { kind: 'offer', passage: previous.passage, direction: 'previous', timeMs: previous.start }
    : { kind: 'unavailable' };
}
