/** Typed calls the canvas makes; responses are checked so callers keep their last good state instead of rendering garbage. */

import { apiFetch, apiSend, threadPath } from '../shared/api';
import type { CommentInput, DomSnapshot, Thread, ThreadInput } from '../shared/types';
import { uid } from './dom';

function asThread(body: unknown, what: string): Thread {
  if (body && typeof body === 'object' && 'id' in body && typeof body.id === 'string') return body as Thread;
  throw new Error(`communicado: malformed ${what} response (expected a thread document)`);
}

export async function getThreads(storyId: string): Promise<Thread[]> {
  const body = await apiFetch(`/threads?storyId=${encodeURIComponent(storyId)}`);
  if (body && typeof body === 'object' && 'threads' in body && Array.isArray(body.threads)) return body.threads as Thread[];
  throw new Error('communicado: malformed threads envelope (expected {threads: []})');
}

export async function createThread(input: ThreadInput): Promise<Thread> {
  return asThread(await apiSend('/threads', 'POST', input), 'createThread');
}

/** `statusAuthor` is not stored; the server names it in the notice comment it appends on verdict changes. */
export async function patchThread(thread: Thread, statusAuthor: string): Promise<Thread> {
  return asThread(await apiSend(threadPath(thread.id), 'PATCH', { ...thread, statusAuthor }), 'patchThread');
}

export async function addComment(threadId: string, body: string, author: string, attachments: string[] = []): Promise<Thread> {
  const input: CommentInput = { id: uid('c'), body, author, ...(attachments.length ? { attachments } : {}) };
  return asThread(await apiSend(`${threadPath(threadId)}/comments`, 'POST', input), 'addComment');
}

/** Evidence upload; idempotent per thread. */
export async function postSnapshot(threadId: string, snapshot: DomSnapshot): Promise<void> {
  await apiSend(`${threadPath(threadId)}/snapshot`, 'PUT', snapshot);
}

/** A thread's stored snapshot, for recall. Throws when there is none. */
export async function getSnapshot(threadId: string): Promise<DomSnapshot> {
  return (await apiFetch(`${threadPath(threadId)}/snapshot`)) as DomSnapshot;
}
