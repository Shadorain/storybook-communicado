/**
 * storybook-communicado — manager-wide state that outlives the panel (it
 * unmounts on every addon-tab switch): connection health, the running
 * checkout's meta, the preview's capture context, open-note counts for the
 * sidebar, and requests the toolbar/URL hand to the panel.
 */

import { useSyncExternalStore } from 'react';
import { addons } from 'storybook/manager-api';
import { CHANNEL_CREATED, CHANNEL_WS_DISCONNECT } from 'storybook/internal/core-events';
import { API_BASE, CONTEXT_STATE, THREADS_CHANGED, type ContextState } from '../shared/events';
import { openCounts } from '../shared/context';
import { applyOutbox, flushOutbox, loadOutbox, onOutboxChange } from '../shared/outbox';
import type { MetaInfo, Thread, ThreadContext } from '../shared/types';

export interface Store<T> {
  get: () => T;
  set: (next: T) => void;
  subscribe: (fn: () => void) => () => void;
}

export function createStore<T>(initial: T): Store<T> {
  let value = initial;
  const subs = new Set<() => void>();
  return {
    get: () => value,
    set: (next) => {
      if (Object.is(next, value)) return;
      value = next;
      subs.forEach((fn) => fn());
    },
    subscribe: (fn) => {
      subs.add(fn);
      return () => subs.delete(fn);
    },
  };
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export interface Connection {
  /** null until the first probe answers. */
  api: boolean | null;
  /** false after Storybook's server channel (websocket) dropped: live
   *  updates stop until the page reconnects. */
  channel: boolean;
}

export const connection = createStore<Connection>({ api: null, channel: true });
export const meta = createStore<MetaInfo | null>(null);
/** Open notes per story id and per component id (its stories summed). */
export const counts = createStore<Map<string, number>>(new Map());
/** Latest capture context per story, as the preview reported it. */
export const previewContext = createStore<ContextState | null>(null);
/** Thread to select once the panel has it (from `?communicado=<id>`). */
export const pendingSelect = createStore<string | null>(readUrlThread());
/** Bumped by the toolbar's "Note on story": the panel opens its composer. */
export const composeRequest = createStore(0);
/** Bumped after a reconnect or a flush: the panel refetches. */
export const dataVersion = createStore(0);
/** Outbox ops the server refused (dropped from the queue), for the panel. */
export const rejectedOps = createStore<string[]>([]);

function readUrlThread(): string | null {
  try {
    return new URLSearchParams(window.location.search).get('communicado');
  } catch {
    return null;
  }
}

export function contextFor(storyId: string | undefined): ThreadContext | undefined {
  const c = previewContext.get();
  return c && c.storyId === storyId ? c.context : undefined;
}

async function fetchJson(path: string): Promise<unknown> {
  const res = await fetch(`${API_BASE}${path}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function refreshMeta(): Promise<void> {
  try {
    const body = await fetchJson('/meta');
    if (body && typeof body === 'object' && 'version' in body) meta.set(body as MetaInfo);
  } catch {
    /* the probe owns the down state */
  }
}

let countSeq = 0;
export async function refreshCounts(): Promise<void> {
  const seq = ++countSeq;
  try {
    const body = await fetchJson('/threads');
    const list: Thread[] = body && typeof body === 'object' && 'threads' in body && Array.isArray(body.threads) ? body.threads : [];
    if (seq === countSeq) counts.set(openCounts(applyOutbox(list, loadOutbox()).threads));
  } catch {
    /* keep the last counts while offline */
  }
}

/** Mark the API down after a failed request, so the probe loop speeds up. */
export function reportApiDown(): void {
  if (connection.get().api !== false) connection.set({ ...connection.get(), api: false });
  schedule(0);
}

let probeTimer: ReturnType<typeof setTimeout> | undefined;
let flushing = false;

async function flush(): Promise<void> {
  if (flushing) return;
  flushing = true;
  try {
    const sent = await flushOutbox((op, message) => {
      rejectedOps.set([...rejectedOps.get(), `${op.kind} on ${op.threadId}: ${message}`]);
    });
    if (sent) dataVersion.set(dataVersion.get() + 1);
  } catch {
    reportApiDown();
  } finally {
    flushing = false;
  }
}

async function probe(): Promise<void> {
  let ok = false;
  try {
    const body = await fetchJson('/health');
    ok = !!body && typeof body === 'object' && 'ok' in body && body.ok === true;
  } catch {
    ok = false;
  }
  const was = connection.get().api;
  if (was !== ok) connection.set({ ...connection.get(), api: ok });
  if (ok && was !== true) {
    // (re)connected: the checkout may have moved, queued ops can go out
    await refreshMeta();
    await flush();
    void refreshCounts();
    dataVersion.set(dataVersion.get() + 1);
  } else if (ok && loadOutbox().length) {
    await flush();
  }
  schedule(ok ? 20_000 : 4_000);
}

function schedule(ms: number): void {
  clearTimeout(probeTimer);
  probeTimer = setTimeout(() => void probe(), ms);
}

let started = false;
/** Start the connection monitor and the channel listeners (once). */
export function startMonitor(): void {
  if (started) return;
  started = true;
  void addons.ready().then((ch: { on: (ev: string, fn: (p?: unknown) => void) => void }) => {
    ch.on(CHANNEL_WS_DISCONNECT, () => connection.set({ ...connection.get(), channel: false }));
    ch.on(CHANNEL_CREATED, () => connection.set({ ...connection.get(), channel: true }));
    ch.on(THREADS_CHANGED, () => {
      if (!connection.get().channel) connection.set({ ...connection.get(), channel: true });
      void refreshCounts();
    });
    ch.on(CONTEXT_STATE, (p) => {
      if (p && typeof p === 'object' && 'storyId' in p && 'context' in p) previewContext.set(p as ContextState);
    });
  });
  onOutboxChange(() => {
    void refreshCounts();
    if (connection.get().api) void flush();
  });
  window.addEventListener('online', () => schedule(0));
  window.addEventListener('offline', () => reportApiDown());
  void probe();
}
