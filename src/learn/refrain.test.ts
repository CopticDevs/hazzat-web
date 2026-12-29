import { mountReader } from '../../vendor/learning/renderer';
import { createTransport } from '../../vendor/learning/clock';
import type { Timeline } from '../../vendor/learning/model';

test('clicking shared refrain text seeks the current or closest visit of that syllable', async () => {
  const visits = [16900, 57930, 97390, 134540, 172260];
  const doc = {
    language: 'coptic',
    boundaries: visits.flatMap(ms => [ms, ms + 800].map(timeMs => ({ id: String(timeMs), timeMs }))),
    passages: visits.map(ms => ({ start: String(ms), end: String(ms + 800) })),
    mappings: visits.map((ms, i) => ({
      format: 'text', id: String(i), start: String(ms), end: String(ms + 800),
      target: { kind: 'text', paragraph: i % 2 + 1, startOffset: 0, endOffset: 1 },
    })),
  } as unknown as Timeline;
  const viewport = document.createElement('div');
  const transport = createTransport(document.createElement('audio'));
  const seeks: number[] = [];
  const resize = Object.getOwnPropertyDescriptor(window, 'ResizeObserver');
  const fonts = Object.getOwnPropertyDescriptor(document, 'fonts');
  Object.defineProperty(window, 'ResizeObserver', { configurable: true, value: class { observe() {} disconnect() {} } });
  Object.defineProperty(document, 'fonts', { configurable: true, value: new EventTarget() });
  let reader: Awaited<ReturnType<typeof mountReader>> | undefined;
  try {
    reader = await mountReader({
      doc, viewport, transport, view: 'text',
      paragraphs: [{ paragraph: 1, text: 'a' }, { paragraph: 2, text: 'b' }],
      appearance: { accent: '#222', laser: { color: 'red', diameterCssPx: 12 } },
      onWarning: message => { throw Error(message); },
      onSeek: start => seeks.push(start),
    });
    const syllables = viewport.querySelectorAll<HTMLElement>('.verse span');
    for (const [time, index] of [[98000, 0], [135000, 1], [173000, 0], [0, 1]]) {
      transport.media.currentTime = time / 1000;
      const el = syllables[index]!;
      Object.defineProperty(el, 'getClientRects', { configurable: true, value: () => [{ left: 0, top: 0, width: 12, height: 16 }] });
      el.click();
    }
    expect(seeks).toEqual([97390, 134540, 172260, 57930]);
  } finally {
    reader?.dispose();
    transport.dispose();
    if (resize) Object.defineProperty(window, 'ResizeObserver', resize);
    else Reflect.deleteProperty(window, 'ResizeObserver');
    if (fonts) Object.defineProperty(document, 'fonts', fonts);
    else Reflect.deleteProperty(document, 'fonts');
  }
});
