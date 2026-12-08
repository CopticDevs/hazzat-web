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
import englishMap from "../images/hazzat-keyboard-map.png";
import arabicMap from "../images/hazzat-arabic-keyboard-map.png";
import UsingVerticalHazzatFont from "./UsingVerticalHazzatFont";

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
    const langClassName = languageProperties.isRtl ? "padRight" : "padLeft";

    useEffect(() => {
        document.title = strings.help + " - hazzat.com";
    }, [languageProperties.localeName]);

    return (
        <MainPaper size={Size.Wide}>
            <Routes>
                <Route path="/" element={
                    <>
                        <h1 className="pageTitle"><LocalizedMessage of="hazzatFontHelp" /></h1>
                        <div><LocalizedMessage of="insallingFonts" /></div>
                        <div className={langClassName}>
                            <strong><MyNavLink to="InstallFontWinXP"><LocalizedMessage of="instructionsForWinXP" /></MyNavLink></strong>
                        </div>
                        <div className={langClassName}>
                            <strong><MyNavLink to="InstallFontWin7"><LocalizedMessage of="instructionsForWin7" /></MyNavLink></strong>
                        </div>
                        <div><LocalizedMessage of="usingTheFonts" /></div>
                        <div className={langClassName}>
                            <strong><MyNavLink to="UsingHazzatFont"><LocalizedMessage of="usingTheHazzatFont" /></MyNavLink></strong>
                        </div>
                        <div className={langClassName}>
                            <strong><MyNavLink to="UsingVerticalHazzatFont"><LocalizedMessage of="usingTheVerticalHazzatFont" /></MyNavLink></strong>
                        </div>
                        <div><LocalizedMessage of="hazzatKeybdMap" /></div>
                        <div className={langClassName}>
                            <strong><MyNavLink to="HazzatKeyboardMap"><LocalizedMessage of="keyboardMap" /></MyNavLink></strong>
                        </div>
                    </>
                } />
                <Route path={`/InstallFontWinXP`} element={<FontInstallXP />} />
                <Route path={`/InstallFontWin7`} element={<FontInstall7 />} />
                <Route path={`/UsingHazzatFont`} element={<UsingHazzatFont />} />
                <Route path={`/UsingVerticalHazzatFont`} element={<UsingVerticalHazzatFont />} />
                <Route path={`/SmallLetters`} element={<HazzatKeyboardMaps />} />
                <Route path={`/CapitalLetters`} element={<HazzatKeyboardMaps />} />
                <Route path={`/HazzatKeyboardMap`} element={<HazzatKeyboardMaps />} />
                <Route path="*" element={<InvalidAddressMessage />} />
            </Routes>
        </MainPaper >
    );
}

export default HelpPage;
