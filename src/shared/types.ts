/** Shared domain types. A thread is one pin, region or whole-story note plus its comments. */

/** open → fixed (agent) → resolved | rejected (people). Agents may set only open/fixed. */
export type ThreadStatus = 'open' | 'fixed' | 'rejected' | 'resolved';

/** Cap on one comment body; markdown digests clip further, the store keeps the full body. */
export const MAX_BODY_CHARS = 64_000;

export interface StoryRef {
  /** Storybook entry id: a story (`button--primary`) or a docs page (`button--docs`). */
  storyId: string;
  title?: string;
  name?: string;
  /** CSF or MDX file declaring the entry, relative to the project root. */
  importPath?: string;
  componentPath?: string;
  url?: string;
}

/** JSX creation site of the nearest component (from the fiber's _debugStack). */
export interface ComponentSource {
  file: string;
  line?: number;
  column?: number;
}

/** React identity of the pinned element; absent in production builds. */
export interface ComponentRef {
  name?: string;
  /** Innermost last. */
  chain: string[];
  source?: ComponentSource;
  props?: Record<string, string>;
  /** React key of the nearest component, identifying a list item. */
  key?: string;
}

export interface TextQuote {
  exact: string;
  prefix?: string;
  suffix?: string;
  occurrenceIndex?: number;
}

/** A box in CSS px. */
export interface BBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AnchorSelector {
  cssSelector?: string;
  textQuote?: TextQuote;
  fragment?: BBox;
}

export interface ElementFingerprint {
  tag: string;
  /** Optional on API-created threads. */
  attrs?: Array<{ name: string; value: string }>;
  neighborText?: string;
  /** The element's own text, so a neighbouring row sliding into the recorded box is not mistaken for it. */
  ownText?: string;
}

/** DOM identity of the pinned element, all clipped. */
export interface TargetContext {
  tag: string;
  role?: string;
  ariaLabel?: string;
  text?: string;
  id?: string;
  classes?: string;
  /** data-testid, data-test or data-test-id. */
  testid?: string;
  /** 1-based index among same-tag siblings. */
  nth?: number;
  name?: string;
  /** Masked for password inputs. */
  value?: string;
  placeholder?: string;
  alt?: string;
  label?: string;
  outerHTML?: string;
}

/** The story DOM serialized at pin time, the pinned element marked with data-communicado-snap="1". Stored apart from the thread. */
export interface DomSnapshot {
  format: 'dom';
  html: string;
  clipped: boolean;
  capturedAt: string;
  width: number;
  height: number;
  /** 'frozen': the frozen container's html, mounted verbatim on recall. Absent: the story root, positioned at the live root. */
  surface?: 'story' | 'frozen';
  /** Window scroll for story-root snapshots; the frozen container's own scroll for 'frozen'. */
  scroll?: { x: number; y: number };
}

export interface ThreadTarget {
  kind: 'pin' | 'region';
  selector: AnchorSelector;
  fingerprint?: ElementFingerprint;
  context: TargetContext;
  bbox: BBox;
  captureViewportWidth: number;
}

export const ATTACHMENT_MIMES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;
export type AttachmentMime = (typeof ATTACHMENT_MIMES)[number];
/** Decoded size cap for one attachment. */
export const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024;

/** A stored screenshot as referenced from a comment. `url` is same-origin. */
export interface AttachmentRef {
  id: string;
  url: string;
  mime: AttachmentMime;
  width?: number;
  height?: number;
}

/** POST /attachments response. */
export interface AttachmentInfo extends AttachmentRef {
  bytes: number;
}

export interface Comment {
  id: string;
  author: string;
  /** Markdown subset, see shared/markdown.ts. */
  body: string;
  createdAt: string;
  /** Set when the author edited the body. */
  editedAt?: string;
  attachments?: AttachmentRef[];
  /** Names mentioned in the body (`@Ana`, `@[Ana Lima]`), set by the server. */
  mentions?: string[];
}

/** A comment as clients send it: attachments are ids from POST /attachments. */
export interface CommentInput {
  id?: string;
  author: string;
  body: string;
  createdAt?: string;
  attachments?: string[];
}

/** Where a note was left. branch/commit come from git on the server; the rest is client-reported. */
export interface ThreadContext {
  theme?: string;
  globals?: Record<string, unknown>;
  viewport?: { width: number; height: number };
  /** Changed args only. */
  args?: Record<string, unknown>;
  /** Story embedded in a docs page that the pinned element belongs to. */
  embeddedStoryId?: string;
  branch?: string;
  commit?: string;
}

export interface Thread {
  id: string;
  /** Per-story sequence number. */
  number: number;
  storyId: string;
  status: ThreadStatus;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
  /** Set on every status move down open < fixed < rejected < resolved; cleared on resolve. */
  reopenedAt?: string;
  author: string;
  story: StoryRef;
  component?: ComponentRef | null;
  /** Absent on whole-story notes. */
  target?: ThreadTarget;
  comments: Comment[];
  /** false: a whole-story note. */
  pinned: boolean;
  context?: ThreadContext;
  /** Pinned in a frozen view: the stored snapshot, not the live DOM, is the reference. */
  transient?: boolean;
}

export interface HealthInfo {
  ok: true;
  version: string;
  bootedAt: string;
  threads: number;
  warnings?: string[];
}

export interface MetaInfo {
  version: string;
  branch: string | null;
  commit: string | null;
}

export interface ThreadInput {
  id?: string;
  storyId: string;
  story?: Partial<StoryRef>;
  component?: ComponentRef | null;
  target?: ThreadTarget;
  comments: CommentInput[];
  /** Default true. */
  pinned?: boolean;
  /** branch/commit are ignored. */
  context?: ThreadContext;
  transient?: boolean;
}

export interface ExportBundle {
  generatedAt: string;
  exportUrl: string;
  commit?: string | null;
  stories: ExportedStory[];
}

export interface ExportedStory {
  story: StoryRef;
  counts: { open: number; fixed: number; rejected: number; resolved: number };
  threads: ExportedThread[];
}

export interface ExportedThread extends Thread {
  /** Reopens the story in the note's captured state with the panel on this thread. */
  restoreUrl: string;
  commitMismatch: boolean;
}
