import { strings } from "../l8n";
import ArabicHazzatGuide, { ArabicHymnExample, ArabicNotation, ArabicNotationExamples, arabicSharedMarks, arabicRepeatAndSectionMappings, type Mapping, type MappingGroup, type UsageTopic } from "./ArabicHazzatGuide";

export default function UsingArabicVerticalHazzatFont() {
    const straight: Mapping[] = [
        ["]", "د", strings.oneShortNote],
        ["[", "ج", strings.oneNote],
        ["P", "ح", strings.longVerticalNote],
    ];
    const wavy: Mapping[] = [
        ["Shift+]", ">", strings.oneShortVibrated],
        ["Shift+[", "<", strings.oneVibrated],
        ["Shift+P", "؛", strings.longWavyVerticalNote],
    ];
    const baseNotes = [...straight, ...wavy];
    const groups: MappingGroup[] = [
        { title: strings.regularNotes, rows: [...straight, ["P, comma", "حو", strings.veryLongVerticalNote]] },
        { title: strings.hazzatWavyNotes, rows: [...wavy, ["Shift+P, comma", "؛و", strings.veryLongWavyVerticalNote]] },
        {
            title: strings.specialChars,
            rows: [
                ["comma", "و", strings.hazzatArabicLongExtender, "حو"],
                ["M", "ة", strings.abruptNote, "جةح"],
                [".", "ز", strings.pauseMark, "جزح"],
                ["Q", "ض", strings.fastUnderscore, "جض"],
                ["Shift+Q", "َ", strings.fastArrow, "جَ"],
                ["Shift+=", "+", strings.higherTone, "ج+"],
                ["-", "-", strings.lowerTone, "<-"],
            ],
        },
        ...arabicRepeatAndSectionMappings(),
    ];
    const usage: UsageTopic[] = [
        { id: "regularNotes", title: strings.regularNotes, content: <><p>{strings.hazzatArabicStraightUsage}</p><ArabicNotationExamples samples={["د", "ج", "ح", "حو"]} /></> },
        { id: "vibratedNotes", title: strings.hazzatWavyNotes, content: <><p>{strings.hazzatArabicWavyUsage}</p><ArabicNotationExamples samples={[">", "<", "؛", "؛و"]} /></> },
        {
            id: "lowerOrHigher", title: strings.lowerOrHigher, content: <>
                <p>{strings.hazzatArabicToneVerticalUsage}</p>
                <table aria-label={strings.lowerOrHigher}>
                    <thead><tr>
                        <th scope="col" className="border p-2">{strings.hazzatArabicBaseNote}</th>
                        <th scope="col" className="border p-2">{strings.higherTone}</th>
                        <th scope="col" className="border p-2">{strings.lowerTone}</th>
                    </tr></thead>
                    <tbody>
                        {baseNotes.map(([, note, description]) => <tr key={note}>
                            <th scope="row" className="border p-2">{description}</th>
                            <td className="border p-2" dir="rtl"><ArabicNotation>{note + "+"}</ArabicNotation></td>
                            <td className="border p-2" dir="rtl"><ArabicNotation>{note + "-"}</ArabicNotation></td>
                        </tr>)}
                    </tbody>
                </table>
            </>,
        },
        ...arabicSharedMarks({ abrupt: "جةح", breath: "جزح", phrase: "دجح" }),
    ];

    return <ArabicHazzatGuide
        title={strings.usingArabicVerticalHazzat}
        groups={groups}
        usage={usage}
        otherGuide={{ path: "/Help/UsingArabicHorizontalHazzatFont", title: strings.usingArabicHorizontalHazzat }}
        example={<ArabicHymnExample segments={[["يا", "ج"], ["رب", "حز"], ["ارحم", "دج<+"]]} />}
    />;
}
