import type { Appearance } from './discovery';
import type { Language, Timeline, View } from './model';
import type { Glyph } from './ink';
import { motion, type Trace, type Transition } from './motion';
import { drawGlyph, loadScoreFont } from './canvas';
import { observeMedia, type Transport } from './clock';

/** Tokenized in source order. Strings are printed lyrics and never stroke targets. */
export interface Group {
  group: number;
  glyphs: readonly Glyph[];
  before?: string;
  after?: string;
  pitch?: string;
  /** Closing consonants belong in the lyric font even immediately before a cue. */
  beforeMark?: string;
  marks?: string;
}
export interface Paragraph {
  paragraph: number;
  blankLinesBefore?: number;
  instruction?: string;
  heading?: string;
  translations?: Partial<Record<Language,string>>;
  text?: string;
  score?: readonly (string | Group)[];
}
// A reference belongs to the return immediately after its printed neighbour.
// Matching the transition avoids counting inner repeats or assigning a missing
// return to the next occurrence of the same melody.
export function melodyLinks(doc: Timeline, view: View, marks: readonly {after:number; symbol:string}[]) {
  const links = new Map<number, Timeline['mappings'][number]>();
  if (!marks.length) return links;
  const times = new Map(doc.boundaries.map(b => [b.id,b.timeMs]));
  const sequence = doc.mappings.flatMap(m => m.format === view && m.target.kind === 'stroke'
    ? [{m,group:m.target.group,stroke:m.target.stroke}] : [])
    .sort((a,b)=>times.get(a.m.start)!-times.get(b.m.start)!);
  const melodies = new Map<string,number>();
  const openings: number[] = [];
  const used = new Set<string>();
  marks.forEach(({after,symbol},i)=>{
    if (symbol === '[' || symbol === '(') { openings.push(i); return; }
    const number = symbol.slice(-1);
    if (symbol.startsWith(']') || symbol.startsWith(')')) {
      const opening = openings.pop();
      if (opening === undefined) return;
      const first = marks[opening]!.after+1;
      if (symbol.startsWith(']') && !/\d/.test(number)) melodies.set(number,first);
      const original = sequence.find((x,j)=>x.group===first && x.stroke===1 &&
        (!j || sequence[j-1]!.group===first-1));
      if (original) {
        links.set(opening,original.m);
        links.set(i,original.m);
        used.add(original.m.id);
      }
      return;
    }
    const first = melodies.get(number);
    const hit = sequence.find((x,j)=>x.group===first && x.stroke===1 &&
      sequence[j-1]?.group===after && !used.has(x.m.id));
    if (hit) {
      links.set(i,hit.m);
      used.add(hit.m.id);
    }
  });
  return links;
}

export interface RenderOptions {
  transport: Transport;
  viewport: HTMLElement;
  doc: Timeline;
  view: View;
  paragraphs: readonly Paragraph[];
  appearance: Appearance;
  scoreFamily?: string;
  translations?: readonly Language[];
  smartWrap?: boolean;
  fadeUnrecorded?: boolean;
  onSeek?: (ms: number, endMs: number) => void;
  /** Editors can disambiguate several occurrences of the same printed target. */
  onSelect?: (mappingIds: string[]) => void;
  onFollow?: (following: boolean) => void;
  signal?: AbortSignal;
  transition?: Transition;
  onWarning(message: string): void;
}
interface Target { stacked?: boolean; canvas?: HTMLCanvasElement; layout(): Trace | undefined; highlight?: HTMLElement }

