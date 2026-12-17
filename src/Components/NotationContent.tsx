import { CSSProperties, useLayoutEffect, useRef } from "react";
import { wrapNotation } from "./notationWrap";
import { strings } from "../l8n";

/** Direction belongs to the scroll container as well as its content, so overflowing
 * RTL glyph runs remain reachable without splitting encoded musical groups. */
export default function NotationContent({ content, language, style }: { content: string; language: 'en' | 'ar'; style: CSSProperties }) {
    const container = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        if (container.current) wrapNotation(container.current);
    }, [content]);

    return <div ref={container} className="notation-scroll" dir={language === 'ar' ? 'rtl' : 'ltr'} lang={language}
        role="region" tabIndex={0} aria-label={strings.notationScroll} style={style} dangerouslySetInnerHTML={{ __html: content }} />;
}
