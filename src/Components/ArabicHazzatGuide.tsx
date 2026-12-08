import { useContext, useEffect, type ReactNode } from "react";
import { LanguageContext } from "../LanguageContext";
import { strings } from "../l8n";
import BreadCrumb from "./BreadCrumb";
import MyNavLink from "./MyNavLink";

export type Mapping = [key: string, character: string, description: string, preview?: string];
export type MappingGroup = { title: string; rows: Mapping[] };
export type UsageTopic = { id: string; title: string; content: ReactNode };

export function ArabicNotation({ children }: { children: string }) {
    return <bdi dir="rtl" className="HazzatAFont notation-example">{children}</bdi>;
}

export function ArabicNotationExamples({ samples }: { samples: string[] }) {
    return <div className="notation-examples" dir="rtl">
        {samples.map(sample => <ArabicNotation key={sample}>{sample}</ArabicNotation>)}
    </div>;
}

export function ArabicHymnExample({ segments }: { segments: [string, string][] }) {
    return <p dir="rtl" lang="ar" className="arabic-hymn-example">
        {segments.map(([text, notation]) => (
            <span key={text} className="arabic-hymn-segment">
                <span className="ArabicFont">{text}</span><ArabicNotation>{notation}</ArabicNotation>
            </span>
        ))}
    </p>;
}

export function arabicSharedMarks({ abrupt, breath, phrase }: { abrupt: string; breath: string; phrase: string }): UsageTopic[] {
    return [
        { id: "abrupt", title: strings.abrupt, content: <><p>{strings.hazzatArabicAbruptUsage}</p><ArabicNotationExamples samples={[abrupt]} /></> },
        { id: "fastChant", title: strings.fastChant, content: <><p>{strings.hazzatArabicFastUsage}</p><ArabicNotationExamples samples={["مض", "مَ"]} /></> },
        { id: "breathMark", title: strings.breathMark, content: <><p>{strings.hazzatArabicBreathUsage}</p><ArabicNotationExamples samples={[breath]} /></> },
        { id: "repeatMark", title: strings.repeatMark, content: <><p>{strings.hazzatArabicRepeatUsage}</p><ArabicNotationExamples samples={[`(${phrase})3`]} /></> },
        { id: "markingChars", title: strings.markingChars, content: <><p>{strings.hazzatArabicSectionUsage}</p><ArabicNotationExamples samples={[`(${phrase})#`, "(...)#"]} /></> },
    ];
}

export function arabicRepeatAndSectionMappings(): MappingGroup[] {
    return [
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
}

interface GuideProps {
    title: string;
    groups: MappingGroup[];
    usage: UsageTopic[];
    example: ReactNode;
    otherGuide: { path: string; title: string };
}

export default function ArabicHazzatGuide({ title, groups, usage, example, otherGuide }: GuideProps) {
    const { languageProperties } = useContext(LanguageContext);

    useEffect(() => {
        document.title = title + " - hazzat.com";
    }, [title, languageProperties.localeName]);

    return (
        <article className="arabic-hazzat-help">
            <h1 className="pageTitle">{title}</h1>
            <BreadCrumb items={[{ title: strings.help, path: "/Help" }, { title }]} />
            <nav className="help-topics" aria-label={strings.topics}>
                <h2>{strings.topics}</h2>
                <ul>
                    <li><a href="#aboutHelp">{strings.aboutHelp}</a></li>
                    <li><a href="#keymappings">{strings.keyMappings}</a></li>
                    <li>
                        <a href="#usage">{strings.usage}</a>
                        <ul>{usage.map(topic => <li key={topic.id}><a href={`#${topic.id}`}>{topic.title}</a></li>)}</ul>
                    </li>
                    <li><a href="#exampleHymn">{strings.exampleHymn}</a></li>
                    <li><a href="#helpfulTip">{strings.helpfulTip}</a></li>
                </ul>
            </nav>
            <section id="aboutHelp">
                <h2>{strings.aboutHelp}</h2>
                <p>{strings.hazzatArabicHelpSetup}</p>
                <ul>
                    <li><MyNavLink to="/Help/HazzatKeyboardMap">{strings.hazzatMapsHelpLink}</MyNavLink></li>
                    <li><MyNavLink to={otherGuide.path}>{otherGuide.title}</MyNavLink></li>
                </ul>
            </section>

            <section id="keymappings">
                <h2>{strings.keyMappings}</h2>
                <div className="table-responsive">
                    <table aria-label={strings.keyMappings}>
                        <thead>
                            <tr>
                                <th scope="col" className="border p-2">{strings.hazzatPhysicalKey}</th>
                                <th scope="col" className="border p-2">{strings.hazzatTypedCharacter}</th>
                                <th scope="col" className="border p-2">{strings.symbol}</th>
                                <th scope="col" className="border p-2">{strings.description}</th>
                            </tr>
                        </thead>
                        {groups.map(group => (
                            <tbody key={group.title}>
                                <tr><th scope="rowgroup" colSpan={4} className="border p-2">{group.title}</th></tr>
                                {group.rows.map(([key, character, description, preview]) => (
                                    <tr key={key}>
                                        <td className="border p-2"><kbd dir="ltr">{key}</kbd></td>
                                        <td className="border p-2"><bdi dir="ltr">{/^\p{M}$/u.test(character) ? `◌${character}` : character}</bdi></td>
                                        <td className="border p-2" dir="rtl"><ArabicNotation>{preview ?? character}</ArabicNotation></td>
                                        <td className="border p-2">{description}</td>
                                    </tr>
                                ))}
                            </tbody>
                        ))}
                    </table>
                </div>
            </section>

            <section id="usage">
                <h2>{strings.usage}</h2>
                {usage.map(topic => <section id={topic.id} key={topic.id}><h3>{topic.title}</h3>{topic.content}</section>)}
            </section>
            <section id="exampleHymn">
                <h2>{strings.exampleHymn}</h2>
                <p>{strings.hazzatArabicHelpExample}</p>
                {example}
            </section>
            <section id="helpfulTip">
                <h2>{strings.helpfulTip}</h2>
                <p>{strings.hazzatArabicWordTip}</p>
            </section>
        </article>
    );
}
