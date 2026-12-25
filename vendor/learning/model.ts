export type Language = 'coptic' | 'english' | 'arabic';
export type View = 'text' | 'horizontal' | 'vertical';
/** Reserved for interchange. The MVP player only accepts View. */
export type Format = View | 'music';
export type ByFormat<T> = Partial<Record<Format, T>>;
export interface Label { en: string; ar?: string }
export interface Identified { id: string }
export interface Interval extends Identified { start: string; end: string }
type Status = 'draft' | 'published' | 'archived';
export interface Chanter extends Identified { name: Label }
export interface SessionPublication {
  withdrawnAt?: string;
  publishedTitle?: string;
  version: number;
  publishedAt?: string;
  notations: ByFormat<string>;
  titleFrom: Format;
  titleOverride?: Label;
  placements: string[];
  recordings: Array<{id: string; revisionId: string; reviewedId: string; chanterName?: string; revisionNumber?: number; formats: View[]}>;
}
export interface Session extends Identified {
  publication?: SessionPublication;
  publicationHistory?: SessionPublication[];
  language: Language;
  status: Status;
  notations: ByFormat<string>;
  titleFrom: Format;
  titleOverride?: Label;
  placements?: string[];
}
export interface Association {
  sessionId: string;
  sortOrder: number;
  coverageId?: string;
  detached?: boolean;
  draftRevisionId?: string;
  publishedRevisionId?: string;
}
export interface Recording extends Identified {
  language?: Language;
  associations?: Association[];
  /** Private playback asset, also available before the first revision. */
  audio?: AudioAsset;
  /** Original single-session entries are migrated when their links change. */
  sessionId?: string;
  chanterId: string;
  name?: Label;
  sortOrder?: number;
  status: Status;
  draftRevisionId?: string;
  publishedRevisionId?: string;
}
export interface Catalog {
  kind: 'catalog';
  schemaVersion: '1.0';
  sessions: Session[];
  recordings: Recording[];
  chanters: Chanter[];
  hymnOrders?: Array<{ placementId: string; sessionIds: string[] }>;
}
export interface AudioAsset {
  assetId: string;
  sha256: string;
  durationMs: number;
  mimeType: 'audio/mp4' | 'audio/mpeg' | 'audio/wav' | 'audio/ogg' | 'audio/flac';
}
export interface Source { contentId: string; sha256: string; dependsOn?: Format[] }
export interface Passage extends Interval { name?: Label }
export interface Boundary extends Identified { timeMs: number }
export interface Syllable extends Interval { passageId: string; pronunciation: string; vowel?: string }
export interface Note extends Interval {
  syllableId: string;
  length: 'short' | 'regular' | 'long' | 'veryLong';
  shape: 'straight' | 'vibrated';
  pitchDirection?: 'up' | 'down';
}
export interface Cue extends Identified { afterEventId: string; kind: 'ensemble' | 'transition' }
export interface Jump extends Identified {
  name: Label; type: 'automatic' | 'manual'; boundaryId: string; passageId?: string;
}
export interface StrokeTarget { kind: 'stroke'; group: number; stroke: number }
export interface TextTarget { kind: 'text'; paragraph: number; startOffset: number; endOffset: number }
export interface MusicTarget { kind: 'music'; partId: string; measure: number; voice: string; noteIndex: number }
export type Mapping = Interval & (
  | { format: 'horizontal' | 'vertical'; target: StrokeTarget }
  | { format: 'text'; target: TextTarget }
  | { format: 'music'; target: MusicTarget }
);
export type PrivateMapping = Mapping & ({ eventId: string; syllableId?: string } | { syllableId: string; eventId?: string });
export interface History extends Identified {
  recordingId: string; number: number; parentId?: string; restoredFromId?: string; baselineId?: string; importSha256?: string;
  origin: 'generated' | 'manual' | 'imported' | 'restored';
  status: 'draft' | 'reviewed' | 'published';
  savedAt: string; savedBy: string; review?: { at: string; by: string }; publishedAt?: string;
  generator?: {
    name: string; version: string; rulesVersion: string; commit?: string;
    planAssetId: string; planSha256: string; generatedAt: string; anchorBoundaryIds: string[];
  };
  lockedBoundaryIds: string[]; warnings: string[];
}
export interface Timeline {
  schemaVersion: '1.0'; language: Language; audio: AudioAsset; sources: ByFormat<Source>;
  boundaries: Boundary[]; passages: Passage[]; jumpSpots: Jump[]; mappings: Mapping[];
}
export interface Revision extends Timeline {
  kind: 'revision'; history: History; syllables: Syllable[]; events: Note[]; cues: Cue[];
  mappings: PrivateMapping[];
  lineage?: Array<{ kind: 'split'|'merge'|'remap'|'add'|'remove'; before: string[]; after: string[] }>;
}
export interface Playback extends Timeline {
  kind: 'playback'; sessionId: string; recordingId: string; revisionId: string;
  sessionName: Label; chanterName: Label; recordingName?: Label; recordingOrder: number;
}
export type LearningDocument = Catalog | Revision | Playback;
