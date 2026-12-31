import { melodyLinks } from '../../vendor/learning/renderer';
import { motion } from '../../vendor/learning/motion';
import { preferredView } from '../../vendor/learning/discovery';
import { createHash, webcrypto } from 'node:crypto';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import type { Playback } from '../../vendor/learning/model';
import { timeline, views } from '../../vendor/learning/practice';
import { planSwitch } from '../../vendor/learning/switch';
import { ContentLanguage } from '../Providers/HymnsDataProvider/Models/IVariationInfo';
import { UserSettingsContext } from '../Contexts/UserSettingsContext';
import type { IHymnInfo } from '../Providers/HymnsDataProvider/Models/IHymnInfo';
import FormatBar from '../Components/FormatBar';
import { discover, readIndex } from './discovery';
import { labels } from './labels';
import { loadEntries, playbackPath } from './load';
import { notation } from './notation';
import Learn from './Learn';
import { useEligible } from './useEligible';

jest.mock('./Score', () => () => <div role="region" aria-label="Notation" />);
jest.mock('./Dock', () => () => <div role="region" aria-label="Practice" />);

const hash = (text: string) => createHash('sha256').update(text).digest('hex');
const clip = { id: 'r', slug: 'voice', formats: ['text'] };
const offer = { sessionId: 's', slug: 'lesson', title: { en: 'Today' }, language: 'coptic', recordings: [clip] };
const root = '/v6/releases/test/learning/';
const audio = 'v6/audio/clip.m4a';
const metadata = { durationMs: 1000, sha256: hash('audio') };
const index = readIndex({ schemaVersion: 1, sessions: ['s'], audio: { [audio]: metadata } });
const binding = {
  hymnId: 'h',
  order: 1,
  formats: { '1': [{ id: 'placement', contentId: '00000000-0000-4000-8000-000000000001', name: 'Text' }] },
  learning: [offer],
};
const doc: Playback = {
  schemaVersion: '1.0',
  kind: 'playback',
  sessionId: 's',
  recordingId: 'r',
  revisionId: 'v',
  language: 'coptic',
  sessionName: { en: 'Old' },
  chanterName: { en: 'Old' },
  recordingOrder: 1,
  audio: { assetId: 'clip', mimeType: 'audio/mp4', ...metadata },
  sources: { text: { contentId: '00000000-0000-4000-8000-000000000001', sha256: hash('["abc"]') } },
  boundaries: [
    { id: 'a', timeMs: 0 },
    { id: 'b', timeMs: 1000 },
  ],
  passages: [{ id: 'p', start: 'a', end: 'b' }],
  mappings: [
    {
      id: 'm',
      start: 'a',
      end: 'b',
      format: 'text',
      target: { kind: 'text', paragraph: 1, startOffset: 0, endOffset: 3 },
    },
  ],
  jumpSpots: [],
};
const row = {
  ...clip,
  formats: ['text'] as 'text'[],
  chanterId: 'c',
  revisionId: 'v',
  audio,
  bridges: [],
  playback: 'v6/learning/playback/r/v-' + hash(JSON.stringify(doc)) + '.json',
};
function hymn(value = 'abc') {
  return {
    id: 'h',
    order: 1,
    displayName: 'Title',
    name: 'Title',
    learning: discover(binding, index, root),
    formats: [
      {
        id: '1',
        variations: [
          {
            id: 'placement',
            content: {
              paragraphs: [
                {
                  columns: [
                    { language: 'Coptic', content: value },
                    { language: 'Arabic', content: 'ترجمة' },
                  ],
                },
              ],
            },
          },
        ],
      },
    ],
  } as IHymnInfo;
}
const originalFetch = global.fetch;
const originalCrypto = global.crypto;
beforeEach(() => {
  Object.defineProperty(global, 'crypto', { value: webcrypto, configurable: true });
  const files: Record<string, unknown> = {
    [root + 'sessions/s.json']: { schemaVersion: 1, id: 's', language: 'coptic', recordings: [row] },
    [root + 'chanters.json']: { schemaVersion: 1, chanters: [{ id: 'c', name: { en: 'Current' } }] },
    ['/' + row.playback]: doc,
  };
  global.fetch = jest.fn(
    async (path) =>
      ({
        ok: !!files[new URL(String(path), 'https://example.test').pathname],
        json: async () => files[new URL(String(path), 'https://example.test').pathname],
        text: async () => JSON.stringify(files[new URL(String(path), 'https://example.test').pathname]),
      }) as Response,
  );
});
afterEach(() => {
  global.fetch = originalFetch;
  Object.defineProperty(global, 'crypto', { value: originalCrypto, configurable: true });
});
test('older, missing or malformed discovery cannot add a format', () => {
  expect(discover({ ...binding, learning: undefined }, index, root)).toBeUndefined();
  expect(discover(binding, { ...index, sessions: [] }, root)).toBeUndefined();
  expect(discover({ ...binding, formats: {} }, index, root)).toBeUndefined();
  expect(
    discover({ ...binding, learning: [null, {}, { ...offer, recordings: [] }] }, index, root),
  ).toBeUndefined();
  expect(() => readIndex({ schemaVersion: 2 })).toThrow();
});
test('resolves a placement against the current title, chanter and exact sung text without fetching audio', async () => {
  const entries = await loadEntries([hymn()], ['coptic'], '', new AbortController().signal);
  expect(entries).toHaveLength(1);
  const take = entries[0].takes[0];
  expect(views(take)).toEqual(['text']);
  expect(take.doc.chanterName.en).toBe('Current');
  expect(take.doc.sessionName.en).toBe('Today');
  expect(take.paragraphs.text?.[0].translations?.arabic).toBe('ترجمة');
  expect(global.fetch).toHaveBeenCalledTimes(3);
});
test('filters disabled languages before requesting timing', async () => {
  expect(await loadEntries([hymn()], ['arabic'], '', new AbortController().signal)).toEqual([]);
  expect(global.fetch).not.toHaveBeenCalled();
});
test('discards stale source hashes and rejects foreign playback paths', async () => {
  expect(await loadEntries([hymn('changed')], ['coptic'], '', new AbortController().signal)).toEqual([]);
  expect(() => playbackPath({ ...row, playback: 'https://example.org/other' })).toThrow();
  expect(() => playbackPath({ ...row, revisionId: 'another' })).toThrow();
});
test('selection filters the Learn menu independently from navigation language', () => {
  function Menu() {
    const eligible = useEligible();
    return (
      <FormatBar
        title="Hymn"
        formatsMap={{ '1': '/formats/1', learn: eligible(hymn()) ? '/learn' : undefined }}
      />
    );
  }
  function page(l: ContentLanguage) {
    return (
      <MemoryRouter>
        <UserSettingsContext.Consumer>
          {(ctx) => (
            <UserSettingsContext.Provider
              value={{ ...ctx, userSettings: { ...ctx.userSettings, contentLanguages: [l] } }}
            >
              <Menu />
            </UserSettingsContext.Provider>
          )}
        </UserSettingsContext.Consumer>
      </MemoryRouter>
    );
  }
  const { rerender } = render(page(ContentLanguage.Arabic));
  expect(screen.queryByText('Learn')).toBeNull();
  rerender(page(ContentLanguage.Coptic));
  expect(screen.getByRole('link', { name: 'Learn' })).toHaveAttribute('href', '/learn');
  expect(screen.getByText('Text')).toBeInTheDocument();
});
test.each(['horizontal', 'vertical'] as const)('keeps Psalm 151 melody marks in %s without shifting targets', (view) => {
  const note = view === 'horizontal' ? 'x' : 'oo';
  const span = (ink: string) => '<span class="HazzatFont">' + ink + '</span>';
  const rows = notation(
    span('[' + note + ' (' + note + ')2]!<br><br>') + span('[...]!<br><br>') + span(note),
    view,
    false,
  );
  expect(rows[0].score).toMatchObject([
    { group: 0, glyphs: [], marks: '[' },
    { group: 1, marks: '(' },
    ' ',
    { group: 2, marks: ')2]!' },
  ]);
  expect(rows[1].blankLinesBefore).toBe(1);
  expect(rows[2].blankLinesBefore).toBe(1);
  expect(rows[1].score).toEqual([{ group: 0, glyphs: [], marks: '[...]!' }]);
  expect(rows[2].score).toMatchObject([{ group: 3 }]);
});

