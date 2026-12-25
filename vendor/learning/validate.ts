import validators from './shape';
import type { Catalog, Format, Identified, Interval, LearningDocument, Playback, Revision, Timeline } from './model';

export class ContractError extends Error {}
function check(ok: unknown, why: string): asserts ok {
  if (!ok) throw new ContractError(why);
}

function unique<T extends Identified>(items: T[], ids = new Set<string>()) {
  const map = new Map<string, T>();
  for (const item of items) {
    check(!ids.has(item.id), 'Duplicate ID ' + item.id);
    ids.add(item.id);
    map.set(item.id, item);
  }
  return map;
}

function ref<T>(map: Map<string,T>, id: string): T {
  const item = map.get(id);
  check(item !== undefined, 'Unknown reference ' + id);
  return item;
}

function catalog(c: Catalog) {
  const sessions = unique(c.sessions), chanters = unique(c.chanters);
  unique(c.recordings);
  for (const s of c.sessions) check(s.notations[s.titleFrom], 'Missing title source for ' + s.id);
  for (const r of c.recordings) {
    if (r.associations) {
      check(r.language && !r.sessionId && r.sortOrder === undefined && !r.draftRevisionId && !r.publishedRevisionId, 'Mixed recording layouts');
      const used = new Set<string>();
      for (const link of r.associations) {
        check(!used.has(link.sessionId), 'Duplicate recording link');
        used.add(link.sessionId);
        check(ref(sessions, link.sessionId).language === r.language, 'Recording language mismatch');
        check(link.detached || r.status !== 'archived', 'Recording in use');
        check(!link.draftRevisionId || link.draftRevisionId !== link.publishedRevisionId, 'Draft is live');
      }
      check(r.status !== 'published' || r.associations.some(a => !a.detached && a.publishedRevisionId), 'Missing live association');
      ref(chanters, r.chanterId);
      continue;
    }
    check(r.sessionId && r.sortOrder !== undefined, 'Missing recording link');
    ref(sessions, r.sessionId);
    ref(chanters, r.chanterId);
    if (r.status === 'published') check(r.publishedRevisionId, 'Missing live revision for ' + r.id);
    if (r.draftRevisionId) check(r.draftRevisionId !== r.publishedRevisionId, 'Draft is live ' + r.id);
  }
  const placements = new Set<string>();
  for (const order of c.hymnOrders ?? []) {
    check(!placements.has(order.placementId), 'Duplicate placement ' + order.placementId);
    placements.add(order.placementId);
    check(new Set(order.sessionIds).size === order.sessionIds.length, 'Duplicate session in hymn order');
    for (const id of order.sessionIds) ref(sessions, id);
  }
}

/** Topological order includes dependencies even when absent from a local placement. */
export function sourceOrder(doc: Timeline): Format[] {
  const done = new Set<Format>(), stack = new Set<Format>();
  function visit(format: Format) {
    if (done.has(format)) return;
    check(!stack.has(format), 'Cyclic dependency on ' + format);
    const source = doc.sources[format];
    check(source, 'Missing source ' + format);
    stack.add(format);
    for (const dependency of source.dependsOn ?? []) visit(dependency);
    stack.delete(format);
    done.add(format);
  }
  for (const f of Object.keys(doc.sources) as Format[]) visit(f);
  return [...done];
}

function timeline(doc: Playback | Revision) {
  sourceOrder(doc);
  const ids = new Set<string>();
  const boundaries = unique(doc.boundaries, ids), passages = unique(doc.passages, ids);
  unique(doc.jumpSpots, ids);
  unique(doc.mappings, ids);
  const time = (id: string) => ref(boundaries, id).timeMs;
  let prior = -1;
  for (const b of doc.boundaries) {
    check(b.timeMs > prior && b.timeMs <= doc.audio.durationMs, 'Invalid boundary ' + b.id);
    prior = b.timeMs;
  }
  function ordered(rows: Interval[]) {
    let end = 0;
    for (const row of rows) {
      const start = time(row.start);
      check(end <= start && start < time(row.end), 'Overlapping, unordered or empty interval ' + row.id);
      end = time(row.end);
    }
  }
  function inside(parent: Interval | undefined, child: Interval) {
    check(parent && time(parent.start) <= time(child.start) && time(child.end) <= time(parent.end),
      'Outside parent interval ' + child.id);
  }
  ordered(doc.passages);
  for (const jump of doc.jumpSpots) {
    time(jump.boundaryId);
    if (jump.passageId) ref(passages, jump.passageId);
    if (jump.type === 'automatic') {
      check(jump.passageId && ref(passages, jump.passageId).start === jump.boundaryId,
        'Invalid automatic jump ' + jump.id);
    }
  }
  for (const format of new Set(doc.mappings.map(m => m.format))) {
    check(doc.sources[format], 'Missing mapping source ' + format);
    const rows = doc.mappings.filter(m => m.format === format);
    ordered(rows);
    let i = 0;
    for (const m of rows) {
      while (i < doc.passages.length && time(doc.passages[i]!.end) <= time(m.start)) i++;
      inside(doc.passages[i], m);
      if (m.target.kind === 'text') check(m.target.startOffset < m.target.endOffset, 'Empty text range ' + m.id);
    }
  }
  if (doc.kind === 'playback') return;
  const syllables = unique(doc.syllables, ids), notes = unique(doc.events, ids);
  unique(doc.cues, ids);
  ordered(doc.syllables);
  ordered(doc.events);
  for (const s of doc.syllables) inside(ref(passages, s.passageId), s);
  for (const n of doc.events) inside(ref(syllables, n.syllableId), n);
  for (const cue of doc.cues) ref(notes, cue.afterEventId);
  for (const m of doc.mappings) {
    if (m.target.kind === 'stroke') check(m.eventId, 'Stroke without note ' + m.id);
    if (m.eventId) {
      const note = ref(notes, m.eventId);
      check(note.start === m.start && note.end === m.end, 'Note endpoints disagree ' + m.id);
      if (m.syllableId) check(note.syllableId === m.syllableId, 'Wrong note owner ' + m.id);
    }
    if (m.syllableId) inside(ref(syllables, m.syllableId), m);
  }
  const h = doc.history;
  for (const id of [...h.lockedBoundaryIds, ...h.generator?.anchorBoundaryIds ?? []]) time(id);
  if (h.status !== 'draft') check(h.review, 'Review required');
  if (h.status === 'published') check(h.publishedAt, 'Publication date required');
  if (h.origin === 'restored') check(h.restoredFromId, 'Missing restored revision');
}

/** Validate interchange data before narrowing to the catalog, revision or public model. */
export function parseDocument(input: unknown): LearningDocument {
  const kind = (input as {kind?: unknown} | null)?.kind;
  check(kind === 'catalog' || kind === 'playback' || kind === 'revision', 'Unknown learning document');
  const validate = validators[kind];
  if (!validate(input)) {
    const e = validate.errors?.[0];
    throw new ContractError(kind + ' ' + e?.instancePath + ' ' + e?.message);
  }
  const doc = input as LearningDocument;
  if (doc.kind === 'catalog') catalog(doc);
  else timeline(doc);
  return doc;
}
