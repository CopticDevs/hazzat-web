import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createTransport, observeMedia, type Transport } from '../../vendor/learning/clock';
import { speeds, type Take } from '../../vendor/learning/practice';
import { readPreference, savePreference } from '../sitePreferences';
import { Diagnostics } from './diagnostics';
import { observePractice, Practice, practiceFields, reporter } from './insights';

export type Loop = { start: number; end: number; name: string; section?: string };
export function useMedia(take: Take, active: boolean, fields: Record<string, string>, onProgress?: (recordingId: string) => void) {
  const [audio] = useState(() => new Audio());
  const [transport, setTransport] = useState<Transport>();
  const [ms, setMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [status, setStatus] = useState<'' | 'buffer' | 'error'>('');
  const [rate, setRate] = useState<number>(
    () => speeds.find((s) => s === Number(readPreference('hazzat.learn.rate'))) || 1,
  );
  const [loop, setLoop] = useState<Loop>();
  const report = useMemo(() => reporter({ ...fields, playback_speed: rate + 'x' }), [fields, rate]);
  const reportPractice = useMemo(() => reporter({
    ...fields, ...practiceFields(loop), playback_speed: rate + 'x',
  }), [fields, loop, rate]);
  const diagnostics = useMemo(() => new Diagnostics(reporter(fields)), [fields]);
  const currentDiagnostics = useRef(diagnostics);
  useLayoutEffect(() => {
    currentDiagnostics.current = diagnostics;
    diagnostics.open();
  }, [diagnostics]);
  const mediaFailure = useRef<{ take: Take; diagnostics: Diagnostics }>();
  const history = useRef(new WeakMap<Take, Practice>());
  const observer = useRef<ReturnType<typeof observePractice>>();
  const repeat = useRef<Loop>();
  repeat.current = loop;
  const current = useRef<{ take: Take; t: Transport }>();
  const play = useCallback((t: Transport) => {
    if (t.media.error) t.media.load();
    void t.play().catch((e) => {
      if (current.current?.t !== t || e?.name === 'AbortError') return;
      setStatus('error');
      const source = current.current.take;
      const diag = currentDiagnostics.current;
      diag.media(t.media.error, e);
      mediaFailure.current = { take: source, diagnostics: diag };
    });
  }, []);
  // Set the source and start playback in the original gesture on iOS.
  const activate = useCallback(
    (next: Take, position = 0, resume = false) => {
      if (current.current?.take === next) return;
      observer.current?.dispose();
      mediaFailure.current = undefined;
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
      observer.current?.dispose();
      current.current?.t.dispose();
      current.current = undefined;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    },
    [audio],
  );
  useLayoutEffect(() => {
    const practice = history.current.get(take) ?? new Practice(take.doc.audio.durationMs / 1000);
    history.current.set(take, practice);
    const listener = observePractice(audio, practice, reportPractice, () => {
      if (mediaFailure.current?.take === take) {
        mediaFailure.current.diagnostics.recover('media');
        mediaFailure.current = undefined;
      }
      onProgress?.(take.doc.recordingId);
    });
    observer.current = listener;
    return () => {
      listener.dispose();
      observer.current = undefined;
    };
  }, [audio, take, reportPractice, onProgress]);
  useLayoutEffect(() => {
    if (!transport || current.current?.t !== transport) return;
    let last = -Infinity;
    const update = () => {
      if (current.current?.t !== transport) return;
      const now = transport.positionMs;
      const range = repeat.current;
      if (range && !audio.paused && !audio.seeking && now >= range.end) {
        observer.current?.beforeSeek();
        reportPractice('learn_loop');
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
      if (current.current?.t !== transport) return;
      setStatus('error');
      diagnostics.media(audio.error);
      mediaFailure.current = { take, diagnostics };
    };
    audio.onended = () => {
      if (repeat.current) {
        reportPractice('learn_loop');
        transport.seek(repeat.current.start);
        play(transport);
      } else report('learn_complete', { recording_id: take.doc.recordingId });
    };
    const clock = observeMedia(audio, update);
    const off = transport.subscribe(update);
    return () => {
      clock.dispose();
      off();
      audio.onwaiting = audio.onplaying = audio.onpause = audio.onerror = audio.onended = null;
    };
  }, [audio, play, transport, take, report, reportPractice, diagnostics]);
  function seek(position: number) {
    observer.current?.beforeSeek();
    transport?.seek(position);
  }
  function speed(value: number) {
    setRate(value);
    audio.defaultPlaybackRate = audio.playbackRate = value;
    savePreference('hazzat.learn.rate', String(value));
    report('learn_rate', { speed: value, playback_speed: value + 'x' });
  }
  return { report, diagnostics, seek, audio, transport, ms, playing, status, rate, speed, loop, setLoop, activate, play };
}
