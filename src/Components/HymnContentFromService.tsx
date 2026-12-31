import { useEligible } from "../learn/useEligible";
import { lazy, Suspense, type ReactNode, useMemo, useContext, useEffect, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { EnvironmentContext } from "../Contexts/Environment/EnvironmentContext";
import { strings } from "../l8n";
import { LanguageContext } from "../LanguageContext";
import { HymnsDataProvider } from "../Providers/HymnsDataProvider/HymnsDataProvider";
import { ISeasonInfo } from "../Providers/HymnsDataProvider/Models/ISeasonInfo";
import { IServiceInfo } from "../Providers/HymnsDataProvider/Models/IServiceInfo";
import { StringMap } from "../Types/StringMap";
import BreadCrumb from "./BreadCrumb";
import ReaderContents from "./ReaderContents";
import ContentLoadError from "./ContentLoadError";
import { useReaderSettings } from "./UserSettingsChanger";
import ContentPageSettingPane from "./ContentPageSettingPane";
import FormatBar from "./FormatBar";
import HymnNavigation from "./HymnNavigation";
import InvalidAddressMessage from "./InvalidAddressMessage";
import LoadingSpinner from "./LoadingSpinner";

const Learn = lazy(() => import("../learn/Learn"));
export default function HymnContentFromService({ seasonInfo, learn }: { seasonInfo: ISeasonInfo; learn?: boolean }) {
    const { seasonId = "", serviceId = "", hymnId, formatId: routeFormat = "" } = useParams();
    const formatId = learn ? "learn" : routeFormat;
    const { key: locationKey, state } = useLocation();
    const { languageProperties } = useContext(LanguageContext);
    const { environmentProperties } = useContext(EnvironmentContext);
    const eligible = useEligible();
    const settings = useReaderSettings();
    const [service, setService] = useState<IServiceInfo>();
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        let active = true;
        setLoading(true);
        setFailed(false);
        const provider = new HymnsDataProvider(languageProperties.localeName, environmentProperties.baseUrl, environmentProperties.cloudFrontUrl);
        provider.getService(seasonId, serviceId).then(response => {
            if (active) setService(response);
        }).catch(() => { if (active) setFailed(true); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [seasonId, serviceId, languageProperties.localeName, environmentProperties.baseUrl, environmentProperties.cloudFrontUrl, retry]);

    const formatNames = [strings.textFormatName, strings.hazzatFormatName, strings.verticalHazzatFormatName,
        strings.musicFormatName, strings.audioFormatName, strings.videoFormatName, strings.informationFormatName];
    const formatName = learn ? (languageProperties.isRtl ? "تعلّم" : "Learn") : /^[1-7]$/.test(formatId) ? formatNames[Number(formatId) - 1] : undefined;
    const hymns = [...(service?.hymns ?? [])].sort((a, b) => a.order - b.order);
    const selectedHymn = hymnId ? hymns.find(h => h.id === hymnId) : undefined;
    const title = selectedHymn?.displayName ?? service?.displayName;
    useEffect(() => {
        document.title = loading || !service ? "hazzat.com" : `${seasonInfo.displayName} - ${service.displayName}${selectedHymn ? `: ${selectedHymn.displayName}` : ""} (${formatName}) - hazzat.com`;
    }, [loading, service, selectedHymn, seasonInfo.displayName, formatName]);

    const learnHymns = useMemo(() => (service?.hymns ?? []).filter(h => (!hymnId || h.id === hymnId) && eligible(h)), [service, hymnId, eligible]);
    if (loading) return <LoadingSpinner />;
    if (failed) return <ContentLoadError retry={() => setRetry(value => value + 1)} />;
    if (!service || !formatName || (hymnId && !selectedHymn)) return <InvalidAddressMessage />;

    const shownHymns = hymnId ? [selectedHymn!] : hymns;
    const servicePath = `/seasons/${seasonId}/services/${serviceId}`;
    const formatsMap: StringMap<string | undefined> = {};
    for (const hymn of shownHymns) {
        if (eligible(hymn)) formatsMap.learn = servicePath + (hymnId ? `/hymns/${hymnId}` : "") + "/learn";
        for (const format of hymn.formats ?? []) {
            formatsMap[format.id] = `${servicePath}${hymnId ? `/hymns/${hymnId}` : ""}/formats/${format.id}`;
        }
    }
    if (!learn && !formatsMap[formatId]) return <InvalidAddressMessage />;

    const readerTools = (controls?: ReactNode) => (
        <ContentPageSettingPane>
            {controls}
            {hymns.length > 1 && <HymnNavigation key={locationKey} hymns={hymns} hymnId={hymnId}
                servicePath={servicePath} serviceName={service.displayName} seasonName={seasonInfo.displayName} formatId={formatId} />}
            {settings.button}
        </ContentPageSettingPane>
    );
    const fromCatalog = learn && selectedHymn && typeof state?.learnQuery === "string";
    return <>
        <BreadCrumb items={fromCatalog ? [
            { title: strings.learn, path: "/Learn" },
            ...(state.learnQuery ? [{
                title: languageProperties.isRtl ? "نتائج البحث" : "Search results",
                path: "/Learn?q=" + encodeURIComponent(state.learnQuery)
            }] : [
                { title: seasonInfo.displayName, path: `/Learn/${seasonId}` },
                { title: service.displayName, path: `/Learn/${seasonId}/${serviceId}` }
            ]),
            { title: selectedHymn.displayName }
        ] : [
            { title: strings.seasons, path: "/Seasons" },
            { title: seasonInfo.displayName, path: `/Seasons/${seasonId}` },
            { title: selectedHymn ? `${service.displayName}: ${selectedHymn.displayName}` : service.displayName }
        ]} />
        {settings.dialog}
        {!learn && readerTools()}
        <FormatBar title={title ?? service.displayName} formatsMap={formatsMap} activeFormatId={formatId} />
        <div data-hymn-reader={hymnId ? "" : undefined}>
            {learn ? <Suspense fallback={<LoadingSpinner />}><Learn key={servicePath + hymnId} hymns={learnHymns} readerTools={readerTools} /></Suspense> :
            <ReaderContents
                availability={!selectedHymn ? undefined : eligible(selectedHymn) ? 'available'
                    : selectedHymn.learning?.offers.length ? 'other_languages' : 'none'}
                key={`${seasonId}/${serviceId}/${hymnId ?? ""}/${formatId}`} formatId={formatId}
                view={{ view_type: hymnId ? "hymn" : "service", season_id: seasonId, service_id: serviceId, hymn_id: hymnId }}
                entries={shownHymns.flatMap(hymn => {
                    const format = hymn.formats?.find(f => f.id === formatId);
                    return format ? [{ id: hymn.id, title: hymn.displayName, variations: format.variations ?? [] }] : [];
                })} />}
        </div>
    </>;
}
