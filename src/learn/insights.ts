import { trackAnalyticsEvent, type AnalyticsEvent } from '../analytics';
import type { View } from '../../vendor/learning/model';
import type { Entry, LearningTake } from './load';

type Fields = Record<string, string | number>;
type LearnEvent = Extract<AnalyticsEvent, `learn_${string}`>;
export type Report = (event: LearnEvent, fields?: Fields) => void;

export function lessonFields(entry: Entry, take: LearningTake, view: View) {
  const { recordingId, sessionId, language } = take.doc;
  return {
    hymn_id: entry.hymn.id,
    lesson_id: sessionId,
    recording_id: recordingId,
    sync_revision_id: take.doc.revisionId,
    learn_lesson: entry.offer.slug || sessionId,
    learn_recording: entry.offer.recordings?.find(r => r.id === recordingId)?.slug || recordingId,
    ...(take.chanterId && { chanter_id: take.chanterId }),
    sung_language: language,
    learn_notation: view,
  };
}

export function practiceFields(loop?: { section?: string }): Fields {
  if (!loop) return { practice_mode: 'continuous' };
  return loop.section ? { practice_mode: 'named', learn_section: loop.section } : { practice_mode: 'custom' };
}

export function reporter(fields: Fields): Report {
  return (event, extra) => trackAnalyticsEvent(event, { ...fields, ...extra });
}

// One per recording in the mounted player. Only disjoint media intervals are retained.
export class Practice {
  private spans: [number, number][] = [];
  private covered = 0;
  private elapsed = 0;
  private pending = 0;
  private fresh = 0;

  constructor(private duration: number) {}

  advance(start: number, end: number, speed: number, report: Report) {
    end = Math.min(this.duration, end);
    if (!(end > start && start >= 0 && speed > 0)) return;
    const before = this.elapsed;
    this.elapsed += (end - start) / speed;
    this.pending += this.elapsed - before;
    if (!before) report('learn_start');
    if (before < 30 && this.elapsed >= 30) report('learn_engaged');
    if (before < 120 && this.elapsed >= 120) report('learn_two_minutes');

    let i = 0;
    while (i < this.spans.length && this.spans[i][1] < start) i++;
    let added = 0;
    while (i < this.spans.length && this.spans[i][0] <= end) {
      const [a, b] = this.spans.splice(i, 1)[0];
      start = Math.min(a, start);
      end = Math.max(b, end);
      added -= b - a;
    }
    this.spans.splice(i, 0, [start, end]);
    added += end - start;
    const target = this.duration * 0.9;
    if (this.covered < target && this.covered + added >= target) report('learn_covered_90');
    this.covered += added;
    this.fresh += added;
    if (this.pending >= 30) this.flush(report);
  }

  flush(report: Report) {
    if (this.pending > 0) report('learn_practice', {
      practice_seconds: +this.pending.toFixed(3), covered_seconds: +this.fresh.toFixed(3),
    });
    this.pending = this.fresh = 0;
  }
}

// Read the actual media clock, never the laser position or a pending seek.
export function observePractice(audio: HTMLMediaElement, practice: Practice, report: Report, onProgress?: () => void) {
  let last: number | undefined;
  let rate = audio.playbackRate;
  const begin = () => {
    last = audio.paused || audio.seeking ? undefined : audio.currentTime;
    rate = audio.playbackRate;
  };
  const sample = () => {
    if (audio.seeking) { last = undefined; return; }
    if (last !== undefined) {
      if (audio.currentTime > last && !audio.error) onProgress?.();
      practice.advance(last, audio.currentTime, rate, report);
      last = audio.currentTime;
    }
  };
  const flush = () => { sample(); practice.flush(report); };
  const stop = () => { flush(); last = undefined; };
  const reset = () => { last = undefined; };
  const changeRate = () => { flush(); rate = audio.playbackRate; };
  const visibility = () => { if (document.hidden) flush(); };
  const handlers = {
    playing: begin, timeupdate: sample, seeking: reset, seeked: begin, ratechange: changeRate,
    pause: stop, ended: stop, waiting: stop, error: stop, emptied: reset,
  };
  begin();
  for (const [name, fn] of Object.entries(handlers)) audio.addEventListener(name, fn);
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', visibility);
  return {
    beforeSeek() { sample(); reset(); },
    dispose() {
      stop();
      for (const [name, fn] of Object.entries(handlers)) audio.removeEventListener(name, fn);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', visibility);
    },
  };
}
