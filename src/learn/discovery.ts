import type { Label, Language, View } from '../../vendor/learning/model';
import type { SharedHymnAssignment } from '../Providers/HymnsDataProvider/SharedContent';
export const formatIds = { text: '1', horizontal: '2', vertical: '3' };
export type Offer = {
  sessionId: string;
  slug?: string;
  language: Language;
  title: Label;
  recordings: { id: string; slug?: string; formats: View[] }[];
};
type Index = {
  schemaVersion: number;
  sessions: string[];
  audio: Record<string, { sha256: string; durationMs: number }>;
};
export type Discovery = {
  offers: Offer[];
  index: Index;
  root: string;
  formats: SharedHymnAssignment['formats'];
};
export function readIndex(value: unknown) {
  const index = value as Index;
  if (index?.schemaVersion !== 1 || !Array.isArray(index.sessions) || !index.audio)
    throw Error('Invalid learning index');
  return index;
}
export function validId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(id);
}
export function discover(binding: SharedHymnAssignment, index: Index, root: string): Discovery | undefined {
  if (!Array.isArray(binding.learning)) return;
  const offers: Offer[] = [];
  for (const item of binding.learning as Offer[]) {
    if (
      !validId(item?.sessionId) ||
      !index.sessions.includes(item.sessionId) ||
      !['coptic', 'english', 'arabic'].includes(item.language) ||
      typeof item.title?.en !== 'string' ||
      !item.title.en.trim() ||
      (item.title.ar !== undefined && typeof item.title.ar !== 'string') ||
      !Array.isArray(item.recordings)
    )
      continue;
    const recordings = item.recordings.flatMap((r) => {
      if (!validId(r?.id) || !Array.isArray(r.formats)) return [];
      const formats = r.formats.filter(
        (v) => typeof v === 'string' && Object.hasOwn(formatIds, v) && binding.formats[formatIds[v]]?.length,
      );
      return formats.length ? [{ id: r.id, slug: r.slug, formats }] : [];
    });
    if (recordings.length) offers.push({ ...item, recordings });
  }
  if (offers.length) return { offers, index, root, formats: binding.formats };
}
