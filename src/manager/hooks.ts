import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addons } from 'storybook/manager-api';
import { AUTHOR_KEY, THREADS_CHANGED, UI_STATE, type ThreadsChangedPayload, type UiState } from '../shared/events';
import { DEFAULT_HOTKEYS, type Hotkeys } from '../shared/hotkeys';
import { applyOutbox, discard, isNetworkError, isTempId, loadOutbox, onOutboxChange, queueOp, saveOutbox, tempThreadId } from '../shared/outbox';
import type { Thread, ThreadInput } from '../shared/types';
import { apiFetch, apiSend, editComment, rejectThread, threadPath } from '../shared/api';
import { fetchThreads } from './api';
import { connection, dataVersion, refreshCounts, reportApiDown, useStore } from './state';

/** Module-level so a remounted panel (it unmounts on every addon-tab switch)
 *  starts from the last state instead of the defaults: a quiet canvas sends
 *  no new UI_STATE. */
let lastUiState: UiState | null = null;

export interface PreviewUi {
  ui: UiState | null;
  hk: Hotkeys;
  /** false while the story disables hotkeys; then no key is advertised. */
  hotkeysOn: boolean;
  frozenViewEnabled: boolean;
}

export function usePreviewUi(): PreviewUi {
  const [ui, setUi] = useState<UiState | null>(lastUiState);
  useEffect(() => {
    const ch = addons.getChannel();
    const onState = (s: UiState | undefined): void => {
      if (!s || typeof s !== 'object') return;
      lastUiState = s;
      setUi(s);
    };
    ch.on(UI_STATE, onState);
    return () => {
      ch.removeListener(UI_STATE, onState);
    };
  }, []);
  return {
    ui,
    hk: ui?.hotkeys ?? DEFAULT_HOTKEYS,
    hotkeysOn: ui?.hotkeys !== null,
    frozenViewEnabled: ui?.frozenViewEnabled !== false,
  };
}

