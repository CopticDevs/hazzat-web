import type { LearnCatalog } from "../../learn/catalog";
import { discover, readIndex } from "../../learn/discovery";
import axios, { AxiosInstance } from "axios";
import { IHymnsDataProvider } from "./IHymnsDataProvider";
import { IFormatInfo } from "./Models/IFormatInfo";
import { IHymnInfo } from "./Models/IHymnInfo";
import { IReferenceIndex } from "./Models/IReferenceIndex";
import { ISeasonInfo } from "./Models/ISeasonInfo";
import { IServiceInfo } from "./Models/IServiceInfo";
import { IHymnContent, ITextContent, IVariationInfo } from "./Models/IVariationInfo";
import { SearchTextDocument, SearchPassage, searchPlainText } from "./SearchMatching";
import { ISeasonTranslations } from "./Models/ISeasonTranslations";
import { placementPath, projectV6Search, readV6SearchIndex } from "./SearchV6";
import { readV6Manifest, readV6Service } from "./ContentV6";
import { createContentPaths } from "./ContentPaths";
import { ContentResourceClient } from "./ContentResourceClient";
import { assignmentTitle, localizedName, validateEnglishTitle, resolveSharedService, SharedService, validateIdentity, validateLibraryRecord, validateService } from "./SharedContent";

export class HymnsDataProvider implements IHymnsDataProvider {
    private cloudFrontClient: AxiosInstance;
    private language: string;
    private readonly v5Paths = createContentPaths();
    private readonly useV6: boolean;
    private readonly resources: ContentResourceClient;
    private seasonTranslationsCache: ISeasonTranslations | null = null;
    private searchText?: { key: string; expires: number; promise: Promise<SearchTextDocument[]> };

    constructor(language: string, _envBaseUrl: string, cloudFrontUrl: string, options: { useEtags?: boolean; useV6?: boolean } = {}) {
        this.language = language;
        this.useV6 = options.useV6 ?? process.env.REACT_APP_HAZZAT_CONTENT_VERSION === "6";
        
        // CloudFront client for S3 content
        this.cloudFrontClient = axios.create({
            baseURL: cloudFrontUrl,
            headers: {
                "Accept-Language": language
            }
        });
        this.resources = new ContentResourceClient(this.cloudFrontClient, cloudFrontUrl,
            options.useEtags ?? process.env.REACT_APP_HAZZAT_CONTENT_ETAGS === "true");
    }

    private async read<T>(path: string, validate: (data: unknown) => T = data => data as T): Promise<T> {
        return this.resources.read(path, validate);
    }

    private async contentPaths() {
        if (!this.useV6) return this.v5Paths;
        const manifest = await this.read("/v6/manifest.json", readV6Manifest);
        return createContentPaths(manifest.releaseId);
    }

    private async readSeasons(paths?: ReturnType<typeof createContentPaths>): Promise<ISeasonInfo[]> {
        return this.read((paths ?? await this.contentPaths()).seasons(), data => {
            if (!Array.isArray(data)) throw new Error("Invalid season metadata");
            for (const season of data) validateEnglishTitle(season?.name);
            return data as ISeasonInfo[];
        });
    }

    private async readSharedService(seasonId: string, serviceId: string): Promise<SharedService> {
        const paths = await this.contentPaths();
        return this.readServiceRecord(paths, seasonId, serviceId);
    }

    private readServiceRecord(paths: ReturnType<typeof createContentPaths>, seasonId: string, serviceId: string) {
        const path = paths.service(seasonId, serviceId);
        if (!this.useV6) return this.read(path, data => validateService(data, seasonId, serviceId));
        return this.read<unknown>(path).then(data => readV6Service(data, seasonId, serviceId));
    }

