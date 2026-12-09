/**
 * Thread data for one story: dev-server probe, fetch with retry, live updates
 * from the channel and the offline outbox, and the reviewer's mutations.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { THREADS_CHANGED, type ThreadsChangedPayload } from '../shared/events';
import { apiHealthy } from '../shared/api';
import { applyOutbox, isNetworkError, isTempId, loadOutbox, onOutboxChange, queueOp, tempThreadId } from '../shared/outbox';
import { editComment, rejectThread, repinThread } from '../shared/api';
import type { DomSnapshot, Thread, ThreadInput, ThreadTarget } from '../shared/types';
import { addComment, createThread, getThreads, patchThread, postSnapshot } from './api';
import { channel, getAuthor } from './dom';

const OFFLINE_ATTACHMENTS = "Offline — notes with screenshots can't be saved as Unsent; remove the screenshot or retry when the server is back";
const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export function useThreads(storyId: string) {
  /** null until the first probe answers. */
  const [apiOk, setApiOk] = useState<boolean | null>(null);
  const [serverThreads, setThreads] = useState<Thread[]>([]);
  const [outbox, setOutbox] = useState(loadOutbox);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const threads = useMemo(() => applyOutbox(serverThreads, outbox, storyId).threads, [serverThreads, outbox, storyId]);

  const storyIdRef = useRef(storyId);
  storyIdRef.current = storyId;
  const mounted = useRef(true);
  const retryTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const retryCount = useRef(0);
  // Last-started-wins: an older response must not overwrite a newer list.
  const fetchSeq = useRef(0);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(retryTimer.current);
    };
  }, []);

  const refresh = useCallback(async (): Promise<void> => {
    const seq = ++fetchSeq.current;
    try {
      const list = await getThreads(storyIdRef.current);
      if (!mounted.current || seq !== fetchSeq.current) return;
      retryCount.current = 0;
      setThreads(list);
      setError(null);
    } catch (e) {
      if (!mounted.current || seq !== fetchSeq.current) return;
      // a cold dev server must not lose pins: back off and retry
      if (retryCount.current < 5) {
        const delay = 400 * 2 ** retryCount.current++;
        clearTimeout(retryTimer.current);
        retryTimer.current = setTimeout(() => void refresh(), delay);
        return;
      }
      // offline is the panel's banner, not a canvas error
      if (!isNetworkError(e)) setError(errorText(e));
    }
  }, []);

  // Probe with backoff; keep listening after giving up so a late server still lights up.
  useEffect(() => {
    let alive = true;
    let attempt = 0;
    let timer: number | undefined;
    const settle = (ok: boolean): void => {
      if (!alive) return;
      if (ok) {
        setApiOk(true);
        return;
      }
      if (attempt < 4) {
        timer = window.setTimeout(tryProbe, 400 * ++attempt);
        return;
      }
      setApiOk(false);
      attempt = 0;
      timer = window.setTimeout(tryProbe, 5000);
    };
    const tryProbe = (): void => void apiHealthy().then(settle);
    tryProbe();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!apiOk) return;
    retryCount.current = 0;
    void refresh();
  }, [storyId, apiOk, refresh]);

  useEffect(() => {
    const ch = channel();
    const onChange = (payload: ThreadsChangedPayload): void => {
      if (!payload?.storyId || payload.storyId === storyIdRef.current) void refresh();
    };
    ch.on(THREADS_CHANGED, onChange);
    // the manager flushes the outbox; each sent op changes it here too
    const offOutbox = onOutboxChange(() => {
      setOutbox(loadOutbox());
      void refresh();
    });
    return () => {
      ch.removeListener(THREADS_CHANGED, onChange);
      offOutbox();
    };
  }, [refresh]);

  const upsert = useCallback((t: Thread) => setThreads((prev) => [t, ...prev.filter((p) => p.id !== t.id)]), []);
  const replace = useCallback((t: Thread) => setThreads((prev) => prev.map((p) => (p.id === t.id ? t : p))), []);

  /** Runs a server write; offline, `queue` (when given) keeps it as Unsent. Resolves false on failure so callers keep drafts. */
  const write = useCallback(
    async (send: () => Promise<Thread>, queue?: () => void): Promise<boolean> => {
      setBusy(true);
      try {
        replace(await send());
        void refresh();
        return true;
      } catch (e) {
        if (queue && isNetworkError(e)) {
          queue();
          return true;
        }
        setError(isNetworkError(e) ? OFFLINE_ATTACHMENTS : errorText(e));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [refresh, replace],
  );

  /** Creates a thread; offline, queues it and returns null. Throws on other failures. */
  const create = useCallback(
    async (input: ThreadInput, snapshot: DomSnapshot | null): Promise<Thread | null> => {
      setBusy(true);
      try {
        const created = await createThread(input);
        upsert(created);
        // evidence upload is best-effort and never fails the pin
        if (snapshot) void postSnapshot(created.id, snapshot).catch(() => undefined);
        void refresh();
        return created;
      } catch (e) {
        if (!isNetworkError(e)) throw e;
        if (input.comments.some((c) => c.attachments?.length)) throw new Error(OFFLINE_ATTACHMENTS);
        // the DOM snapshot is too large for localStorage and is dropped
        queueOp({ kind: 'create', threadId: tempThreadId(), input });
        return null;
      } finally {
        setBusy(false);
      }
    },
    [refresh, upsert],
  );

  const reply = useCallback(
    (thread: Thread, body: string, attachments: string[] = []): Promise<boolean> => {
      if (!body.trim()) return Promise.resolve(false);
      const author = getAuthor();
      const queue = attachments.length ? undefined : () => void queueOp({ kind: 'comment', threadId: thread.id, body, author });
      if (isTempId(thread.id) && queue) return (queue(), Promise.resolve(true));
      return write(() => addComment(thread.id, body, author, attachments), queue);
    },
    [write],
  );

  /** A rejection always carries its reason, stored with the status change. */
  const reject = useCallback(
    (thread: Thread, body: string, attachments: string[] = []): Promise<boolean> =>
      body.trim() ? write(() => rejectThread(thread.id, { author: getAuthor(), body, attachments })) : Promise.resolve(false),
    [write],
  );

  const editBody = useCallback(
    (thread: Thread, commentId: string, body: string): Promise<boolean> => write(() => editComment(thread.id, commentId, getAuthor(), body)),
    [write],
  );

  const repin = useCallback((threadId: string, target: ThreadTarget): Promise<boolean> => write(() => repinThread(threadId, target)), [write]);

  const setStatus = useCallback(
    async (thread: Thread, status: Thread['status']): Promise<void> => {
      const author = getAuthor();
      const queue = (): void => void queueOp({ kind: 'status', threadId: thread.id, status, author });
      if (isTempId(thread.id)) return queue();
      const next: Thread = { ...thread, status, resolvedAt: status === 'resolved' ? (thread.resolvedAt ?? new Date().toISOString()) : undefined };
      await write(() => patchThread(next, author), queue);
    },
    [write],
  );

  return { apiOk, threads, error, setError, busy, create, reply, reject, editBody, repin, setStatus };
}
