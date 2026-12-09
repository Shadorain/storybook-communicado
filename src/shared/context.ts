/**
 * The pure half of context capture: which Storybook
 * globals are worth keeping on a note, and which args the reviewer changed.
 */

import type { Thread, ThreadContext } from './types';

/** Globals Storybook core and its essentials own; they describe tooling state,
 *  not the view under review. */
const INTERNAL_GLOBALS = new Set(['measureEnabled', 'outline', 'backgrounds', 'grid', 'locale', 'vision', 'a11y']);

function isEmptyViewport(v: unknown): boolean {
  if (v == null || v === '') return true;
  if (typeof v === 'object' && !Array.isArray(v)) {
    if (Object.keys(v).length === 0) return true;
    return 'value' in v && (v.value === undefined || v.value === '');
  }
  return false;
}

/** Keep `theme`, `viewport` when set, and any consumer-defined global; drop
 *  Storybook internals and empty values. */
export function filterGlobals(globals: Record<string, unknown> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!globals) return out;
  for (const [k, v] of Object.entries(globals)) {
    if (INTERNAL_GLOBALS.has(k) || v === undefined || v === '') continue;
    if (k === 'viewport' && isEmptyViewport(v)) continue;
    out[k] = v;
  }
  return out;
}

function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a === 'function' || typeof b === 'function') return false;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    try {
      return JSON.stringify(a) === JSON.stringify(b);
    } catch {
      return false;
    }
  }
  return false;
}

/** Args that differ from the story's initial args. A key removed from the
 *  current args counts as changed to `undefined`. Functions (actions) never
 *  count: Storybook re-creates them, so identity differs without a user edit. */
export function diffArgs(initial: Record<string, unknown> | undefined, current: Record<string, unknown> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const a = initial ?? {};
  const b = current ?? {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const next = b[k];
    if (typeof next === 'function' || typeof a[k] === 'function') continue;
    if (!sameValue(a[k], next)) out[k] = next;
  }
  return out;
}

export interface PreviewContextInput {
  globals?: Record<string, unknown>;
  initialArgs?: Record<string, unknown>;
  args?: Record<string, unknown>;
  viewport?: { width: number; height: number };
}

/** The client-reported `context` of a new thread (branch/commit are the server's). */
export function buildContext(input: PreviewContextInput): ThreadContext {
  const globals = filterGlobals(input.globals);
  const args = diffArgs(input.initialArgs, input.args);
  const ctx: ThreadContext = {};
  if (typeof globals.theme === 'string') ctx.theme = globals.theme;
  if (Object.keys(globals).length) ctx.globals = globals;
  if (input.viewport) ctx.viewport = { width: Math.round(input.viewport.width), height: Math.round(input.viewport.height) };
  if (Object.keys(args).length) ctx.args = args;
  return ctx;
}

/** Same commit? Abbreviations compare by common prefix (git short hashes). */
export function sameCommit(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return true;
  const n = Math.min(a.length, b.length);
  return n >= 4 && a.slice(0, n) === b.slice(0, n);
}

/** `label=Hi, size=lg` — the compact args line of a panel row. */
export function compactArgs(args: Record<string, unknown> | undefined, max = 80): string {
  if (!args) return '';
  const parts = Object.entries(args).map(([k, v]) => {
    let s: string;
    try {
      s = typeof v === 'string' ? v : JSON.stringify(v) ?? String(v);
    } catch {
      s = String(v);
    }
    return `${k}=${s.length > 24 ? `${s.slice(0, 23)}…` : s}`;
  });
  const line = parts.join(', ');
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}

/** Notes waiting on someone: `todo` (open or rejected: agent work) and `check` (fixed: a person verifies). */
export interface NoteCounts {
  todo: number;
  check: number;
}

/** Counts per story id; parents (components) sum their stories. Resolved notes are not counted. */
export function noteCounts(threads: Array<Pick<Thread, 'storyId' | 'status'>>): Map<string, NoteCounts> {
  const m = new Map<string, NoteCounts>();
  const bump = (id: string, key: keyof NoteCounts): void => {
    const c = m.get(id) ?? { todo: 0, check: 0 };
    c[key]++;
    m.set(id, c);
  };
  for (const t of threads) {
    if (t.status === 'resolved') continue;
    const key = t.status === 'fixed' ? 'check' : 'todo';
    bump(t.storyId, key);
    const cut = t.storyId.indexOf('--');
    if (cut > 0) bump(t.storyId.slice(0, cut), key);
  }
  return m;
}
