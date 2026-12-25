import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LanguageContext } from '../LanguageContext';
import { EnvironmentContext } from '../Contexts/Environment/EnvironmentContext';
import { UserSettingsContext } from '../Contexts/UserSettingsContext';
import { trackAnalyticsEvent } from '../analytics';
import LoadingSpinner from '../Components/LoadingSpinner';
import type { IHymnInfo } from '../Providers/HymnsDataProvider/Models/IHymnInfo';
import type { Language, View } from '../../vendor/learning/model';
import { loadEntries, type Entry } from './load';
import { labels } from './labels';
import Player, { initial } from './Player';
import { views } from '../../vendor/learning/practice';
import './Learn.css';

export default function Learn({ hymns }: { hymns: IHymnInfo[] }) {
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
  const [params, setParams] = useSearchParams();
  const [entries, setEntries] = useState<Entry[]>();
  const [retry, setRetry] = useState(0);
  const words = useMemo(() => labels(isRtl), [isRtl]);
  useEffect(() => {
    const abort = new AbortController();
    setEntries(undefined);
    loadEntries(hymns, languages, cloudFrontUrl, abort.signal).then((data) => {
      if (abort.signal.aborted) return;
      setEntries(data);
      trackAnalyticsEvent(data.length ? 'learn_open' : 'learn_error', { hymn_count: hymns.length });
    });
    return () => abort.abort();
  }, [hymns, languages, cloudFrontUrl, retry]);
  const selected =
    entries?.find(
      (e) =>
        e.offer.sessionId === params.get('session') &&
        (!params.has('hymn') || e.hymn.id === params.get('hymn')),
    ) ?? entries?.[0];
  const multiple = !!entries?.some((e) => e.hymn !== selected?.hymn);
  useEffect(() => {
    if (!entries?.length) return;
    const current = page.current?.querySelector<HTMLElement>('.learn-hymn:not(.inactive)');
    if (current && current.getBoundingClientRect().top > window.innerHeight * 0.4)
      current.scrollIntoView({ block: 'start' });
  }, [entries]);
  // Keep a shareable, stable initial view even when a later choice changes the preference.
  useEffect(() => {
    if (!selected) return;
    const take =
      selected.takes.find((t) => t.doc.recordingId === params.get('recording')) ?? selected.takes[0];
    const view = views(take).find((v) => v === params.get('view')) ?? initial(take);
    const next = selection(params, selected, take.doc.recordingId, view, multiple);
    if (next.toString() !== params.toString()) setParams(next, { replace: true });
  }, [selected, params, setParams, multiple]);
  function navigate(entry: Entry, recording: string, view: View) {
    const next = selection(params, entry, recording, view, multiple);
    if (next.toString() !== params.toString()) setParams(next);
  }
  if (!entries) return <LoadingSpinner />;
  if (!selected)
    return (
      <p role="status">
        {words.unavailable}{' '}
        <button className="reader-tool" onClick={() => setRetry((x) => x + 1)}>
          {words.retry}
        </button>
      </p>
    );
  return (
    <div ref={page} className="learn" dir={isRtl ? 'rtl' : 'ltr'}>
      {hymns.map((h) => {
        const choices = entries.filter((e) => e.hymn === h);
        if (!choices.length) return null;
        const active = selected.hymn === h;
        return (
          <Player
            key={h.id}
            choices={choices}
            entry={active ? selected : choices[0]}
            active={active}
            multiple={multiple}
            recordingId={active ? params.get('recording') : null}
            requested={active ? params.get('view') : null}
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

function selection(params: URLSearchParams, entry: Entry, recording: string, view: View, multiple: boolean) {
  const next = new URLSearchParams(params);
  if (multiple) next.set('hymn', entry.hymn.id);
  else next.delete('hymn');
  next.set('session', entry.offer.sessionId);
  next.set('recording', recording);
  next.set('view', view);
  return next;
}
