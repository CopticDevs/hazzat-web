import { useContext, useLayoutEffect, useRef, useState, type MutableRefObject } from 'react';
import { mountReader } from '../../vendor/learning/renderer';
import type { Transport } from '../../vendor/learning/clock';
import type { Take } from '../../vendor/learning/practice';
import type { Language, View } from '../../vendor/learning/model';
import { useTheme } from '../Contexts/ThemeContext';
import { readerColor, UserSettingsContext } from '../Contexts/UserSettingsContext';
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
  active: boolean;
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
  active,
}: Props) {
  const viewport = useRef<HTMLDivElement>(null);
  const seek = useRef(onSeek);
  seek.current = onSeek;
  const [warning, setWarning] = useState(false);
  const [follow, setFollow] = useState(true);
  const { theme } = useTheme();
  const { userSettings } = useContext(UserSettingsContext);
  const { contentFontColor, hazzatFontColor, englishFontSize, arabicFontSize } = userSettings;
  const size = take.doc.language === 'arabic' ? arabicFontSize : englishFontSize;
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
      appearance: { accent, laser: { color: '#ff1414', diameterCssPx: 11 } },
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
        r.selectRange(range.current?.start, range.current?.end);
      })
      .catch(warn);
    return () => {
      abort.abort();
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
      {active && !follow && (
        <button
          className="learn-follow"
          onClick={() => {
            viewport.current?.scrollIntoView({ block: 'start' });
            reader.current?.resumeFollow();
          }}
        >
          {words.follow}
        </button>
      )}
    </>
  );
}
