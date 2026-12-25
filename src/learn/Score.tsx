import { pageFollow } from './pageFollow';
import { useContext, useLayoutEffect, useRef, useState, type MutableRefObject } from 'react';
import { mountReader } from '../../vendor/learning/renderer';
import type { Transport } from '../../vendor/learning/clock';
import type { Take } from '../../vendor/learning/practice';
import type { Language, View } from '../../vendor/learning/model';
import { useTheme } from '../Contexts/ThemeContext';
import { laserColor, readerColor, UserSettingsContext } from '../Contexts/UserSettingsContext';
import type { Loop } from './media';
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
  loop?: Loop;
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
  loop,
  onSeek,
  ms,
}: Props) {
  const viewport = useRef<HTMLDivElement>(null);
  const seek = useRef(onSeek);
  seek.current = onSeek;
  const [follow, setFollow] = useState(true);
  const page = useRef<ReturnType<typeof pageFollow>>();
  const firstRender = useRef(true);
  const previous = useRef(0);
  useLayoutEffect(() => {
    const jump = Math.abs(ms - previous.current) > 400;
    previous.current = ms;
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
  const range = useRef(loop);
  range.current = loop;
  useLayoutEffect(() => reader.current?.selectRange(loop?.start, loop?.end), [reader, loop]);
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
        page.current = pageFollow(node, () => r.suspendFollow());
        // Wait until the sheet has height before positioning a newly opened hymn.
        if (firstRender.current) {
          firstRender.current = false;
          node.closest('.learn-hymn')?.scrollIntoView({ block: 'start' });
        }
        if (transport.positionMs > 0) page.current.reveal(true);
        r.selectRange(range.current?.start, range.current?.end);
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
      {warning && <p role="status">{words.score}</p>}
      <div
        className="learn-score"
        tabIndex={0}
        aria-label={words[view]}
        role="region"
        ref={viewport}
        style={{ fontSize: size, color: readerColor(contentFontColor) }}
      />
      {!follow && ms > 0 && (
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
