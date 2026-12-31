import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { mountReader } from '../../vendor/learning/renderer';
import { Diagnostics } from './diagnostics';
import { labels } from './labels';
import Score from './Score';

jest.mock('../../vendor/learning/renderer', () => ({ mountReader: jest.fn() }));
jest.mock('./pageFollow', () => ({
  pageFollow: () => ({ update: jest.fn(), reveal: jest.fn(), dispose: jest.fn() }),
}));
jest.mock('./previewRange', () => ({ previewRange: jest.fn() }));

type Props = ComponentProps<typeof Score>;
async function setup(language = 'english', view: Props['view'] = 'horizontal', ms = 1500, picking = false, diagnostics?: Diagnostics) {
  const reader = {
    selectTarget: jest.fn(), selectRange: jest.fn(), suspendFollow: jest.fn(),
    resumeFollow: jest.fn(), setAppearance: jest.fn(), dispose: jest.fn(),
  };
  jest.mocked(mountReader).mockResolvedValue(reader as unknown as Awaited<ReturnType<typeof mountReader>>);
  const take = {
    bridges: [], paragraphs: { [view]: [] },
    doc: {
      language,
      boundaries: [0, 1000, 2000, 3000, 4000].map((timeMs, id) => ({ id, timeMs })),
      mappings: [1, 2, 2, 3].map((group, i) => ({
        format: view, start: i, end: i + 1, id: 'm' + i,
        target: view === 'text' ? { kind: 'text' } : { kind: 'stroke', group, stroke: i === 2 ? 2 : 1 },
      })),
    },
  } as unknown as Props['take'];
  const onSeek = jest.fn();
  const transport = { media: { paused: false }, positionMs: ms } as Props['transport'];
  const props = { take, view, transport, picking, ms, onSeek, diagnostics, words: labels(false),
    reader: { current: undefined }, complete: false };
  const { rerender } = render(<Score {...props} translations={[]} />);
  await waitFor(() => expect(reader.setAppearance).toHaveBeenCalled());
  const score = screen.getByRole('region');
  score.focus();
  return { redraw: () => rerender(<Score {...props} translations={[]} />), reader, onSeek, key: (key: string) => fireEvent.keyDown(score, { key }), score };
}

test('arrows browse whole groups without seeking, Enter seeks and clears the cursor', async () => {
  const { reader, key, onSeek } = await setup();
  key('ArrowRight');
  expect(reader.selectTarget).toHaveBeenLastCalledWith('m3');
  key('ArrowLeft');
  expect(reader.selectTarget).toHaveBeenLastCalledWith('m1');
  expect(reader.suspendFollow).toHaveBeenCalled();
  expect(onSeek).not.toHaveBeenCalled();
  key('Enter');
  key('Enter');
  expect(onSeek).toHaveBeenCalledTimes(1);
  expect(onSeek).toHaveBeenCalledWith(1000, 3000);
  expect(reader.selectTarget).toHaveBeenLastCalledWith();
});

test('Arabic content moves forward with Left even in English navigation', async () => {
  const { key, onSeek } = await setup('arabic', 'text');
  key('ArrowLeft');
  key('Enter');
  expect(onSeek).toHaveBeenCalledWith(2000, 3000);
});

test('Escape and leaving vertical notation restore follow without seeking', async () => {
  const { reader, key, onSeek, score } = await setup('coptic', 'vertical');
  key('ArrowLeft');
  expect(reader.selectTarget).toHaveBeenLastCalledWith('m0');
  key('Escape');
  key('Enter');
  key('ArrowRight');
  score.blur();
  expect(reader.resumeFollow).toHaveBeenCalledTimes(2);
  expect(onSeek).not.toHaveBeenCalled();
});

test('practice starts on the current group and still selects whole groups', async () => {
  const { key, onSeek } = await setup('english', 'horizontal', 1500, true);
  key('ArrowRight');
  key('Enter');
  expect(onSeek).toHaveBeenCalledWith(1000, 3000);
});

test('pointer activation still seeks to the exact stroke during normal playback', async () => {
  const { onSeek } = await setup();
  jest.mocked(mountReader).mock.calls[0][0].onSeek?.(2000, 3000);
  expect(onSeek).toHaveBeenCalledWith(2000, 3000);
});

test('navigation stays on the last group after the final cue', async () => {
  const { key, onSeek, score } = await setup('coptic', 'horizontal', 4100);
  expect(score).toHaveAccessibleDescription(labels(false).keyboardSeek);
  key('ArrowRight');
  key('ArrowRight');
  expect(screen.getByRole('status')).toHaveTextContent('Hazzat 3');
  key('Enter');
  expect(onSeek).toHaveBeenCalledWith(3000, 4000);
});

test('a repeated target warning stays open until a clean render of the same score', async () => {
  const report = jest.fn();
  const diagnostics = new Diagnostics(report);
  const mount = jest.mocked(mountReader);
  const { redraw, reader } = await setup('coptic', 'horizontal', 0, false, diagnostics);
  const warn = mount.mock.calls[0][0].onWarning;
  act(fireWarning);
  function fireWarning() {
    warn('No rendered target for m1');
    warn('No rendered target for m1');
  }
  expect(report.mock.calls.map(c => c[0])).toEqual(['learn_exposure', 'learn_error']);
  redraw();
  await waitFor(() => expect(reader.setAppearance).toHaveBeenCalledTimes(2));
  expect(report).toHaveBeenLastCalledWith('learn_recovered', expect.objectContaining({
    learn_group: 2, learn_failure: 'missing_target', learn_recoveries: 1,
  }));
  act(fireWarning);
  expect(report).toHaveBeenCalledTimes(3);
});
