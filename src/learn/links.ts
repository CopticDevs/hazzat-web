import type { Entry } from './load';
import type { View } from '../../vendor/learning/model';

export const validSlug = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);

export function readerBase(path: string) {
  return path.replace(/\/learn(?:\/[^/]+){0,3}\/?$/, '/learn');
}

export function resolveLink(entries: Entry[], hymn?: string | null, session?: string, recording?: string) {
  const matches = entries.filter((e) => (!hymn || e.hymn.id === hymn) && (!session || e.offer.slug === session));
  const entry = matches[0];
  if (!entry || (session && matches.length !== 1)) return;
  if (!recording) return { entry, take: entry.takes[0] };
  const rows = entry.offer.recordings.filter((r) => r.slug === recording);
  const take = entry.takes.find((t) => t.doc.recordingId === rows[0]?.id);
  if (rows.length === 1 && take) return { entry, take };
}

export function learnLink(base: string, search: string, entry: Entry, recording: string, view: View, service: boolean) {
  const params = new URLSearchParams(search);
  for (const key of ['session', 'recording', 'view', 'hymn']) params.delete(key);
  if (service) params.set('hymn', entry.hymn.id);
  const session = entry.offer.slug;
  const voice = entry.offer.recordings.find((r) => r.id === recording)?.slug;
  const suffix = validSlug(session) && validSlug(voice) ? '/' + session + '/' + voice : '';
  return base + '/' + view + suffix + (params.toString() ? '?' + params : '');
}