function textTargets(doc: Timeline, paragraph: number, line: HTMLElement, value: string,
  targets: Map<string,Target>, rtl: boolean) {
  const characters = Array.from(value);
  const edges = new Set([characters.length]);
  let offset = 0;
  for (const { segment } of new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(value)) {
    edges.add(offset);
    offset += Array.from(segment).length;
  }
  const ranges = new Map<number,{end: number; ids: string[]}>();
  for (const m of doc.mappings) {
    const t = m.target;
    if (t.kind !== 'text' || t.paragraph !== paragraph) continue;
    if (!edges.has(t.startOffset) || !edges.has(t.endOffset)) throw new Error('Invalid grapheme range '+m.id);
    const range = ranges.get(t.startOffset) ?? {end:t.endOffset, ids:[]};
    if (range.end !== t.endOffset) throw new Error('Conflicting text ranges '+m.id);
    range.ids.push(m.id);
    ranges.set(t.startOffset,range);
  }
  let cursor = 0;
  for (const [start,{end,ids}] of [...ranges].sort(([a],[b]) => a-b)) {
    if (start < cursor) throw new Error('Overlapping syllable ranges');
    line.append(characters.slice(cursor,start).join(''));
    const span = line.ownerDocument.createElement('span');
    // Keep separators outside the highlight and the laser path.
    const raw = characters.slice(start,end).join('');
    const prefix = raw.length - raw.trimStart().length;
    span.textContent = raw.trim();
    span.style.whiteSpace = 'normal';
    line.append(raw.slice(0,prefix),span,raw.slice(prefix+span.textContent.length));
    cursor = end;
    const target = {highlight:span, layout() {
      // Some old Text cues straddle words. Avoid tracing the empty bounding box
      // between two lines when the browser breaks at an internal space.
      const rects = Array.from(span.getClientRects()).filter(r => r.width && r.height);
      if (!rects.length) return;
      const width = rects.reduce((sum,r) => sum+r.width,0);
      return { baseline:rects[0]!.bottom, at:(f: number) => {
        let offset = width*f;
        for (const r of rects) {
          if (offset <= r.width || r === rects.at(-1)) {
            return {x:rtl ? r.right-offset : r.left+offset,y:r.top+r.height*(rtl ? .92 : .84)};
          }
          offset -= r.width;
        }
        throw new Error('Missing text rectangle');
      }};
    }};
    for (const id of ids) targets.set(id,target);
  }
  line.append(characters.slice(cursor).join(''));
}

/** Resolve a printed stroke at click time, including a shared end/start boundary. */
export function nearestVisit<T extends {ms:number;end:number}>(visits: readonly T[], ms: number) {
  let best: T | undefined, distance = Infinity;
  for (const visit of visits) {
    if (visit.ms <= ms && ms < visit.end) return visit;
    const gap = Math.max(visit.ms-ms,ms-visit.end);
    if (gap < distance) { distance = gap; best = visit; }
  }
  return best;
}

