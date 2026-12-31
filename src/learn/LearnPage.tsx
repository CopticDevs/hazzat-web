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

  function lessonPath({ season, service, hymn }: Lesson) {
    return `/Seasons/${season.id}/services/${service.id}/hymns/${hymn.id}/learn`;
  }
  function placement({ season, service }: Lesson) {
    return name(season) + ' · ' + name(service);
  }
  function recordingLanguages({ offers }: Lesson) {
    return Array.from(new Set(offers.map(o => w[o.language]))).join(' · ');
  }
  const arrow = <FontAwesomeIcon icon={isRtl ? faChevronLeft : faChevronRight} aria-hidden="true" />;
  function lesson([first, ...others]: Lesson[]) {
    const available = recordingLanguages(first);
    const to = lessonPath(first);
    return (
      <li key={to}>
        <MyNavLink to={to} state={{ learnQuery: query }}>
          <span>
            <bdi>{name(first.hymn)}</bdi>
            <small>{query.trim() && placement(first) + ' · '}{available}</small>
          </span>
          {arrow}
        </MyNavLink>
        {others.length > 0 && <div className="catalog-alternates">
          <span>{isRtl ? 'أيضًا في' : 'Also in'}</span>
          {others.map(item => {
            const path = lessonPath(item);
            const langs = recordingLanguages(item);
            return <MyNavLink key={path} to={path} state={{ learnQuery: query }}>
              <bdi>{placement(item)}{langs !== available && ' · ' + langs}</bdi>
            </MyNavLink>;
          })}
        </div>}
      </li>
    );
  }
  function browse() {
    if (query.trim()) {
      const groups = searchLessons(all, query);
      return groups.length ? <ul>{groups.map(lesson)}</ul> : <p role="status">{isRtl ? 'لم يتم العثور على ألحان' : 'No hymns found'}</p>;
    }
    if (serviceId) return <ul>{items.map(item => lesson([item]))}</ul>;
    const by = seasonId ? 'service' : 'season';
    return <>
      <div className="catalog-columns">
        <span>{seasonId ? (isRtl ? 'الخدمات' : 'Services') : (isRtl ? 'المواسم' : 'Seasons')}</span>
        <span>{isRtl ? 'الدروس' : 'Lessons'}</span>
      </div>
      <ul>{groupLessons(items, by).map(group => {
        const target = group[0][by];
        const to = seasonId ? `/Learn/${seasonId}/${target.id}` : `/Learn/${target.id}`;
        return <li key={to}>
          <MyNavLink to={to}>
            <span><bdi>{name(target)}</bdi></span>
            <strong>{w.number(sessionCount(group))}</strong>
            {arrow}
          </MyNavLink>
        </li>;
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
