/** Add line-break hints only to the reader DOM. The source HTML stays reusable.
 * Font runs alternate lyrics and their marks, sometimes across nested spans.
 * A space inside a run (e.g. A A) advances zero-width notes and must not wrap. */
export function wrapNotation(root: HTMLElement) {
    type Position = { node: Text; offset: number };
    const edits: (Position & { value: string })[] = [];
    const gap: Position[] = [];
    let lyric: Position | undefined;
    let hasMark = false;
    let previous = '';

    function reset() {
        gap.length = 0;
        lyric = undefined;
        hasMark = false;
        previous = '';
    }

    function scan(node: Text, notation: boolean) {
        const text = node.data;
        for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            if (ch === '\u200b') { reset(); continue; }
            if (ch === '\u2060') { previous = ch; continue; }
            if (/[ \t\r\n\u00a0]/.test(ch)) {
                gap.push({ node, offset: i });
            } else {
                if (notation) {
                    // Only break before a new lyric fragment with its own notes.
                    // Keep an unmarked final consonant (such as the f in rof).
                    if (lyric && hasMark) edits.push({ ...lyric, value: '\u200b' });
                    if (lyric || hasMark) {
                        for (const pos of gap) {
                            if (pos.node.data[pos.offset] === ' ') edits.push({ ...pos, value: '\u00a0' });
                        }
                    }
                    if (!lyric && hasMark && /[-/]/.test(previous)) {
                        edits.push({ node, offset: i, value: '\u2060' });
                    }
                    hasMark = true;
                    lyric = undefined;
                } else if (!lyric || gap.length) {
                    lyric = { node, offset: i };
                    if (ch === '\u200b') { reset(); continue; }
            if (ch === '\u2060') { previous = ch; continue; }
            if (/[ \t\r\n]/.test(previous)) hasMark = false;
                }
                gap.length = 0;
            }
            previous = ch;
        }
    }

    function visit(element: Element, inherited: boolean) {
        if (element.matches('br,p,div,li,td,hr')) reset();
        if (element.matches('.comment,script,style,pre')) { reset(); return; }
        const notation = element.matches('.HazzatFont,.HazzatAFont,.hazzat-text') ||
            /font-family\s*:\s*['"]?Hazzat(?: Arabic)?['"]?\s*(?:[,;]|$)/i.test(element.getAttribute('style') || '') ||
            (inherited && !element.matches('.CopticFont,.EnglishFont,.ArabicFont'));
        element.childNodes.forEach(child => {
            if (child instanceof Text) scan(child, notation);
            else if (child instanceof Element) visit(child, notation);
        });
        if (element.matches('p,div,li,td')) reset();
    }

    visit(root, false);
    for (const { node, offset, value } of edits.reverse()) {
        node.replaceData(offset, value === '\u00a0' ? 1 : 0, value);
    }
}
