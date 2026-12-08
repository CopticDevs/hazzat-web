import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
import { LanguageContext } from './LanguageContext';
import { ArabicLanguageProperties, EnglishLanguageProperties, strings } from './l8n';

jest.mock('./Components/Header', () => () => null);
jest.mock('./Components/Footer', () => () => null);
jest.mock('./Components/RouteScroll', () => () => null);

// Keep unexpected errors visible, and fail the test rather than hiding React warnings.
let consoleError: jest.SpyInstance;
beforeEach(() => { consoleError = jest.spyOn(console, 'error'); });
afterEach(() => {
    try {
        cleanup();
        expect(consoleError).not.toHaveBeenCalled();
    } finally {
        consoleError.mockRestore();
        strings.setLanguage('en');
    }
});

describe.each([
    ['/Help/UsingHazzatFont', 'usingTheHazzatFont', 'HazzatFont', 53],
    ['/Help/UsingVerticalHazzatFont', 'usingTheVerticalHazzatFont', 'HazzatFont', 31]
] as const)('%s', (path, title, fontClass, mappingCount) => {
    it.each([EnglishLanguageProperties, ArabicLanguageProperties])('preserves valid markup and examples in $localeName', languageProperties => {
        strings.setLanguage(languageProperties.localeName);
        render(
            <LanguageContext.Provider value={{ languageProperties }}>
                <MemoryRouter initialEntries={[`${path}?lang=${languageProperties.localeName}`]}><App /></MemoryRouter>
            </LanguageContext.Provider>
        );
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(strings[title]);
        expect(screen.queryByText(strings.noContent)).not.toBeInTheDocument();

        const tables = screen.getAllByRole('table');
        expect(tables.length).toBeGreaterThan(1);
        // These selectors assert the markup contract on elements found by their roles.
        screen.getAllByRole('rowgroup').forEach(group => {
            expect(group.matches('table > thead, table > tbody, table > tfoot')).toBe(true);
            within(group).getAllByText(() => true, { selector: ':scope > *' }).forEach(row => {
                expect(row.tagName).toBe('TR');
            });
        });
        [...screen.getAllByRole('columnheader'), ...screen.getAllByRole('cell')].forEach(cell => {
            expect(cell.matches('tr > th, tr > td')).toBe(true);
        });
        screen.getAllByRole('row').forEach(row => {
            expect(row.matches('thead > tr, tbody > tr, tfoot > tr')).toBe(true);
        });
        expect(screen.queryAllByText(() => true, { selector: 'p div' })).toHaveLength(0);
        const mappings = screen.getByRole('table', { name: strings.keyMappings });
        const mappingRows = within(mappings).getAllByRole('row').filter(row => row.matches('tbody > tr'));
        expect(mappingRows).toHaveLength(mappingCount);
        const keys = mappingRows.map(row => within(row).getAllByRole('cell')[0].textContent);
        expect(new Set(keys).size).toBe(mappingCount);
        expect(within(mappings).getAllByRole('columnheader').filter(cell => cell.matches('thead > tr > th'))).toHaveLength(3);
        expect(within(mappings).getAllByText(() => true, { selector: `.${fontClass}` })).toHaveLength(mappingCount);
        expect(screen.getAllByText(() => true, { selector: `#exampleHymn .${fontClass}` }).length).toBeGreaterThan(0);
        expect(screen.getAllByText(() => true, { selector: '#exampleHymn .dirLtr' }).length).toBeGreaterThan(0);
        expect(screen.getAllByText(() => true, { selector: languageProperties.isRtl ? '.padRight' : '.padLeft' }).length).toBeGreaterThan(0);
        expect(screen.getAllByText(() => true, { selector: languageProperties.isRtl ? '.fRight' : '.fLeft' }).length).toBeGreaterThan(0);
        const topicLinks = screen.getAllByRole('link').filter(link => /^#.+/.test(link.getAttribute('href') ?? ''));
        expect(topicLinks.length).toBeGreaterThan(10);
        topicLinks.forEach(link => {
            expect(screen.getAllByText(() => true, { selector: link.getAttribute('href')! }).length).toBeGreaterThan(0);
        });
    });
});

describe.each([EnglishLanguageProperties, ArabicLanguageProperties])("Help in $localeName", languageProperties => {
    const renderHelp = (route: string) => {
        strings.setLanguage(languageProperties.localeName);
        render(
            <LanguageContext.Provider value={{ languageProperties }}>
                <MemoryRouter initialEntries={[route]}><App /></MemoryRouter>
            </LanguageContext.Provider>
        );
    };

    it("groups article links under separate headings", () => {
        renderHelp("/Help");
        const index = within(screen.getByRole("navigation", { name: strings.hazzatFontHelp }));
        expect(index.getByRole("heading", { name: strings.horizontalNotationHelp, level: 3 })).toBeInTheDocument();
        expect(index.getByRole("heading", { name: strings.verticalNotationHelp, level: 3 })).toBeInTheDocument();
        expect(index.getByRole("heading", { name: strings.insallingFonts, level: 2 })).toBeInTheDocument();
        expect(index.getByRole("heading", { name: strings.hazzatKeybdMap, level: 2 })).toBeInTheDocument();
        expect(index.getByRole("link", { name: strings.hazzatEnglishHorizontalHelp })).toHaveAttribute("href", "/Help/UsingHazzatFont");
        expect(index.getByRole("link", { name: strings.hazzatArabicHorizontalLink })).toHaveAttribute("href", "/Help/UsingArabicHorizontalHazzatFont");
        expect(index.getByRole("link", { name: strings.hazzatVerticalHelpLink })).toHaveAttribute("href", "/Help/UsingVerticalHazzatFont");
        expect(index.getByRole("link", { name: strings.hazzatMapsHelpLink })).toHaveAttribute("href", "/Help/HazzatKeyboardMap");
        expect(index.getAllByRole("listitem")).toHaveLength(6);
    });

    it("shows Arabic horizontal notation in the right-to-left direction", () => {
        renderHelp("/Help/UsingArabicHorizontalHazzatFont");
        expect(screen.getByRole("heading", { name: strings.usingArabicHorizontalHazzat, level: 1 })).toBeInTheDocument();
        const table = within(screen.getByRole("table", { name: strings.keyMappings }));
        expect(table.getAllByRole("columnheader")).toHaveLength(4);
        const notes = table.getAllByText(() => true, { selector: ".HazzatAFont" });
        expect(notes).toHaveLength(55);
        notes.forEach(note => expect(note).toHaveAttribute("dir", "rtl"));
        const four = within(table.getByRole("row", { name: name => name.endsWith(" " + strings.fourNotes) })).getAllByRole("cell");
        expect(four[0]).toHaveTextContent("H");
        expect(four[1]).toHaveTextContent("ا");
        expect(screen.getByText("تسز", { selector: "#exampleHymn p[dir=rtl] .HazzatAFont" })).toBeInTheDocument();
    });
});

describe.each([EnglishLanguageProperties, ArabicLanguageProperties])("font downloads in $localeName", languageProperties => {
    it.each([["/Fonts", true], ["/Fonts/HazzatFont", false]])("pauses Hazzat downloads at %s", (route, offersCoptic) => {
        strings.setLanguage(languageProperties.localeName);
        render(
            <LanguageContext.Provider value={{ languageProperties }}>
                <MemoryRouter initialEntries={[route]}><App /></MemoryRouter>
            </LanguageContext.Provider>
        );
        expect(screen.getByText(strings.hazzatDownloadsUnavailable)).toBeInTheDocument();
        const downloads = screen.getAllByRole("link").map(link => link.getAttribute("href"));
        expect(downloads).not.toContain("/downloads/Hazzat_v1_10a.zip");
        expect(downloads).not.toContain("/downloads/Hazzat_v2_0.zip");
        expect(downloads.includes("/downloads/copticfonts.zip")).toBe(offersCoptic);
    });
});

it.each(["/Help/HazzatKeyboardMap", "/Help/SmallLetters", "/Help/CapitalLetters"])(
    "offers both Hazzat 2.0 keyboard maps at %s",
    path => {
        strings.setLanguage("en");
        render(
            <LanguageContext.Provider value={{ languageProperties: EnglishLanguageProperties }}>
                <MemoryRouter initialEntries={[path]}><App /></MemoryRouter>
            </LanguageContext.Provider>
        );
        for (const name of [strings.hazzatEnglishKeyboard, strings.hazzatArabicKeyboard]) {
            const picture = screen.getByRole("img", { name });
            expect(screen.getByRole("link", { name })).toHaveAttribute("href", picture.getAttribute("src"));
        }
    }
);
