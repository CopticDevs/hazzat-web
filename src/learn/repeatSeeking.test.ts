import { melodyLinks, nearestVisit } from '../../vendor/learning/renderer';
import type { Timeline } from '../../vendor/learning/model';

test('a nested stroke follows the playhead while its brackets restart the run', () => {
  const visits = [5000, 9400, 26300, 30500].map(ms => ({ ms, end: ms + 400 }));
  expect(nearestVisit(visits, 26400)).toBe(visits[2]);
  expect(nearestVisit(visits, 30000)).toBe(visits[3]);
  expect(nearestVisit(visits, 5400)).toBe(visits[0]);
  const marks = ['[', '(', ')2', ']2'].map((symbol, i) => ({ after: [0, 0, 2, 3][i], symbol }));
  for (const format of ['horizontal', 'vertical']) {
    const doc = {
      boundaries: visits.map(({ ms }, i) => ({ id: String(i), timeMs: ms })),
      mappings: visits.map((_, i) => ({
        id: 'note' + i, start: String(i), format, target: { kind: 'stroke', group: 1, stroke: 1 },
      })),
    } as unknown as Timeline;
    const links = melodyLinks(doc, format as 'horizontal' | 'vertical', marks);
    expect(links.get(0)?.id).toBe('note0');
    expect(links.get(1)?.id).toBe('note0');
  }
});
