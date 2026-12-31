import { useContext, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { faChevronLeft, faChevronRight, faSearch } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import BreadCrumb from '../Components/BreadCrumb';
import ContentLoadError from '../Components/ContentLoadError';
import LoadingSpinner from '../Components/LoadingSpinner';
import MainPaper, { Size } from '../Components/MainPaper';
import MyNavLink from '../Components/MyNavLink';
import { useReaderSettings } from '../Components/UserSettingsChanger';
import { EnvironmentContext } from '../Contexts/Environment/EnvironmentContext';
import { UserSettingsContext } from '../Contexts/UserSettingsContext';
import { LanguageContext } from '../LanguageContext';
import { HymnsDataProvider } from '../Providers/HymnsDataProvider/HymnsDataProvider';
import { localizedName } from '../Providers/HymnsDataProvider/SharedContent';
import { groupLessons, searchLessons, sessionCount, type CatalogName, type LearnCatalog, type Lesson } from './catalog';
import { labels } from './labels';
import './LearnPage.css';

export default function LearnPage() {
  const { languageProperties: { isRtl, localeName } } = useContext(LanguageContext);
  const { environmentProperties: { baseUrl, cloudFrontUrl } } = useContext(EnvironmentContext);
  const { userSettings: { contentLanguages } } = useContext(UserSettingsContext);
  const settings = useReaderSettings();
  const { seasonId, serviceId } = useParams();
  const [params, setParams] = useSearchParams();
  const query = seasonId ? '' : params.get('q') ?? '';
  const [catalog, setCatalog] = useState<LearnCatalog>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt(n => n + 1);
  const w = labels(isRtl);
  const name = (item: CatalogName) => localizedName(item, localeName);
  const searchLabel = isRtl ? 'ابحث عن لحن' : 'Search hymns';

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setCatalog(undefined);
    setFailed(false);
    new HymnsDataProvider(localeName, baseUrl, cloudFrontUrl).getLearnCatalog(signal)
      .then(data => { if (!signal.aborted) setCatalog(data); })
      .catch(() => { if (!signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [localeName, baseUrl, cloudFrontUrl, attempt]);

  const languages = contentLanguages.map(l => l.toLowerCase());
  const all = (catalog?.items ?? []).map(item => ({
    ...item, offers: item.offers.filter(o => languages.includes(o.language)),
  })).filter(item => item.offers.length);
  const inSeason = seasonId ? all.filter(i => i.season.id === seasonId) : all;
  const items = serviceId ? inSeason.filter(i => i.service.id === serviceId) : inSeason;
  const season = seasonId && inSeason[0]?.season;
  const service = serviceId && items[0]?.service;
  const title = service ? name(service) : season ? name(season) : w.learn;
  useEffect(() => { document.title = title + ' - hazzat.com'; }, [title]);

  function row(to: string, label: string, detail?: string, count?: number) {
    return (
      <li key={to}>
        <MyNavLink to={to} state={count === undefined ? { learnQuery: query } : undefined}>
          <span><bdi>{label}</bdi>{detail && <small>{detail}</small>}</span>
          {count !== undefined && <strong>{w.number(count)}</strong>}
          <FontAwesomeIcon icon={isRtl ? faChevronLeft : faChevronRight} aria-hidden="true" />
        </MyNavLink>
      </li>
    );
  }
  function lesson(item: Lesson, placement = false) {
    const { season, service, hymn, offers } = item;
    const to = `/Seasons/${season.id}/services/${service.id}/hymns/${hymn.id}/learn`;
    const detail = Array.from(new Set(offers.map(o => w[o.language]))).join(' · ');
    return row(to, placement ? name(season) + ' · ' + name(service) : name(hymn), detail);
  }
  function browse() {
    if (query.trim()) {
      const groups = searchLessons(all, query);
      return groups.length ? groups.map(group => (
        <section key={group[0].hymn.id}>
          <h2><bdi>{name(group[0].hymn)}</bdi></h2>
          <ul>{group.map(item => lesson(item, true))}</ul>
        </section>
      )) : <p role="status">{isRtl ? 'لم يتم العثور على ألحان' : 'No hymns found'}</p>;
    }
    if (serviceId) return <ul>{items.map(item => lesson(item))}</ul>;
    const by = seasonId ? 'service' : 'season';
    return <>
      <div className="catalog-columns">
        <span>{seasonId ? (isRtl ? 'الخدمات' : 'Services') : (isRtl ? 'المواسم' : 'Seasons')}</span>
        <span>{isRtl ? 'الدروس' : 'Lessons'}</span>
      </div>
      <ul>{groupLessons(items, by).map(group => {
        const target = group[0][by];
        const to = seasonId ? `/Learn/${seasonId}/${target.id}` : `/Learn/${target.id}`;
        return row(to, name(target), undefined, sessionCount(group));
      })}</ul>
    </>;
  }
  return (
    <MainPaper size={Size.Wide}>
      <div className="learn-catalog" dir={isRtl ? 'rtl' : 'ltr'}>
        {seasonId && <BreadCrumb items={[
          { title: w.learn, path: '/Learn' },
          ...(season && serviceId ? [{ title: name(season), path: '/Learn/' + season.id }] : []),
          ...(items.length ? [{ title }] : []),
        ]} />}
        <div className="catalog-title">
          <h1>{title}</h1>
          {settings.button}
        </div>
        {settings.dialog}
        {failed ? <ContentLoadError retry={retry} /> : !catalog ? <LoadingSpinner /> : <>
          {catalog.partial && <div role="alert">
            {isRtl ? 'تعذّر تحميل بعض الألحان.' : 'Some hymns could not be loaded.'}{' '}
            <button className="reader-tool" onClick={retry}>{w.retry}</button>
          </div>}
          {!items.length ? <p role="status">
            {catalog.partial ? null : w.unavailable}
          </p> : <>
            {!seasonId && <label className="catalog-search">
              <FontAwesomeIcon icon={faSearch} aria-hidden="true" />
              <input type="search" aria-label={searchLabel} placeholder={searchLabel} value={query}
                onChange={e => {
                  const next = new URLSearchParams(params);
                  if (e.target.value) next.set('q', e.target.value);
                  else next.delete('q');
                  setParams(next, { replace: true, state: { learnSearch: true } });
                }} />
            </label>}
            {browse()}
          </>}
        </>}
      </div>
    </MainPaper>
  );
}