    /** Pin the entire catalog to one release. Do not resolve scores or playback files here. */
    public async getLearnCatalog(signal: AbortSignal): Promise<LearnCatalog> {
        const result: LearnCatalog = { items: [], partial: false };
        if (!this.useV6) return result;
        const paths = await this.contentPaths();
        const root = paths.learning();
        const index = await this.read(root + "index.json", readIndex).catch(error => {
            // Older releases may predate the optional learning index.
            if ([403, 404].includes(error.response?.status)) return undefined;
            throw error;
        });
        if (!index?.sessions.length || signal.aborted) return result;
        const seasons = await this.readSeasons(paths);
        const jobs = seasons.flatMap(season => (season.serviceIds ?? []).map(id => ({ season, id })));
        // Stop queuing work on navigation without cancelling shared in-flight reads.
        let next = 0;
        const worker = async () => {
            while (!signal.aborted && next < jobs.length) {
                const { season, id } = jobs[next++];
                try {
                    const service = await this.readServiceRecord(paths, season.id, id);
                    for (const hymn of service.hymns) {
                        const learning = discover(hymn, index, root);
                        if (!learning || !hymn.name) continue;
                        result.items.push({
                            season, service,
                            hymn: { id: hymn.hymnId, name: hymn.name, nameAr: hymn.nameAr, order: hymn.order },
                            offers: learning.offers,
                        });
                    }
                } catch {
                    result.partial = true;
                }
            }
        };
        await Promise.all(Array.from({ length: 4 }, worker));
        result.items.sort((a, b) => a.season.order - b.season.order ||
            a.service.order - b.service.order || a.hymn.order - b.hymn.order);
        return result;
    }

    public async getServiceSummary(seasonId: string, serviceId: string): Promise<IServiceInfo | undefined> {
        const { hymns, ...service } = await this.readSharedService(seasonId, serviceId);
        return this.mergeServiceTranslation({ ...service, verse: service.verse ?? "",
            isDateSpecific: service.isDateSpecific ?? false, displayName: service.name }, await this.getSeasonTranslations());
    }

    public async getServiceSummaryList(seasonId: string): Promise<IServiceInfo[]> {
        const season = (await this.readSeasons()).find(s => s.id === seasonId);
        const summaries = await Promise.all((season?.serviceIds ?? []).map(async serviceId => {
            const summary = await this.getServiceSummary(seasonId, serviceId);
            if (!summary) throw new Error("Service summary not found");
            return summary;
        }));
        return summaries.sort((a, b) => a.order - b.order);
    }

    private async getSeasonTranslations(): Promise<ISeasonTranslations> {
        // Return cached translations if available
        if (this.seasonTranslationsCache !== null) {
            return this.seasonTranslationsCache;
        }

        // Only load Arabic translations if language is Arabic
        if (this.useV6 || this.language !== 'ar') {
            this.seasonTranslationsCache = {};
            return this.seasonTranslationsCache;
        }

        try {
            const translations = await this.read<ISeasonTranslations>(this.v5Paths.seasonsArabic());
            this.seasonTranslationsCache = translations;
            return translations;
        } catch (ex) {
            console.log('Failed to load Arabic translations:', ex);
            this.seasonTranslationsCache = {};
            return {};
        }
    }

    private mergeSeasonTranslations(seasons: ISeasonInfo[], translations: ISeasonTranslations): ISeasonInfo[] {
        return seasons.map(season => {
            const translation = translations[season.id];
            const nameAr = this.useV6 && this.language === "ar" ? season.nameAr : translation?.name;
            
            return {
                ...season,
                nameAr,
                displayName: localizedName({ name: season.name, nameAr }, this.language)
            };
        });
    }

    private mergeServiceTranslation(service: IServiceInfo, translations: ISeasonTranslations): IServiceInfo {
        if (!service.seasonId) {
            return {
                ...service,
                displayName: service.name
            };
        }

        const seasonTranslation = translations[service.seasonId];
        const nameAr = service.nameAr ?? seasonTranslation?.services[service.id];
        
        return {
            ...service,
            nameAr,
            displayName: localizedName({ name: service.name, nameAr }, this.language)
        };
    }

    public async getSeasonList(options?: { throwOnError?: boolean }): Promise<ISeasonInfo[]> {
        try {
            const seasons = await this.readSeasons();
            
            // Load and merge Arabic translations if language is Arabic
            const translations = await this.getSeasonTranslations();
            return this.mergeSeasonTranslations(seasons, translations);
        } catch (ex) {
            if (options?.throwOnError) throw ex;
            console.log(ex);
            return [];
        }
    }

