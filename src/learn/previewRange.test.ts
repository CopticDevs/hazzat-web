import { selectionCues } from './selection';
import { previewRange } from './previewRange';

const observer = global.ResizeObserver;
beforeAll(() => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterAll(() => { global.ResizeObserver = observer; });

test('stacked dashes preview together, follow the pointer and lock after selection', () => {
  const viewport = document.createElement('div');
  viewport.innerHTML = '<div class="sheet"><canvas></canvas></div>';
  const canvas = viewport.querySelector('canvas')!;
  const cues = selectionCues([0, 1, 2].map(i => ({
    id: String(i), group: 1, stroke: i + 1, start: i * 100, end: (i + 1) * 100,
  })));
  expect(cues).toEqual([{ ids: ['0', '1', '2'], start: 0, end: 300 }]);
  viewport.querySelector<HTMLElement>('.sheet')!.style.fontSize = '30px';
  const reader = {
    selectTarget: jest.fn(),
    selectionTarget: (id: string) => ({
      canvas, stacked: true,
      layout: () => ({ at: (f: number) => ({ x: 12 + f * 18, y: 30 - 8 * Number(id) }) }),
    }),
  } as unknown as Parameters<typeof previewRange>[1];
  const fonts = Object.getOwnPropertyDescriptor(document, 'fonts');
  Object.defineProperty(document, 'fonts', { value: new EventTarget(), configurable: true });
  const move = (clientY: number, pointerType = 'mouse') => {
    const event = new MouseEvent('pointermove', { clientY, bubbles: true });
    Object.defineProperty(event, 'pointerType', { value: pointerType });
    canvas.dispatchEvent(event);
  };
  const start = () => viewport.querySelector('.range-start')?.getAttribute('y1');
  const end = () => viewport.querySelector('.range-end')?.getAttribute('x1');
  try {
    let dispose = previewRange(viewport, reader, cues);
    move(30, 'touch');
    expect(start()).toBeUndefined();
    move(30);
    expect(start()).toBe('4');
    move(22);
    expect(start()).toBe('4');
    expect(end()).toBeUndefined();
    dispose();
    dispose = previewRange(viewport, reader, cues, cues[0]);
    move(14);
    expect(start()).toBe('4');
    expect(end()).toBe('32');
    viewport.dispatchEvent(new Event('pointerleave'));
    expect(end()).toBeUndefined();
    expect(start()).toBe('4');
    dispose();
    dispose = previewRange(viewport, reader, cues, cues[0], true);
    move(14);
    expect(end()).toBe('32');
    dispose();
    expect(viewport.querySelector('.learn-boundaries')).toBeNull();
    expect(canvas.classList.contains('learn-selectable')).toBe(false);
  } finally {
    if (fonts) Object.defineProperty(document, 'fonts', fonts);
    else Reflect.deleteProperty(document, 'fonts');
  }
});

test('a repeated group stays separate and syllables remain independent', () => {
  const cues = selectionCues([1, 2, 1, 2, undefined, undefined].map((stroke, i) => ({
    id: String(i), group: stroke ? 1 : undefined, stroke, start: i * 100, end: i * 100 + 90,
  })));
  expect(cues.map(c => [c.start, c.end])).toEqual([[0, 190], [200, 390], [400, 490], [500, 590]]);
});
