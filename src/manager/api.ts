import { API_BASE } from '../shared/events';
import type { Thread } from '../shared/types';

export async function jfetch(url: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(url, init);
  const text = await res.text();
  // proxy 502s and HTML error pages must not surface as a SyntaxError
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    throw new Error(
      body && typeof body === 'object' && 'error' in body
        ? String(body.error)
        : `HTTP ${res.status}${text ? `: ${text.slice(0, 120)}` : ''}`,
    );
  }
  return body;
}

export const sendJson = (url: string, method: string, body: unknown): Promise<unknown> =>
  jfetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export const threadUrl = (id: string): string => `${API_BASE}/threads/${encodeURIComponent(id)}`;

const storyQuery = (storyId: string | undefined): string => (storyId ? `storyId=${encodeURIComponent(storyId)}` : '');

/** Threads plus the ids that carry a DOM snapshot (a sibling field). */
export async function fetchThreads(storyId?: string): Promise<{ threads: Thread[]; snapshots: Set<string> }> {
  const q = storyQuery(storyId);
  const o = (await jfetch(`${API_BASE}/threads${q ? `?${q}` : ''}`)) as { threads?: Thread[]; snapshots?: string[] };
  return { threads: o.threads ?? [], snapshots: new Set(o.snapshots ?? []) };
}

export async function fetchExport(format: 'md' | 'json', storyId?: string): Promise<string> {
  const q = [`format=${format}`, format === 'md' && 'mode=full', storyQuery(storyId)].filter(Boolean).join('&');
  const r = await fetch(`${API_BASE}/export?${q}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`export failed: HTTP ${r.status}`);
  return r.text();
}
