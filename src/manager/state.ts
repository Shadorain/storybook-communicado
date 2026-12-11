/**
 * Manager-wide state that outlives the panel (it unmounts on every addon-tab
 * switch): connection health, the running checkout's meta, the preview's
 * capture context, open-note counts for the sidebar, and the note a URL asks
 * the panel to select.
 */

import { useSyncExternalStore } from 'react';
import { addons } from 'storybook/manager-api';
import { CHANNEL_CREATED, CHANNEL_WS_DISCONNECT } from 'storybook/internal/core-events';
import { apiFetch, apiHealthy, fetchAuthors } from '../shared/api';
import { CONTEXT_STATE, PINS_STATE, THREADS_CHANGED, type ContextState, type PinsMode } from '../shared/events';
import { noteCounts, type NoteCounts } from '../shared/context';
import { applyOutbox, flushOutbox, loadOutbox, onOutboxChange } from '../shared/outbox';
import type { MetaInfo, Thread, ThreadContext } from '../shared/types';
import { observeThreads } from './notify';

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
/** Notes to do and to check per story id and per component id (its stories summed). */
export const counts = createStore<Map<string, NoteCounts>>(new Map());
/** Latest capture context per story, as the preview reported it. */
const previewContext = createStore<ContextState | null>(null);
/** Thread to select once the panel has it (from `?communicado=<id>`). */
export const pendingSelect = createStore<string | null>(readUrlThread());
/** Bumped after a reconnect or a flush: the panel refetches. */
export const dataVersion = createStore(0);
/** Outbox ops the server refused (dropped from the queue), for the panel. */
export const rejectedOps = createStore<string[]>([]);
/** Server roster of people to offer for @mentions. */
export const people = createStore<string[]>([]);
/** What the toolbar asked the panel to show once it renders: inbox scope, or the whole-story composer. */
export const panelRequest = createStore<{ inbox?: boolean; compose?: boolean } | null>(null);
/** Which pins the canvas shows, as the preview reports it. */
export const pinsMode = createStore<PinsMode>('active');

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

async function refreshMeta(): Promise<void> {
  try {
    const body = await apiFetch('/meta');
    if (body && typeof body === 'object' && 'version' in body) meta.set(body as MetaInfo);
  } catch {
    /* the probe owns the down state */
  }
}

let countSeq = 0;
export async function refreshCounts(): Promise<void> {
  const seq = ++countSeq;
  try {
    const body = await apiFetch('/threads');
    const list: Thread[] = body && typeof body === 'object' && 'threads' in body && Array.isArray(body.threads) ? body.threads : [];
    if (seq !== countSeq) return;
    counts.set(noteCounts(applyOutbox(list, loadOutbox()).threads));
    observeThreads(list);
  } catch {
    /* keep the last counts while offline */
  }
  await refreshPeople();
}

export async function refreshPeople(): Promise<void> {
  try {
    people.set(await fetchAuthors());
  } catch {
    /* keep the last roster while offline */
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
  const ok = await apiHealthy();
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
    ch.on(PINS_STATE, (p) => {
      if (p && typeof p === 'object' && 'mode' in p && (p.mode === 'active' || p.mode === 'all' || p.mode === 'none')) pinsMode.set(p.mode);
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
