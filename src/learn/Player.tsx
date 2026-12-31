import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import type { Language, View } from '../../vendor/learning/model';
import { preferredView } from '../../vendor/learning/discovery';
import { timeline, views, type Take } from '../../vendor/learning/practice';
import { planSwitch, type SwitchPlan } from '../../vendor/learning/switch';
import type { mountReader } from '../../vendor/learning/renderer';
import { readPreference, savePreference } from '../sitePreferences';
import { lessonFields, practiceFields } from './insights';
import type { Words } from './labels';
import type { Entry } from './load';
import { useMedia, type Loop } from './media';
import { selectEdge, type Picking } from './selection';
import Score from './Score';
import Toolbar from './Toolbar';
import Dock from './Dock';
type Props = {
  readerTools?: (controls?: ReactNode) => ReactNode;
  onProgress?: (recordingId: string) => void;
  placement?: Record<string, string>;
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
  readerTools = controls => controls,
  choices,
  placement,
  onProgress,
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
  const fields = useMemo(() => ({
    ...placement, ...lessonFields(entry, take, view),
  }), [placement, entry, take, view]);
  const media = useMedia(take, !collapsed, fields, onProgress);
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
    media.report('learn_switch', lessonFields(entry, next, view));
  }
  function selectOrSeek(start: number, end: number) {
    if (!picking) return seek(start);
    setPicking(current => current && selectEdge(current, { start, end }));
  }
  function seek(position: number) {
    const at = Math.min(duration, Math.max(0, position));
    setOffer(undefined);
    setLoop(undefined);
    media.seek(at);
    reader.current?.resumeFollow();
  }
  function repeat(l: Loop) {
    setLoop(l);
    setPicking(undefined);
    media.seek(l.start);
    reader.current?.resumeFollow();
    media.play(transport!);
    media.report('learn_repeat', { view, ...practiceFields(l) });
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
    media.report('learn_play', { view });
  }
  const recordingName = (t: Take) => {
    const name = w.name(t.doc.chanterName);
    return takes.some((x) => x !== t && w.name(x.doc.chanterName) === name)
      ? name + ' · ' + (t.doc.recordingName ? w.name(t.doc.recordingName) : w.number(takes.indexOf(t) + 1))
      : name;
  };
  return (
    <section ref={container} className="learn-hymn">
      <div className={collapsed ? undefined : 'learn-header'} role="group" aria-label={w.learn}>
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
        {!collapsed && readerTools(
          <Toolbar
            {...{ choices, entry, take, view, available }}
            words={w}
            recording={recordingName(take)}
            onAudio={(choice, next) => {
              if (choice === entry) changeRecording(next);
              else choose(choice, next, initial(next));
            }}
            onFormat={v => {
              if (view !== v) setPicking(undefined);
              setOffer(undefined);
              savePreference(preference, v);
              choose(entry, take, v);
              media.report('learn_view', { view: v, learn_notation: v });
            }}
            translations={view === 'text' && languages.length > 1 ? translate : undefined}
            onTranslate={show => {
              setTranslate(show);
              savePreference('hazzat.learn.translate', String(show));
            }}
          />
        )}
      </div>
      {!collapsed && (
        <>
          <div className="learn-title">
            {w.name(offer.title) !== entry.hymn.displayName && <><bdi>{w.name(offer.title)}</bdi> · </>}
            {w[doc.language]} · <bdi>{recordingName(take)}</bdi>
          </div>
          {transport && (
            <Score
              diagnostics={media.diagnostics}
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
