import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { Take } from '../../vendor/learning/practice';
import type { Entry } from './load';
import { labels } from './labels';
import Player from './Player';

const mockMedia = {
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

const words = labels(false);
const other = take('short', [8, 10]);
function offerSwitch() {
  mockMedia.activate.mockClear();
  mockMedia.transport.positionMs = 500;
  const entry = {
    hymn: { displayName: 'O Lord' },
    offer: { title: { en: 'Annual' } },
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
  fireEvent.change(screen.getByLabelText(words.recording), { target: { value: 'short' } });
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
