import type { Mapping, Timeline, View } from './model';

export interface Point { x: number; y: number }
export interface Trace {
  /** Layout-space baseline, independent of the height of the stroke. */
  baseline: number;
  at(fraction: number): Point;
}
export interface Frame extends Point { opacity: number; mapping: Mapping }
export type Resolve = (mapping: Mapping) => Trace | undefined;
/** Only explicit, known consonant transitions can cross a nonzero mapping gap. */
export type Transition = (from: Mapping, to: Mapping) => boolean;

/** Index validated data once. Resolve live layout only for the active neighborhood. */
export function motion(doc: Timeline, view: View, transition?: Transition) {
  const times = new Map(doc.boundaries.map(b => [b.id, b.timeMs]));
  const time = (id: string) => times.get(id)!;
  let passage = 0;
  const rows = doc.mappings.filter(m => m.format === view).map(mapping => {
    const start = time(mapping.start), end = time(mapping.end);
    while (time(doc.passages[passage]!.end) <= start) passage++;
    return { start, end, mapping, passage, duration: end - start };
  });
  const connected = rows.map((row, i) => {
    const next = rows[i+1];
    return next && row.passage === next.passage &&
      (row.end === next.start || (view !== 'text' && transition?.(row.mapping, next.mapping)));
  });
  return (ms: number, resolve: Resolve): Frame | undefined => {
    if (!Number.isFinite(ms)) return;
    let lo = 0, hi = rows.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (rows[mid]!.start <= ms) lo = mid + 1;
      else hi = mid;
    }
    const i = lo - 1, row = rows[i];
    if (!row || (ms >= row.end && !connected[i])) return;
    const { mapping, start, end, duration } = row;
    const trace = resolve(mapping);
    if (!trace) return;
    const wraps = (other: Trace) => Math.abs(other.baseline - trace.baseline) > 1;
    const fade = Math.min(90, duration / 2);
    let opacity = 1;
    if (ms < start + fade && connected[i-1]) {
      const prev = resolve(rows[i-1]!.mapping);
      if (prev && wraps(prev)) opacity = (ms - start) / fade;
    }
    let finish = end;
    if (connected[i]) {
      const next = rows[i+1]!, dest = resolve(next.mapping);
      if (dest && wraps(dest)) {
        opacity = Math.min(opacity, (end - ms) / fade);
      } else if (dest) {
        finish -= Math.min(85, duration * .22);
        if (ms >= finish) {
          const f = (ms - finish) / (next.start - finish);
          const q = f * f * (3 - 2 * f);
          const a = trace.at(1), b = dest.at(0);
          return { mapping, opacity, x: a.x + q * (b.x-a.x), y: a.y + q * (b.y-a.y) };
        }
      }
    }
    if (ms >= end) return;
    return { mapping, opacity, ...trace.at((ms - start) / (finish - start)) };
  };
}
