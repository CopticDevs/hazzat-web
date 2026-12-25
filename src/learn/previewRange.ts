import type { mountReader } from '../../vendor/learning/renderer';
import { selectEdge, type Edge, type SelectionCue as Cue } from './selection';

type Reader = Awaited<ReturnType<typeof mountReader>>;
const ns = 'http://www.w3.org/2000/svg';

// All geometry is relative to the sheet so scrolling moves the markers with the ink.
export function previewRange(
  viewport: HTMLElement, reader: Reader, cues: Cue[], anchor?: Edge, complete = false,
) {
  const sheet = viewport.querySelector<HTMLElement>('.sheet')!;
  const overlay = document.createElementNS(ns, 'svg');
  overlay.classList.add('learn-boundaries');
  overlay.setAttribute('aria-hidden', 'true');
  sheet.append(overlay);
  const hits = new Map<HTMLElement, Cue>();
  for (const cue of cues) for (const id of cue.ids) {
    const target = reader.selectionTarget(id);
    const el = target?.highlight ?? target?.canvas;
    if (!el || hits.has(el)) continue;
    hits.set(el, cue);
    el.classList.add('learn-selectable');
  }
  const rtl = sheet.dir === 'rtl';
  const textHeight = parseFloat(getComputedStyle(sheet).fontSize) || 24;
  let hovered: Cue | undefined;
  const marked = new Set<HTMLElement>();
  function draw() {
    const range = hovered ? selectEdge({ range: anchor }, hovered).range : anchor;
    const box = sheet.getBoundingClientRect();
    const next = new Set<HTMLElement>();
    const fragment = document.createDocumentFragment();
    const strokes: string[] = [];
    function edge(x: number, y: number, length: number, end: boolean) {
      const bar = document.createElementNS(ns, 'line');
      bar.setAttribute('x1', String(x - box.left));
      bar.setAttribute('x2', String(x - box.left));
      bar.setAttribute('y1', String(y - box.top - length / 2));
      bar.setAttribute('y2', String(y - box.top + length / 2));
      bar.classList.add(end ? 'range-end' : 'range-start');
      fragment.append(bar);
    }
    const showEnd = complete || !!(anchor && hovered);
    if (range) for (const cue of cues) {
      if (cue.start < range.start || cue.start >= range.end) continue;
      const first = cue.start === range.start;
      const last = showEnd && cue.end === range.end;
      let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
      for (const id of cue.ids) {
        const target = reader.selectionTarget(id);
        const trace = target?.layout();
        if (!target || !trace) continue;
        const text = target.highlight;
        if (text) {
          next.add(text);
          const rects = text.getClientRects();
          for (const end of [false, true]) {
            if (end ? !last : !first) continue;
            const rect = rects[end ? rects.length - 1 : 0];
            edge(trace.at(end ? 1 : 0).x, rect.top + rect.height / 2,
              Math.min(rect.height * 1.4, textHeight * 1.25), end);
          }
          continue;
        }
        const points: string[] = [];
        for (let i = 0; i <= 24; i++) {
          const p = trace.at(i / 24);
          left = Math.min(left, p.x);
          right = Math.max(right, p.x);
          top = Math.min(top, p.y);
          bottom = Math.max(bottom, p.y);
          points.push((p.x - box.left) + ',' + (p.y - box.top));
        }
        strokes.push('M' + points.join(' L'));
      }
      if (Number.isFinite(left)) {
        const center = (top + bottom) / 2;
        const height = Math.max(textHeight * 1.2, bottom - top + 6);
        if (first) edge(rtl ? right + 2 : left - 2, center, height, false);
        if (last) edge(rtl ? left - 2 : right + 2, center, height, true);
      }
    }
    if (strokes.length) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', strokes.join(' '));
      fragment.prepend(path);
    }
    overlay.replaceChildren(fragment);
    for (const el of marked) if (!next.has(el)) el.classList.remove('learn-marked');
    marked.clear();
    for (const el of next) {
      marked.add(el);
      el.classList.add('learn-marked');
    }
  }
  function hover(cue?: Cue) {
    if (hovered === cue) return;
    hovered = cue;
    reader.selectTarget();
    draw();
  }
  function move(event: PointerEvent) {
    if (event.pointerType === 'touch') return;
    hover(hits.get(event.target as HTMLElement));
  }
  const leave = () => hover();
  if (!complete) {
    viewport.addEventListener('pointermove', move);
    viewport.addEventListener('pointerleave', leave);
    viewport.addEventListener('keydown', leave);
  }
  const resize = new ResizeObserver(draw);
  resize.observe(sheet);
  document.fonts.addEventListener('loadingdone', draw);
  draw();
  return () => {
    resize.disconnect();
    document.fonts.removeEventListener('loadingdone', draw);
    viewport.removeEventListener('pointermove', move);
    viewport.removeEventListener('pointerleave', leave);
    viewport.removeEventListener('keydown', leave);
    for (const el of hits.keys()) el.classList.remove('learn-selectable', 'learn-marked');
    overlay.remove();
  };
}
