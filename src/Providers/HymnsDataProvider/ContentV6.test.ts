import fs from "fs";
import path from "path";
import axios from "axios";
import { ContentResourceClient } from "./ContentResourceClient";
import { HymnsDataProvider } from "./HymnsDataProvider";
import { searchContent } from "./Search";

jest.mock("axios", () => ({ create: jest.fn() }));

const origin = "https://v6.example";
const first = "11111111-1111-4111-8111-111111111111";
const second = "22222222-2222-4222-8222-222222222222";

const location = { seasonId: "annual", serviceId: "morning", hymnId: "hymn-of-constantine-etaven-nieskhai" };
const evening = { ...location, serviceId: "evening" };
const anotherHymn = { ...location, serviceId: "night" };
const title = { name: "Hymn for King Constantine (Etafen Nieskhai)", nameAr: "لحن الملك قسطنطين" };
const variations = [
    { id: "first", name: "First", nameAr: "الأول", contentId: first },
    { id: "second", name: "Second", contentId: first },
];
const textVariations = [{ id: "text", name: "Text", contentId: second }];

function createProvider() {
    const content = { englishVerticalHazzat: "<span class='HazzatVFont'>x</span>", arabicVerticalHazzat: "<span class='HazzatVAFont'>و</span>" };
    const services: Record<string, unknown> = Object.fromEntries([location, evening, anotherHymn].map(use => [
        use.serviceId,
        { schemaVersion: 6, seasonId: use.seasonId, id: use.serviceId, name: use.serviceId, order: 1,
            hymns: [{ id: use.hymnId, ...(use === anotherHymn ? { name: "Unrelated title" } : title), order: 1,
                formats: use === anotherHymn ? {} : { "3": { variations, defaultVariationId: "second" }, "1": { variations: textVariations } } }] },
    ]));
    const objects: Record<string, unknown> = {
        "metadata/seasons.json": [{ id: "annual", name: "Annual", nameAr: "سنوي", order: 1, serviceIds: Object.keys(services) }],
        "metadata/search-index.json": {
            schemaVersion: 6,
            hymns: [{ ...location, ...title }, { ...evening, ...title }, { ...anotherHymn, name: "Unrelated title" }],
            content: {
                [first]: { usages: [location, evening].map(use => ({ ...use, formatId: "3", variationId: "first" })) },
                [second]: { usages: [location, evening].map(use => ({ ...use, formatId: "1", variationId: "text" })) },
            },
        },
        ["content/" + first + ".json"]: { schemaVersion: 6, id: first, name: "Score", contentType: "VerticalHazzat", content },
        ["content/" + second + ".json"]: { schemaVersion: 6, id: second, name: "Text", contentType: "Text",
            content: { paragraphs: [
                { isComment: true, columns: [{ language: "English", content: "ignore this comment" }] },
                { columns: [{ language: "Coptic", content: "P[oic Vnou] &#96;nte nijom@" }] }
            ] } },
        ...Object.fromEntries(Object.entries(services).map(([id, record]) => ["seasons/annual/services/" + id + ".json", record])),
    };
    const get = jest.fn(async (url: string) => {
        if (url === "/v6/manifest.json") return { data: { schemaVersion: 6, releaseId: "phase-1" } };
        const releasePrefix = "/v6/releases/phase-1/";
        const data = url.startsWith(releasePrefix) && objects[url.slice(releasePrefix.length)];
        if (!data) throw new Error("Unexpected request " + url);
        return { data };
    });
    (axios.create as jest.Mock).mockReturnValue({ get });
    return { provider: new HymnsDataProvider("ar", "", origin, { useV6: true }), get, content, objects };
}

beforeEach(() => ContentResourceClient.clear());

it("keeps the local route and ordered variations, including two uses of the same score", async () => {
    const { provider, get, content } = createProvider();
    const [season, hymn] = await Promise.all([
        provider.getSeason("annual"), provider.getServiceHymn("annual", "morning", location.hymnId)
    ]);
    expect(season?.displayName).toBe("سنوي");
    expect(hymn).toMatchObject({ id: location.hymnId, displayName: title.nameAr });
    const score = hymn.formats?.find(format => format.id === "3");
    expect(score?.variations).toMatchObject([
        { id: "first", displayName: "الأول", content },
        { id: "second", displayName: "Second", content },
    ]);
    expect(get.mock.calls.filter(([url]) => url === "/v6/manifest.json")).toHaveLength(1);
    expect(get.mock.calls.filter(([url]) => url.endsWith(first + ".json"))).toHaveLength(1);
    expect(get.mock.calls.every(([url]) => url.startsWith("/v6/") && !url.includes("/hymns/"))).toBe(true);
});