/** The reviewer's name, shared with the preview composer through storage. */
export function useAuthor(): [string, (name: string) => void] {
  const read = (): string => {
    try {
      return localStorage.getItem(AUTHOR_KEY) ?? '';
    } catch {
      return '';
    }
  };
  const [author, setAuthor] = useState(read);
  useEffect(() => {
    const onStorage = (e: StorageEvent): void => {
      if (e.key === AUTHOR_KEY) setAuthor(read());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  const save = useCallback((name: string): void => {
    setAuthor(name);
    try {
      localStorage.setItem(AUTHOR_KEY, name);
    } catch {
      /* blocked storage: the name lasts this session */
    }
  }, []);
  return [author, save];
}

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

interface NewNote {
  storyId: string;
  story: ThreadInput['story'];
  body: string;
  author: string;
  context?: ThreadInput['context'];
  attachments?: string[];
}

/**
 * Notes for one entry (`storyId`) or every entry (undefined), with the
 * outbox overlaid, kept live from THREADS_CHANGED (or polling when the
 * server channel is down). Writes fall back to the outbox when offline.
 */
export interface ThreadsApi {
  view: { threads: Thread[]; unsent: Set<string> };
  /** Ids of notes with a DOM snapshot. */
  snapshots: Set<string>;
  error: string | null;
  setError: (e: string | null) => void;
  notice: string | null;
  setNotice: (text: string, ms: number) => void;
  busy: boolean;
  refresh: () => Promise<void>;
  create: (n: NewNote) => Promise<boolean>;
  reply: (t: Thread, body: string, attachments?: string[]) => Promise<boolean>;
  /** Reject a fix with its reason as a reply. */
  reject: (t: Thread, body: string, attachments?: string[]) => Promise<boolean>;
  /** Edit one of your own comments. */
  edit: (t: Thread, commentId: string, body: string) => Promise<boolean>;
  setStatus: (t: Thread, status: Thread['status']) => Promise<boolean>;
  remove: (t: Thread) => Promise<boolean>;
}

export function useThreads(storyId: string | undefined, author: string): ThreadsApi {
  const conn = useStore(connection);
  const version = useStore(dataVersion);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [snapshots, setSnapshots] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [notice, setNoticeText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [outbox, setOutbox] = useState(loadOutbox);
  useEffect(() => onOutboxChange(() => setOutbox(loadOutbox())), []);

  const noticeTimer = useRef<number | undefined>(undefined);
  const setNotice = useCallback((text: string, ms: number): void => {
    setNoticeText(text);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNoticeText(null), ms);
  }, []);

  // last-started wins: a slow response must not overwrite a newer one
  const seqRef = useRef(0);
  const refresh = useCallback(async () => {
    const seq = ++seqRef.current;
    try {
      const r = await fetchThreads(storyId);
      if (seq !== seqRef.current) return;
      setThreads(r.threads);
      setSnapshots(r.snapshots);
      setError(null);
    } catch (e) {
      if (seq !== seqRef.current) return;
      if (isNetworkError(e)) reportApiDown();
      else setError(message(e));
    }
  }, [storyId]);

  const probed = conn.api !== null;
  useEffect(() => {
    if (probed) void refresh();
  }, [refresh, probed, version]);

  useEffect(() => {
    if (conn.channel || !conn.api) return undefined;
    const timer = window.setInterval(() => {
      void refresh();
      void refreshCounts();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [conn.channel, conn.api, refresh]);

  useEffect(() => {
    const ch = addons.getChannel();
    const onChange = (p: ThreadsChangedPayload): void => {
      if (!storyId || !p?.storyId || p.storyId === storyId) void refresh();
    };
    ch.on(THREADS_CHANGED, onChange);
    return () => {
      ch.removeListener(THREADS_CHANGED, onChange);
    };
  }, [storyId, refresh]);

  const view = useMemo(() => applyOutbox(threads, outbox, storyId), [threads, outbox, storyId]);
  const actingAuthor = author.trim() || 'reviewer';

  /** Run a write; offline, queue `offline` instead. Resolves true when the
   *  change was sent or queued. */
  const write = async (send: () => Promise<unknown>, offline?: () => void): Promise<boolean> => {
    setBusy(true);
    try {
      await send();
      await refresh();
      return true;
    } catch (e) {
      if (offline && isNetworkError(e)) {
        offline();
        reportApiDown();
        return true;
      }
      setError(message(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const create = (n: NewNote): Promise<boolean> => {
    const now = new Date().toISOString();
    const input: ThreadInput = {
      // client id: a retried POST replays instead of duplicating
      id: `th_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      storyId: n.storyId,
      story: n.story,
      comments: [{ id: `c_${Date.now().toString(36)}`, author: n.author, body: n.body, createdAt: now, attachments: n.attachments?.length ? n.attachments : undefined }],
      pinned: false,
      context: n.context,
    };
    return write(
      () => apiSend('/threads', 'POST', input),
      // screenshots are not queued offline; the composer blocks that case
      n.attachments?.length ? undefined : () => queueOp({ kind: 'create', threadId: tempThreadId(), input }),
    );
  };

  const reply = (t: Thread, body: string, attachments: string[] = []): Promise<boolean> => {
    const queue = (): void => {
      queueOp({ kind: 'comment', threadId: t.id, body, author: actingAuthor });
    };
    if (isTempId(t.id) && !attachments.length) {
      queue();
      return Promise.resolve(true);
    }
    const id = `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    const payload = { id, body, author: actingAuthor, attachments: attachments.length ? attachments : undefined };
    return write(() => apiSend(`${threadPath(t.id)}/comments`, 'POST', payload), attachments.length ? undefined : queue);
  };

  // the server requires the reason in the same request
  const reject = (t: Thread, body: string, attachments: string[] = []): Promise<boolean> => {
    const queue = attachments.length ? undefined : (): void => {
      queueOp({ kind: 'status', threadId: t.id, status: 'rejected', author: actingAuthor, comment: body });
    };
    if (isTempId(t.id) && queue) {
      queue();
      return Promise.resolve(true);
    }
    return write(() => rejectThread(t.id, { author: actingAuthor, body, attachments: attachments.length ? attachments : undefined }), queue);
  };

  const edit = (t: Thread, commentId: string, body: string): Promise<boolean> => write(() => editComment(t.id, commentId, actingAuthor, body));

  const setStatus = (t: Thread, status: Thread['status']): Promise<boolean> => {
    const queue = (): void => {
      queueOp({ kind: 'status', threadId: t.id, status, author: actingAuthor });
    };
    if (isTempId(t.id)) {
      queue();
      return Promise.resolve(true);
    }
    // a partial patch: never races comments with a stale full document
    return write(() => apiSend(threadPath(t.id), 'PATCH', { status, statusAuthor: actingAuthor }), queue);
  };

  const remove = async (t: Thread): Promise<boolean> => {
    if (isTempId(t.id)) {
      // never sent: dropping it from the outbox is the whole delete
      const q = loadOutbox();
      const op = q.find((o) => o.kind === 'create' && o.threadId === t.id);
      if (op) saveOutbox(discard(q, op.id));
      return true;
    }
    const ok = await write(() => apiFetch(threadPath(t.id), { method: 'DELETE' }));
    if (ok) setNotice(`note #${t.number} deleted`, 4000);
    return ok;
  };

  return { view, snapshots, error, setError, notice, setNotice, busy, refresh, create, reply, reject, edit, setStatus, remove };
}

