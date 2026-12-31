import type { Take } from '../../vendor/learning/practice';
import type { View } from '../../vendor/learning/model';
import type { Report } from './insights';

type Category = 'media' | 'notation' | 'unavailable' | 'link';
type Incident = {
  reason: Category;
  learn_failure: string;
  learn_impact: 'playback_blocked' | 'laser_affected' | 'score_unavailable';
  media_error_code?: number;
  learn_glyph?: string;
  learn_group?: number;
  view?: View;
};

// One scope per selected recording and notation, independent of play, zoom and speed changes.
export class Diagnostics {
  private opened = false;
  private affected = false;
  private pending = new Map<string, Incident>();

  constructor(private report: Report) {}

  open() {
    if (this.opened) return;
    this.opened = true;
    this.report('learn_exposure', { learn_views: 1, learn_affected_views: 0 });
  }

  fail(issue: Incident) {
    this.open();
    // A failed play promise and the media element can describe the same interruption.
    const key = issue.reason === 'notation' ? JSON.stringify(issue) : issue.reason;
    if (this.pending.has(key)) return;
    this.pending.set(key, issue);
    this.report('learn_error', {
      ...issue, learn_incidents: 1, learn_affected_views: this.affected ? 0 : 1,
    });
    this.affected = true;
  }

  recover(category: Category) {
    for (const [key, issue] of this.pending) {
      if (issue.reason !== category) continue;
      this.pending.delete(key);
      this.report('learn_recovered', { ...issue, learn_recoveries: 1 });
    }
  }

  media(error: MediaError | null, rejection?: unknown) {
    const code = error?.code;
    const name = rejection instanceof Error || rejection instanceof DOMException ? rejection.name : '';
    if (!code && name === 'AbortError') return;
    const cause = code && ['unknown', 'aborted', 'network', 'decode', 'unsupported_source'][code];
    this.fail({
      reason: 'media', learn_impact: 'playback_blocked',
      learn_failure: cause || (name === 'NotAllowedError' ? 'permission_denied'
        : name === 'NotSupportedError' ? 'unsupported_source' : rejection ? 'play_rejected' : 'media_unknown'),
      ...(code && { media_error_code: code }),
    });
  }
}

// Decode only the pinned renderer's known warning shapes. Never forward exception text,
// lyrics, unvalidated route values or media URLs.
export function scoreIssue(take: Take, view: View, message?: string): Incident {
  const common = { reason: 'notation', view, learn_impact: 'laser_affected' } as const;
  if (message === undefined)
    return { ...common, learn_failure: 'mount_failed', learn_impact: 'score_unavailable' };
  const ink = /^Unresolved ink in group (\d+) \((.{1,64})\)$/u.exec(message);
  if (ink) {
    const group = Number(ink[1]);
    const known = take.paragraphs[view]?.some(p => p.score?.some(item =>
      typeof item !== 'string' && item.group === group && item.glyphs.some(g => g.code === ink[2])));
    if (known) return { ...common, learn_failure: 'unresolved_ink', learn_group: group, learn_glyph: ink[2] };
  }
  const target = /^No rendered target for (.+)$/.exec(message);
  if (target) {
    const mapping = take.doc.mappings.find(m => m.id === target[1] && m.format === view);
    return { ...common, learn_failure: 'missing_target',
      ...(mapping?.target.kind === 'stroke' && { learn_group: mapping.target.group }) };
  }
  return { ...common, learn_failure: 'renderer_warning' };
}
