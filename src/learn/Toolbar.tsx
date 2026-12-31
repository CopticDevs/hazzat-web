import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { Take } from '../../vendor/learning/practice';
import type { View } from '../../vendor/learning/model';
import type { Entry } from './load';
import type { Words } from './labels';

// Match the icons in HazzatApp packages/learning-engine/mobile/Toolbar.tsx.
const paths = {
  audio: 'M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4',
  voice: 'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3m-3 0h6',
  text: 'M4 5h16M4 10h12M4 15h16M4 20h9',
  horizontal: 'M3 10l5-6m-4 0h4v4M4 19h16M9 14h11M14 9h6',
  vertical: 'M3 18l3-6m2 6 6-12m0 12 3-6m1 6 3-6',
  check: 'M4 12l5 5L20 6',
  close: 'M6 6l12 12M18 6 6 18',
  down: 'M5 9l7 7 7-7',
};
function Icon({ name }: { name: keyof typeof paths }) {
  const size = name === 'down' ? 14 : 22;
  return <svg data-testid={name === 'down' ? 'selector-chevron' : undefined}
    className={name === 'text' ? 'learn-text-icon' : undefined} aria-hidden="true" width={size} height={size} viewBox="0 0 24 24"
    stroke="currentColor" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>;
}

type Props = {
  words: Words;
  choices: Entry[];
  entry: Entry;
  take: Take;
  view: View;
  available: View[];
  recording: string;
  onAudio: (entry: Entry, take: Take) => void;
  onFormat: (view: View) => void;
  translations?: boolean;
  onTranslate: (show: boolean) => void;
};

export default function Toolbar({ words: w, choices, entry, take, view, available,
  recording, onAudio, onFormat, translations, onTranslate }: Props) {
  const [panel, setPanel] = useState<'audio' | 'format'>();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useLayoutEffect(() => {
    if (panel) dialog.current?.showModal();
  }, [panel]);
  const single = choices.length === 1 && entry.takes.length === 1;
  const close = () => dialog.current?.close();
  const buttons = (['audio', 'format'] as const).map(key => {
    const multiple = key === 'audio' ? !single : available.length > 1;
    return (
      <button key={key} aria-haspopup="dialog"
        aria-label={w[key] + ' · ' + (key === 'audio' ? recording : w[view])}
        onClick={() => setPanel(key)}>
        <span className="learn-tool-icon">
          <Icon name={key === 'audio' ? 'audio' : view} />
          {multiple && <Icon name="down" />}
        </span>
        {w[key]}
      </button>
    );
  });
  return <>
    <div className="learn-tools">{buttons}</div>
    {panel && <dialog className="learn-sheet" ref={dialog} aria-labelledby={heading}
      onClose={() => setPanel(undefined)}
      onKeyDown={e => { if (e.key === 'Escape') e.stopPropagation(); }}
      onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div>
        <div className="learn-sheet-top">
          <strong id={heading}>{panel === 'audio' ? (single ? w.credits : w.chooseAudio) : w.format}</strong>
          <button onClick={close} aria-label={w.close}><Icon name="close" /></button>
        </div>
        {panel === 'audio' && single ? (
          <div className="learn-credits">
            <strong><bdi>{w.name(take.doc.recordingName ?? entry.offer.title)}</bdi> · {w[entry.offer.language]}</strong>
            <div>{w.by} <bdi>{w.name(take.doc.chanterName)}</bdi></div>
          </div>
        ) : panel === 'audio' ? choices.map(choice => (
          <section key={choice.offer.sessionId}>
            <h3><bdi>{w.name(choice.offer.title)}</bdi> · {w[choice.offer.language]}</h3>
            {choice.takes.map((t, index) => {
              const active = entry === choice && t === take;
              const unnamedDuplicate = !t.doc.recordingName && choice.takes.some(other =>
                other !== t && !other.doc.recordingName && w.name(other.doc.chanterName) === w.name(t.doc.chanterName));
              return <button key={t.doc.recordingId} aria-pressed={active} onClick={() => {
                close();
                if (!active) onAudio(choice, t);
              }}>
                <Icon name="voice" />
                <span className="learn-track-label">
                  <strong><bdi>{w.name(t.doc.recordingName ?? choice.offer.title)}</bdi>{unnamedDuplicate && ' · ' + w.number(index + 1)}</strong>
                  <small>{w.by} <bdi>{w.name(t.doc.chanterName)}</bdi></small>
                </span>
                {active && <Icon name="check" />}
              </button>;
            })}
          </section>
        )) : <>
          {available.map(v => (
            <button key={v} aria-pressed={view === v} onClick={() => { close(); onFormat(v); }}>
              <Icon name={v} /><span>{w[v]}</span>{view === v && <Icon name="check" />}
            </button>
          ))}
          {translations !== undefined && <label>
            <input type="checkbox" checked={translations} onChange={e => onTranslate(e.target.checked)} />
            {w.translations}
          </label>}
        </>}
      </div>
    </dialog>}
  </>;
}
