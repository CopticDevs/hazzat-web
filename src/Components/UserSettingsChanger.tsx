import { trackAnalyticsEvent } from "../analytics";
import { faCog, faMinus, faPlus } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useContext, useState } from "react";
import { Button, Modal } from "react-bootstrap";
import { AppSettings } from "../AppSettings";
import { useTheme } from "../Contexts/ThemeContext";
import { laserColors, laserColor, laserSizes, readerColor, UserSettingsContext } from "../Contexts/UserSettingsContext";
import { LanguageContext } from "../LanguageContext";
import { strings } from "../l8n";
import "./UserSettingsChanger.css";
import ContentLanguageChoices from "./ContentLanguageChoices";

export default function UserSettingsChanger() {
    const { button, dialog } = useReaderSettings();
    return <>{button}{dialog}</>;
}

// The Learn toolbar can move or unmount when the selected content languages change.
// Keep the open dialog in the reader page so those edits do not dismiss Settings.
export function useReaderSettings() {
    const { languageProperties } = useContext(LanguageContext);
    const { userSettings, setLaser, setHazzatFontColor, setContentFontColor, setContentFontSize, setContentLanguages } = useContext(UserSettingsContext);
    const [expanded, setExpanded] = useState(false);
    const dark = useTheme().theme === "dark";
    const { laser } = userSettings;
    const pointerSize = laser.size.toLocaleString(languageProperties.isRtl ? "ar-EG" : "en") + " " + strings.pixelUnit;
    const size = parseFloat(userSettings.englishFontSize) || 18;
    const options = [{ value: "BLACK", label: strings.black }, { value: "MAROON", label: strings.maroon }, { value: "NAVY", label: strings.navy }];
    const sampleStyle = { '--english-font-size': userSettings.englishFontSize, '--content-font-color': readerColor(userSettings.contentFontColor), '--hazzat-font-color': readerColor(userSettings.hazzatFontColor) } as React.CSSProperties;
    const button = <Button className="reader-tool" variant="light" aria-label={strings.settings} onClick={() => {
            setExpanded(true); trackAnalyticsEvent("button_click", { event_category: "Engagement", event_label: "Customization Button Clicked" });
        }}><FontAwesomeIcon icon={faCog} /></Button>;
    const dialog = <Modal animation={false} show={expanded} onHide={() => setExpanded(false)} aria-labelledby="reader-settings-title" className={languageProperties.isRtl ? "dirRtl" : "dirLtr"}>
            <Modal.Header closeButton closeLabel={strings.close}><Modal.Title id="reader-settings-title">{strings.settings}</Modal.Title></Modal.Header>
            <Modal.Body className="reader-settings">
                <ContentLanguageChoices included={userSettings.contentLanguages} onChange={setContentLanguages} hint={strings.readerLanguagesHint} />
                <fieldset><legend>{strings.size}</legend>
                    <div className="reader-size-controls">
                        <Button variant="light" className="size-button" aria-label={strings.decreaseTextSize} disabled={size <= AppSettings.minContentTextSize}
                            onClick={() => setContentFontSize(Math.max(AppSettings.minContentTextSize, size - 2))}><FontAwesomeIcon icon={faMinus} /></Button>
                        <div className="reader-size-sample" aria-label={strings.sample} dir="ltr" style={sampleStyle} dangerouslySetInnerHTML={{ __html: strings.sampleCopticShort }} />
                        <Button variant="light" className="size-button" aria-label={strings.increaseTextSize} disabled={size >= AppSettings.maxContentTextSize}
                            onClick={() => setContentFontSize(Math.min(AppSettings.maxContentTextSize, size + 2))}><FontAwesomeIcon icon={faPlus} /></Button>
                    </div>
                </fieldset>
                {[{ name: 'text', title: strings.textFormatName, selected: userSettings.contentFontColor, set: setContentFontColor },
                    { name: 'hazzat', title: strings.hazzatFormatName, selected: userSettings.hazzatFontColor, set: setHazzatFontColor }].map(group => <fieldset key={group.name}>
                    <legend>{group.title}</legend><div className="reader-colors">
                        {options.map(option => <label className="reader-color" key={option.value}>
                            <input type="radio" name={`reader-${group.name}-color`} value={option.value} checked={group.selected === option.value} onChange={() => group.set(option.value)} />
                            <span className="reader-color-swatch" style={{ backgroundColor: readerColor(option.value) }} aria-hidden="true" /><span>{option.label}</span>
                        </label>)}
                    </div>
                </fieldset>)}
                <fieldset className="reader-laser">
                    <legend>{strings.laserPointer}</legend>
                    <div className="reader-colors">
                        {laserColors.map(color => <label className="reader-color" key={color}>
                            <input type="radio" name="reader-laser-color" value={color} checked={laser.color === color} onChange={() => setLaser({ color })} />
                            <span className="reader-color-swatch" style={{ backgroundColor: laserColor(color, dark) }} aria-hidden="true" />
                            <span>{color === "neutral" ? (dark ? strings.white : strings.black) : strings[color]}</span>
                        </label>)}
                    </div>
                    <label className="reader-pointer-size">
                        <span>{strings.pointerSize}</span>
                        <input type="range" min={laserSizes.min} max={laserSizes.max} step={1} value={laser.size}
                            aria-label={strings.pointerSize} aria-valuetext={pointerSize} dir={languageProperties.isRtl ? "rtl" : "ltr"}
                            onChange={event => setLaser({ size: event.target.valueAsNumber })} />
                        <span>{pointerSize}</span>
                        <span className="reader-pointer-sample" aria-hidden="true"
                            style={{ width: laser.size, height: laser.size, backgroundColor: laserColor(laser.color, dark) }} />
                    </label>
                </fieldset>
            </Modal.Body>
        </Modal>;
    return { button, dialog };
}
