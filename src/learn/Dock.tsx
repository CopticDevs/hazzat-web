import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPause, faPlay, faBackwardStep, faListUl } from '@fortawesome/free-solid-svg-icons';
import { speeds, type timeline } from '../../vendor/learning/practice';
import type { Words } from './labels';
import type { Picking } from './selection';
import type { useMedia, Loop } from './media';
import { trackAnalyticsEvent } from '../analytics';

type Props = {
  words: Words;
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
  const range = picking?.range;
  useEffect(() => {
    if (!picking) return;
    function cancel(event: KeyboardEvent) {
      if (event.key === 'Escape') setPicking();
    }
    document.addEventListener('keydown', cancel);
    return () => document.removeEventListener('keydown', cancel);
  }, [picking, setPicking]);
  function custom() {
    transport!.pause();
    setPicking({});
    setMenu(false);
  }
  if (picking) return (
    <div ref={dock} className="learn-dock learn-picking" dir="ltr" role="region" aria-label={w.repeat}>
      <div role="status">
        {!range ? w.pickStart : !picking.complete ? w.pickEnd : (
          <bdi dir="ltr">{w.rangeTime(range.start, range.end)}</bdi>
        )}
      </div>
      <div className="learn-practice">
        {range && <button onClick={() => setPicking({})}>{w.change}</button>}
        <button onClick={() => setPicking()}>{w.cancel}</button>
        {range && picking.complete && (
          <button className="learn-confirm" onClick={() => repeat({
            ...range, name: w.rangeTime(range.start, range.end),
          })}>{w.confirm}</button>
        )}
      </div>
    </div>
  );
  return (
    <div
      ref={dock}
      className="learn-dock"
      dir="ltr"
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
                {w.rangeTime(range.start, range.end)}
              </bdi>
            </button>
          ))}
        </div>
      )}
      {title && <div className="learn-now">{title}</div>}
      {message && <div role="status">{message}</div>}
      <div className="learn-time" dir="ltr">
        <bdi dir="ltr">{w.time(ms)}</bdi>
        <input
          type="range"
          aria-label={w.seek}
          aria-valuetext={w.time(ms)}
          dir="ltr"
          min="0"
          max={duration}
          value={Math.round(ms)}
          onChange={(e) => seek(+e.target.value)}
          style={{
            backgroundImage:
              `linear-gradient(to right,var(--control) ${(ms / duration) * 100}%,var(--rule) 0)`,
          }}
        />
        <bdi dir="ltr">{w.time(duration)}</bdi>
      </div>
      <div className="learn-actions" dir="ltr">
        <div className="learn-transport">
          <button aria-label={w.restart} title={w.restart} onClick={() => seek(0)}>
            <FontAwesomeIcon icon={faBackwardStep} />
          </button>
          <button aria-label={w.back} title={w.back} onClick={() => seek(transport!.positionMs - 5000)}>
            <Skip words={w} />
          </button>
          <button
            className="learn-play"
            aria-label={playing ? w.pause : w.play}
            title={playing ? w.pause : w.play}
            onClick={toggle}
          >
            <FontAwesomeIcon icon={playing ? faPause : faPlay} />
          </button>
          <button aria-label={w.forward} title={w.forward} onClick={() => seek(transport!.positionMs + 5000)}>
            <Skip forward words={w} />
          </button>
        </div>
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
            className="learn-practice-button"
            title={loop ? w.stop + ' · ' + loop.name : w.repeat}
            onClick={() => {
              if (loop) setLoop(undefined);
              else if (track.fromSpots.length) setMenu(!menu);
              else custom();
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M6 4H2v16h4M18 4h4v16h-4" fill="none" stroke="currentColor" strokeWidth="2.2" />
              {loop ? (
                <rect x="7" y="7" width="10" height="10" rx="1.5" />
              ) : (
                <>
                  <circle cx="7" cy="12" r="1.5" />
                  <circle cx="12" cy="12" r="1.5" />
                  <circle cx="17" cy="12" r="1.5" />
                </>
              )}
            </svg>
            <span>{loop ? w.stop : w.repeat}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
