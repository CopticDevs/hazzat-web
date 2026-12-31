import { type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { learnLink, readerBase, resolveLink } from './links';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { LanguageContext } from '../LanguageContext';
import { EnvironmentContext } from '../Contexts/Environment/EnvironmentContext';
import { UserSettingsContext } from '../Contexts/UserSettingsContext';
import { trackAnalyticsEvent } from '../analytics';
import { Diagnostics } from './diagnostics';
import { validId } from './discovery';
import { lessonFields, reporter } from './insights';
import LoadingSpinner from '../Components/LoadingSpinner';
import type { IHymnInfo } from '../Providers/HymnsDataProvider/Models/IHymnInfo';
import type { Language, View } from '../../vendor/learning/model';
import { loadEntries, type Entry, type LoadFailure } from './load';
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
  const [result, setResult] = useState<{ entries: Entry[]; failures: LoadFailure[] }>();
  const entries = result?.entries;
  const [collapsed, setCollapsed] = useState(false);
  const [retry, setRetry] = useState(0);
  const words = useMemo(() => labels(isRtl), [isRtl]);
  useEffect(() => {
    const abort = new AbortController();
    setResult(undefined);
    const failures: LoadFailure[] = [];
    loadEntries(hymns, languages, cloudFrontUrl, abort.signal, failures).then((data) => {
      if (abort.signal.aborted) return;
      setResult({ entries: data, failures });
    });
    return () => abort.abort();
  }, [hymns, languages, cloudFrontUrl, retry]);
  const resolved = entries && resolveLink(entries, hymn, sessionSlug, recordingSlug);
  const selected = resolved?.entry;
  const take = resolved?.take;
  const reported = useRef<Entry[]>();
  const retrying = useRef<{ diagnostics: Diagnostics; path: string; attempt: number; recordingId?: string }>();
  const onProgress = useCallback((recordingId: string) => {
    const previous = retrying.current;
    if (!previous) return;
    if (previous.attempt < retry && previous.recordingId === recordingId) previous.diagnostics.recover('unavailable');
    retrying.current = undefined;
  }, [retry]);
  useEffect(() => {
    if (!entries || reported.current === entries) return;
    reported.current = entries;
    const fields = { ...placement, hymn_count: hymns.length };
    if (selected && take) {
      const previous = retrying.current;
      if (previous && previous.path === pathname + search &&
          (!previous.recordingId || previous.recordingId === take.doc.recordingId)) {
        previous.recordingId = take.doc.recordingId;
      } else retrying.current = undefined;
      const view = views(take).find(v => v === notation) ?? initial(take);
      trackAnalyticsEvent('learn_open', { ...fields, ...lessonFields(selected, take, view) });
    } else {
      const candidates = result?.failures.filter(f =>
        (!hymn || f.hymnId === hymn) && (!sessionSlug || f.offer.slug === sessionSlug) &&
        (!recordingSlug || (f.recording ? f.recording.slug === recordingSlug
          : f.offer.recordings.some(rec => rec.slug === recordingSlug))));
      const failed = candidates?.length === 1 ? candidates[0] : undefined;
      const recording = failed?.recording ?? failed?.offer.recordings.find(rec => rec.slug && rec.slug === recordingSlug);
      const known = hymns.find(h => h.id === hymn) ?? (hymns.length === 1 ? hymns[0] : undefined);
      const diagnostics = new Diagnostics(reporter({
        ...fields,
        ...(known && { hymn_id: known.id }),
        ...(failed && { hymn_id: failed.hymnId, learn_lesson: failed.offer.slug || failed.offer.sessionId }),
        ...(recording && { recording_id: recording.id, learn_recording: recording.slug || recording.id }),
        ...(failed?.revisionId && validId(failed.revisionId) && { sync_revision_id: failed.revisionId }),
        ...((notation === 'horizontal' || notation === 'vertical' || notation === 'text') && { learn_notation: notation }),
      }));
      const missingLink = !candidates?.length && entries.length > 0;
      diagnostics.fail({
        reason: missingLink ? 'link' : 'unavailable', learn_impact: 'playback_blocked',
        learn_failure: failed?.failure ?? (missingLink ? 'unresolved_link'
          : candidates?.length ? 'multiple_load_failures' : 'no_eligible_lesson'),
      });
      if (!entries.length) retrying.current = {
        diagnostics, path: pathname + search, attempt: retry, recordingId: recording?.id,
      };
    }
  }, [entries, selected, take, notation, placement, hymns, hymn, sessionSlug, recordingSlug, result, pathname, search, retry]);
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
            onProgress={onProgress}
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