    public async getSeason(seasonId: string, options?: { throwOnError?: boolean }): Promise<ISeasonInfo | undefined> {
        try {
            const season = (await this.readSeasons()).find(s => s.id === seasonId);
            
            if (!season) {
                return undefined;
            }
            
            // Load and merge Arabic translations if language is Arabic
            const translations = await this.getSeasonTranslations();
            const mergedSeasons = this.mergeSeasonTranslations([season], translations);
            return mergedSeasons[0];
        } catch (ex) {
            if (options?.throwOnError) throw ex;
            console.log(ex);
            return undefined;
        }
    }

    public async getServiceList(seasonId: string): Promise<IServiceInfo[]> {
        const season = (await this.readSeasons()).find(s => s.id === seasonId);
        if (!season) return [];
        // A failed dependency must stop booklet generation, never omit a service silently.
        const services = await Promise.all((season.serviceIds ?? []).map(async serviceId => {
            const service = await this.getService(seasonId, serviceId);
            if (!service) throw new Error(`Unable to load service: ${seasonId}/${serviceId}`);
            return service;
        }));
        return services.sort((a, b) => a.order - b.order);
    }

    public async getService(seasonId: string, serviceId: string): Promise<IServiceInfo | undefined> {
        try {
            const paths = await this.contentPaths();
            const source = await this.readServiceRecord(paths, seasonId, serviceId);
            const resolved = await resolveSharedService(source,
                this.useV6 ? undefined : id => this.read(paths.hymn(id), data => validateIdentity(data, id)),
                id => this.read(paths.content(id), data => validateLibraryRecord(data, id, this.useV6 ? 6 : 5)), this.language);
            if (this.useV6 && source.hymns.some(h => h.learning)) {
                const root = paths.learning();
                const index = await this.read(root + "index.json", readIndex).catch(() => undefined);
                if (index) {
                    for (const hymn of resolved.hymns ?? []) {
                        const binding = source.hymns.find(h => h.hymnId === hymn.id)!;
                        const discovery = discover(binding, index, root);
                        if (discovery) hymn.learning = discovery;
                    }
                }
            }
            return this.mergeServiceTranslation(resolved, await this.getSeasonTranslations());
        } catch (error) {
            this.resources.invalidate();
            throw error;
        }
    }

    /** Opt-in text search only: deduplicate shared records and never fetch media or scores. */
    public async getSearchTextIndex(): Promise<SearchTextDocument[]> {
        const paths = await this.contentPaths();
        const key = paths.searchIndex();
        if (this.searchText?.key === key && this.searchText.expires > Date.now()) return this.searchText.promise;
        const promise = this.loadSearchTextIndex(paths);
        const cached = { key, expires: Infinity, promise };
        this.searchText = cached;
        promise.then(() => { cached.expires = Date.now() + 5 * 60_000; }, () => {
            if (this.searchText === cached) this.searchText = undefined;
            this.resources.invalidate();
        });
        return promise;
    }

    private async loadSearchTextIndex(paths: ReturnType<typeof createContentPaths>): Promise<SearchTextDocument[]> {
        const v6 = this.useV6 ? await this.readSearchProjection(paths) : undefined;
        const index = v6?.references ?? await this.getReferenceIndex();
        const servicePaths = Array.from(new Set(Object.values(index).flatMap(entry => (entry.usages || []).map(use => use.seasonId + "/" + use.serviceId))));
        const documents: SearchTextDocument[] = [];
        const records = new Map<string, Promise<SearchPassage[]>>();
        // Limit the work queue as well as HTTP concurrency. No request per keystroke.
        let next = 0;
        const worker = async () => {
            while (next < servicePaths.length) {
                const [seasonId, serviceId] = servicePaths[next++].split("/");
                const service = await this.readServiceRecord(paths, seasonId, serviceId);
                for (const hymn of service.hymns) {
                    const passages: SearchPassage[] = [];
                    for (const ref of hymn.formats["1"] || []) {
                        let record = records.get(ref.contentId);
                        if (!record) {
                            record = this.read(paths.content(ref.contentId), data => validateLibraryRecord(data, ref.contentId, this.useV6 ? 6 : 5)).then(value => {
                                if (value.contentType !== "Text") throw new Error("Invalid search text assignment");
                                return (value.content as unknown as ITextContent).paragraphs.filter(p => !p.isComment)
                                    .flatMap(p => p.columns.map(column => ({ text: searchPlainText(column.content), language: column.language }))).filter(p => p.text);
                            });
                            records.set(ref.contentId, record);
                        }
                        passages.push(...await record);
                    }
                    const group = v6?.groupByPlacement.get(placementPath({ seasonId, serviceId, hymnId: hymn.hymnId }));
                    if (passages.length) documents.push({ hymnId: group ?? hymn.hymnId, seasonId, serviceId,
                        passages: Array.from(new Map(passages.map(p => [JSON.stringify([p.language, p.text]), p])).values()) });
                }
            }
        };
        // Wait for every worker even on failure, so retry cannot overlap an old batch.
        const outcomes = await Promise.allSettled(Array.from({ length: Math.min(4, servicePaths.length) }, worker));
        const failed = outcomes.find(outcome => outcome.status === "rejected") as PromiseRejectedResult | undefined;
        if (failed) throw failed.reason;
        return documents;
    }

