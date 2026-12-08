import { LanguageContext } from "../LanguageContext";
import { useContext, useEffect } from "react";
import hazzatImg from "../images/hazzat.jpg";
import { strings } from "../l8n";
import LocalizedMessage from "../LocalizedMessage";
import MainPaper, { Size } from "./MainPaper";

function HazzatFont() {

    const { languageProperties } = useContext(LanguageContext);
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
            <p style={{ textAlign: "center", paddingTop: "33px" }}>
                <a href={hazzatImg} rel="noopener noreferrer" target="_blank">
                    <img src={hazzatImg} alt={strings.hazzatFont} width="300px" height="217px" /><br />
                    <LocalizedMessage of="enlargePic" />
                </a>
            </p>
            <p><LocalizedMessage of="hazzatDownloadsUnavailable" /></p>
        </MainPaper>
    );
}

export default HazzatFont;
