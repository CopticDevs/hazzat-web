import InvalidAddressMessage from "./InvalidAddressMessage";
import { useContext, useEffect } from "react";
import { Route, Routes } from "react-router-dom";
import { strings } from "../l8n";
import { LanguageContext } from "../LanguageContext";
import LocalizedMessage from "../LocalizedMessage";
import FontInstall7 from "./FontInstall7";
import FontInstallXP from "./FontInstallXP";
import "./HelpPage.css";
import MainPaper, { Size } from "./MainPaper";
import MyNavLink from "./MyNavLink";
import UsingHazzatFont from "./UsingHazzatFont";
import UsingArabicHorizontalHazzatFont from "./UsingArabicHorizontalHazzatFont";
import englishMap from "../images/hazzat-keyboard-map.png";
import arabicMap from "../images/hazzat-arabic-keyboard-map.png";
import UsingVerticalHazzatFont from "./UsingVerticalHazzatFont";
import UsingArabicVerticalHazzatFont from "./UsingArabicVerticalHazzatFont";

function HazzatKeyboardMaps() {
    const layouts = [
        { name: strings.hazzatEnglishKeyboard, image: englishMap },
        { name: strings.hazzatArabicKeyboard, image: arabicMap },
    ];
    return (
        <>
            <h1 className="pageTitle"><LocalizedMessage of="hazzatKeybdMap" /></h1>
            <p><LocalizedMessage of="hazzatMapUsage" /></p>
            {layouts.map(layout => (
                <figure key={layout.image}>
                    <figcaption><strong>{layout.name}</strong></figcaption>
                    <a href={layout.image}>
                        <img src={layout.image} alt={layout.name} style={{ width: "100%", height: "auto" }} />
                    </a>
                </figure>
            ))}
        </>
    );
}

function HelpPage() {
    const { languageProperties } = useContext(LanguageContext);

    useEffect(() => {
        document.title = strings.help + " - hazzat.com";
    }, [languageProperties.localeName]);

    return (
        <MainPaper size={Size.Wide}>
            <Routes>
                <Route path="/" element={
                    <>
                        <h1 className="pageTitle"><LocalizedMessage of="hazzatFontHelp" /></h1>
                        <nav className="help-index" aria-label={strings.hazzatFontHelp}>
                            <h2><LocalizedMessage of="usingTheFonts" /></h2>
                            <h3 id="horizontal-notation-help"><LocalizedMessage of="horizontalNotationHelp" /></h3>
                            <ul aria-labelledby="horizontal-notation-help">
                                <li><MyNavLink to="UsingHazzatFont"><LocalizedMessage of="hazzatEnglishCopticHelpLink" /></MyNavLink></li>
                                <li><MyNavLink to="UsingArabicHorizontalHazzatFont"><LocalizedMessage of="hazzatArabicHelpLink" /></MyNavLink></li>
                            </ul>
                            <h3 id="vertical-notation-help"><LocalizedMessage of="verticalNotationHelp" /></h3>
                            <ul aria-labelledby="vertical-notation-help">
                                <li><MyNavLink to="UsingVerticalHazzatFont"><LocalizedMessage of="hazzatEnglishCopticHelpLink" /></MyNavLink></li>
                                <li><MyNavLink to="UsingArabicVerticalHazzatFont"><LocalizedMessage of="hazzatArabicHelpLink" /></MyNavLink></li>
                            </ul>
                            <h2><LocalizedMessage of="hazzatKeybdMap" /></h2>
                            <ul>
                                <li><MyNavLink to="HazzatKeyboardMap"><LocalizedMessage of="hazzatMapsHelpLink" /></MyNavLink></li>
                            </ul>
                            <h2><LocalizedMessage of="insallingFonts" /></h2>
                            <ul>
                                <li><MyNavLink to="InstallFontWinXP"><LocalizedMessage of="instructionsForWinXP" /></MyNavLink></li>
                                <li><MyNavLink to="InstallFontWin7"><LocalizedMessage of="instructionsForWin7" /></MyNavLink></li>
                            </ul>
                        </nav>
                    </>
                } />
                <Route path={`/InstallFontWinXP`} element={<FontInstallXP />} />
                <Route path={`/InstallFontWin7`} element={<FontInstall7 />} />
                <Route path={`/UsingHazzatFont`} element={<UsingHazzatFont />} />
                <Route path="/UsingArabicHorizontalHazzatFont" element={<UsingArabicHorizontalHazzatFont />} />
                <Route path={`/UsingVerticalHazzatFont`} element={<UsingVerticalHazzatFont />} />
                <Route path="/UsingArabicVerticalHazzatFont" element={<UsingArabicVerticalHazzatFont />} />
                <Route path={`/SmallLetters`} element={<HazzatKeyboardMaps />} />
                <Route path={`/CapitalLetters`} element={<HazzatKeyboardMaps />} />
                <Route path={`/HazzatKeyboardMap`} element={<HazzatKeyboardMaps />} />
                <Route path="*" element={<InvalidAddressMessage />} />
            </Routes>
        </MainPaper >
    );
}

export default HelpPage;