test('Meghalo xSxS follows the same two straight strokes and final wave as ppP', () => {
  const horizontal = notation('<span class="HazzatFont">xSxS z</span>', 'horizontal', false);
  expect(horizontal[0].score).toMatchObject([
    { group: 1, glyphs: [{ code: 'xSxS', vibrated: [false, false, true] }] },
    ' ',
    { group: 2, glyphs: [{ code: 'z', vibrated: [false] }] },
  ]);
  const vertical = notation('<span class="HazzatFont">ppP</span>', 'vertical', false);
  expect(vertical[0].score).toMatchObject([
    { glyphs: [{ vibrated: [false] }, { vibrated: [false] }, { vibrated: [true] }] },
  ]);
});

test('retains stroke groups, words and long waves in their original order', () => {
  const groups = notation(
    '<span class="CopticFont">a</span><span class="HazzatFont">cd A A</span>',
    'horizontal',
    false,
  )[0].score;
  expect(groups).toMatchObject([
    { before: 'a', group: 1, glyphs: [{ code: 'cd', vibrated: [false, false, false] }] },
    ' ',
    { group: 2, glyphs: [{ vibrated: [true] }] },
  ]);
  const vertical = notation('<span class="HazzatFont">piii</span>', 'vertical', false);
  expect(vertical[0].score).toMatchObject([
    { glyphs: [{ code: 'p' }, { code: 'i' }, { code: 'i' }, { code: 'i' }] },
  ]);
});
test('matches a syllable proportionally and rejects unrelated sources', () => {
  const other = { ...doc, boundaries: [doc.boundaries[0], { id: 'b', timeMs: 800 }] };
  expect(planSwitch(doc, other, 'text', 500)).toMatchObject({ kind: 'match', timeMs: 400 });
  expect(planSwitch(doc, { ...other, sessionId: 'other' }, 'text', 500).kind).toBe('unavailable');
});
test('Arabic numbers, fallback titles and one source for jump and repeat', () => {
  expect(labels(true).time(368000)).toBe('٦:٠٨');
  expect(labels(true).name({ en: 'Fallback' })).toBe('Fallback');
  expect(timeline(doc).fromSpots).toEqual([]);
  const track = timeline(
    {
      ...doc,
      jumpSpots: [
        { id: 'j', type: 'automatic', passageId: 'p', boundaryId: 'a', name: { en: 'Start', ar: 'البداية' } },
      ],
    },
    [],
    'arabic',
  );
  expect(track.fromSpots).toEqual([{ name: track.spots[0].label, start: 0, end: 1000 }]);
  expect(track.spots[0].label).toBe('البداية');
});

