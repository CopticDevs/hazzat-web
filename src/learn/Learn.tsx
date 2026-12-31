import { type ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { learnLink, readerBase, resolveLink } from './links';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { LanguageContext } from '../LanguageContext';
import { EnvironmentContext } from '../Contexts/Environment/EnvironmentContext';
import { UserSettingsContext } from '../Contexts/UserSettingsContext';
import { trackAnalyticsEvent } from '../analytics';
import { lessonFields } from './insights';
import LoadingSpinner from '../Components/LoadingSpinner';
import type { IHymnInfo } from '../Providers/HymnsDataProvider/Models/IHymnInfo';
import type { Language, View } from '../../vendor/learning/model';
import { loadEntries, type Entry } from './load';
import { labels } from './labels';
import Player, { initial } from './Player';
import { views } from '../../vendor/learning/practice';
import './Learn.css';

export default function Learn({ hymns, readerTools }: {
  hymns: IHymnInfo[];
  readerTools?: (controls?: ReactNode) => ReactNode;
}) {
  const {
    environmentProperties: { cloudFrontUrl },
  } = useContext(EnvironmentContext);
  const {
    languageProperties: { isRtl },
  } = useContext(LanguageContext);
  const {
    userSettings: { contentLanguages },
  } = useContext(UserSettingsContext);
  const languages = useMemo(
    () => contentLanguages.map((l) => l.toLowerCase() as Language),
    [contentLanguages],
  );
  const page = useRef<HTMLDivElement>(null);
  const { pathname, search, state } = useLocation();
  const route = useNavigate();
  const { notation, sessionSlug, recordingSlug, hymnId, seasonId = '', serviceId = '' } = useParams();
  const entryPoint = useRef(typeof state?.learnQuery === 'string' ? 'catalog'
    : state?.learnSource === 'reader' ? (hymnId ? 'hymn' : 'service') : 'direct');
  const placement = useMemo(() => ({
    season_id: seasonId, service_id: serviceId, learn_entry: entryPoint.current, nav_language: isRtl ? 'ar' : 'en',
  }), [seasonId, serviceId, isRtl]);
  const base = readerBase(pathname);
  const hymn = hymnId ?? new URLSearchParams(search).get('hymn');
  const [entries, setEntries] = useState<Entry[]>();
  const [collapsed, setCollapsed] = useState(false);
  const [retry, setRetry] = useState(0);
  const words = useMemo(() => labels(isRtl), [isRtl]);
  useEffect(() => {
    const abort = new AbortController();
    setEntries(undefined);
    loadEntries(hymns, languages, cloudFrontUrl, abort.signal).then((data) => {
      if (abort.signal.aborted) return;
      setEntries(data);
    });
    return () => abort.abort();
  }, [hymns, languages, cloudFrontUrl, retry]);
  const resolved = entries && resolveLink(entries, hymn, sessionSlug, recordingSlug);
  const selected = resolved?.entry;
  const take = resolved?.take;
  const reported = useRef<Entry[]>();
  useEffect(() => {
    if (!entries || reported.current === entries) return;
    reported.current = entries;
    const fields = { ...placement, hymn_count: hymns.length };
    if (selected && take) {
      const view = views(take).find(v => v === notation) ?? initial(take);
      trackAnalyticsEvent('learn_open', { ...fields, ...lessonFields(selected, take, view) });
    } else {
      trackAnalyticsEvent('learn_error', { ...fields, reason: entries.length ? 'link' : 'unavailable' });
    }
  }, [entries, selected, take, notation, placement, hymns.length]);
  const multiple = !!entries?.some((e) => e.hymn !== selected?.hymn);
  const selectedId = selected?.hymn.id;
  useEffect(() => {
    setCollapsed(false);
    if (!selectedId) return;
    const current = page.current?.querySelector<HTMLElement>('.learn-hymn');
    if (!current) return;
    if (multiple) current.querySelector<HTMLElement>('.learn-summary')?.focus({ preventScroll: true });
  }, [selectedId, multiple]);
  const canonical = selected && take && learnLink(base, search, selected, take.doc.recordingId,
    views(take).find((v) => v === notation) ?? initial(take), !hymnId);
  useEffect(() => {
    if (canonical && canonical !== pathname + search) route(canonical, { replace: true, state });
  }, [canonical, pathname, search, route, state]);
  function navigate(entry: Entry, recording: string, view: View) {
    const next = learnLink(base, search, entry, recording, view, !hymnId);
    if (next !== pathname + search) route(next, { state });
  }
  if (!entries) return <>{readerTools?.()}<LoadingSpinner /></>;
  if (!selected && entries.length)
    return <>{readerTools?.()}<p role="status">{words.missingLink}{' '}
      <button className="reader-tool" onClick={() => route(base, { replace: true, state })}>{words.browse}</button>
    </p></>;
  if (!selected)
    return (
      <>{readerTools?.()}<p role="status">
        {words.unavailable}{' '}
        <button className="reader-tool" onClick={() => setRetry((x) => x + 1)}>
          {words.retry}
        </button>
      </p></>
    );
  return (
    <div ref={page} className="learn" dir={isRtl ? 'rtl' : 'ltr'}>
      {multiple && collapsed && readerTools?.()}
      {hymns.map((h) => {
        const choices = entries.filter((e) => e.hymn === h);
        if (!choices.length) return null;
        if (selected.hymn !== h) {
          const first = choices[0];
          const take = first.takes[0];
          const voices = Array.from(
            new Set(
              choices.flatMap((c) =>
                c.takes.map((t) => words.name(t.doc.chanterName) + ' · ' + words[t.doc.language]),
              ),
            ),
          );
          return (
            <section key={h.id} className="learn-closed">
              <h2>
                <button
                  className="learn-summary"
                  aria-expanded={false}
                  onClick={() => {
                    setCollapsed(false);
                    navigate(first, take.doc.recordingId, initial(take));
                  }}
                >
                  <span>{h.displayName}</span>
                  <small>
                    {voices.map((v) => (
                      <bdi key={v}>{v}</bdi>
                    ))}
                  </small>
                </button>
              </h2>
            </section>
          );
        }
        return (
          <Player
            key={h.id}
            readerTools={readerTools}
            choices={choices}
            entry={selected}
            placement={placement}
            collapsed={multiple && collapsed}
            onToggle={() => setCollapsed((value) => !value)}
            multiple={multiple}
            recordingId={take?.doc.recordingId ?? null}
            requested={notation ?? null}
            navigate={navigate}
            languages={languages}
            words={words}
            rtl={isRtl}
          />
        );
      })}
    </div>
  );
}
