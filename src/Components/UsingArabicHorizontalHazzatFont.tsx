import { strings } from "../l8n";
import ArabicHazzatGuide, { ArabicHymnExample, ArabicNotationExamples, arabicSharedMarks, arabicRepeatAndSectionMappings, type MappingGroup, type UsageTopic } from "./ArabicHazzatGuide";

export default function UsingArabicHorizontalHazzatFont() {
    const groups: MappingGroup[] = [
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
        ...arabicRepeatAndSectionMappings(),
    ];

    const usage: UsageTopic[] = [
        { id: "regularNotes", title: strings.regularNotes, content: <><p>{strings.hazzatArabicRegularUsage}</p><ArabicNotationExamples samples={["م", "ن", "ت"]} /></> },
        { id: "shortNotes", title: strings.shortNotes, content: <><p>{strings.hazzatArabicShortUsage}</p><ArabicNotationExamples samples={["/", "،", "ـ"]} /></> },
        { id: "highNotes", title: strings.highNotes, content: <><p>{strings.hazzatArabicHighUsage}</p><ArabicNotationExamples samples={["ص", "]"]} /></> },
        { id: "regularExtend", title: strings.regularExtend, content: <><p>{strings.hazzatArabicExtendUsage}</p><ArabicNotationExamples samples={["ني", "تس"]} /></> },
        { id: "vibratedNotes", title: strings.vibratedNotes, content: <><p>{strings.hazzatArabicVibratedUsage}</p><ArabicNotationExamples samples={["نر", "تؤ"]} /></> },
        { id: "lowerOrHigher", title: strings.lowerOrHigher, content: <><p>{strings.hazzatArabicToneHorizontalUsage}</p><ArabicNotationExamples samples={["م+ن", "م-ن"]} /></> },
        ...arabicSharedMarks({ abrupt: "نةا", breath: "نزم", phrase: "من" }),
    ];

    return <ArabicHazzatGuide
        title={strings.usingArabicHorizontalHazzat}
        groups={groups}
        usage={usage}
        otherGuide={{ path: "/Help/UsingArabicVerticalHazzatFont", title: strings.usingArabicVerticalHazzat }}
        example={<ArabicHymnExample segments={[["يا", "م"], ["رب", "تسز"], ["ارحم", "نر"]]} />}
    />;
}
