export function safeContentId(id: string): string {
    if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error("Invalid Hazzat content ID");
    return id;
}

export function createContentPaths(releaseId?: string) {
    const prefix = releaseId ? "/v6/releases/" + safeContentId(releaseId) : "/v5";
    const contentPath = (path: string) => prefix + "/" + path;
    return {
        learning: () => contentPath("learning/"),
        searchIndex: () => contentPath("metadata/search-index.json"),
        seasons: () => contentPath("metadata/seasons.json"),
        seasonsArabic: () => contentPath("metadata/seasons.ar.json"),
        hymnReferences: () => contentPath("metadata/hymn-references.json"),
        service: (seasonId: string, serviceId: string) =>
            contentPath(`seasons/${safeContentId(seasonId)}/services/${safeContentId(serviceId)}.json`),
        hymn: (hymnId: string) => contentPath(`hymns/${safeContentId(hymnId)}/hymn.json`),
        content: (contentId: string) => contentPath(`content/${safeContentId(contentId)}.json`)
    };
}

export const ContentPaths = createContentPaths();