test('uses the saved view only when present and keeps the site tab order independent', () => {
  expect(preferredView(['text', 'vertical', 'horizontal'])).toBe('horizontal');
  expect(preferredView(['text', 'vertical'], 'horizontal')).toBe('vertical');
  expect(preferredView(['text', 'horizontal'], 'text')).toBe('text');
  expect(preferredView(['text'], 'vertical')).toBe('text');
});
test('glides over intervening lyrics, fades across a wrap and hides after coverage', () => {
  const score: Playback = {
    ...doc,
    boundaries: [doc.boundaries[0], { id: 'c', timeMs: 500 }, doc.boundaries[1]],
    mappings: [
      {
        format: 'horizontal',
        id: 'one',
        start: 'a',
        end: 'c',
        target: { kind: 'stroke', group: 1, stroke: 1 },
      },
      {
        format: 'horizontal',
        id: 'two',
        start: 'c',
        end: 'b',
        target: { kind: 'stroke', group: 2, stroke: 1 },
      },
    ],
  };
  const sample = motion(score, 'horizontal');
  const layout = (wrap: boolean) => (m: { id: string }) => {
    const second = m.id === 'two';
    const y = wrap && second ? 50 : 10;
    return { baseline: y, at: (f: number) => ({ x: (second ? 120 : 0) + 20 * f, y }) };
  };
  const point = sample(460, layout(false))!;
  expect(point.x).toBeGreaterThan(20);
  expect(point.x).toBeLessThan(120);
  expect(sample(460, layout(true))!.opacity).toBeLessThan(1);
  expect(sample(500, layout(true))!.opacity).toBe(0);
  expect(sample(1000, layout(false))).toBeUndefined();
});
test('offers the common passage instead of jumping without confirmation', () => {
  const other: Playback = {
    ...doc,
    boundaries: [{ id: 'earlier', timeMs: 0 }, { id: 'a', timeMs: 250 }, doc.boundaries[1]],
    passages: [{ id: 'intro', start: 'earlier', end: 'a' }, ...doc.passages],
  };
  expect(planSwitch(other, doc, 'text', 100)).toMatchObject({ kind: 'offer', direction: 'next', timeMs: 0 });
});