    private async readSearchProjection(paths: ReturnType<typeof createContentPaths>) {
        return projectV6Search(await this.read(paths.searchIndex(), readV6SearchIndex));
    }

    public async getReferenceIndex(): Promise<IReferenceIndex> {
        try {
            if (this.useV6) return (await this.readSearchProjection(await this.contentPaths())).references;
            const source = await this.read<IReferenceIndex>(this.v5Paths.hymnReferences());
            const index: IReferenceIndex = JSON.parse(JSON.stringify(source));
            for (const entry of Object.values(index)) entry.usages = [];
            // Existing v4 publishers contain only canonical names. Read thin assignments
            // to include contextual titles without fetching hymn or library payloads.
            const seasons = await this.readSeasons();
            const servicePaths = new Set([
                ...Object.values(index).flatMap(entry => entry.services),
                ...seasons.flatMap(season => (season.serviceIds ?? []).map(id => `${season.id}/${id}`))
            ]);
            const locations = Array.from(servicePaths, path => {
                const parts = path.split("/");
                if (parts.length !== 2) throw new Error("Invalid service reference");
                return parts;
            });
            await Promise.all(locations.map(async ([seasonId, serviceId]) => {
                const service = await this.readSharedService(seasonId, serviceId);
                for (const binding of service.hymns) {
                    const entry = index[binding.hymnId];
                    if (!entry) throw new Error(`Missing hymn reference: ${binding.hymnId}`);
                    entry.usages!.push({ seasonId, serviceId, ...assignmentTitle(binding, entry) });
                }
            }));
            return index;
        } catch (ex) {
            this.resources.invalidate();
            throw ex;
        }
    }

    public async getServiceHymnList(seasonId: string, serviceId: string): Promise<IHymnInfo[]> {
        return (await this.getService(seasonId, serviceId))?.hymns ?? [];
    }

    public async getServiceHymn(seasonId: string, serviceId: string, hymnId: string): Promise<IHymnInfo> {
        const hymn = (await this.getServiceHymnList(seasonId, serviceId)).find(h => h.id === hymnId);
        if (!hymn) throw new Error("Hymn not found");
        return hymn;
    }

    public async getServiceHymnFormatList(seasonId: string, serviceId: string, hymnId: string): Promise<IFormatInfo[]> {
        return (await this.getServiceHymn(seasonId, serviceId, hymnId)).formats ?? [];
    }

    public async getServiceHymnFormat(seasonId: string, serviceId: string, hymnId: string, formatId: string): Promise<IFormatInfo | undefined> {
        return (await this.getServiceHymnFormatList(seasonId, serviceId, hymnId)).find(f => f.id === formatId);
    }

    public async getServiceHymnsFormatVariationList<T extends IHymnContent>(seasonId: string, serviceId: string, hymnId: string, formatId: string): Promise<IVariationInfo<T>[]> {
        return ((await this.getServiceHymnFormat(seasonId, serviceId, hymnId, formatId))?.variations ?? []) as IVariationInfo<T>[];
    }
}
