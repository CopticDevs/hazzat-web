import { safeContentId } from "./ContentPaths";
import { IReferenceIndex, IHymnReference } from "./Models/IReferenceIndex";
import { validateEnglishTitle, validateUuid } from "./SharedContent";

interface Placement {
    seasonId: string;
    serviceId: string;
    hymnId: string;
}

interface TitledPlacement extends Placement {
    name: string;
    nameAr?: string;
}

type V6Usage = Placement & { formatId: string; variationId: string };
interface V6Index {
    schemaVersion: 6;
    hymns: TitledPlacement[];
    content: Record<string, { usages: V6Usage[] }>;
}

export function placementPath({ seasonId, serviceId, hymnId }: Placement) {
    return [seasonId, serviceId, hymnId].map(safeContentId).join("/");
}

export function readV6SearchIndex(value: unknown): V6Index {
    const index = value as V6Index | null;
    if (index?.schemaVersion !== 6 || !Array.isArray(index.hymns) ||
        !index.content || typeof index.content !== "object" || Array.isArray(index.content)) {
        throw new Error("Invalid v6 search index");
    }
    const locations = new Set<string>();
    for (const hymn of index.hymns) {
        const path = placementPath(hymn);
        validateEnglishTitle(hymn.name);
        if (locations.has(path) || (hymn.nameAr !== undefined && typeof hymn.nameAr !== "string")) {
            throw new Error("Invalid v6 search title");
        }
        locations.add(path);
    }
    for (const [id, content] of Object.entries(index.content)) {
        validateUuid(id);
        if (!Array.isArray(content?.usages)) throw new Error("Invalid v6 search usages");
        for (const use of content.usages) {
            if (!locations.has(placementPath(use)) || !/^[1-7]$/.test(use.formatId)) {
                throw new Error("Invalid v6 search placement");
            }
        }
    }
    return index;
}

export function projectV6Search(source: V6Index) {
    const contentByPlacement = new Map<string, Set<string>>();
    for (const [id, content] of Object.entries(source.content)) {
        for (const usage of content.usages) {
            const path = placementPath(usage);
            const ids = contentByPlacement.get(path) ?? new Set<string>();
            ids.add(id);
            contentByPlacement.set(path, ids);
        }
    }

    // Search cards group matching hymn titles as before. The slug alone does not
    // identify a hymn across services.
    const groups = new Map<string, { id: string; entry: IHymnReference; content: Set<string> }[]>();
    const references: IReferenceIndex = Object.create(null);
    const groupByPlacement = new Map<string, string>();
    for (const hymn of source.hymns) {
        const path = placementPath(hymn);
        const related = groups.get(hymn.hymnId) ?? [];
        const ids = contentByPlacement.get(path) ?? new Set<string>();
        let group = related.find(candidate => candidate.entry.name === hymn.name || Array.from(ids).some(id => candidate.content.has(id)));
        if (!group) {
            const id = related.length ? path : hymn.hymnId;
            const entry = { name: hymn.name, nameAr: hymn.nameAr, services: [], usages: [], formats: {} };
            group = { id, entry, content: new Set() };
            related.push(group);
            groups.set(hymn.hymnId, related);
            references[id] = entry;
        }
        ids.forEach(id => group!.content.add(id));
        group.entry.services.push(hymn.seasonId + "/" + hymn.serviceId);
        group.entry.usages!.push(hymn);
        groupByPlacement.set(path, group.id);
    }
    return { references, groupByPlacement };
}