/** Attach to a dedicated, scrollable reader. The host owns controls and the audio node. */
export async function mountReader(options: RenderOptions) {
  const { viewport, transport, doc, view, paragraphs, onWarning } = options;
  const { media } = transport;
  const dom = viewport.ownerDocument;
  const rtl = doc.language === 'arabic', vertical = view === 'vertical';
  const sheet = dom.createElement('div');
  sheet.style.cssText = 'position:relative;white-space:pre-wrap';
  sheet.className = 'sheet '+doc.language;
  sheet.dir = rtl ? 'rtl' : 'ltr';
  const laser = dom.createElement('div');
  laser.className = 'laser';
  laser.setAttribute('aria-hidden','true');
  laser.style.cssText = 'position:absolute;top:0;left:0;border-radius:50%;pointer-events:none;z-index:2;box-shadow:0 0 0 1px white';
  const repaint: ((color:string)=>void)[] = [];
  const targets = new Map<string,Target>();
  const strokes = new Map<string,Target>();
  const family = options.scoreFamily ?? (rtl ? 'Hazzat_Arabic' : 'Hazzat');
  const font = view === 'text' ? '' : await loadScoreFont(dom,family,rtl ? 'ز' : 'c');
  options.signal?.throwIfAborted();
  let appearance = options.appearance;
  const label = (text:string, kind:string) => {
    const el = dom.createElement('div');
    el.className = kind;
    el.textContent = text;
    el.dir = 'auto';
    sheet.append(el);
  };
  const marks: {after:number; symbol:string; el:HTMLElement}[] = [];
  let previousGroup = 0;
  for (const p of paragraphs) {
    for (let i=0;i<(p.blankLinesBefore ?? 0);i++) sheet.append(dom.createElement('br'));
    if (p.instruction) label(p.instruction,'instruction');
    if (p.heading) label(p.heading,'heading');
    const line = dom.createElement('div');
    line.className = view === 'text' ? 'verse' : 'notation';
    sheet.append(line);
    if (view === 'text') {
      const languages = ['english','coptic','arabic'] as const;
      line.dir = 'ltr';
      for (const language of languages) {
        const sung = language === doc.language;
        const value = sung ? p.text : options.translations?.includes(language) && p.translations?.[language];
        if (!value) continue;
        const column = dom.createElement('div');
        column.className = language;
        column.dir = language === 'arabic' ? 'rtl' : 'ltr';
        line.append(column);
        if (sung) textTargets(doc,p.paragraph,column,value,targets,rtl);
        else column.textContent = value;
      }
      if (!line.childElementCount) line.remove();
      continue;
    }
    line.style.textAlign = 'start';
    // Keep contiguous stacks with their lyric until a run exceeds the viewport.
    let run: HTMLElement | undefined;
    for (const item of p.score ?? []) {
      if (typeof item === 'string') { (run ?? line).append(item); continue; }
      if (options.smartWrap && (!run || item.before?.trim())) {
        run = dom.createElement('span');
        run.className = 'run';
        run.style.cssText = 'display:inline-block;max-width:100%;vertical-align:baseline';
        line.append(run);
      }
      const group = dom.createElement('span');
      group.style.cssText = 'display:inline-block;white-space:nowrap;unicode-bidi:isolate';
      const probe = dom.createElement('i');
      probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
      (run ?? line).append(group);
      group.append(probe,item.before ?? '');
      function mark(value?: string) {
        if (!value) return;
        const el = dom.createElement('span');
        el.style.fontFamily = family;
        el.style.color = 'var(--learning-accent)';
        el.textContent = value;
        group.append(el);
        return el;
      }
      mark(item.pitch);
      let index = 1;
      for (const glyph of item.glyphs) {
        const drawing = drawGlyph(group,font,glyph,vertical,rtl,appearance.accent);
        repaint.push(drawing.paint);
        if (!drawing.paths) onWarning('Unresolved ink in group '+item.group+' ('+glyph.code+')');
        for (const path of drawing.paths ?? []) {
          const key = item.group+'/'+index++;
          if (strokes.has(key)) throw new Error('Duplicate stroke '+key);
          strokes.set(key,{canvas:drawing.canvas,stacked:!vertical && (drawing.paths?.length ?? 0)>1,layout:()=>drawing.layout(path,probe)});
        }
        if (!vertical) mark(glyph.mark);
        if (!drawing.paths) index += glyph.vibrated.length;
      }
      if (item.beforeMark) group.append(item.beforeMark);
      if (item.group) previousGroup = item.group;
      for (const part of item.marks?.split(/(\[\.\.\.\][!@#$%^&]|\[|\][!@#$%^&2-9]|\(|\)[2-9])/g) ?? []) {
        const el = mark(part);
        if (el && /^[()[\]]/.test(part)) marks.push({after:previousGroup,symbol:part,el});
      }
      group.append(item.after ?? '');
    }
  }
  for (const m of doc.mappings) {
    if (m.format !== view) continue;
    if (m.target.kind === 'stroke') {
      const t = strokes.get(m.target.group+'/'+m.target.stroke);
      if (t) targets.set(m.id,t);
    }
    if (!targets.has(m.id)) onWarning('No rendered target for '+m.id);
  }
  if (options.onSeek || options.onSelect) {
    const {onSeek, onSelect} = options;
    const times = new Map(doc.boundaries.map(b => [b.id,b.timeMs]));
    for (const [i,mapping] of melodyLinks(doc,view,marks)) {
      const {el} = marks[i]!;
      const start = times.get(mapping.start)!;
      el.tabIndex = 0;
      el.setAttribute('role','button');
      el.setAttribute('aria-label',Math.floor(start/60000)+':'+String(Math.floor(start/1000)%60).padStart(2,'0'));
      el.style.cursor = 'pointer';
      el.onclick = () => {
        if (onSelect) onSelect([mapping.id]);
        else onSeek?.(start,times.get(mapping.end)!);
      };
      el.onkeydown = event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        event.stopPropagation();
        el.click();
      };
    }
    const hits = new Map<HTMLElement, {id:string;target:Target;ms:number;end:number}[]>();
    for (const mapping of doc.mappings) {
      const target = targets.get(mapping.id);
      const el = target?.highlight ?? target?.canvas;
      if (!target || !el) continue;
      const choices = hits.get(el) ?? [];
      choices.push({id:mapping.id,target,ms:times.get(mapping.start)!,end:times.get(mapping.end)!});
      hits.set(el,choices);
    }
    for (const [el,choices] of hits) {
      el.style.cursor = 'pointer';
      el.onclick = event => {
        // Horizontal stacks share a canvas. Choose the nearest sung row.
        let best = Infinity, hit: typeof choices[number] | undefined;
        for (const choice of choices) {
          const pos = choice.target.layout()?.at(.5);
          if (!pos) continue;
          const distance = Math.abs(event.clientY-pos.y);
          if (distance < best) { best = distance; hit = choice; }
        }
        if (!hit) return;
        const visits = choices.filter(c => c.target === hit!.target);
        if (onSelect) onSelect(visits.map(c => c.id));
        else if (onSeek) {
          const visit = view === 'text' ? hit : nearestVisit(visits,transport.positionMs) ?? hit;
          onSeek(visit.ms,visit.end);
        }
      };
    }
  }
  if (options.fadeUnrecorded) {
    // Coverage belongs to this recording and view. Preserve lines containing
    // even one timed stroke, text cue or playable melody reference.
    const activeLines = new Set<Element>();
    function include(el?: HTMLElement) {
      const line = el?.closest('.notation,.verse');
      if (line) activeLines.add(line);
    }
    for (const target of targets.values()) include(target.canvas ?? target.highlight);
    for (const {el} of marks) if (el.hasAttribute('role')) include(el);
    sheet.querySelectorAll<HTMLElement>('.notation,.verse').forEach(line => {
      if (!activeLines.has(line)) line.style.opacity = '0.55';
    });
  }
  sheet.append(laser);
  viewport.replaceChildren(sheet);
  const sample = motion(doc,view,options.transition);
  let active: HTMLElement | undefined;
  let follow = true, previous = '';
  function setAppearance(next: Appearance) {
    if (appearance.accent !== next.accent) for (const paint of repaint) paint(next.accent);
    appearance = next;
    sheet.style.setProperty('--learning-accent',next.accent);
    laser.style.backgroundColor = next.laser.color;
    laser.style.width = laser.style.height = next.laser.diameterCssPx+'px';
  }
  setAppearance(appearance);
  const clock = observeMedia(media, () => {
    const ms = transport.positionMs;
    const frame = sample(ms,m => targets.get(m.id)?.layout());
    const highlight = frame && targets.get(frame.mapping.id)?.highlight;
    if (highlight !== active) {
      if (active) active.style.removeProperty('color');
      if (highlight) highlight.style.color = 'var(--learning-accent)';
      active = highlight;
    }
    if (frame?.mapping.id !== previous) {
      laser.classList.toggle('on-stack', !!frame && !!targets.get(frame.mapping.id)?.stacked);
    }
    laser.hidden = !frame;
    if (!frame) { previous = ''; return; }
    const box = sheet.getBoundingClientRect();
    laser.style.opacity = String(media.paused ? 1 : frame.opacity);
    laser.style.transform = `translate(${frame.x-box.left}px,${frame.y-box.top}px) translate(-50%,-50%)`;
    if (follow && previous !== frame.mapping.id) {
      const y = frame.y - viewport.getBoundingClientRect().top;
      const height = viewport.clientHeight;
      if (y < 24 || y > height*.78) viewport.scrollTo({
        top:viewport.scrollTop+y-height*.35,behavior:!previous || media.paused ? 'instant' as ScrollBehavior:'smooth'
      });
    }
    previous = frame.mapping.id;
  });
  // The entire canvas may contain several dashes. Outline only the selected trace.
  let selectedId: string | undefined;
  let outline: HTMLElement | undefined;
  function selectTarget(id?: string) {
    selectedId = id;
    const target = id && targets.get(id);
    const trace = target && target.layout();
    if (!trace || !target) { outline?.remove(); outline = undefined; return; }
    if (!outline) {
      outline = dom.createElement('div');
      outline.className = 'target-selection';
      outline.setAttribute('aria-hidden','true');
      outline.style.cssText = 'position:absolute;pointer-events:none;box-sizing:border-box;border-radius:5px';
      sheet.append(outline);
    }
    const box = sheet.getBoundingClientRect();
    // A rectangular outline around one row can obscure the other rows of x or c.
    // Draw only the selected path, anchored to the same font canvas as the ink.
    outline.classList.toggle('stack-trace', !!target.stacked);
    if (target.stacked && target.canvas) {
      const r = target.canvas.getBoundingClientRect();
      const ns = 'http://www.w3.org/2000/svg';
      const svg = dom.createElementNS(ns,'svg');
      svg.setAttribute('width',String(r.width));
      svg.setAttribute('height',String(r.height));
      svg.style.display = 'block';
      const path = dom.createElementNS(ns,'polyline');
      const points = Array.from({length:65},(_,i) => trace.at(i/64));
      path.setAttribute('points',points.map(p=>(p.x-r.left)+','+(p.y-r.top)).join(' '));
      path.setAttribute('fill','none');
      path.setAttribute('stroke','currentColor');
      path.setAttribute('stroke-width',String(r.width/target.canvas.width*12));
      path.setAttribute('stroke-linecap','round');
      path.setAttribute('stroke-linejoin','round');
      svg.append(path);
      outline.replaceChildren(svg);
      Object.assign(outline.style,{ left:(r.left-box.left)+'px',top:(r.top-box.top)+'px',
        width:r.width+'px',height:r.height+'px' });
      return;
    }
    if (outline.firstChild) outline.replaceChildren();
    const text = target.highlight?.getBoundingClientRect();
    const points = Array.from({length:17},(_,i) => trace.at(i/16));
    const xs = points.map(p=>p.x), ys = points.map(p=>p.y);
    const left = text?.left ?? Math.min(...xs), top = text?.top ?? Math.min(...ys);
    const right = text?.right ?? Math.max(...xs), bottom = text?.bottom ?? Math.max(...ys);
    Object.assign(outline.style, {
      left: (left-box.left-4)+'px', top:(top-box.top-5)+'px',
      width:(right-left+8)+'px', height:(bottom-top+10)+'px'
    });
  }
  function reflow() { if (selectedId) selectTarget(selectedId); previous = ''; clock.refresh(); }
  const unsubscribe = transport.subscribe(reflow);
  function suspend() {
    if (follow) options.onFollow?.(false);
    follow = false;
  }
  function keyboard(event: KeyboardEvent) {
    if (['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key)) suspend();
  }
  viewport.addEventListener('keydown',keyboard);
  const resize = new ResizeObserver(reflow);
  resize.observe(viewport);
  resize.observe(sheet);
  dom.fonts.addEventListener('loadingdone',reflow);
  media.addEventListener('seeking',reflow);
  for (const e of ['wheel','touchmove']) viewport.addEventListener(e,suspend,{passive:true});
  return {
    setAppearance, reflow, selectTarget,
    selectionTarget: (id: string) => targets.get(id),
    selectRange(start?:number, end?:number) {
      const times = new Map(doc.boundaries.map(b=>[b.id,b.timeMs]));
      const selected = new Set<HTMLElement>();
      for (const m of doc.mappings) {
        const target = targets.get(m.id);
        const el = target?.highlight ?? target?.canvas;
        if (!el || selected.has(el)) continue;
        const ms = times.get(m.start)!;
        if (start !== undefined && ms >= start && (end === undefined ? ms === start : ms < end)) {
          el.style.backgroundColor = 'color-mix(in srgb,var(--learning-accent) 15%,transparent)';
          selected.add(el);
        } else el.style.removeProperty('background-color');
      }
    },
    get following() { return follow; },
    suspendFollow: suspend,
    resumeFollow() { follow = true; options.onFollow?.(true); reflow(); },
    dispose() {
      viewport.removeEventListener('keydown',keyboard);
      unsubscribe();
      clock.dispose();
      resize.disconnect();
      dom.fonts.removeEventListener('loadingdone',reflow);
      media.removeEventListener('seeking',reflow);
      for (const e of ['wheel','touchmove']) viewport.removeEventListener(e,suspend);
      sheet.remove();
    }
  };
}
