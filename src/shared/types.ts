/**
 * storybook-communicado — shared domain types.
 *
 * Lean by design (user feedback: previous JSON export was "extremely verbose").
 * A thread = one pin/region + its comment thread + everything an implementer
 * agent needs to find the code: story metadata (index.json) and React component
 * metadata (fiber walk at capture time). DOM selectors are the fallback anchor,
 * not the identity.
 */


/** open → fixed ("ready to check", agent) → resolved (people confirm) |
 *  rejected (people decline the fix). resolved → open reopens. Agents may set
 *  only open/fixed; resolved/rejected and deletes are browser-only. */
export type ThreadStatus = 'open' | 'fixed' | 'rejected' | 'resolved';
export type ThreadKind = 'pin' | 'region';

/** Hard cap on ONE comment body (server 413, composer submit-guard); md
 *  digests clip for display, the store and json export keep the full body. */
export const MAX_BODY_CHARS = 64_000;

/** Display clip for digest headline + reply lines (md only). */
export const DIGEST_CLIP_CHARS = 200;

/** Story metadata captured at pin time (from /index.json + CSF render context). */
export interface StoryRef {
  storyId: string;
  /** Sidebar group title, e.g. "Nimbus Components". */
  title?: string;
  /** Story name, e.g. "Danger". */
  name?: string;
  /** CSF file that declares the story (relative to project root). */
  importPath?: string;
  /** File providing meta.component when the indexer detected it. */
  componentPath?: string;
  /** Deep link to open this story in the manager. */
  url?: string;
}

/** JSX creation site of the nearest component (parsed from fiber _debugStack). */
export interface ComponentSource {
  file: string;
  line?: number;
  column?: number;
}

/**
 * React component identity for the pinned element — the differentiator.
 * Everything optional: guarded fiber walk, absent in production builds.
 */
export interface ComponentRef {
  /** Nearest React component display name. */
  name?: string;
  /** Component chain, innermost last, bounded length. */
  chain: string[];
  /** JSX site: file:line:col (dev only, from _debugStack). */
  source?: ComponentSource;
  /** Small stringified prop values of the nearest component (bounded count/size). */
  props?: Record<string, string>;
  /** React `key` of the nearest component instance — the exact list-item
   *  identity when the pinned node sits inside a .map() (v0.5.0). */
  key?: string;
}

export interface TextQuote {
  exact: string;
  prefix?: string;
  suffix?: string;
  occurrenceIndex?: number;
}

