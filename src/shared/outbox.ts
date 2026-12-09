/**
 * Offline outbox: notes, replies and status changes made while the API is
 * unreachable, persisted in localStorage and replayed strictly in order once
 * it is back.
 *
 * Preview and manager share one origin, so both enqueue into the same key;
 * only the manager flushes (one writer, plus a Web Lock across tabs).
 * The queue functions are pure; `flushOutbox` is the only I/O.
 */

import { threadPath } from './api';
import { API_BASE } from './events';
import type { Thread, ThreadInput, ThreadStatus } from './types';

const OUTBOX_KEY = 'communicado:outbox';
const TEMP_PREFIX = 'tmp-';

export type OutboxOp =
  | { id: string; kind: 'create'; threadId: string; input: ThreadInput; at: string }
  | { id: string; kind: 'comment'; threadId: string; body: string; author: string; at: string }
  /** `comment` carries the reason a rejection requires; it is sent with the status in one request. */
  | { id: string; kind: 'status'; threadId: string; status: ThreadStatus; author: string; comment?: string; at: string };

/** Distributive Omit: keeps each op variant's own fields. */
export type NewOutboxOp = OutboxOp extends infer O ? (O extends OutboxOp ? Omit<O, 'id' | 'at'> : never) : never;

export const isTempId = (id: string): boolean => id.startsWith(TEMP_PREFIX);

/** Every remaining op aimed at `tempId` now targets the server's id. */
function remapThreadId(queue: readonly OutboxOp[], tempId: string, realId: string): OutboxOp[] {
  if (tempId === realId) return [...queue];
  return queue.map((op) => (op.threadId === tempId ? { ...op, threadId: realId } : op));
}

/** Drop a sent op; a create that came back with a different id re-targets
 *  the ops queued behind it. */
export function settle(queue: readonly OutboxOp[], opId: string, createdId?: string): OutboxOp[] {
  const op = queue.find((o) => o.id === opId);
  const rest = queue.filter((o) => o.id !== opId);
  return op?.kind === 'create' && createdId ? remapThreadId(rest, op.threadId, createdId) : rest;
}

/** Drop a rejected op. A rejected create takes every op on its thread with
 *  it: they can never be delivered. */
export function discard(queue: readonly OutboxOp[], opId: string): OutboxOp[] {
  const op = queue.find((o) => o.id === opId);
  if (op?.kind === 'create') return queue.filter((o) => o.threadId !== op.threadId);
  return queue.filter((o) => o.id !== opId);
}

/** Overlay the queue on the server's threads: unsent creates become rows,
 *  unsent replies append, the last unsent status wins. Ids of touched rows
 *  land in `unsent`. */
export function applyOutbox(threads: readonly Thread[], queue: readonly OutboxOp[], storyId?: string): { threads: Thread[]; unsent: Set<string> } {
  const byId = new Map(threads.map((t) => [t.id, t] as const));
  const created: Thread[] = [];
  const unsent = new Set<string>();
  for (const op of queue) {
    if (op.kind === 'create') {
      if (storyId && op.input.storyId !== storyId) continue;
      const t: Thread = {
        id: op.threadId,
        number: 0,
        storyId: op.input.storyId,
        status: 'open',
        createdAt: op.at,
        updatedAt: op.at,
        author: op.input.comments[0]?.author ?? '',
        story: { ...op.input.story, storyId: op.input.storyId },
        component: op.input.component ?? null,
        target: op.input.target,
        comments: op.input.comments.map((c, i) => ({ id: c.id ?? `${op.id}-${i}`, author: c.author, body: c.body, createdAt: c.createdAt ?? op.at })),
        pinned: op.input.pinned !== false,
        context: op.input.context,
      };
      byId.set(t.id, t);
      created.push(t);
      unsent.add(t.id);
      continue;
    }
    const t = byId.get(op.threadId);
    if (!t) continue;
    unsent.add(t.id);
    byId.set(
      t.id,
      op.kind === 'comment'
        ? { ...t, updatedAt: op.at, comments: [...t.comments, { id: op.id, author: op.author, body: op.body, createdAt: op.at }] }
        : {
            ...t,
            updatedAt: op.at,
            status: op.status,
            comments: op.comment ? [...t.comments, { id: `${op.id}-c`, author: op.author, body: op.comment, createdAt: op.at }] : t.comments,
          },
    );
  }
  const createdIds = new Set(created.map((t) => t.id));
  return {
    threads: [...created.map((t) => byId.get(t.id)!), ...threads.map((t) => byId.get(t.id)!).filter((t) => !createdIds.has(t.id))],
    unsent,
  };
}

