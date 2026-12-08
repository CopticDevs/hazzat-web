import { safeContentId } from "./ContentPaths";
import { SharedService, validateEnglishTitle, validateService } from "./SharedContent";

function isRecord(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === "object" && !Array.isArray(value);
}

export function readV6Manifest(value: unknown) {
    if (!isRecord(value) || value.schemaVersion !== 6 || typeof value.releaseId !== "string") {
        throw new Error("Invalid v6 content manifest");
    }
    return { schemaVersion: 6, releaseId: safeContentId(value.releaseId) };
}

export function readV6Service(value: unknown, seasonId: string, serviceId: string): SharedService {
    if (!isRecord(value) || value.schemaVersion !== 6 || !Array.isArray(value.hymns)) {
        throw new Error("Invalid v6 service");
    }
    const hymns = value.hymns.map((hymn: unknown) => {
        if (!isRecord(hymn) || !isRecord(hymn.formats)) throw new Error("Invalid v6 hymn");
        validateEnglishTitle(hymn.name);
        const formats = Object.fromEntries(Object.entries(hymn.formats).map(([id, format]) => {
            if (!isRecord(format) || !Array.isArray(format.variations) || !format.variations.length) {
                throw new Error("Invalid v6 variations");
            }
            return [id, format.variations];
        }));
        return { ...hymn, hymnId: hymn.id, formats };
    });
    return validateService({ ...value, hymns }, seasonId, serviceId, 6);
}
