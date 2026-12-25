import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { createTransport, observeMedia, type Transport } from '../../vendor/learning/clock';
import { speeds, type Take } from '../../vendor/learning/practice';
import { readPreference, savePreference } from '../sitePreferences';
import { trackAnalyticsEvent } from '../analytics';

export type Loop = { start: number; end: number; name: string };
export function useMedia(take: Take, active: boolean) {
  const [audio] = useState(() => new Audio());
  const [transport, setTransport] = useState<Transport>();
  const [ms, setMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [status, setStatus] = useState<'' | 'buffer' | 'error'>('');
  const [rate, setRate] = useState<number>(
    () => speeds.find((s) => s === Number(readPreference('hazzat.learn.rate'))) || 1,
  );
  const [loop, setLoop] = useState<Loop>();
  const repeat = useRef<Loop>();
  repeat.current = loop;
  const current = useRef<{ take: Take; t: Transport }>();
  const play = useCallback((t: Transport) => {
    if (t.media.error) t.media.load();
    void t.play().catch((e) => {
      if (current.current?.t === t && e.name !== 'AbortError') setStatus('error');
    });
  }, []);
  // Set the source and start playback in the original gesture on iOS.
  const activate = useCallback(
    (next: Take, position = 0, resume = false) => {
      if (current.current?.take === next) return;
      current.current?.t.dispose();
      audio.pause();
      setStatus('');
      setLoop(undefined);
      repeat.current = undefined;
      audio.preload = 'none';
      audio.src = next.url;
      audio.defaultPlaybackRate = audio.playbackRate = rate;
      const t = createTransport(audio);
      current.current = { take: next, t };
      setTransport(t);
      t.seek(position);
      if (resume) play(t);
    },
    [audio, play, rate],
  );
  useLayoutEffect(() => {
    activate(take);
    if (!active) audio.pause();
  }, [activate, take, active, audio]);
  useLayoutEffect(
    () => () => {
      current.current?.t.dispose();
      current.current = undefined;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    },
    [audio],
  );
  useLayoutEffect(() => {
    if (!transport || current.current?.t !== transport) return;
    let last = -Infinity;
    const update = () => {
      if (current.current?.t !== transport) return;
      const now = transport.positionMs;
      const range = repeat.current;
      if (range && !audio.paused && !audio.seeking && now >= range.end) {
        transport.seek(range.start);
        return;
      }
      if (audio.paused || Math.abs(now - last) >= 50) {
        setMs(now);
        last = now;
      }
      setPlaying(!audio.paused);
    };
    audio.onwaiting = () => setStatus('buffer');
    audio.onplaying = () => setStatus('');
    audio.onpause = () => setStatus((s) => (s === 'buffer' ? '' : s));
    audio.onerror = () => {
      setStatus('error');
      trackAnalyticsEvent('learn_error', { reason: 'media' });
    };
    audio.onended = () => {
      if (repeat.current) {
        transport.seek(repeat.current.start);
        play(transport);
      } else trackAnalyticsEvent('learn_complete', { recording_id: take.doc.recordingId });
    };
    const clock = observeMedia(audio, update);
    const off = transport.subscribe(update);
    return () => {
      clock.dispose();
      off();
      audio.onwaiting = audio.onplaying = audio.onpause = audio.onerror = audio.onended = null;
    };
  }, [audio, play, transport, take]);
  function speed(value: number) {
    setRate(value);
    audio.defaultPlaybackRate = audio.playbackRate = value;
    savePreference('hazzat.learn.rate', String(value));
    trackAnalyticsEvent('learn_rate', { speed: value });
  }
  return { audio, transport, ms, playing, status, rate, speed, loop, setLoop, activate, play };
}
