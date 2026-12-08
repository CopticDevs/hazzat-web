import { useContext, useEffect } from "react";
import { LanguageContext } from "../LanguageContext";
import LocalizedMessage from "../LocalizedMessage";
import { strings } from "../l8n";
import BreadCrumb from "./BreadCrumb";
import MyNavLink from "./MyNavLink";

type Mapping = [key: string, character: string, description: string, preview?: string];

export default function UsingArabicHorizontalHazzatFont() {
    const { languageProperties } = useContext(LanguageContext);
    const title = strings.usingArabicHorizontalHazzat;

    useEffect(() => {
        document.title = title + " - hazzat.com";
    }, [title, languageProperties.localeName]);

    const groups: { title: string; rows: Mapping[] }[] = [
        {
            title: strings.regularNotes,
            rows: [
                ["L", "م", strings.oneNote],
                ["K", "ن", strings.twoNotes],
                ["J", "ت", strings.threeNotes],
                ["H", "ا", strings.fourNotes],
                ["O", "خ", strings.fiveNotes],
                ["I", "ه", strings.sixNotes],
                ["U", "ع", strings.sevenNotes],
            ],
        },
        {
            title: strings.shortNotes,
            rows: [
                ["Shift+L", "/", strings.oneShortNote],
                ["Shift+K", "،", strings.twoShortNotes],
                ["Shift+J", "ـ", strings.threeShortNotes],
                ["Shift+H", "أ", strings.fourShortNotes],
                ["Shift+O", "×", strings.fiveShortNotes],
                ["Shift+I", "÷", strings.sixShortNotes],
                ["Shift+U", "‘", strings.sevenShortNotes],
            ],
        },
        {
            title: strings.highNotes,
            rows: [
                ["W", "ص", strings.oneHighNote],
                ["Shift+D", "]", strings.twoHighNotes],
                ["Shift+S", "ٍ", strings.threeHighNotes, " ٍ"],
                ["Shift+A", "ِ", strings.fourHighNotes, " ِ"],
                ["Shift+R", "ٌ", strings.fiveHighNotes, " ٌ"],
                ["Shift+E", "ُ", strings.sixHighNotes, " ُ"],
            ],
        },
        {
            title: strings.regularExtend,
            rows: [
                ["L", "م", strings.firstExtender],
                ["D", "ي", strings.secondExtender, "ني"],
                ["S", "س", strings.thirdExtender, "تس"],
                ["A", "ش", strings.fourthExtender, "اش"],
                ["T", "ق", strings.fifthExtender, "خق"],
                ["E", "ث", strings.sixthExtender, "هث"],
                ["W", "ص", strings.seventhExtender, "عص"],
            ],
        },
        {
            title: strings.vibratedNotes,
            rows: [
                ["N", "ى", strings.secondVibrated, "مى"],
                ["V", "ر", strings.thirdVibrated, "نر"],
                ["C", "ؤ", strings.fourthVibrated, "تؤ"],
                ["X", "ء", strings.fifthVibrated, "اء"],
                ["Z", "ئ", strings.sixthVibrated, "خئ"],
            ],
        },
        {
            title: strings.specialChars,
            rows: [
                ["M", "ة", strings.abruptNote, "نةا"],
                [".", "ز", strings.pauseMark, "نزم"],
                ["Q", "ض", strings.fastUnderscore, "مض"],
                ["Shift+Q", "َ", strings.fastArrow, "مَ"],
                ["Shift+=", "+", strings.higherTone, "م+ن"],
                ["-", "-", strings.lowerTone, "م-ن"],
            ],
        },
        {
            title: strings.repeatMark,
            rows: [
                ["1", "1", strings.repeatOne],
                ["2", "2", strings.repeatTwo],
                ["3", "3", strings.repeatThree],
                ["4", "4", strings.repeatFour],
                ["5", "5", strings.repeatFive],
                ["6", "6", strings.repeatSix],
                ["7", "7", strings.repeatSeven],
                ["8", "8", strings.repeatEight],
                ["9", "9", strings.repeatNine],
                ["0", "0", strings.zeroNote],
            ],
        },
        {
            title: strings.markingChars,
            rows: [
                ["Shift+1", "!", strings.markOne],
                ["Shift+2", "@", strings.markTwo],
                ["Shift+3", "#", strings.markThree],
                ["Shift+4", "$", strings.markFour],
                ["Shift+5", "%", strings.markFive],
                ["Shift+6", "^", strings.markSix],
                ["Shift+7", "&", strings.markSeven],
            ],
        },
    ];

    return (
        <article className="arabic-horizontal-help">
            <h1 className="pageTitle">{title}</h1>
            <BreadCrumb items={[{ title: strings.help, path: "/Help" }, { title }]} />
            <p><LocalizedMessage of="hazzatArabicHorizontalSetup" /></p>
            <p><MyNavLink to="/Help/HazzatKeyboardMap"><LocalizedMessage of="hazzatMapsHelpLink" /></MyNavLink></p>

            <section id="exampleHymn">
                <h2><LocalizedMessage of="sample" /></h2>
                <p><LocalizedMessage of="hazzatArabicHorizontalExample" /></p>
                <p dir="rtl" lang="ar">
                    <span className="ArabicFont">يا</span>{" "}
                    <bdi dir="rtl" className="HazzatAFont notation-example">م</bdi>{" "}
                    <span className="ArabicFont">رب</span>{" "}
                    <bdi dir="rtl" className="HazzatAFont notation-example">تسز</bdi>{" "}
                    <span className="ArabicFont">ارحم</span>{" "}
                    <bdi dir="rtl" className="HazzatAFont notation-example">نر</bdi>
                </p>
            </section>

            <section id="keymappings">
                <h2><LocalizedMessage of="keyMappings" /></h2>
                <p><LocalizedMessage of="extendDesc1" />{" "}<LocalizedMessage of="hazzatArabicHorizontalInPlace" /></p>
                <div className="table-responsive">
                    <table className="arabic-horizontal-mappings" aria-label={strings.keyMappings}>
                        <thead>
                            <tr>
                                <th scope="col" className="border p-2"><LocalizedMessage of="hazzatPhysicalKey" /></th>
                                <th scope="col" className="border p-2"><LocalizedMessage of="hazzatTypedCharacter" /></th>
                                <th scope="col" className="border p-2"><LocalizedMessage of="symbol" /></th>
                                <th scope="col" className="border p-2"><LocalizedMessage of="description" /></th>
                            </tr>
                        </thead>
                        {groups.map(group => (
                            <tbody key={group.title}>
                                <tr><th scope="rowgroup" colSpan={4} className="border p-2">{group.title}</th></tr>
                                {group.rows.map(([key, character, description, preview]) => (
                                    <tr key={key}>
                                        <td className="border p-2"><kbd dir="ltr">{key}</kbd></td>
                                        <td className="border p-2"><bdi dir="ltr">{/^\p{M}$/u.test(character) ? `◌${character}` : character}</bdi></td>
                                        <td className="border p-2" dir="rtl"><bdi dir="rtl" className="HazzatAFont notation-example">{preview ?? character}</bdi></td>
                                        <td className="border p-2">{description}</td>
                                    </tr>
                                ))}
                            </tbody>
                        ))}
                    </table>
                </div>
            </section>
        </article>
    );
}
