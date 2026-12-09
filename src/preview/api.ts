/** REST client for the notes API, mounted on the Storybook dev server (same origin). */

import { API_BASE } from '../shared/events';
import type { DomSnapshot, Thread, ThreadInput } from '../shared/types';

/** A hung request would leave the composer busy forever; every call times out. */
const FETCH_TIMEOUT_MS = 10_000;
const fetchTimeout = (): { signal: AbortSignal } => ({ signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });

async function json(res: Response): Promise<unknown> {
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(`communicado: non-JSON response (${res.status})`);
  }
  if (!res.ok) {
    const message =
      body && typeof body === 'object' && 'error' in body
        ? String((body as { error: unknown }).error)
        : `communicado: HTTP ${res.status}`;
    throw new Error(message);
  }
  return body;
}

/** Throw on a malformed body so callers keep their last good state instead of rendering garbage. */
function asThreadsEnvelope(body: unknown): Thread[] {
  if (body && typeof body === 'object' && Array.isArray((body as { threads?: unknown }).threads)) {
    return (body as { threads: Thread[] }).threads;
  }
  throw new Error('communicado: malformed threads envelope (expected {threads: []})');
}

function asThread(body: unknown, what: string): Thread {
  if (body && typeof body === 'object' && typeof (body as { id?: unknown }).id === 'string') {
    return body as Thread;
  }
  throw new Error(`communicado: malformed ${what} response (expected a thread document)`);
}

export async function getThreads(storyId?: string): Promise<Thread[]> {
  const url = storyId ? `${API_BASE}/threads?storyId=${encodeURIComponent(storyId)}` : `${API_BASE}/threads`;
  const body = await json(await fetch(url, { cache: 'no-store', ...fetchTimeout() }));
  return asThreadsEnvelope(body);
}

export async function createThread(input: ThreadInput): Promise<Thread> {
  return asThread(
    await json(
      await fetch(`${API_BASE}/threads`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
        ...fetchTimeout(),
      }),
    ),
    'createThread',
  );
}

/** `statusAuthor` is not stored; the server names it in the notice comment it appends on verdict changes. */
export async function patchThread(thread: Thread, statusAuthor?: string): Promise<Thread> {
  return asThread(
    await json(
      await fetch(`${API_BASE}/threads/${encodeURIComponent(thread.id)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(statusAuthor ? { ...thread, statusAuthor } : thread),
        ...fetchTimeout(),
      }),
    ),
    'patchThread',
  );
}

export async function addComment(threadId: string, body: string, author: string): Promise<Thread> {
  return asThread(
    await json(
      await fetch(`${API_BASE}/threads/${encodeURIComponent(threadId)}/comments`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        // createdAt is the idempotency key: an identical retry replays server-side
        body: JSON.stringify({ body, author, createdAt: new Date().toISOString() }),
        ...fetchTimeout(),
      }),
    ),
    'addComment',
  );
}

/** Evidence upload; idempotent per thread. */
export async function postSnapshot(threadId: string, snapshot: DomSnapshot): Promise<void> {
  await json(
    await fetch(`${API_BASE}/threads/${encodeURIComponent(threadId)}/snapshot`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(snapshot),
      ...fetchTimeout(),
    }),
  );
}

/** A thread's stored snapshot, for recall. Throws when there is none. */
export async function getSnapshot(threadId: string): Promise<DomSnapshot> {
  return (await json(await fetch(`${API_BASE}/threads/${encodeURIComponent(threadId)}/snapshot`, { cache: 'no-store', ...fetchTimeout() }))) as DomSnapshot;
}
