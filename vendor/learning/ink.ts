import type { Point } from './motion';

export type Path = (fraction: number) => Point;
type Row = { left: number; right: number; y: number };
const center = (r: Row) => ({ x: (r.left + r.right) / 2, y: r.y });

/** Interpolate across blank columns in waves and travel around extension corners. */
function path(points: Point[], axis?: 'x' | 'y'): Path {
  const distances = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i-1]!, b = points[i]!;
    const d = axis ? Math.abs(b[axis]-a[axis]) : Math.hypot(b.x-a.x, b.y-a.y);
    distances.push(distances[i-1]! + d);
  }
  return fraction => {
    const d = fraction * distances.at(-1)!;
    let i = 1;
    while (i < points.length && distances[i]! < d) i++;
    if (i === points.length) return points[i-1]!;
    const a = points[i-1]!, b = points[i]!;
    const f = (d - distances[i-1]!) / (distances[i]! - distances[i-1]! || 1);
    return { x: a.x + f * (b.x-a.x), y: a.y + f * (b.y-a.y) };
  };
}

/** The vertical extender turns toward the reading direction at the widest row. Exclude arrowhead ink from the ascent. */
function extension(rows: Row[], curved: boolean, rtl: boolean) {
  const width = (r: Row) => r.right - r.left;
  const shaft = rows.reduce((a,b) => width(a) > width(b) ? a : b);
  const lower = rows.filter(r => r.y > shaft.y && width(r) < width(shaft)*.3).reverse().map(center);
  if (lower.length < 3) return;
  const tip = lower.at(-1)!, base = lower.at(-3)!;
  const turn = tip.x + (tip.x-base.x) * (tip.y-shaft.y) / (base.y-tip.y);
  return path([...(curved ? lower : [lower[0]!]), {x:turn,y:shaft.y}, {x:rtl ? shaft.left : shaft.right,y:shaft.y}]);
}

/** Parallel waves can touch at the tips, forming a single horizontal ink band.
 * Only sample columns where each lane is distinguishable. Rank bottom first. */
function stackedWaves(rows: Row[], count: number, width: number, rtl: boolean,
  alpha: (x:number,y:number) => number): Path[] | undefined {
  const lanes = Array.from({length:count}, () => [] as Point[]);
  for (let x = 0; x < width; x++) {
    const centers: number[] = [];
    let weight = 0, sum = 0;
    for (const {y} of rows) {
      const a = alpha(x,y);
      if (a > 64) { weight += a; sum += a*y; }
      else if (weight) { centers.unshift(sum/weight); weight = sum = 0; }
    }
    if (weight) centers.unshift(sum/weight);
    if (centers.length !== count) continue;
    centers.forEach((y,i) => lanes[i]!.push({x,y}));
  }
  if (lanes[0]!.length < 2) return;
  return lanes.map(points => path(rtl ? points.reverse() : points,'x'));
}

export interface Glyph {
  code: string;
  mark?: string;
  /** One flag per stroke, in sung order. Vertical glyphs have one stroke. */
  vibrated: readonly boolean[];
}

/** Unresolved groups are flagged by the caller and never receive guessed targets. */
export function traceInk(image: Pick<ImageData,'data'|'width'|'height'>, glyph: Glyph,
  vertical: boolean, rtl: boolean): Path[] | undefined {
  const { width, height, data } = image;
  const alpha = (x: number, y: number) => data[(y*width+x)*4+3]!;
  const groups: Row[][] = [];
  let current: Row[] | undefined;
  for (let y = 0; y < height; y++) {
    let left = width, right = -1;
    for (let x = 0; x < width; x++) {
      if (alpha(x,y) > 64) { left = Math.min(left,x); right = x; }
    }
    if (right < 0) { current = undefined; continue; }
    if (!current) { current = []; groups.unshift(current); }
    current.push({ left, right, y });
  }
  if (!groups.length) return;
  const firstWave = glyph.vibrated.indexOf(true);
  const stacked = !vertical && firstWave >= 0 && groups.length === firstWave + 1 &&
    glyph.vibrated.length > groups.length && glyph.vibrated.slice(firstWave).every(Boolean);
  if (!stacked && groups.length !== glyph.vibrated.length) return;
  const paths: Path[] = [];
  for (const rows of groups) {
    if (stacked && paths.length === firstWave) {
      const waves = stackedWaves(rows,glyph.vibrated.length-firstWave,width,rtl,alpha);
      if (!waves) return;
      paths.push(...waves);
    } else if (vertical && /^(?:[pP]k|[ح؛]و)$/.test(glyph.code)) {
      const ext = extension(rows, glyph.vibrated[paths.length]!,rtl);
      if (!ext) return;
      paths.push(ext);
    } else if (glyph.vibrated[paths.length]) {
      if (vertical) {
        const rise = rows.slice().reverse().map(row => {
          let weight = 0, sum = 0;
          for (let x = row.left; x <= row.right; x++) {
            const a = alpha(x,row.y);
            sum += a * x;
            weight += a;
          }
          return {x:sum/weight,y:row.y};
        });
        paths.push(path(rise,'y'));
      } else {
        const points: Point[] = [];
        for (let x = 0; x < width; x++) {
          let weight = 0, sum = 0;
          for (const row of rows) {
            const a = alpha(x,row.y);
            sum += a * row.y;
            weight += a;
          }
          if (weight > 50) points.push({x,y:sum/weight});
        }
        paths.push(path(rtl ? points.reverse() : points,'x'));
      }
    } else if (vertical) {
      paths.push(path([center(rows.at(-1)!),center(rows[0]!)]));
    } else {
      const y = rows[Math.floor(rows.length/2)]!.y;
      const a = {x:Math.min(...rows.map(r => r.left)),y};
      const b = {x:Math.max(...rows.map(r => r.right)),y};
      paths.push(path(rtl ? [b,a] : [a,b]));
    }
  }
  return paths;
}
