import { LanguageContext } from "../LanguageContext";
import { useContext, useEffect } from "react";
import hazzatWordLight from "../images/hazzat-word-light.webp";
import hazzatWordDark from "../images/hazzat-word-dark.webp";
import { useTheme } from "../Contexts/ThemeContext";
import { strings } from "../l8n";
import LocalizedMessage from "../LocalizedMessage";
import MainPaper, { Size } from "./MainPaper";

function HazzatFont() {

    const { languageProperties } = useContext(LanguageContext);
    const { theme } = useTheme();
    const hazzatImg = theme === "dark" ? hazzatWordDark : hazzatWordLight;
    useEffect(() => {
        document.title = strings.hazzatFont + " - hazzat.com";
    }, [languageProperties.localeName]);

    return (
        <MainPaper size={Size.Wide}>
            <h1 className="pageTitle"><LocalizedMessage of="hazzatFont" /></h1>
            <p style={{ paddingTop: "33px" }} dangerouslySetInnerHTML={{ __html: strings.hazzatFontReason } } />
            <blockquote>
                <ul className="BaseFont">
                    <div dangerouslySetInnerHTML={{ __html: strings.hazzatAdvantagesList }} />
                </ul>
            </blockquote>
            <p dangerouslySetInnerHTML={{ __html: strings.hazzatDescSummary }}></p>
            <figure className="hazzat-word-preview">
                <a href={hazzatImg} rel="noopener noreferrer" target="_blank">
                    <img src={hazzatImg} alt={strings.hazzatWordExampleAlt} width={1424} height={748} />
                    <span><LocalizedMessage of="enlargePic" /></span>
                </a>
            </figure>
            <p><LocalizedMessage of="hazzatDownloadsUnavailable" /></p>
        </MainPaper>
    );
}

export default HazzatFont;
