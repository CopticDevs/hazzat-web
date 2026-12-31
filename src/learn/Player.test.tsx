import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { Take } from '../../vendor/learning/practice';
import type { Entry } from './load';
import { labels } from './labels';
import Player from './Player';

const mockMedia = {
  report: jest.fn(),
  audio: { paused: false },
  transport: { positionMs: 0 },
  ms: 0,
  activate: jest.fn(),
  setLoop: jest.fn(),
};
jest.mock('./media', () => ({ useMedia: () => mockMedia }));
jest.mock('./Score', () => () => null);
jest.mock('./Dock', () => ({ children }: { children: ReactNode }) => <div>{children}</div>);
jest.mock('../analytics', () => ({ trackAnalyticsEvent: jest.fn() }));

function take(id: string, order: number[]): Take {
  return {
    url: id,
    paragraphs: { text: [{ paragraph: 1, text: 'A' }] },
    doc: {
      schemaVersion: '1.0',
      kind: 'playback',
      sessionId: 'session',
      language: 'coptic',
      recordingId: id,
      revisionId: id,
      sessionName: { en: 'Seasonal' },
      chanterName: { en: id },
      recordingOrder: 1,
      audio: { assetId: id, mimeType: 'audio/mp4', durationMs: order.length * 1000, sha256: 'a'.repeat(64) },
      sources: { text: { contentId: 'text', sha256: 'b'.repeat(64) } },
      boundaries: [...order, 0].map((_, i) => ({ id: 'b' + i, timeMs: i * 1000 })),
      passages: order.map((n, i) => ({ id: id + i, name: { en: 'Verse ' + n }, start: 'b' + i, end: 'b' + (i + 1) })),
      mappings: order.map((paragraph, i) => ({
        id: 'm' + i,
        format: 'text',
        start: 'b' + i,
        end: 'b' + (i + 1),
        target: { kind: 'text', paragraph, startOffset: 0, endOffset: 1 },
      })),
      jumpSpots: [],
    },
  };
}

// jsdom has no native modal dialog implementation.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
});

const words = labels(false);
const other = take('short', [8, 10]);
function offerSwitch() {
  mockMedia.activate.mockClear();
  mockMedia.transport.positionMs = 500;
  const entry = {
    hymn: { displayName: 'O Lord' },
    offer: { sessionId: 'annual', language: 'coptic', title: { en: 'Annual' } },
    takes: [take('all', [6, 8, 4, 10]), other],
  } as Entry;
  render(
    <Player
      choices={[entry]}
      entry={entry}
      recordingId="all"
      requested="text"
      collapsed={false}
      onToggle={jest.fn()}
      multiple={false}
      languages={['coptic']}
      words={words}
      rtl={false}
      navigate={jest.fn()}
    />,
  );
  const audio = screen.getByRole('button', { name: /Audio/ });
  const format = screen.getByRole('button', { name: /Format/ });
  expect(within(audio).getByTestId('selector-chevron')).toBeVisible();
  expect(within(format).queryByTestId('selector-chevron')).toBeNull();
  fireEvent.click(audio);
  expect(screen.getByRole('dialog', { name: words.chooseAudio })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: /short/ }));
  expect(screen.getByRole('status')).toHaveTextContent('Verse 8');
}
const accept = () => fireEvent.click(screen.getByText(words.next));

test('confirmation uses the live syllable if playback has reached a shared passage', () => {
  offerSwitch();
  mockMedia.transport.positionMs = 1750;
  accept();
  expect(mockMedia.activate).toHaveBeenCalledWith(other, 750, true);
});

test('a different shared passage needs fresh consent and keeps the pause state', () => {
  offerSwitch();
  mockMedia.transport.positionMs = 2400;
  accept();
  expect(mockMedia.activate).not.toHaveBeenCalled();
  expect(screen.getByRole('status')).toHaveTextContent('Verse 10');
  mockMedia.audio.paused = true;
  accept();
  expect(mockMedia.activate).toHaveBeenCalledWith(other, 1000, false);
});