it("keeps title searches lightweight and finds shared text at each service route with the same snippet rules", async () => {
    const { provider, get } = createProvider();
    const titles = await searchContent(provider, "Hymn of Constantine (Etaven Nieskhai)", "en");
    expect(titles[0]?.hymn).toMatchObject({ name: title.name, references: [
        { serviceId: "morning", hymnId: location.hymnId }, { serviceId: "evening", hymnId: location.hymnId },
    ] });
    expect(get.mock.calls.some(([url]) => url.includes("/content/"))).toBe(false);
    const unrelated = await searchContent(provider, "Unrelated title", "en");
    expect(unrelated[0]?.hymn?.references).toMatchObject([{ serviceId: "night", hymnId: location.hymnId }]);
    const fullText = await searchContent(provider, "P[oic Vnou]", "ar", true);
    expect(fullText).toHaveLength(1);
    expect(fullText[0].hymn).toMatchObject({
        snippet: "P[oic Vnou] `nte nijom@", snippetLanguage: "Coptic",
        references: [{ serviceId: "morning" }, { serviceId: "evening" }]
    });
    expect(await searchContent(provider, "ignore this comment", "en", true)).toEqual([]);
    expect(get.mock.calls.filter(([url]) => url.endsWith(second + ".json"))).toHaveLength(1);
    expect(get.mock.calls.some(([url]) => url.endsWith(first + ".json"))).toBe(false);
});

const v5 = process.env.HAZZAT_V5_DATASET;
const v6 = process.env.HAZZAT_V6_DATASET;
const datasetTest = v5 && v6 ? it : it.skip;

datasetTest("preserves the published Phase 1 service view and variation payloads across the v5 and v6 feeds", async () => {
    function providerFor(root: string, useV6: boolean) {
        const get = jest.fn(async (url: string) => ({ data: JSON.parse(fs.readFileSync(path.join(root, url.slice(1)), "utf8")) }));
        (axios.create as jest.Mock).mockReturnValue({ get });
        return { provider: new HymnsDataProvider("ar", "", useV6 ? origin : "https://v5.example", { useV6 }), get };
    }
    const previous = providerFor(v5!, false);
    const current = providerFor(v6!, true);
    const seasons = await current.provider.getSeasonList({ throwOnError: true });
    expect(seasons.length).toBeGreaterThan(0);
    let checked = 0;
    for (const season of seasons) {
        const [before, after] = await Promise.all([
            previous.provider.getServiceList(season.id), current.provider.getServiceList(season.id),
        ]);
        const readerShape = ({ id, displayName, verse, hymns }: typeof after[number]) => ({ id, displayName, verse, hymns });
        expect(after.map(readerShape)).toEqual(before.map(readerShape));
        checked += after.length;
    }
    expect(checked).toBe(84);
    expect(current.get.mock.calls.every(([url]) => url.startsWith("/v6/") && !url.includes("/hymns/"))).toBe(true);
}, 60_000);

it("loads only Learn metadata, keeps valid placements and retries failed services", async () => {
    const { provider, get, objects } = createProvider();
    const offer = { sessionId: "s", title: { en: "Lesson" }, language: "english",
        recordings: [{ id: "r", formats: ["text"] }] };
    objects["learning/index.json"] = { schemaVersion: 1, sessions: ["s"], audio: {} };
    for (const id of ["morning", "evening", "night"]) {
        const service = objects["seasons/annual/services/" + id + ".json"] as { hymns: { learning: unknown }[] };
        service.hymns[0].learning = [offer];
    }
    const path = "seasons/annual/services/evening.json";
    const saved = objects[path];
    delete objects[path];
    const signal = new AbortController().signal;
    const partial = await provider.getLearnCatalog(signal);
    expect(partial.partial).toBe(true);
    expect(partial.items.map(item => item.service.id)).toEqual(["morning"]);
    objects[path] = saved;
    const complete = await provider.getLearnCatalog(signal);
    expect(complete.partial).toBe(false);
    expect(complete.items.map(item => item.service.id).sort()).toEqual(["evening", "morning"]);
    expect(get.mock.calls.some(([url]) => /\/(content|audio|playback|sessions)\//.test(url))).toBe(false);
    expect(get.mock.calls.filter(([url]) => url === "/v6/manifest.json")).toHaveLength(1);
});

it("does not scan services for a release with no Learn sessions", async () => {
    const { provider, get, objects } = createProvider();
    objects["learning/index.json"] = { schemaVersion: 1, sessions: [], audio: {} };
    await expect(provider.getLearnCatalog(new AbortController().signal)).resolves.toEqual({ items: [], partial: false });
    expect(get).toHaveBeenCalledTimes(2);
});
