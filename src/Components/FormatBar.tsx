import { useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { trackAnalyticsEvent } from '../analytics';
import { StringMap } from "../Types/StringMap";
import { strings } from "../l8n";
import FormatOptionMenuItem from "./FormatOptionMenuItem";
import MyNavLink from "./MyNavLink";
import { getFormatLinks } from "./formatLinks";
import "./FormatBar.css";

interface Props { title: string; formatsMap: StringMap<string | undefined>; activeFormatId?: string }
export default function FormatBar({ title, formatsMap, activeFormatId }: Props) {
    const options = getFormatLinks(formatsMap);
    const bar = useRef<HTMLElement>(null);
    const { seasonId, serviceId, hymnId } = useParams();
    const seen = useRef<string>();
    const learn = formatsMap.learn;
    useEffect(() => {
        const target = bar.current?.querySelector('[data-learn-link]');
        if (!target || !seasonId || !serviceId || !learn || activeFormatId === 'learn' ||
            typeof IntersectionObserver === 'undefined') return;
        const key = learn + '/' + activeFormatId;
        const observer = new IntersectionObserver(entries => {
            if (seen.current === key || !entries.some(entry => entry.isIntersecting)) return;
            seen.current = key;
            observer.disconnect();
            trackAnalyticsEvent('learn_impression', {
                season_id: seasonId, service_id: serviceId, ...(hymnId && { hymn_id: hymnId }),
                learn_entry: hymnId ? 'hymn' : 'service', learn_availability: 'available',
            });
        });
        observer.observe(target);
        return () => observer.disconnect();
    }, [activeFormatId, learn, seasonId, serviceId, hymnId]);
    return <nav ref={bar} className="format-bar" aria-label={strings.formats}>
        <div className="format-links">
        {options.map(option => <MyNavLink key={option.id} to={option.navLink}
            {...(option.id === 'learn' && { 'data-learn-link': true, state: { learnSource: 'reader' } })}
            aria-current={activeFormatId === option.id ? "page" : false}>
            <FormatOptionMenuItem formatId={option.id} title={title} fullFormatId={option.navLink} isActive={activeFormatId === option.id} />
        </MyNavLink>)}
        </div>
    </nav>;
}
