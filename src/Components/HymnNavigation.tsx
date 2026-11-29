import { faListUl } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { strings } from "../l8n";
import { IHymnInfo } from "../Providers/HymnsDataProvider/Models/IHymnInfo";
import { getFormatLinks } from "./formatLinks";
import MyNavLink from "./MyNavLink";
import "./HymnNavigation.css";

interface Props {
    hymns: IHymnInfo[];
    hymnId?: string;
    formatId: string;
    servicePath: string;
    serviceName: string;
    seasonName: string;
}

export default function HymnNavigation({ hymns, hymnId, formatId, servicePath, serviceName, seasonName }: Props) {
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const panel = useRef<HTMLElement>(null);
    const panelId = useId();
    const titleId = useId();
    const current = hymns.findIndex(hymn => hymn.id === hymnId);

    function close() {
        setOpen(false);
        trigger.current?.focus({ preventScroll: true });
    }

    useLayoutEffect(() => {
        if (!open || !panel.current || !trigger.current) return;
        const region = panel.current;
        const toolbar = trigger.current.closest(".reader-tools")!;
        const position = () => {
            const { top, bottom } = toolbar.getBoundingClientRect();
            const above = top - 12;
            const below = window.innerHeight - bottom - 12;
            const opensAbove = below < 300 && above > below;
            region.dataset.placement = opensAbove ? "above" : "below";
            region.style.maxBlockSize = `${Math.max(0, opensAbove ? above : below)}px`;
        };
        position();
        window.addEventListener("resize", position);
        window.addEventListener("scroll", position, { passive: true });
        const list = region.querySelector("ul")!;
        const initial = list.querySelector<HTMLElement>("[aria-current='page']") ??
            list.querySelector<HTMLElement>("a, [data-unavailable]");
        if (initial) {
            initial.focus({ preventScroll: true });
            if (initial.offsetTop + initial.offsetHeight > list.clientHeight) {
                list.scrollTop = initial.offsetTop - list.clientHeight / 2;
            }
        }
        return () => {
            window.removeEventListener("resize", position);
            window.removeEventListener("scroll", position);
        };
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const dismissOutside = (event: PointerEvent) => {
            if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
        };
        document.addEventListener("pointerdown", dismissOutside);
        return () => document.removeEventListener("pointerdown", dismissOutside);
    }, [open]);

    function destination(hymn: IHymnInfo) {
        const formats = getFormatLinks(Object.fromEntries((hymn.formats ?? []).map(format =>
            [format.id, `${servicePath}/hymns/${hymn.id}/formats/${format.id}`])));
        return formats.find(format => format.id === formatId)?.navLink ?? formats[0]?.navLink;
    }

    function step(direction: "previous" | "next", hymn?: IHymnInfo) {
        const label = direction === "previous" ? strings.previousHymn : strings.nextHymn;
        const link = hymn && destination(hymn);
        const content = <><span className="hymn-navigation-arrow" aria-hidden="true" />
            <span>{label}{hymn && <small><bdi>{hymn.displayName}</bdi></small>}</span></>;
        return link
            ? <MyNavLink className={`hymn-navigation-step ${direction}`} to={link}
                state={{ focusHymnHeading: true }}>{content}</MyNavLink>
            : <span className={`hymn-navigation-step ${direction}`} role="link" aria-disabled="true">{content}</span>;
    }

    return <div className="hymn-navigation" ref={root}
        onBlur={event => {
            if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        }}
        onKeyDown={event => {
            if (open && event.key === "Escape") {
                event.stopPropagation();
                event.preventDefault();
                close();
            }
        }}>
        <button className="reader-tool hymn-navigation-trigger" type="button" ref={trigger}
            aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
            <FontAwesomeIcon icon={faListUl} aria-hidden="true" /> {strings.hymns}
        </button>
        <section className="hymn-navigation-panel" id={panelId} aria-labelledby={titleId} ref={panel} hidden={!open}>
            {open && <>
                <div className="hymn-navigation-header">
                    <div><strong id={titleId}><bdi>{serviceName}</bdi></strong><small><bdi>{seasonName}</bdi></small></div>
                    <button type="button" className="hymn-navigation-close" aria-label={strings.close} onClick={close}>×</button>
                </div>
                <ul className="hymn-navigation-list" aria-label={strings.serviceHymns}>
                    {hymns.map((hymn, index) => {
                        const link = destination(hymn);
                        const label = <bdi>{hymn.displayName}</bdi>;
                        return <li key={hymn.id} aria-current={index === current ? "page" : undefined}
                            tabIndex={index === current ? -1 : undefined}>
                            {index === current
                                ? <span>{label}<small>{strings.currentHymn}</small></span>
                                : link
                                    ? <MyNavLink to={link} state={{ focusHymnHeading: true }}>{label}</MyNavLink>
                                    : <span aria-disabled="true" data-unavailable tabIndex={-1}>{label}<small>{strings.hymnUnavailable}</small></span>}
                        </li>;
                    })}
                </ul>
                {current >= 0 && <nav className="hymn-navigation-pager" aria-label={strings.serviceHymns}>
                    {step("previous", hymns[current - 1])}
                    {step("next", hymns[current + 1])}
                </nav>}
            </>}
        </section>
    </div>;
}
