import type { ThreadContext } from './types';

/** Storybook's own arg-value whitelist for URL-borne strings (core VALIDATION_REGEXP). */
const SAFE_STRING = /^[a-zA-Z0-9 _-]*$/;
const SAFE_KEY = /^[a-zA-Z0-9_-]+$/;

function encodeValue(v: unknown): string | undefined {
  if (v === null) return '!null';
  if (v === undefined) return '!undefined';
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : undefined;
  if (typeof v === 'string') return SAFE_STRING.test(v) ? v.replace(/ /g, '+') : undefined;
  return undefined;
}

function encodePairs(rec: Record<string, unknown> | undefined, skipped?: string[], prefix = ''): string {
  if (!rec) return '';
  const out: string[] = [];
  for (const [k, v] of Object.entries(rec)) {
    const enc = SAFE_KEY.test(k) ? encodeValue(v) : undefined;
    if (enc === undefined) skipped?.push(prefix + k);
    else out.push(`${k}:${enc}`);
  }
  return out.join(';');
}

function globalsOf(context: ThreadContext | undefined): Record<string, unknown> | undefined {
  if (!context) return undefined;
  const g: Record<string, unknown> = { ...(context.globals ?? {}) };
  if (context.theme !== undefined) g.theme = context.theme;
  return Object.keys(g).length ? g : undefined;
}

/** Storybook's docs entries are ids ending in `--docs` (autodocs and MDX alike). */
export function isDocsId(storyId: string): boolean {
  return storyId.endsWith('--docs');
}

/** Storybook manager query string that reopens a note's entry in its captured state. */
export function restoreSearch(t: { storyId: string; context?: ThreadContext }, opts?: { threadId?: string }): string {
  const parts = [`path=/${isDocsId(t.storyId) ? 'docs' : 'story'}/${encodeURIComponent(t.storyId)}`];
  const globals = encodePairs(globalsOf(t.context));
  if (globals) parts.push(`globals=${globals}`);
  const args = encodePairs(t.context?.args);
  if (args) parts.push(`args=${args}`);
  if (opts?.threadId) parts.push(`communicado=${encodeURIComponent(opts.threadId)}`);
  return `?${parts.join('&')}`;
}

/** Context entries `restoreSearch` had to drop (objects, functions, unsafe strings), as `args.x` / `globals.y`. */
export function unrestorable(context: ThreadContext | undefined): string[] {
  const skipped: string[] = [];
  encodePairs(globalsOf(context), skipped, 'globals.');
  encodePairs(context?.args, skipped, 'args.');
  return skipped;
}
