import { observePractice, Practice, practiceFields } from './insights';

function setup() {
  const audio = document.createElement('audio');
  const report = jest.fn();
  const practice = new Practice(100);
  const watch = observePractice(audio, practice, report);
  function at(seconds: number, event: string) {
    Object.defineProperties(audio, {
      currentTime: { configurable: true, value: seconds },
      paused: { configurable: true, value: event === 'pause' || event === 'ended' },
      seeking: { configurable: true, value: event === 'seeking' },
    });
    audio.dispatchEvent(new Event(event));
  }
  return { audio, at, report, watch, practice };
}

test('only advancing playback counts, with one start across buffering, pause, resume and seek', () => {
  const { at, report, watch } = setup();
  at(0, 'playing');
  at(0, 'waiting');
  at(0, 'timeupdate');
  expect(report).not.toHaveBeenCalled();
  at(0, 'playing');
  at(3, 'pause');
  at(3, 'playing');
  at(5, 'timeupdate');
  at(99, 'seeking');
  at(99, 'seeked');
  at(100, 'ended');
  watch.dispose();
  expect(report.mock.calls).toEqual([
    ['learn_start'],
    ['learn_practice', { practice_seconds: 3, covered_seconds: 3 }],
    ['learn_practice', { practice_seconds: 3, covered_seconds: 3 }],
  ]);
});

test('at half speed four passes of 15 seconds give two minutes of practice and 15 seconds of coverage', () => {
  const { audio, at, report, watch } = setup();
  audio.playbackRate = 0.5;
  at(0, 'playing');
  for (let i = 0; i < 4; i++) {
    at(15, 'timeupdate');
    watch.beforeSeek();
    at(0, 'seeked');
  }
  watch.dispose();
  expect(report.mock.calls.filter(([event]) => event !== 'learn_practice')).toEqual([
    ['learn_start'], ['learn_engaged'], ['learn_two_minutes'],
  ]);
  expect(report.mock.calls.filter(([event]) => event === 'learn_practice').map(([, data]) => data))
    .toEqual([15, 0, 0, 0].map(covered_seconds => ({ practice_seconds: 30, covered_seconds })));
});

test('coverage merges overlapping intervals out of order and awards 90 percent just once', () => {
  const { practice, report, watch } = setup();
  practice.advance(70, 100, 1, report);
  practice.advance(10, 40, 1, report);
  practice.advance(39, 69, 1, report);
  expect(report).not.toHaveBeenCalledWith('learn_covered_90');
  practice.advance(30, 75, 1, report);
  practice.advance(0, 100, 1, report);
  watch.dispose();
  expect(report.mock.calls.filter(([event]) => event === 'learn_covered_90')).toHaveLength(1);
  expect(report.mock.calls.filter(([event]) => event === 'learn_practice')
    .reduce((sum, [, data]) => sum + data.covered_seconds, 0)).toBe(100);
});

test('view changes and leaving the page flush only unsent seconds and preserve coverage', () => {
  const { audio, at, report, watch, practice } = setup();
  at(0, 'playing');
  at(6, 'timeupdate');
  watch.dispose();
  const next = jest.fn();
  const second = observePractice(audio, practice, next);
  at(10, 'timeupdate');
  window.dispatchEvent(new Event('pagehide'));
  second.dispose();
  expect(report).toHaveBeenLastCalledWith('learn_practice', { practice_seconds: 6, covered_seconds: 6 });
  expect(next.mock.calls).toEqual([['learn_practice', { practice_seconds: 4, covered_seconds: 4 }]]);
});

test('practice metadata never includes user-selected endpoints or labels', () => {
  expect(practiceFields()).toEqual({ practice_mode: 'continuous' });
  expect(practiceFields({})).toEqual({ practice_mode: 'custom' });
  expect(practiceFields({ section: 'verse2' })).toEqual({ practice_mode: 'named', learn_section: 'verse2' });
});
