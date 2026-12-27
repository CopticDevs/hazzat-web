import { traceInk, type Glyph, type Path } from './ink';
import type { Trace } from './motion';

/** Load an explicitly registered font before measuring. A fallback face is unsafe. */
export async function loadScoreFont(doc: Document, family: string, sample: string) {
  const font = '120px ' + JSON.stringify(family);
  if (!(await doc.fonts.load(font, sample)).length) throw new Error('Missing score font ' + family);
  return font;
}

export function drawGlyph(parent: HTMLElement, font: string, glyph: Glyph,
  vertical: boolean, rtl: boolean, accent: string) {
  const canvas = parent.ownerDocument.createElement('canvas');
  const ctx = canvas.getContext('2d', {willReadFrequently:true})!;
  function configure() {
    ctx.font = font;
    ctx.direction = rtl ? 'rtl' : 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }
  configure();
  // Vertical pitch marks form a ligature with the note. Measure the complete
  // shape (including any overhang), but trace only the timed stroke.
  const display = vertical ? glyph.code + (glyph.mark ?? '') : glyph.code;
  const m = ctx.measureText(display);
  // WebKit can report the unshaped bounds. At 120px the longest upward
  // ligature reaches 142px above baseline and a downward head extends 37px below.
  const up = vertical && glyph.mark === '+';
  const down = vertical && glyph.mark === '-';
  const left = 6 + Math.ceil(Math.max(down || (rtl && up) ? 21 : 0,m.actualBoundingBoxLeft));
  const baseline = 6 + Math.ceil(Math.max(up && /^[pP]$/.test(glyph.code) ? 144 : 120,m.actualBoundingBoxAscent));
  canvas.width = left + Math.ceil(Math.max(m.width,m.actualBoundingBoxRight)) + 6;
  canvas.height = baseline + Math.ceil(Math.max(down ? 38 : 12,m.actualBoundingBoxDescent)) + 6;
  configure();
  function paint(color: string, text = display) {
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle = color;
    ctx.fillText(text,left,baseline);
  }
  paint(accent,glyph.code);
  canvas.style.cssText = `width:${canvas.width/120}em;height:${canvas.height/120}em;vertical-align:${(baseline-canvas.height)/120}em`;
  parent.append(canvas);
  const pixels = () => ctx.getImageData(0,0,canvas.width,canvas.height);
  let paths = traceInk(pixels(),glyph,vertical,rtl);
  if (display !== glyph.code) paint(accent);
  // The lower dashes of zzddzz share a row. Internal pitch arrows in
  // zz+ddz and x+gg cross the upper rows. Trace each timed run in its
  // original font position, leaving the arrow visible but untimed.
  if (!paths && !vertical && !rtl && glyph.vibrated.length === 3) {
    const runs = glyph.code === 'zzddzz' ? ['zz','dd','zz']
      : glyph.code === 'zz+ddz' ? ['zz','+','dd','z']
      : glyph.code === 'x+gg' ? ['x','+','gg'] : [];
    const traced: Path[] = [];
    let prefix = '';
    for (const run of runs) {
      if (run !== '+') {
        ctx.clearRect(0,0,canvas.width,canvas.height);
        ctx.fillText(run,left+ctx.measureText(prefix).width,baseline);
        const part = traceInk(pixels(),{code:run,vibrated:run === 'x' ? [false,false] : [false]},false,false);
        if (!part) break;
        traced.push(...part);
      }
      prefix += run;
    }
    if (runs.length) paint(accent);
    if (traced.length === 3) paths = traced;
  }
  // In Ad and ASf the last straight dash touches the preceding wave.
  // Isolate the two original font runs on the same baseline for hit testing.
  if (!paths && !vertical && !rtl && (glyph.code === 'Ad' || glyph.code === 'ASf')) {
    const wave = glyph.code.slice(0,-1), dash = glyph.code.slice(-1);
    if (wave.length+1 === glyph.vibrated.length && glyph.vibrated.slice(0,-1).every(Boolean)
        && !glyph.vibrated.at(-1)) {
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.fillText(wave,left,baseline);
      const lower = traceInk(pixels(),{code:wave,vibrated:glyph.vibrated.slice(0,-1)},false,false);
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.fillText(dash,left+ctx.measureText(wave).width,baseline);
      const upper = traceInk(pixels(),{code:dash,vibrated:[false]},false,false);
      paint(accent);
      if (lower && upper) paths = [...lower,...upper];
    }
  }
  function layout(path: Path, probe: HTMLElement): Trace {
    const r = canvas.getBoundingClientRect();
    return { baseline:probe.getBoundingClientRect().top, at(f) {
      const p = path(f);
      return {x:r.left+p.x*r.width/canvas.width, y:r.top+p.y*r.height/canvas.height};
    }};
  }
  return { canvas, paint, paths, layout };
}
