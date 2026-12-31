import { normalizeSearch } from '../Providers/HymnsDataProvider/SearchMatching';
import type { Offer } from './discovery';

export type CatalogName = { id: string; name: string; nameAr?: string; order: number };
export type Lesson = { season: CatalogName; service: CatalogName; hymn: CatalogName; offers: Offer[] };
export type LearnCatalog = { items: Lesson[]; partial: boolean };

export function groupLessons(items: Lesson[], by: 'season' | 'service' | 'hymn') {
  const groups = new Map<string, Lesson[]>();
  for (const item of items) {
    const id = item[by].id;
    const group = groups.get(id) ?? [];
    group.push(item);
    groups.set(id, group);
  }
  return Array.from(groups.values());
}

export function sessionCount(items: Lesson[]) {
  return new Set(items.flatMap(i => i.offers.map(o => o.sessionId))).size;
}

export function searchLessons(items: Lesson[], query: string) {
  const q = normalizeSearch(query);
  if (!q) return [];
  return groupLessons(items.filter(({ hymn }) =>
    [hymn.name, hymn.nameAr].some(name => name && normalizeSearch(name).includes(q)),
  ), 'hymn');
}
