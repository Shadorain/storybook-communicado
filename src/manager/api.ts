import { apiFetch } from '../shared/api';
import { API_BASE } from '../shared/events';
import type { Thread } from '../shared/types';

const storyQuery = (storyId: string | undefined): string => (storyId ? `storyId=${encodeURIComponent(storyId)}` : '');

/** Threads plus the ids that carry a DOM snapshot (a sibling field). */
export async function fetchThreads(storyId?: string): Promise<{ threads: Thread[]; snapshots: Set<string> }> {
  const q = storyQuery(storyId);
  const o = (await apiFetch(`/threads${q ? `?${q}` : ''}`)) as { threads?: Thread[]; snapshots?: string[] } | null;
  return { threads: o?.threads ?? [], snapshots: new Set(o?.snapshots ?? []) };
}

export async function fetchExport(format: 'md' | 'json', storyId?: string): Promise<string> {
  const q = [`format=${format}`, format === 'md' && 'mode=full', storyQuery(storyId)].filter(Boolean).join('&');
  const r = await fetch(`${API_BASE}/export?${q}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`export failed: HTTP ${r.status}`);
  return r.text();
}
