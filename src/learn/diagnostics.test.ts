import { act, renderHook } from '@testing-library/react';
import type { Take } from '../../vendor/learning/practice';
import { Diagnostics, scoreIssue } from './diagnostics';
import { useMedia } from './media';

const take = {
  url: 'https://example.org/private',
  paragraphs: { horizontal: [{ score: ['private lyrics', { group: 27, glyphs: [{ code: 'xSxS' }] }] }] },
  doc: { audio: { durationMs: 60000 }, mappings: [
    { id: 'internal', format: 'horizontal', target: { kind: 'stroke', group: 27, stroke: 3 } },
  ] },
} as unknown as Take;

test('warnings stay scoped to their group, and unrelated failures count only one affected view', () => {
  const send = jest.fn();
  const d = new Diagnostics(send);
  d.open();
  d.open();
  const warn = scoreIssue(take, 'horizontal', 'Unresolved ink in group 27 (xSxS)');
  d.fail(warn);
  d.fail(warn);
  d.fail(scoreIssue(take, 'horizontal', 'No rendered target for internal'));
  d.media({ code: 3 } as MediaError);
  d.recover('notation');
  d.recover('notation');
  expect(send.mock.calls.map(([name]) => name)).toEqual([
    'learn_exposure', 'learn_error', 'learn_error', 'learn_error', 'learn_recovered', 'learn_recovered',
  ]);
  expect(send.mock.calls[1][1]).toMatchObject({
    learn_affected_views: 1, learn_failure: 'unresolved_ink', learn_impact: 'laser_affected',
    learn_group: 27, learn_glyph: 'xSxS',
  });
  expect(send.mock.calls[2][1]).toMatchObject({ learn_affected_views: 0, learn_group: 27, learn_failure: 'missing_target' });
  expect(send.mock.calls[3][1]).toMatchObject({ learn_affected_views: 0, learn_failure: 'decode', media_error_code: 3 });
  expect(send.mock.calls[4][1]).toMatchObject({ learn_recoveries: 1, learn_group: 27 });
  expect(send.mock.calls[4][1]).not.toHaveProperty('learn_incidents');
  expect(JSON.stringify(send.mock.calls)).not.toMatch(/private|internal/);
});

test('unknown warnings, media rejections and canceled requests do not disclose their messages', () => {
  const send = jest.fn();
  const d = new Diagnostics(send);
  d.media(null, new DOMException('private', 'AbortError'));
  expect(send).not.toHaveBeenCalled();
  d.media(null, new DOMException('private', 'NotAllowedError'));
  d.fail(scoreIssue(take, 'horizontal', 'Unresolved ink in group 27 (private)'));
  d.fail(scoreIssue(take, 'horizontal'));
  expect(send.mock.calls[1][1]).toMatchObject({ learn_failure: 'permission_denied' });
  expect(send.mock.calls[2][1]).toMatchObject({ learn_failure: 'renderer_warning' });
  expect(send.mock.calls[3][1]).toMatchObject({ learn_impact: 'score_unavailable' });
  expect(JSON.stringify(send.mock.calls)).not.toContain('private');
});

test('media recovery requires forward progress, survives a speed change and ignores a seek', async () => {
  const original = window.gtag;
  const send = jest.fn();
  window.gtag = send;
  jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  jest.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  const fields = { recording_id: 'r', sync_revision_id: 'v', learn_notation: 'horizontal' };
  const events = (name: string) => send.mock.calls.filter(call => call[1] === name);
  try {
    const { result, unmount } = renderHook(() => useMedia(take, true, fields));
    const audio = result.current.audio;
    const event = (name: string) => act(() => { audio.dispatchEvent(new Event(name)); });
    Object.defineProperty(audio, 'error', { configurable: true, value: { code: 2 } });
    event('error');
    jest.spyOn(audio, 'play').mockRejectedValueOnce(new Error('private'));
    await act(async () => { result.current.play(result.current.transport!); });
    act(() => result.current.speed(0.75));
    expect(events('learn_error')).toHaveLength(1);
    expect(events('learn_error')[0][2]).toMatchObject({ ...fields, learn_failure: 'network', learn_impact: 'playback_blocked' });
    Object.defineProperty(audio, 'error', { value: null });
    Object.defineProperty(audio, 'paused', { value: false });
    event('playing');
    event('seeking');
    audio.currentTime = 40;
    event('seeked');
    event('timeupdate');
    expect(events('learn_recovered')).toHaveLength(0);
    audio.currentTime = 41;
    event('timeupdate');
    event('timeupdate');
    expect(events('learn_recovered')).toHaveLength(1);
    expect(events('learn_recovered')[0][2]).toMatchObject({ ...fields, learn_recoveries: 1, media_error_code: 2 });
    expect(events('learn_exposure')).toHaveLength(1);
    unmount();
  } finally {
    window.gtag = original;
    jest.restoreAllMocks();
  }
});
