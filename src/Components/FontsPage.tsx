import InvalidAddressMessage from "./InvalidAddressMessage";
import { LanguageContext } from "../LanguageContext";
import { faDownload } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useContext, useEffect } from "react";
import { Route, Routes } from "react-router-dom";
import { strings } from "../l8n";
import LocalizedMessage from "../LocalizedMessage";
import HazzatFont from "./HazzatFont";
import MainPaper, { Size } from "./MainPaper";
import MyNavLink from "./MyNavLink";
import "./FontsPage.css";

function FontsPage() {

    const { languageProperties } = useContext(LanguageContext);
    useEffect(() => {
        document.title = strings.fonts + " - hazzat.com";
    }, [languageProperties.localeName]);

    return (
        <Routes>
            <Route path="/" element={
                <MainPaper size={Size.Wide}>
                    <div className="font-downloads">
                        <section>
                            <h1 className="pageTitle"><LocalizedMessage of="hazzatFont" /></h1>
                            <p><LocalizedMessage of="hazzatFontDesc" /></p>
                            <p><MyNavLink className="font-details-link" to="HazzatFont"><LocalizedMessage of="aboutHazzat" /></MyNavLink></p>
                            <p><LocalizedMessage of="hazzatDownloadsUnavailable" /></p>
                        </section>

                        <section>
                            <h2 className="pageTitle"><LocalizedMessage of="copticFonts" /></h2>
                            <p>
                                <a className="font-download-link" href="/downloads/copticfonts.zip" download>
                                    <FontAwesomeIcon icon={faDownload} aria-hidden="true" />
                                    <LocalizedMessage of="downloadAllCopticFonts" />
                                </a>
                            </p>
                            <p><LocalizedMessage of="copticZipTitle" /></p>
                            <div dangerouslySetInnerHTML={{ __html: strings.copticZipContents }} />
                        </section>
                    </div>
                </MainPaper>
            } />
            <Route path={`/HazzatFont`} element={<HazzatFont />} />
            <Route path="*" element={<MainPaper size={Size.Wide}><InvalidAddressMessage /></MainPaper>} />
        </Routes>
    );
}

export default FontsPage;
