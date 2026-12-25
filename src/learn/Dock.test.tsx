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
  for (const language of ['coptic', 'english', 'arabic'] as const) {
    test(language + ' recording in ' + (arabicUI ? 'Arabic' : 'English') + ' navigation', () => {
      const words = labels(arabicUI);
      const rtl = language === 'arabic';
      const dir = rtl ? 'rtl' : 'ltr';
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
            {...{ language, words, media, track, seek }}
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
      const slider = screen.getByRole('slider', { name: words.seek });
      expect(slider).toHaveAttribute('dir', dir);
      expect(slider).toHaveAttribute('aria-valuetext', words.time(10000));
      expect(screen.getByRole('region', { name: words.recording })).toHaveAttribute('dir', dir);
      const button = (name: string) => screen.getByRole('button', { name });
      for (const name of [words.play, words.restart]) {
        expect(button(name).innerHTML.includes('fa-flip-horizontal')).toBe(rtl);
      }
      for (const name of [words.back, words.forward]) {
        expect(button(name).innerHTML.includes('scale(-1 1)')).toBe(
          name === words.back ? rtl : !rtl,
        );
        expect(button(name)).toHaveTextContent(words.number(5));
        fireEvent.click(button(name));
      }
      expect(seek.mock.calls).toEqual([[5000], [15000]]);
    });
  }
}
