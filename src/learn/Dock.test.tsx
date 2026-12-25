import { selectEdge, type Picking } from './selection';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import Dock from './Dock';
import { labels } from './labels';

type Props = ComponentProps<typeof Dock>;
const observer = global.ResizeObserver;
beforeAll(() => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterAll(() => {
  global.ResizeObserver = observer;
});

for (const arabicUI of [false, true]) {
  test('LTR playback in ' + (arabicUI ? 'Arabic' : 'English') + ' navigation', () => {
    const words = labels(arabicUI);
    const seek = jest.fn();
    const media = {
      ms: 10000,
      rate: 1,
      playing: false,
      transport: { positionMs: 10000 },
    } as Props['media'];
    const track = { spots: [], fromSpots: [] } as unknown as Props['track'];
    render(
      <div className="learn" dir={arabicUI ? 'rtl' : 'ltr'}>
        <Dock
          {...{ words, media, track, seek }}
          duration={60000}
          title=""
          message=""
          setPicking={jest.fn()}
          repeat={jest.fn()}
          toggle={jest.fn()}
        >
          {null}
        </Dock>
      </div>,
    );
    const practice = screen.getByRole('button', { name: words.repeat });
    expect(practice).toHaveAttribute('aria-pressed', 'false');
    const slider = screen.getByRole('slider', { name: words.seek });
    expect(slider).toHaveAttribute('dir', 'ltr');
    expect(slider).toHaveAttribute('aria-valuetext', words.time(10000));
    expect(screen.getByRole('region', { name: words.recording })).toHaveAttribute('dir', 'ltr');
    const button = (name: string) => screen.getByRole('button', { name });
    for (const name of [words.play, words.restart]) {
      expect(button(name).innerHTML.includes('fa-flip-horizontal')).toBe(false);
    }
    for (const name of [words.back, words.forward]) {
      expect(button(name).innerHTML.includes('scale(-1 1)')).toBe(
        name === words.forward,
      );
      expect(button(name)).toHaveTextContent(words.number(5));
      fireEvent.click(button(name));
    }
    expect(seek.mock.calls).toEqual([[5000], [15000]]);
  });
}

test('custom repeat previews inclusive edges and waits for confirmation', () => {
  const words = labels(false);
  const repeat = jest.fn();
  const setPicking = jest.fn();
  const first = selectEdge({}, { start: 4500, end: 5000 });
  const last = selectEdge(first, { start: 1000, end: 1500 });
  const dock = (picking: Picking) => (
    <div className="learn">
      <Dock words={words} duration={60000}
        media={{} as Props['media']} track={{} as Props['track']} picking={picking}
        {...{ repeat, setPicking }} seek={jest.fn()} toggle={jest.fn()} title="" message="">
        {null}
      </Dock>
    </div>
  );
  const { rerender } = render(dock(first));
  expect(screen.getByText(words.pickEnd)).toBeVisible();
  expect(screen.queryByText(words.confirm)).toBeNull();
  rerender(dock(last));
  expect(repeat).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText(words.confirm));
  expect(repeat).toHaveBeenCalledWith(expect.objectContaining({ start: 1000, end: 5000 }));
  fireEvent.click(screen.getByText(words.change));
  expect(setPicking).toHaveBeenLastCalledWith({});
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(setPicking).toHaveBeenLastCalledWith();
  expect(repeat).toHaveBeenCalledTimes(1);
});

test('one note can repeat alone and a third tap replaces the range', () => {
  const note = { start: 100, end: 270 };
  const single = selectEdge(selectEdge({}, note), note);
  expect(single).toEqual({ range: note, complete: true });
  const next = { start: 320, end: 410 };
  expect(selectEdge(single, next)).toEqual({ range: next });
  expect(selectEdge({ range: note }, next).range).toEqual({ start: 100, end: 410 });
});

test('short selections show distinct localized times', () => {
  expect(labels(false).rangeTime(1100, 1420)).toBe('0:01.100 – 0:01.420');
  expect(labels(true).rangeTime(1100, 1420)).toBe('٠:٠١٫١٠٠ – ٠:٠١٫٤٢٠');
});