export interface Fragment {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface AnchorSelector {
  cssSelector?: string;
  textQuote?: TextQuote;
  fragment?: Fragment;
}

export interface AttrFingerprint {
  name: string;
  value: string;
}

export interface ElementFingerprint {
  tag: string;
  /** v0.6.7 (E2E P0): OPTIONAL at runtime — legacy/seeded threads carry
   *  fingerprints without attrs (4 baked demo threads crashed every fresh
   *  visitor's story until the consumers learned to guard). Capture always
   *  writes it; consumption must not assume it. */
  attrs?: AttrFingerprint[];
  neighborText?: string;
  /** v0.6.16 (wave-6, the 55-d P3-1 residual): the element's OWN text at
   *  capture (normalized + clipped). Additive — legacy anchors lack it and
   *  the neighbor rung simply skips the cross-check for them. Discriminates
   *  the shift-up deletion shape: the next same-tag/same-neighbor row that
   *  slides into the recorded bbox carries DIFFERENT own text. */
  ownText?: string;
}

/** DOM context of the pinned element — the fields an agent needs to identify
 *  the EXACT node (v0.5.0: id/classes/testid/nth/form metadata, dogfood + user
 *  feedback "not precise enough"). All optional, all clipped server-agnostic. */
export interface TargetContext {
  tag: string;
  role?: string;
  ariaLabel?: string;
  text?: string;
  /** Element id attribute. */
  id?: string;
  /** Space-separated class list (clipped) — e.g. "value tabular-nums". */
  classes?: string;
  /** data-testid (and data-test / data-test-id) attribute. */
  testid?: string;
  /** 1-based index of this element among same-tag siblings — disambiguates
   *  list items when id/classes are absent. */
  nth?: number;
  /** form control name / button name attribute. */
  name?: string;
  /** form control value (password inputs are masked). */
  value?: string;
  placeholder?: string;
  /** img alt text. */
  alt?: string;
  /** Human form label (label[for], wrapping label, or aria-labelledby). */
  label?: string;
  /** Clipped outerHTML — SHORT (verbose JSON was feedback #1). */
  outerHTML?: string;
}

/** Plan-b visual evidence (v0.5.0): the story canvas DOM serialized AT PIN
 *  TIME with the pinned element marked (data-communicado-snap="1"). Text, not
 *  pixels — any model can read it; ?format=svg wraps it into a human-viewable
 *  "screenshot" via foreignObject. Stored per thread, OUTSIDE the thread
 *  payload (listings stay lean); fetched on demand only. */
export interface DomSnapshot {
  format: 'dom';
  /** Serialized story-root outerHTML; the pinned element carries data-communicado-snap="1". */
  html: string;
  /** True when the serializer had to hard-truncate (huge DOM). */
  clipped: boolean;
  capturedAt: string;
  /** Story-root box at capture time — sizing for the SVG wrapper view. */
  width: number;
  height: number;
  /** v0.6.9 (S3): 'frozen' = the FROZEN CONTAINER's html (story clone at its
   *  rect + portal clones as children — recall mounts it verbatim). Absent =
   *  the legacy story-root shape (recall positions it at the live root's
   *  rect). Additive: old snapshots simply lack it. */
  surface?: 'story' | 'frozen';
  /** v0.6.13 (S9/DD-17a): the scroller position at capture time, so recall
   *  re-shows the VIEW the pinner saw, not just the DOM. Two semantics, one
   *  field: the legacy story-root shape stores the WINDOW scroll (the SB
   *  preview document is the scroller — verified live; recall translates it
   *  by the live window's current scroll because the holder sits at the live
   *  root's today-rect); the 'frozen' surface stores the frozen container's
   *  OWN exploration scroll (applied verbatim — the stored children's inline
   *  rects already encode the freeze-time window scroll). Optional: absent
   *  on legacy snapshots → recall keeps today's top + pin-centering. */
  scroll?: { x: number; y: number };
}

/** The pinned element anchor package (ported multi-selector engine). */
export interface ThreadTarget {
  kind: ThreadKind;
  selector: AnchorSelector;
  fingerprint?: ElementFingerprint;
  context: TargetContext;
  bbox: BBox;
  captureViewportWidth: number;
}


export interface Comment {
  id: string;
  author: string;
  body: string;
  createdAt: string;
}

/** Where a note was left. branch/commit are server-owned (filled from git at
 *  creation); the rest is client-reported. */
export interface ThreadContext {
  theme?: string;
  globals?: Record<string, unknown>;
  viewport?: { width: number; height: number };
  /** Changed args only. */
  args?: Record<string, unknown>;
  branch?: string;
  commit?: string;
}

export interface Thread {
  id: string;
  /** Per-story sequential number, server-assigned. */
  number: number;
  storyId: string;
  status: ThreadStatus;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
  /** v0.6.12 (DD-42 fold, extends public v0.6.9): store-owned EVENT PROOF,
   *  stamped on every DOWNWARD status transition (any rank decrease on
   *  open < fixed < rejected < resolved: resolved→open, fixed→open,
   *  rejected→open the verdict-clear, rejected→fixed the resubmit), cleared
   *  again on the next →resolved.
   *  Server-owned; never rendered. */
  reopenedAt?: string;
  /** Author of the first comment (thread owner). */
  author: string;
  story: StoryRef;
  component?: ComponentRef | null;
  /** Absent on whole-story notes (pinned:false). */
  target?: ThreadTarget;
  comments: Comment[];
  /** false = a whole-story note (the target is the story root). */
  pinned: boolean;
  context?: ThreadContext;
  /** v0.6.9 (S3): captured while the view was FROZEN — the anchor was taken
   *  against the frozen clone (no live fiber: component meta is honestly
   *  absent) and the stored snapshot is the source of truth for review
   *  (recall). Advisory UI metadata: a third-party full-document PATCH may
   *  drop it; no engine behavior keys on it. */
  transient?: boolean;
}

/** GET /health. */
export interface HealthInfo {
  ok: true;
  version: string;
  bootedAt: string;
  threads: number;
  warnings?: string[];
}

/** GET /meta: the running checkout. */
export interface MetaInfo {
  version: string;
  branch: string | null;
  commit: string | null;
}

/** Payload preview sends when creating a thread (server fills number/status). */
export interface ThreadInput {
  id?: string;
  storyId: string;
  story?: Partial<StoryRef>;
  component?: ComponentRef | null;
  target?: ThreadTarget;
  comments: Comment[];
  /** Default true. */
  pinned?: boolean;
  /** branch/commit are ignored; the server fills them. */
  context?: ThreadContext;
  /** v0.6.9 (S3): true when pinned inside a frozen view. */
  transient?: boolean;
}

/** Lean JSON export envelope. */
export interface ExportBundle {
  generatedAt: string;
  exportUrl: string;
  /** Commit of the running checkout (threads with another commit carry commitMismatch). */
  commit?: string | null;
  stories: ExportedStory[];
}

export interface ExportedStory {
  story: StoryRef;
  counts: { open: number; fixed: number; rejected: number; resolved: number };
  threads: ExportedThread[];
}

export interface ExportedThread extends Thread {
  /** Storybook URL reopening the story in the note's captured state, panel on this thread. */
  restoreUrl: string;
  /** The note was left on a different commit than the running checkout. */
  commitMismatch: boolean;
}