export function loadOutbox(): OutboxOp[] {
  try {
    const raw = localStorage.getItem(OUTBOX_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as OutboxOp[]) : [];
  } catch {
    return [];
  }
}

export function saveOutbox(queue: readonly OutboxOp[]): void {
  try {
    if (queue.length) localStorage.setItem(OUTBOX_KEY, JSON.stringify(queue));
    else localStorage.removeItem(OUTBOX_KEY);
  } catch {
    /* storage blocked: the op stays in memory only */
  }
  listeners.forEach((fn) => fn());
}

const listeners = new Set<() => void>();
/** Same-document change hook; other documents get the `storage` event. */
export function onOutboxChange(fn: () => void): () => void {
  listeners.add(fn);
  const onStorage = (e: StorageEvent): void => {
    if (e.key === OUTBOX_KEY) fn();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener('storage', onStorage);
  };
}

const rid = (p: string): string => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
export const tempThreadId = (): string => rid(TEMP_PREFIX);

export function queueOp(op: NewOutboxOp): OutboxOp {
  const full = { ...op, id: rid('op-'), at: new Date().toISOString() } as OutboxOp;
  saveOutbox([...loadOutbox(), full]);
  return full;
}

/** True when the request never got a usable answer from the API: fetch
 *  rejected (server down, network failure), timed out, or a proxy in front
 *  of the dev server answered 502–504. Callers queue the op offline instead
 *  of reporting an error. */
export function isNetworkError(e: unknown): boolean {
  if (e instanceof TypeError) return true;
  if (e instanceof DOMException && (e.name === 'AbortError' || e.name === 'TimeoutError')) return true;
  return e instanceof Error && /\b50[234]\b/.test(e.message);
}

/** A failure the network caused (retry later) rather than the server refusing. */
class OfflineError extends Error {}

async function send(op: OutboxOp): Promise<string | undefined> {
  const req = (path: string, method: string, body: unknown): Promise<Response> =>
    fetch(`${API_BASE}${path}`, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) }).catch(
      (e: unknown) => {
        throw new OfflineError(e instanceof Error ? e.message : String(e));
      },
    );
  const res =
    op.kind === 'create'
      ? await req('/threads', 'POST', op.input)
      : op.kind === 'comment'
        ? await req(`${threadPath(op.threadId)}/comments`, 'POST', { id: op.id, body: op.body, author: op.author, createdAt: op.at })
        : await req(threadPath(op.threadId), 'PATCH', {
            status: op.status,
            statusAuthor: op.author,
            ...(op.comment ? { comment: { id: `${op.id}-c`, author: op.author, body: op.comment, createdAt: op.at } } : {}),
          });
  if (res.status >= 500 || res.status === 0) throw new OfflineError(`HTTP ${res.status}`);
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = body && typeof body === 'object' && 'error' in body ? String(body.error) : `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return body && typeof body === 'object' && 'id' in body && typeof body.id === 'string' ? body.id : undefined;
}

type LockManager = { request: (name: string, opts: { ifAvailable: boolean }, cb: (lock: unknown) => Promise<void>) => Promise<void> };

/** Send queued ops in order until the queue is empty or the network fails.
 *  Rejected ops are dropped and reported. Returns how many were sent. */
export async function flushOutbox(onRejected: (op: OutboxOp, message: string) => void): Promise<number> {
  let sent = 0;
  const run = async (): Promise<void> => {
    // Strict FIFO: a reply queued behind its unsent thread waits for that thread.
    for (let op = loadOutbox()[0]; op; op = loadOutbox()[0]) {
      try {
        const createdId = await send(op);
        saveOutbox(settle(loadOutbox(), op.id, createdId));
        sent++;
      } catch (e) {
        if (e instanceof OfflineError) throw e;
        saveOutbox(discard(loadOutbox(), op.id));
        onRejected(op, e instanceof Error ? e.message : String(e));
      }
    }
  };
  const locks: LockManager | undefined = (navigator as { locks?: LockManager }).locks;
  if (locks) {
    await locks.request('communicado-outbox', { ifAvailable: true }, async (lock) => {
      if (lock) await run();
    });
  } else {
    await run();
  }
  return sent;
}
