import { pageFollow } from './pageFollow';
import { useContext, useId, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { mountReader } from '../../vendor/learning/renderer';
import type { Transport } from '../../vendor/learning/clock';
import type { Take } from '../../vendor/learning/practice';
import type { Language, View } from '../../vendor/learning/model';
import { useTheme } from '../Contexts/ThemeContext';
import { laserColor, readerColor, UserSettingsContext } from '../Contexts/UserSettingsContext';
import { previewRange } from './previewRange';
import { selectionCues, type Edge } from './selection';
import type { Words } from './labels';
import { trackAnalyticsEvent } from '../analytics';
type Reader = Awaited<ReturnType<typeof mountReader>>;
type Props = {
  take: Take;
  view: View;
  transport: Transport;
  translations: Language[];
  words: Words;
  reader: MutableRefObject<Reader | undefined>;
  range?: Edge;
  picking: boolean;
  complete: boolean;
  onSeek: (start: number, end: number) => void;
  ms: number;
};
export default function Score({
  take,
  view,
  transport,
  translations,
  words,
  reader,
  range: selected,
  picking,
  complete,
  onSeek,
  ms,
}: Props) {
  const keyboardHelp = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const seek = useRef(onSeek);
  const [outside, setOutside] = useState(false);
  const [follow, setFollow] = useState(true);
  const page = useRef<ReturnType<typeof pageFollow>>();
  const firstRender = useRef(true);
  const previous = useRef(0);
  useLayoutEffect(() => {
    const jump = Math.abs(ms - previous.current) > 400;
    previous.current = ms;
    page.current?.update(follow);
    if (follow && ms > 0) page.current?.reveal(jump || transport.media.paused);
  }, [ms, follow, transport]);
  const [warning, setWarning] = useState(false);

  const { theme } = useTheme();
  const { userSettings } = useContext(UserSettingsContext);
  const { contentFontColor, hazzatFontColor, englishFontSize, arabicFontSize } = userSettings;
  const size = take.doc.language === 'arabic' ? arabicFontSize : englishFontSize;
  const { laser } = userSettings;
  const color = laserColor(laser.color, theme === 'dark');
  const pointer = useRef({ color, diameterCssPx: laser.size });
  const accentRef = useRef('');
  // Apply slider changes without rebuilding the score or interrupting playback.
  useLayoutEffect(() => {
    pointer.current = { color, diameterCssPx: laser.size };
    reader.current?.setAppearance({ accent: accentRef.current, laser: pointer.current });
  }, [color, laser.size, reader]);
  const targets = useMemo(() => {
    if (!picking) return [];
    const times = new Map(take.doc.boundaries.map(b => [b.id, b.timeMs]));
    return selectionCues(take.doc.mappings.filter(m => m.format === view)
      .map(m => ({
        id: m.id, start: times.get(m.start)!, end: times.get(m.end)!,
        ...(m.target.kind === 'stroke' ? { group: m.target.group, stroke: m.target.stroke } : {}),
      }))
      .sort((a, b) => a.start - b.start));
  }, [picking, take, view]);
  seek.current = (start, end) => {
    const unit = targets.find(t => t.start <= start && t.end >= end);
    onSeek(unit?.start ?? start, unit?.end ?? end);
  };
  const cursor = useRef(-1);
  const [activeReader, setActiveReader] = useState<Reader>();
  useLayoutEffect(() => {
    if (picking) viewport.current?.focus({ preventScroll: true });
  }, [picking]);
  useLayoutEffect(() => {
    if (!activeReader || reader.current !== activeReader) return;
    activeReader.selectTarget();
    cursor.current = selected ? targets.findIndex(t => t.end === selected.end) : -1;
    if (!picking) {
      activeReader.selectRange(selected?.start, selected?.end);
      return;
    }
    activeReader.selectRange();
    return previewRange(viewport.current!, activeReader, targets, selected, complete);
  }, [activeReader, reader, selected, targets, picking, complete, view]);
  useLayoutEffect(() => {
    const abort = new AbortController();
    const node = viewport.current!;
    const bridges = new Set(take.bridges);
    const dark = theme === 'dark';
    const scoreColors: Record<string, string> = { BLACK: '#e7e3d9', MAROON: '#f0a8ad', NAVY: '#a9c8ff' };
    const accent =
      view === 'text'
        ? dark
          ? '#f4deb0'
          : '#302c26'
        : dark
          ? scoreColors[hazzatFontColor]
          : hazzatFontColor;
    accentRef.current = accent;
    setFollow(true);
    setOutside(false);
    setWarning(false);
    let mounted: Reader | undefined;
    const warn = () => {
      if (!abort.signal.aborted) setWarning(true);
    };
    mountReader({
      doc: take.doc,
      transport,
      view,
      viewport: node,
      signal: abort.signal,
      paragraphs: take.paragraphs[view]!,
      appearance: { accent, laser: pointer.current },
      translations,
      smartWrap: true,
      scoreFamily: take.doc.language === 'arabic' ? 'Hazzat Arabic' : 'Hazzat',
      onSeek: (start, end) => seek.current(start, end),
      onFollow: setFollow,
      transition: (m) => bridges.has(m.id),
      onWarning: warn,
    })
      .then((r) => {
        if (abort.signal.aborted) {
          r.dispose();
          return;
        }
        reader.current = mounted = r;
        r.setAppearance({ accent, laser: pointer.current });
        page.current = pageFollow(node, () => r.suspendFollow(), setOutside);
        // Wait until the sheet has height before positioning a newly opened hymn.
        if (firstRender.current) {
          firstRender.current = false;
          node.closest('.learn-hymn')?.scrollIntoView({ block: 'start' });
        }
        if (transport.positionMs > 0) page.current.reveal(true);
        setActiveReader(r);
      })
      .catch(warn);
    return () => {
      abort.abort();
      page.current?.dispose();
      page.current = undefined;
      mounted?.dispose();
      reader.current = undefined;
    };
  }, [reader, take, view, transport, translations, theme, hazzatFontColor, size]);
  useLayoutEffect(() => {
    if (warning) trackAnalyticsEvent('learn_error', { reason: 'notation', view });
  }, [warning, view]);
  return (
    <>
      {picking && <span hidden id={keyboardHelp}>{words.keyboard}</span>}
      {warning && <p role="status">{words.score}</p>}
      <div
        className={picking ? "learn-score selecting" : "learn-score"}
        tabIndex={0}
        aria-label={words[view]}
        role="region"
        aria-describedby={picking ? keyboardHelp : undefined}
        onKeyDown={event => {
          if (!targets.length || !reader.current) return;
          const forward = take.doc.language === 'arabic' ? 'ArrowLeft' : 'ArrowRight';
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            const next = cursor.current < 0 ? targets.findIndex(t => t.end > ms)
              : cursor.current + (event.key === forward ? 1 : -1);
            cursor.current = Math.max(0, Math.min(next, targets.length - 1));
            reader.current.selectTarget(targets[cursor.current].ids[0]);
            viewport.current?.querySelector('.target-selection')?.scrollIntoView({ block: 'center' });
          } else if (event.key === 'Enter' && targets[cursor.current]) {
            event.preventDefault();
            const target = targets[cursor.current];
            seek.current(target.start, target.end);
          }
        }}
        ref={viewport}
        style={{ fontSize: size, color: readerColor(contentFontColor) }}
      />
      {!picking && !follow && outside && ms > 0 && (
        <button
          className="learn-follow"
          onClick={() => {
            page.current?.reveal(true);
            reader.current?.resumeFollow();
          }}
        >
          {words.follow}
        </button>
      )}
    </>
  );
}
