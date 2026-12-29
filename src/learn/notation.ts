// Adapted from Learning Studio packageTargets.ts and timing.ts at the engine pin.
// Playback omits editor events. Wave flags come from the published glyphs.
import type { Group, Paragraph } from '../../vendor/learning/renderer';

// Reviewed mixed columns in sung order, using the corresponding vertical
// drawing units. A trailing k extends a stroke. Only capitals are waves.
const readings: Record<string, string> = {
  'xS S': 'ooP',
  xS: 'ooO',
  xSxS: 'ppP',
  'xSxS S': 'ppPk',
  'xwS S': 'ooP',
  zA: 'oO',
  zzA: 'pO',
  zzzA: 'pkO',
  zAzA: 'pP',
  zzAS: 'pOO',
  Ad: 'Oo',
  ASf: 'OOo',
  'S S': 'P',
  'zA A': 'oP',
  'zA A A': 'oPk',
  dd: 'p',
  ss: 'p',
  zzddzz: 'ppp',
  'zz+ddz': 'pp+o',
  'x+gg': 'oop+',
  'ى ى': 'P',
};

export function horizontalWave(code: string, index: number) {
  if (Object.hasOwn(readings, code)) return /[IOP]/.test(readings[code].replace(/[k+-]/g, '')[index]);
  return /[ASDFGىرؤءئ]/.test(code);
}
function width(raw: string, arabic: boolean) {
  const key = raw.replace(/^[+-]/, '');
  if (Object.hasOwn(readings, key)) return readings[key].replace(/[k+-]/g, '').length;
  if (!arabic && /^A(?:S(?:D(?:FG?)?)?)?$/.test(key.split(' ')[0])) return key.split(' ')[0].length;
  const [normal, short, extensions, waves] = arabic
    ? ['منتاخهع', '/،ـأ×÷‘', 'ميسشقث', 'ىرؤءئ']
    : ['zxcvbnm', 'qwertyu', 'zsdfgh', 'ASDFG'];
  let count = 0;
  for (const char of key) {
    const size = Math.max(normal.indexOf(char), short.indexOf(char)) + 1;
    if (size) count = Math.max(count, size);
    else if (waves.includes(char)) count = Math.max(count, waves.indexOf(char) + 1);
    else if (!extensions.includes(char) || extensions.indexOf(char) >= count)
      throw Error('Unrecognized Hazzat group ' + raw);
  }
  return count;
}
function scoreGroups(
  root: HTMLTemplateElement,
  vertical: boolean,
  arabic: boolean,
  visit: (span: Element, glyph: string, strokes: number) => void,
) {
  const selector = '.HazzatFont,.HazzatAFont';
  for (const span of root.content.querySelectorAll(selector)) {
    if (span.parentElement?.closest(selector)) continue;
    for (const br of span.querySelectorAll('br')) br.replaceWith('\n');
    let value = (span.textContent ?? '').replace(/\u00a0/g, ' ');
    if (!vertical) value = value.replace(/([+-]) +(?=[ASDFG])/g, '$1');
    const tokens = value.split(arabic ? /([\s.()[\]0-9!@#$%^&ةز])/ : /([\s.()[\]0-9!@#$%^&a])/);
    for (let i = 0; i < tokens.length; i += 2) {
      let raw = tokens[i];
      if (!raw) continue;
      // The Pauline descending instruction follows the count, outside the repeated notes.
      if (vertical && raw === '-' && tokens[i - 1] === '4' && tokens[i - 2] === '' && tokens[i - 3] === ')') continue;
      if (vertical) {
        const notes = raw.match(arabic ? /[دجح><؛]و?[+-]?/g : /[iopIOP]k?[+-]?/g);
        if (!notes || notes.join('') !== raw) throw Error('Unrecognized Vertical Hazzat group ' + raw);
        visit(span, raw, notes.length);
        continue;
      }
      const key = raw.replace(/^[+-]/, '');
      if (!arabic && ['A', 'AS', 'ASD', 'ASDF', 'ASDFG'].includes(key)) {
        while (tokens[i + 1] === ' ' && tokens[i + 2] === key) {
          raw += ' ' + key;
          i += 2;
        }
      } else
        for (const size of [4, 2]) {
          const candidate = tokens.slice(i, i + size + 1).join('');
          if (i + size < tokens.length && Object.hasOwn(readings, candidate.replace(/^[+-]/, ''))) {
            raw = candidate;
            i += size;
            break;
          }
        }
      for (const part of Object.hasOwn(readings, raw.replace(/^[+-]/, '')) ? [raw] : raw.split(/(?<=[^+-])(?=[+-])/)) {
        const n = width(part, arabic);
        if (n) {
          visit(span, part, n);
        }
      }
    }
  }
}
export function plain(raw: string) {
  const t = document.createElement('template');
  t.innerHTML = raw;
  return t.content.textContent ?? '';
}

export function notation(value: string, format: 'horizontal' | 'vertical', arabic: boolean): Paragraph[] {
  const vertical = format === 'vertical';
  const template = document.createElement('template');
  template.innerHTML = value;
  const groups = new Map<Element, Group[]>();
  let number = 0;
  scoreGroups(template, vertical, arabic, (span, raw, count) => {
    const group = ++number;
    const pitch = vertical ? '' : (raw.match(/^[+-]/)?.[0] ?? '');
    const codes = vertical
      ? raw.match(arabic ? /[دجح><؛]و?[+-]?/g : /[iopIOP]k?[+-]?/g)!
      : [raw.slice(pitch.length)];
    const glyphs = codes.map((item) => {
      const code = vertical ? item.replace(/[+-]$/, '') : item;
      const vibrated = Array.from({ length: vertical ? 1 : count }, (_, index) =>
        vertical ? /[IOP><؛]/.test(code) : horizontalWave(code, index),
      );
      return { code, mark: item.slice(code.length), vibrated };
    });
    const list = groups.get(span) ?? [];
    list.push({ group, pitch, glyphs });
    groups.set(span, list);
  });
  const paragraphs: Paragraph[] = [];
  let blanks = 0;
  let score: (Group | string)[] = [],
    lyrics = '',
    instruction = '',
    last: Group | undefined;
  function flush() {
    if (lyrics.trim()) score.push(lyrics);
    if (score.length || instruction) {
      paragraphs.push({ paragraph: paragraphs.length + 1, score, instruction, ...(blanks ? {blankLinesBefore: blanks} : {}) });
      blanks = 0;
    } else if (paragraphs.length) blanks++;
    score = [];
    lyrics = '';
    instruction = '';
    last = undefined;
  }
  function marks(raw: string) {
    const pieces = raw.split('\n');
    pieces.forEach((piece, i) => {
      if (i) flush();
      if (!piece) return;
      const symbols = piece.replace(/\s/g, '');
      // Brackets can start a line or stand alone. Use the score font without
      // assigning a timed stroke or changing any one-based source address.
      if (!vertical && /^[+-]$/.test(symbols)) {
          score.push({ group: 0, before: lyrics, pitch: symbols, glyphs: [] });
          lyrics = '';
          last = undefined;
      } else if (!last && (symbols.startsWith('[') || symbols.startsWith('('))) score.push({ group: 0, glyphs: [], marks: symbols });
      if (symbols && last) {
        if (lyrics) {
          last.beforeMark = (last.beforeMark ?? '') + lyrics;
          lyrics = '';
        }
        last.marks = (last.marks ?? '') + symbols;
      }
      if (/\s/.test(piece)) score.push(' ');
    });
  }
  function walk(node: Node) {
    if (node.nodeType === 3) {
      lyrics += (node.textContent ?? '').replace(/[\r\n]+/g, ' ');
      return;
    }
    if (node instanceof Element) {
      if (node.tagName === 'BR') {
        flush();
        return;
      }
      if (node.matches('.HazzatFont,.HazzatAFont')) {
        let rest = (node.textContent ?? '').replace(/\u00a0/g, ' ');
        if (!vertical) rest = rest.replace(/([+-]) +(?=[ASDFG])/g, '$1');
        for (const g of groups.get(node) ?? []) {
          const raw = g.pitch + g.glyphs.map((x) => x.code + (x.mark ?? '')).join('');
          const pos = rest.indexOf(raw);
          if (pos < 0) throw Error('Cannot locate group ' + g.group);
          marks(rest.slice(0, pos));
          rest = rest.slice(pos + raw.length);
          g.before = lyrics;
          lyrics = '';
          score.push(g);
          last = g;
        }
        marks(rest);
        return;
      }
      const text = node.textContent?.trim() ?? '';
      if (
        node.matches('.Comment,.comment,.Instruction,[data-comment]') ||
        (node.matches('.EnglishFont') && /(:|\.\.\.|…)$/.test(text))
      ) {
        flush();
        instruction = text;
        return;
      }
    }
    node.childNodes.forEach(walk);
  }
  walk(template.content);
  flush();
  return paragraphs;
}
