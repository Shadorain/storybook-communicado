import type { NoteCounts } from '../shared/context';
import type { Thread } from '../shared/types';
import { isTempId } from '../shared/outbox';
import { mentionsName, parseMentions } from '../shared/mentions';
import { restoreSearch } from '../shared/restore';


/** "2 to do, 1 to check" for badges and tooltips. */
export function countsTitle(c: NoteCounts | undefined): string {
  const parts = [c?.todo && `${c.todo} to do`, c?.check && `${c.check} to check`].filter(Boolean);
  return parts.length ? parts.join(', ') : 'nothing waiting';
}

export function ago(iso: string): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return '';
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.round(s / 60) || 1}m ago`;
  if (s < 86_400) return `${Math.round(s / 3600)}h ago`;
  if (s < 30 * 86_400) return `${Math.round(s / 86_400)}d ago`;
  return new Date(t).toISOString().slice(0, 10);
}

/** Authors present in `threads`, by first appearance. */
export function authorsOf(threads: Thread[]): string[] {
  const seen = new Set<string>();
  for (const t of threads) for (const c of t.comments) if (c.author) seen.add(c.author);
  return [...seen];
}

/** Case-insensitive match over every comment's body and author. */
export function matchesSearch(t: Thread, query: string, author: string): boolean {
  if (author && !t.comments.some((c) => c.author === author)) return false;
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return t.comments.some((c) => c.body.toLowerCase().includes(q) || c.author.toLowerCase().includes(q));
}

/** Story title, then number: resolving a note must never reorder the list. */
export function byStory(threads: Thread[]): Thread[] {
  return [...threads].sort((a, b) => {
    const sa = a.story?.title ?? a.storyId;
    const sb = b.story?.title ?? b.storyId;
    if (sa !== sb) return sa < sb ? -1 : 1;
    return (a.number ?? 0) - (b.number ?? 0);
  });
}

/** Most recently touched first; never-touched notes fall back to createdAt. */
export function byRecent(threads: Thread[]): Thread[] {
  const key = (t: Thread): string => String(t.updatedAt ?? t.createdAt ?? '');
  return [...threads].sort((a, b) => key(b).localeCompare(key(a)));
}

export const isWholeEntry = (t: Thread): boolean => t.pinned === false || !t.target;

/** Reload the manager on the note's story with its theme/args, the panel
 *  open on the note. */
export function restoreView(t: Thread): void {
  window.location.assign(`${window.location.pathname}${restoreSearch(t, isTempId(t.id) ? undefined : { threadId: t.id })}`);
}

/** A shareable URL that reopens the note's story and view with the note selected. */
export const noteLink = (t: Thread): string => `${window.location.origin}${window.location.pathname}${restoreSearch(t, { threadId: t.id })}`;

/** Whether any comment on `t` mentions `name`; queued comments have no server-parsed list yet. */
export const mentions = (t: Thread, name: string): boolean => t.comments.some((c) => mentionsName(c.mentions ?? parseMentions(c.body), name));
