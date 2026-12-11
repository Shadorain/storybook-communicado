/** Browser client for the notes API, shared by the manager and the preview (same origin as Storybook). */

import { API_BASE } from './events';
import type { AttachmentInfo, Thread, ThreadTarget } from './types';

/** A hung request would leave the UI busy forever; every call times out. */
const TIMEOUT_MS = 10_000;

export const threadPath = (id: string): string => `/threads/${encodeURIComponent(id)}`;

/** JSON request; throws the server's `error` text, or the status for non-JSON answers such as a proxy's 502 page. */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<unknown> {
  const res = await fetch(`${API_BASE}${path}`, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS), ...init });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    throw new Error(body && typeof body === 'object' && 'error' in body ? String(body.error) : `HTTP ${res.status}${text ? `: ${text.slice(0, 120)}` : ''}`);
  }
  return body;
}

export function apiSend(path: string, method: string, body: unknown): Promise<unknown> {
  return apiFetch(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
}

/** False when the dev-server API is unreachable (stopped, restarting, network). */
export async function apiHealthy(): Promise<boolean> {
  try {
    const body = await apiFetch('/health');
    return !!body && typeof body === 'object' && 'ok' in body && body.ok === true;
  } catch {
    return false;
  }
}

/** Store a screenshot; `dataUrl` is a png/jpeg/webp/gif data URL (≤ 4 MB decoded). Not queued offline. */
export async function uploadAttachment(name: string, dataUrl: string): Promise<AttachmentInfo> {
  return (await apiSend('/attachments', 'POST', { name, dataUrl })) as AttachmentInfo;
}

/** Browser only; `author` must match the comment's author. Returns the updated thread. */
export async function editComment(threadId: string, commentId: string, author: string, body: string): Promise<Thread> {
  return (await apiSend(`${threadPath(threadId)}/comments/${encodeURIComponent(commentId)}`, 'PATCH', { author, body })) as Thread;
}

/** Reject a fixed thread with the reason as a reply, stored atomically. */
export async function rejectThread(threadId: string, comment: { author: string; body: string; attachments?: string[] }): Promise<Thread> {
  return (await apiSend(threadPath(threadId), 'PATCH', { status: 'rejected', comment })) as Thread;
}

/** Re-attach a thread to a newly picked element. */
export async function repinThread(threadId: string, target: ThreadTarget): Promise<Thread> {
  return (await apiSend(threadPath(threadId), 'PATCH', { target, pinned: true })) as Thread;
}

/** Everyone to offer for @mentions: the server roster plus every note author. */
export async function fetchAuthors(): Promise<string[]> {
  const body = await apiFetch('/authors');
  return body && typeof body === 'object' && 'authors' in body && Array.isArray(body.authors) ? body.authors.filter((a): a is string => typeof a === 'string') : [];
}

/** Add a name to the roster, so others can @mention it before it has written a note. */
export async function registerAuthor(name: string): Promise<void> {
  await apiSend('/authors', 'POST', { name });
}