function Address() {
  const { pathname, search } = useLocation();
  return <output>{pathname + search}</output>;
}

test('a service opens one hymn at a time and can return to the collapsed list', async () => {
  const pause = jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const load = jest.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  const original = HTMLElement.prototype.scrollIntoView;
  HTMLElement.prototype.scrollIntoView = jest.fn();
  try {
    const first = { ...hymn(), displayName: 'First hymn' };
    const second = { ...hymn(), id: 'other', displayName: 'Second hymn' };
    const { unmount } = render(
      <MemoryRouter initialEntries={['/learn']}>
        <Routes>
          <Route path="/learn/:notation?/:sessionSlug?/:recordingSlug?" element={<Learn hymns={[first, second]} />} />
        </Routes>
        <Address />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('button', { name: 'First hymn', expanded: true })).toBeVisible();
    expect(screen.getAllByRole('region', { name: 'Notation' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /Second hymn/, expanded: false }));
    expect(await screen.findByRole('button', { name: 'Second hymn', expanded: true })).toBeVisible();
    expect(await screen.findByText('/learn/text/lesson/voice?hymn=other')).toBeVisible();
    expect(screen.getByRole('button', { name: /First hymn/, expanded: false })).toBeVisible();
    expect(screen.getAllByRole('region', { name: 'Notation' })).toHaveLength(1);
    expect(screen.getAllByRole('region', { name: 'Practice' })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Second hymn' }));
    expect(screen.queryByRole('region', { name: 'Notation' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Practice' })).toBeNull();
    unmount();
  } finally {
    pause.mockRestore();
    load.mockRestore();
    HTMLElement.prototype.scrollIntoView = original;
  }
});

it('keeps the pitch change before nijom on the first of three vertical notes', () => {
  const [line] = notation('<span class="HazzatFont">p+oo</span>', 'vertical', false);
  expect(line.score).toMatchObject([
    { glyphs: [{ code: 'p', mark: '+' }, { code: 'o' }, { code: 'o' }] },
  ]);
});

test('a direct recording link selects by slug and never substitutes an unavailable recording', async () => {
  const pause = jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const load = jest.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  const hymns = [hymn()];
  const path = '/hymns/h/learn';
  const open = (voice: string) => render(
    <MemoryRouter initialEntries={[path + '/text/lesson/' + voice]}>
      <Routes>
        <Route path="/hymns/:hymnId/learn/:notation?/:sessionSlug?/:recordingSlug?" element={<Learn hymns={hymns} />} />
      </Routes>
      <Address />
    </MemoryRouter>,
  );
  try {
    const { unmount } = open('voice');
    expect(await screen.findByRole('region', { name: 'Notation' })).toBeVisible();
    expect(screen.getByText(path + '/text/lesson/voice')).toBeVisible();
    unmount();
    open('gone');
    expect(await screen.findByText('Show available recordings')).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Notation' })).toBeNull();
  } finally {
    pause.mockRestore();
    load.mockRestore();
  }
});

test.each(['horizontal', 'vertical'] as const)('seeks to each printed %s return in playback order', format => {
  const groups = [1, 2, 2, 3, 1, 2, 2, 4, 1, 2, 2];
  const score = {
    ...doc,
    boundaries: groups.map((_, i) => ({ id: String(i), timeMs: i * 100 })),
    mappings: groups.map((group, i) => ({
      format, id: String(i), start: String(i), end: String(i + 1),
      target: { kind: 'stroke' as const, group, stroke: 1 },
    })),
  };
  const marks = [
    { after: 0, symbol: '[' }, { after: 2, symbol: ']!' },
    { after: 3, symbol: '[...]!' }, { after: 4, symbol: '[...]!' },
  ];
  const links = melodyLinks(score, format, marks);
  expect([3, 2, 0, 1].map(i => links.get(i)?.id)).toEqual(['8', '4', '0', '0']);
});

test.each(['zzA', '+zzA', '-zzA'])('Ke Ipertou %s traces a straight stroke followed by a wave', code => {
  const h = notation('<span class="HazzatFont">' + code + ' z</span>', 'horizontal', false);
  expect(h[0].score).toMatchObject([
    { group: 1, glyphs: [{ code: 'zzA', vibrated: [false, true] }] },
    ' ',
    { group: 2, glyphs: [{ code: 'z', vibrated: [false] }] },
  ]);
  const v = notation('<span class="HazzatFont">pO</span>', 'vertical', false);
  expect(v[0].score).toMatchObject([{ glyphs: [{ vibrated: [false] }, { vibrated: [true] }] }]);
});

test('catalog stacks preserve straight, wave and raised lanes in sung order', () => {
  const cases = [
    ['dd', 'p'], ['ss', 'p'], ['xSxS S', 'ppPk'], ['zA', 'oO'], ['+zzzA', 'pkO'],
    ['zAzA', 'pP'], ['zzAS', 'pOO'], ['Ad', 'Oo'], ['ASf', 'OOo'], ['xS', 'ooO'],
    ['xS S', 'ooP'], ['xwS S', 'ooP'], ['zA A', 'oP'], ['zA A A', 'oPk'],
    ['zz+ddz', 'pp+o'], ['zzddzz', 'ppp'], ['x+gg', 'oop+'],
  ];
  for (const [raw, vertical] of cases) {
    const line = notation('<span class="HazzatFont">' + raw + ' z</span>', 'horizontal', false);
    const vibrated = Array.from(vertical.replace(/[k+]/g, ''), x => /[OP]/.test(x));
    expect(line[0].score).toMatchObject([
      { group: 1, glyphs: [{ code: raw.replace(/^\+/, ''), vibrated }] },
      ' ',
      { group: 2 },
    ]);
  }
});

test('a pitch cue keeps its ink and the next note keeps its physical address', () => {
  const ink = (value: string) => '<span class="HazzatFont">' + value + '</span>';
  expect(notation('a' + ink('+') + 'b' + ink('z'), 'horizontal', false)[0].score).toMatchObject([
    { group: 0, pitch: '+', before: 'a' }, { group: 1, before: 'b' },
  ]);
  expect(notation('a' + ink('o+') + 'b' + ink('o'), 'vertical', false)[0].score).toMatchObject([
    { group: 1 }, { group: 2, before: 'b' },
  ]);
});

test.each(['horizontal', 'vertical'] as const)('keeps line-leading parentheses untimed in %s', view => {
    const ink = view === 'horizontal' ? 'x' : 'oo';
    const rows = notation('<span class="HazzatFont">' + ink + '<br>(' + ink + '.)2</span>', view, false);
    expect(rows[1].score).toMatchObject([{ group: 0, marks: '(' }, { group: 2, marks: '.)2' }]);
});
test('the descending instruction after a fourfold repeat adds no vertical stroke', () => {
    const rows = notation('<span class="HazzatFont">(oo.)4-<br>o</span>', 'vertical', false);
    expect(rows[0].score).toMatchObject([{ group: 0, marks: '(' }, { group: 1, marks: '.)4-' }]);
    expect(rows[1].score).toMatchObject([{group: 2}]);
});

test('opening a lesson records the default notation and catalog identity without query or lyrics', async () => {
  const original = window.gtag;
  const tag = jest.fn();
  window.gtag = tag;
  const pause = jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const load = jest.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  try {
    const { unmount } = render(
      <MemoryRouter initialEntries={[{ pathname: '/annual/service/h/learn', state: { learnQuery: 'private' } }]}>
        <Routes>
          <Route path="/:seasonId/:serviceId/:hymnId/learn/:notation?/:sessionSlug?/:recordingSlug?"
            element={<Learn hymns={[hymn()]} />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByRole('region', { name: 'Notation' })).toBeVisible();
    unmount();
    expect(tag).toHaveBeenCalledTimes(2);
    expect(tag).toHaveBeenCalledWith('event', 'learn_exposure', expect.objectContaining({ learn_views: 1, sync_revision_id: 'v' }));
    expect(tag).toHaveBeenCalledWith('event', 'learn_open', expect.objectContaining({
      learn_entry: 'catalog', season_id: 'annual', service_id: 'service', hymn_id: 'h',
      learn_lesson: 'lesson', learn_recording: 'voice', chanter_id: 'c', sung_language: 'coptic',
      learn_notation: 'text', nav_language: 'en',
    }));
    expect(JSON.stringify(tag.mock.calls)).not.toMatch(/private|abc|\.m4a/);
  } finally {
    window.gtag = original;
    pause.mockRestore();
    load.mockRestore();
  }
});

test('a failed sync request retains verified IDs and only recovers after the retry plays', async () => {
  const original = window.gtag;
  const tag = jest.fn();
  window.gtag = tag;
  const pause = jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  const load = jest.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  const fetch = global.fetch;
  let fail = true;
  global.fetch = async (url, options) => {
    if (fail && String(url).endsWith(row.playback)) return { ok: false } as Response;
    return fetch(url, options);
  };
  try {
    const hymns = [hymn()];
    const { unmount } = render(
      <MemoryRouter initialEntries={['/hymns/h/learn/text/lesson/voice']}>
        <Routes>
          <Route path="/hymns/:hymnId/learn/:notation?/:sessionSlug?/:recordingSlug?"
            element={<Learn hymns={hymns} />} />
        </Routes>
      </MemoryRouter>,
    );
    const retry = await screen.findByRole('button');
    expect(tag).toHaveBeenCalledWith('event', 'learn_error', expect.objectContaining({
      reason: 'unavailable', learn_failure: 'sync_unavailable', hymn_id: 'h',
      recording_id: 'r', sync_revision_id: 'v', learn_notation: 'text', learn_affected_views: 1,
    }));
    fail = false;
    fireEvent.click(retry);
    await screen.findByRole('region', { name: 'Notation' });
    const audio = pause.mock.contexts[0] as HTMLMediaElement;
    expect(tag.mock.calls.filter(c => c[1] === 'learn_recovered')).toHaveLength(0);
    Object.defineProperty(audio, 'paused', { value: false });
    fireEvent.playing(audio);
    audio.currentTime = 0.2;
    fireEvent.timeUpdate(audio);
    expect(tag).toHaveBeenCalledWith('event', 'learn_recovered', expect.objectContaining({
      reason: 'unavailable', recording_id: 'r', learn_recoveries: 1,
    }));
    unmount();
  } finally {
    window.gtag = original;
    pause.mockRestore();
    load.mockRestore();
  }
});
