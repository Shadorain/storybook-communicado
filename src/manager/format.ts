import type { NoteCounts } from '../shared/context';
import type { Thread, ThreadStatus } from '../shared/types';
import { isTempId } from '../shared/outbox';
import { restoreSearch } from '../shared/restore';

export const STATUS_LABEL: Record<ThreadStatus, string> = {
  open: 'open',
  fixed: 'ready to check',
  resolved: 'resolved',
  rejected: 'rejected',
};

export const isOpen = (t: Thread): boolean => t.status === 'open';

/** "2 to do, 1 to check" for badges and tooltips. */
export function countsTitle(c: NoteCounts | undefined): string {
  const parts = [c?.todo && `${c.todo} to do`, c?.check && `${c.check} to check`].filter(Boolean);
  return parts.length ? parts.join(', ') : 'nothing waiting';
}

export function ago(iso: string): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return '';
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  return `${Math.round(s / 3600)}h ago`;
}

export interface Activity {
  author: string;
  body: string;
  createdAt: string;
}

/** Latest comment by createdAt: a merge can interleave the append order. */
export function lastActivity(t: Thread): Activity | null {
  let best: Activity | null = null;
  let bestT = -Infinity;
  for (const c of t.comments ?? []) {
    if (!c || typeof c.body !== 'string' || !c.body) continue;
    const ts = Date.parse(c.createdAt ?? '');
    if (!Number.isFinite(ts) || ts <= bestT) continue;
    bestT = ts;
    best = { author: String(c.author ?? '?'), body: c.body, createdAt: c.createdAt };
  }
  return best;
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
