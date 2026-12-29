import { useEffect, useMemo, useRef, useState } from 'react';
import type { Language, View } from '../../vendor/learning/model';
import { preferredView } from '../../vendor/learning/discovery';
import { timeline, views, type Take } from '../../vendor/learning/practice';
import { planSwitch, type SwitchPlan } from '../../vendor/learning/switch';
import type { mountReader } from '../../vendor/learning/renderer';
import { readPreference, savePreference } from '../sitePreferences';
import { trackAnalyticsEvent } from '../analytics';
import type { Words } from './labels';
import type { Entry } from './load';
import { useMedia, type Loop } from './media';
import { selectEdge, type Picking } from './selection';
import Score from './Score';
import Dock from './Dock';
type Props = {
  choices: Entry[];
  entry: Entry;
  recordingId: string | null;
  requested: string | null;
  collapsed: boolean;
  onToggle: () => void;
  multiple: boolean;
  languages: Language[];
  words: Words;
  rtl: boolean;
  navigate: (entry: Entry, id: string, view: View) => void;
};
const none: Language[] = [];
const preference = 'hazzat.learn.view';
export function initial(take: Take) {
  return preferredView(views(take), readPreference(preference) as View)!;
}

export default function Player({
  choices,
  entry,
  recordingId,
  requested,
  collapsed,
  onToggle,
  multiple,
  languages,
  words: w,
  rtl,
  navigate,
}: Props) {
  const { takes, offer } = entry;
  const take = takes.find((t) => t.doc.recordingId === recordingId) || takes[0];
  const { doc } = take;
  const available = views(take);
  const view = available.find((v) => v === requested) || initial(take);
  const track = useMemo(() => timeline(doc, [], rtl ? 'arabic' : 'english'), [doc, rtl]);
  const reader = useRef<Awaited<ReturnType<typeof mountReader>>>();
  const container = useRef<HTMLElement>(null);
  const [translate, setTranslate] = useState(() => readPreference('hazzat.learn.translate') !== 'false');
  const [offerSwitch, setOffer] = useState<{ next: Take; plan: Exclude<SwitchPlan, { kind: 'match' }> }>();
  const [picking, setPicking] = useState<Picking>();
  const media = useMedia(take, !collapsed);
  const { transport, audio, ms, setLoop, loop, activate } = media;
  useEffect(() => {
    setPicking(undefined);
    setOffer(undefined);
    setLoop(undefined);
  }, [take, collapsed, setLoop]);
  const duration = doc.audio.durationMs;
  const index = track.index(ms);
  const missing = index >= 0 && ms < track.passages[index].end && !track.covers(view, index);
  function choose(next: Entry, t: Take, v: View) {
    navigate(next, t.doc.recordingId, v);
  }
  function changeRecording(next: Take, accepted?: Extract<SwitchPlan, { kind: 'offer' }>) {
    const shared = available.filter((v) => views(next).includes(v));
    const result = planSwitch(doc, next.doc, view, transport!.positionMs, shared);
    // Playback may have advanced while the learner considered the offer.
    if (
      result.kind === 'unavailable' ||
      (result.kind === 'offer' &&
        (result.passage.id !== accepted?.passage.id || result.direction !== accepted.direction))
    ) {
      setOffer({ next, plan: result });
      return;
    }
    setOffer(undefined);
    activate(next, result.timeMs, !audio.paused);
    choose(entry, next, view);
    trackAnalyticsEvent('learn_switch', { recording_id: next.doc.recordingId });
  }
  function selectOrSeek(start: number, end: number) {
    if (!picking) return seek(start);
    setPicking(current => current && selectEdge(current, { start, end }));
  }
  function seek(position: number) {
    const at = Math.min(duration, Math.max(0, position));
    setOffer(undefined);
    setLoop(undefined);
    transport?.seek(at);
    reader.current?.resumeFollow();
  }
  function repeat(l: Loop) {
    setLoop(l);
    setPicking(undefined);
    transport!.seek(l.start);
    reader.current?.resumeFollow();
    media.play(transport!);
    trackAnalyticsEvent('learn_repeat', { view });
  }
  function toggle() {
    if (!transport) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }

    if (
      transport.positionMs >= duration - 1 ||
      (audio.ended && transport.positionMs >= audio.duration * 1000)
    )
      seek(0);
    reader.current?.resumeFollow();
    media.play(transport);
    trackAnalyticsEvent('learn_play', { recording_id: doc.recordingId, view });
  }
  const recordingName = (t: Take) => {
    const name = w.name(t.doc.chanterName);
    return takes.some((x) => x !== t && w.name(x.doc.chanterName) === name)
      ? name + ' · ' + (t.doc.recordingName ? w.name(t.doc.recordingName) : w.number(takes.indexOf(t) + 1))
      : name;
  };
  return (
    <section ref={container} className="learn-hymn">
      <h2>
        {multiple ? (
          <button
            className="learn-summary"
            aria-expanded={!collapsed}
            onClick={() => {
              audio.pause();
              onToggle();
              container.current?.scrollIntoView({ block: 'start' });
            }}
          >
            <span>{entry.hymn.displayName}</span>
            {collapsed && (
              <small>
                <bdi>{recordingName(take)}</bdi> · {w[doc.language]}
              </small>
            )}
          </button>
        ) : (
          entry.hymn.displayName
        )}
      </h2>
      {!collapsed && (
        <>
          {choices.length === 1 ? (
            <div className="learn-title">{w.name(offer.title)} · {w[doc.language]}</div>
          ) : (
            <div className="learn-title learn-variation">
              <span aria-hidden="true">{w.name(offer.title)} · {w[doc.language]}</span>
              <select
                aria-label={w.learn}
                value={offer.sessionId}
                onChange={(e) => {
                  const choice = choices.find((c) => c.offer.sessionId === e.target.value)!;
                  choose(choice, choice.takes[0], initial(choice.takes[0]));
                }}
              >
                {choices.map((c) => (
                  <option value={c.offer.sessionId} key={c.offer.sessionId}>
                    {w.name(c.offer.title)} · {w[c.offer.language]}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="learn-voice">
            {takes.length === 1 ? (
              <bdi>{recordingName(take)}</bdi>
            ) : (
              <select
                aria-label={w.recording}
                value={doc.recordingId}
                onChange={(e) => changeRecording(takes.find((t) => t.doc.recordingId === e.target.value)!)}
              >
                {takes.map((t) => (
                  <option key={t.doc.recordingId} value={t.doc.recordingId}>
                    {recordingName(t)}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="learn-tabs">
            {available.map((v) => (
              <button
                key={v}
                aria-pressed={view === v}
                onClick={() => {
                  if (view !== v) setPicking(undefined);
                  savePreference(preference, v);
                  choose(entry, take, v);
                  trackAnalyticsEvent('learn_view', { view: v });
                }}
              >
                {w[v]}
              </button>
            ))}
          </div>
          {view === 'text' && languages.length > 1 && (
            <label className="learn-translations">
              <input
                type="checkbox"
                checked={translate}
                onChange={(e) => {
                  setTranslate(e.target.checked);
                  savePreference('hazzat.learn.translate', String(e.target.checked));
                }}
              />{' '}
              {w.translations}
            </label>
          )}
          {transport && (
            <Score
              {...{ take, view, transport, reader, ms }}
              range={picking ? picking.range : loop}
              picking={!!picking}
              complete={!!picking?.complete}
              words={w}
              onSeek={selectOrSeek}
              translations={translate ? languages : none}
            />
          )}
          {transport && (
            <Dock
              key={doc.recordingId}
              {...{ media, track, picking, setPicking, seek, repeat, toggle, duration }}
              words={w}
              title={multiple ? w.name(offer.title) : ''}
              message={media.status ? w[media.status] : missing ? w.missing : ''}
            >
              {offerSwitch && (
                <div className="learn-choice" role="status">
                  {offerSwitch.plan.kind === 'offer' ? (
                    <>
                      <span>
                        {w.skips} {offerSwitch.plan.passage.name && w.name(offerSwitch.plan.passage.name)}
                      </span>
                      <button
                        onClick={() => {
                          if (offerSwitch.plan.kind === 'offer')
                            changeRecording(offerSwitch.next, offerSwitch.plan);
                        }}
                      >
                        {w[offerSwitch.plan.direction]}
                      </button>
                    </>
                  ) : (
                    w.noMatch
                  )}
                  <button onClick={() => setOffer(undefined)}>{w.keep}</button>
                </div>
              )}
            </Dock>
          )}
        </>
      )}
    </section>
  );
}
