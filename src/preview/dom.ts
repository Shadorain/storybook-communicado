/**
 * Small preview-side helpers shared by the layer modules: the Storybook
 * channel, per-browser preferences, the review root and the inert veil.
 */

import { addons } from 'storybook/preview-api';
import { AUTHOR_KEY, type PinsMode } from '../shared/events';
import { OVERLAY_ATTR } from './hittest';

interface Channel {
  on<A extends unknown[]>(event: string, cb: (...args: A) => void): void;
  removeListener<A extends unknown[]>(event: string, cb: (...args: A) => void): void;
  emit(event: string, payload?: unknown): void;
}

export function channel(): Channel {
  // Storybook's Channel type is internal; this is the structural subset we use.
  return addons.getChannel() as unknown as Channel;
}

/** Emit, ignoring a channel that is not ready yet. */
export function emit(event: string, payload?: unknown): void {
  try {
    channel().emit(event, payload);
  } catch {
    /* channel not ready */
  }
}

/* ------------------------------ preferences ------------------------------- */

function readPref(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writePref(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage blocked: the value lives for this page only */
  }
}

const COMMENT_ORDER_KEY = 'communicado:commentOrder';
const HINT_SEEN_KEY = 'communicado:firstRunHintSeen';
const PINS_MODE_KEY = 'communicado:pinsMode';

/** The stored author, or '' when the reviewer has not named themselves yet. */
export const storedAuthor = (): string => readPref(AUTHOR_KEY)?.trim() ?? '';
export const getAuthor = (): string => storedAuthor() || 'reviewer';
export const saveAuthor = (name: string): void => writePref(AUTHOR_KEY, name);

export const newestFirstPref = (): boolean => readPref(COMMENT_ORDER_KEY) !== 'oldest';
export const saveNewestFirst = (v: boolean): void => writePref(COMMENT_ORDER_KEY, v ? 'newest' : 'oldest');

export function storedPinsMode(): PinsMode {
  const v = readPref(PINS_MODE_KEY);
  return v === 'all' || v === 'none' ? v : 'active';
}
export const savePinsMode = (m: PinsMode): void => writePref(PINS_MODE_KEY, m);

export const firstRunHintSeen = (): boolean => readPref(HINT_SEEN_KEY) === '1';
export const dismissFirstRunHint = (): void => writePref(HINT_SEEN_KEY, '1');

/* --------------------------------- DOM ----------------------------------- */

/** Dark when the first opaque background behind `el` is dark (docs pages, themed stories); otherwise the OS preference. */
export function prefersDark(el: Element): boolean {
  for (let n: Element | null = el; n; n = n.parentElement) {
    const m = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/.exec(getComputedStyle(n).backgroundColor);
    if (m && (m[4] === undefined || Number(m[4]) > 0.5)) {
      const [r, g, b] = [m[1], m[2], m[3]].map(Number);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128;
    }
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

/** The element notes anchor to: the story canvas, or the docs page. */
export function reviewRoot(docs: boolean): HTMLElement {
  const id = docs ? 'storybook-docs' : 'storybook-root';
  return document.getElementById(id) ?? document.body;
}

/** For an element on a docs page: the id of the embedded story it sits in. */
export function embeddedStoryId(el: Element): string | undefined {
  const anchor = el.closest('[id^="anchor--"]');
  if (anchor) return anchor.id.replace(/^anchor--(primary--)?/, '');
  return el.closest('[id^="story--"]')?.id.replace(/^story--|(--primary)?-inner$|--primary$/g, '');
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), max < min ? min : max);
}

export function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Inert every element except the paths to our overlays and `keep`. The overlay
 * lives inside the story root, so a flat body-children pass would inert it
 * too; walking down one level per path suffices because inert cascades.
 * Elements the story already inerted are left alone so lifting only undoes ours.
 */
export function inertOutside(keep: Element | null): Element[] {
  const overlays = Array.from(document.querySelectorAll(`[${OVERLAY_ATTR}]`));
  const onPath = (el: Element): boolean => overlays.some((o) => el.contains(o)) || (keep != null && el.contains(keep));
  const inerted: Element[] = [];
  const walk = (parent: Element): void => {
    for (const child of Array.from(parent.children)) {
      if (onPath(child)) {
        if (!overlays.includes(child) && child !== keep) walk(child);
      } else if (!child.hasAttribute('inert')) {
        child.setAttribute('inert', '');
        inerted.push(child);
      }
    }
  };
  walk(document.body);
  return inerted;
}

export function liftInert(els: Element[]): void {
  for (const el of els) el.removeAttribute('inert');
}
