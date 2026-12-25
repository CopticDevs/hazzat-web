import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPause, faPlay, faBackwardStep, faRepeat, faListUl } from '@fortawesome/free-solid-svg-icons';
import { speeds, type timeline } from '../../vendor/learning/practice';
import type { Language } from '../../vendor/learning/model';
import type { Words } from './labels';
import type { Picking } from './Player';
import type { useMedia, Loop } from './media';
import { trackAnalyticsEvent } from '../analytics';

type Props = {
  words: Words;
  language: Language;
  duration: number;
  media: ReturnType<typeof useMedia>;
  track: ReturnType<typeof timeline>;
  picking?: Picking;
  setPicking: (p?: Picking) => void;
  seek: (at: number) => void;
  toggle: () => void;
  repeat: (range: Loop) => void;
  title: string;
  message: string;
  children: ReactNode;
};
function Skip({ words, forward = false }: { words: Words; forward?: boolean }) {
  return (
    <svg width="25" height="25" viewBox="0 0 24 24" aria-hidden="true">
      <path
        transform={forward ? 'translate(24 0) scale(-1 1)' : undefined}
        d="M3 9a9 9 0 1 1 0 7M3 4v5h5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <text x="12" y="16" fill="currentColor" fontSize="11" textAnchor="middle">
        {words.number(5)}
      </text>
    </svg>
  );
}
export default function Dock({
  words: w,
  language,
  duration,
  media,
  track,
  picking,
  setPicking,
  seek,
  toggle,
  repeat,
  title,
  message,
  children,
}: Props) {
  // Playback follows the sung language. Labels and numbers still come from the interface.
  const rtl = language === 'arabic';
  const direction = rtl ? 'rtl' : 'ltr';
  const { ms, playing, transport, loop, setLoop } = media;
  const [menu, setMenu] = useState(false);
  const dock = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = dock.current!;
    const host = el.closest<HTMLElement>('.mainContainer') ?? el.closest<HTMLElement>('.learn')!;
    // Changing the viewport also resizes the renderer. Defer the write to the next frame.
    let frame = 0;
    const resize = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() =>
        host.style.setProperty('--learn-dock-height', el.offsetHeight + 'px'),
      );
    });
    resize.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      host.style.removeProperty('--learn-dock-height');
    };
  }, []);
  const at = picking?.point ?? transport!.positionMs;
  const first = picking?.first;
  function custom() {
    transport!.pause();
    setPicking({});
    setMenu(false);
  }
  return (
    <div
      ref={dock}
      className="learn-dock"
      dir={direction}
      role="region"
      aria-label={w.recording}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setMenu(false);
          setPicking();
        }
      }}
    >
      {children}
      {menu && (
        <div className="learn-ranges">
          <button onClick={custom}>{w.custom}</button>
          {track.fromSpots.map((range, i) => (
            <button
              key={i}
              onClick={() => {
                repeat(range);
                setMenu(false);
              }}
            >
              {range.name}{' '}
              <bdi>
                {w.time(range.start)} – {w.time(range.end)}
              </bdi>
            </button>
          ))}
        </div>
      )}
      {title && <div className="learn-now">{title}</div>}
      {message && <div role="status">{message}</div>}
      <div className="learn-time" dir={direction}>
        <bdi dir="ltr">{w.time(ms)}</bdi>
        <input
          type="range"
          aria-label={w.seek}
          aria-valuetext={w.time(ms)}
          dir={direction}
          min="0"
          max={duration}
          value={Math.round(ms)}
          onChange={(e) => seek(+e.target.value)}
          style={{
            backgroundImage:
              'linear-gradient(to ' +
              (rtl ? 'left' : 'right') +
              ',var(--control) ' +
              (ms / duration) * 100 +
              '%,var(--rule) 0)',
          }}
        />
        <bdi dir="ltr">{w.time(duration)}</bdi>
      </div>
      <div className="learn-actions" dir={direction}>
        <div className="learn-transport">
          <button aria-label={w.restart} title={w.restart} onClick={() => seek(0)}>
            <FontAwesomeIcon icon={faBackwardStep} flip={rtl ? 'horizontal' : undefined} />
          </button>
          <button aria-label={w.back} title={w.back} onClick={() => seek(transport!.positionMs - 5000)}>
            <Skip forward={rtl} words={w} />
          </button>
          <button
            className="learn-play"
            aria-label={playing ? w.pause : w.play}
            title={playing ? w.pause : w.play}
            onClick={toggle}
          >
            <FontAwesomeIcon
              icon={playing ? faPause : faPlay}
              flip={rtl && !playing ? 'horizontal' : undefined}
            />
          </button>
          <button aria-label={w.forward} title={w.forward} onClick={() => seek(transport!.positionMs + 5000)}>
            <Skip forward={!rtl} words={w} />
          </button>
        </div>
        {picking ? (
          <div className="learn-practice">
            <span>{first === undefined ? w.pickStart : w.pickEnd + ' ' + w.time(first)}</span>
            {first !== undefined && <button onClick={() => setPicking({})}>{w.change}</button>}
            <button
              disabled={first === undefined ? at >= duration : at <= first}
              onClick={() => {
                transport!.pause();
                if (first === undefined) setPicking({ first: at });
                else repeat({ start: first, end: at, name: w.time(first) + ' – ' + w.time(at) });
              }}
            >
              {first === undefined ? w.start : w.end} · {w.time(at)}
            </button>
            <button onClick={() => setPicking()}>{w.cancel}</button>
          </div>
        ) : (
          <div className="learn-practice learn-shortcuts">
            <select aria-label={w.rate} value={media.rate} onChange={(e) => media.speed(+e.target.value)}>
              {speeds.map((s) => (
                <option key={s} value={s}>
                  {w.number(s)}×
                </option>
              ))}
            </select>
            {!!track.spots.length && (
              <span className="learn-jump-wrap">
                <FontAwesomeIcon icon={faListUl} />
                <select
                  className="learn-jump"
                  aria-label={w.jump}
                  value=""
                  onChange={(e) => {
                    const spot = track.spots[+e.target.value];
                    seek(spot.ms);
                    setMenu(false);
                    trackAnalyticsEvent('learn_jump', { kind: spot.type });
                  }}
                >
                  <option value="" disabled>
                    {w.jump}
                  </option>
                  {track.spots.map((s, i) => (
                    <option value={i} key={s.id}>
                      {s.label} · {w.time(s.ms)}
                    </option>
                  ))}
                </select>
              </span>
            )}
            <button
              aria-label={loop ? w.stop : w.repeat}
              aria-expanded={menu}
              aria-pressed={!!loop}
              title={loop?.name || w.repeat}
              onClick={() => {
                if (loop) setLoop(undefined);
                else if (track.fromSpots.length) setMenu(!menu);
                else custom();
              }}
            >
              <FontAwesomeIcon icon={faRepeat} /> <span>{loop ? w.stop : w.repeat}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
