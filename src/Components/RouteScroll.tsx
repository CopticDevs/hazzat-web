import { readerBase } from '../learn/links';
import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/** New routes start at the reader heading; Back restores the saved reading position. */
export default function RouteScroll() {
    const { key, pathname, hash, state } = useLocation();
    const action = useNavigationType();
    const lastPath = useRef<string>();
    const positions = useRef(new Map<string, number>());
    useEffect(() => {
        const restoration = window.history.scrollRestoration;
        window.history.scrollRestoration = "manual";
        return () => { window.history.scrollRestoration = restoration; };
    }, []);
    useEffect(() => {
        const sameReader = lastPath.current !== undefined && readerBase(lastPath.current) === readerBase(pathname) && readerBase(pathname).endsWith('/learn');
        const editingSearch = action === "REPLACE" && state?.learnSearch && pathname === lastPath.current;
        lastPath.current = pathname;
        if (hash || sameReader) return;
        const returning = action === "POP" && positions.current.has(key);
        const focusHymnHeading = action === "PUSH" && state?.focusHymnHeading === true;
        const target = returning ? positions.current.get(key)! : 0;
        let frame: number;
        let observer: ResizeObserver | undefined;
        let headingObserver: MutationObserver | undefined;
        // Content may load after navigation; keep restoring only until it can fit.
        const restore = () => {
            window.scrollTo({ top: target, behavior: "auto" });
            if (document.documentElement.scrollHeight - window.innerHeight >= target) observer?.disconnect();
        };
        if (returning && typeof ResizeObserver !== "undefined") {
            observer = new ResizeObserver(restore); observer.observe(document.body);
        }
        frame = window.requestAnimationFrame(() => {
            if (editingSearch) return;
            restore();
            const main = document.getElementById("main-content");
            if (!main || action === "POP") return;
            main.focus({ preventScroll: true });
            if (!focusHymnHeading) return;
            const focusHeading = () => {
                const heading = main.querySelector<HTMLElement>("[data-hymn-reader] :is(.content-heading h2, section h3)");
                if (!heading) return false;
                headingObserver?.disconnect();
                heading.tabIndex = -1;
                heading.focus({ preventScroll: true });
                heading.scrollIntoView?.({ block: "start" });
                return true;
            };
            if (!focusHeading()) {
                headingObserver = new MutationObserver(focusHeading);
                headingObserver.observe(main, { childList: true, subtree: true });
            }
        });
        const stop = () => { observer?.disconnect(); headingObserver?.disconnect(); window.cancelAnimationFrame(frame); };
        window.addEventListener("wheel", stop, { once: true });
        window.addEventListener("touchstart", stop, { once: true });
        window.addEventListener("keydown", stop, { once: true });
        const timeout = window.setTimeout(stop, 10000);
        const save = () => positions.current.set(key, window.scrollY);
        window.addEventListener("scroll", save, { passive: true });
        return () => {
            stop(); window.removeEventListener("wheel", stop); window.removeEventListener("touchstart", stop);
            window.removeEventListener("scroll", save); window.removeEventListener("keydown", stop); window.clearTimeout(timeout);
        };
    }, [key, pathname, hash, action, state]);
    return null;
}