test.each([false, true])('format changes keep the current recording and position (RTL %s)', rtl => {
  const w = labels(rtl);
  const current = take('voice', [1]);
  current.paragraphs.horizontal = [{ paragraph: 1, score: [] }];
  current.doc.mappings = [...current.doc.mappings, {
    id: 'h', format: 'horizontal', start: 'b0', end: 'b1',
    target: { kind: 'stroke', group: 1, stroke: 1 },
  }];
  const entry = {
    hymn: { displayName: 'O Lord' },
    offer: { sessionId: 'annual', language: 'coptic', title: { en: 'Annual', ar: 'سنوي' } },
    takes: [current],
  } as Entry;
  const navigate = jest.fn();
  mockMedia.transport.positionMs = 625;
  render(
    <Player readerTools={controls => <div className="reader-tools">{controls}</div>} choices={[entry]} entry={entry} recordingId="voice" requested="text"
      collapsed={false} onToggle={jest.fn()} multiple={false} languages={['coptic', 'english']}
      words={w} rtl={rtl} navigate={navigate} />,
  );
  const format = screen.getByRole('button', { name: w.format + ' · ' + w.text });
  const heading = screen.getByRole('heading', { name: 'O Lord' });
  const header = screen.getByRole('group', { name: w.learn });
  expect(header).toContainElement(heading);
  expect(header).toContainElement(format);
  expect(heading.compareDocumentPosition(format) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  const audio = screen.getByRole('button', { name: w.audio + ' · voice' });
  expect(within(audio).queryByTestId('selector-chevron')).toBeNull();
  expect(within(format).getByTestId('selector-chevron')).toBeVisible();
  fireEvent.click(audio);
  expect(screen.getByRole('dialog', { name: w.credits })).toHaveTextContent(rtl ? 'سنوي' : 'Annual');
  fireEvent.click(screen.getByRole('button', { name: w.close }));
  fireEvent.click(format);
  expect(screen.getByRole('button', { name: w.text, pressed: true })).toBeVisible();
  expect(screen.queryByRole('button', { name: w.vertical })).toBeNull();
  const translations = screen.getByRole('checkbox', { name: w.translations });
  fireEvent.click(translations);
  expect(localStorage.getItem('hazzat.learn.translate')).toBe(String((translations as HTMLInputElement).checked));
  fireEvent.click(screen.getByRole('button', { name: w.horizontal }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(navigate).toHaveBeenCalledWith(entry, 'voice', 'horizontal');
  expect(mockMedia.activate).not.toHaveBeenCalled();
  expect(mockMedia.transport.positionMs).toBe(625);
});

test('Arabic Audio selects the requested track in another variation and distinguishes unnamed takes', () => {
  const w = labels(true);
  const current = take('voice', [1]);
  const entry = {
    hymn: { displayName: 'O Lord' },
    offer: { sessionId: 'annual', language: 'coptic', title: { en: 'Annual', ar: 'سنوي' } },
    takes: [current],
  } as Entry;
  const second = {
    ...entry,
    offer: { ...entry.offer, sessionId: 'seasonal', title: { en: 'Seasonal', ar: 'موسمي' } },
    takes: [take('short', [1]), take('long', [1])],
  };
  for (const t of second.takes) t.doc.chanterName = { en: 'Cantor', ar: 'المعلم' };
  const navigate = jest.fn();
  render(<Player choices={[entry, second]} entry={entry} recordingId="voice" requested="text"
    collapsed={false} onToggle={jest.fn()} multiple={false} languages={['coptic']}
    words={w} rtl navigate={navigate} />);
  fireEvent.click(screen.getByRole('button', { name: w.audio + ' · voice' }));
  expect(screen.getByRole('dialog', { name: w.chooseAudio })).toHaveTextContent('بصوت المعلم');
  expect(screen.getByRole('button', { pressed: true })).toHaveTextContent('voice');
  fireEvent.click(screen.getByRole('button', { name: /موسمي.*٢/ }));
  expect(navigate).toHaveBeenCalledWith(second, 'long', 'text');
});
