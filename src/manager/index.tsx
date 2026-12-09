/**
 * storybook-communicado — manager entry.
 *
 * Registers:
 *   - a Review PANEL (bottom dock): threads for the current story (or all),
 *     reply / resolve, lean exports (copy/download markdown+json).
 *   - a canvas TOOL: show/hide the preview capture layer.
 *
 * Bug-fix hardening: NEVER use SB's useChannel(eventMap) without deps — it
 * subscribes with the FIRST render's closures (scope/storyId go stale, live
 * updates stop, the list looks like it randomly filters). An explicit effect
 * with [scope, storyId, refresh] deps re-subscribes correctly.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addons, types, useStorybookApi, useStorybookState } from 'storybook/manager-api';
import { useTheme } from 'storybook/theming';
import { BoxIcon, CameraIcon, CheckIcon, CommentIcon, CommentsIcon, EyeIcon, EyeCloseIcon, PinIcon } from '@storybook/icons';
import { API_BASE, FOCUS_THREAD, RECALL_THREAD, THREADS_CHANGED, THREAD_FOCUSED, THREAD_RECALLED, TOGGLE_THREADS_PANEL, UI_COMMAND, UI_STATE, type ThreadsChangedPayload, type UiCommand, type UiState } from '../shared/events';
import { DEFAULT_HOTKEYS, parseHotkey, hotkeyLabel, hotkeyMatches, isTypingTarget, type Hotkeys } from '../shared/hotkeys';
import { compactArgs, sameCommit } from '../shared/context';
import { applyOutbox, discard, isNetworkError, isTempId, loadOutbox, onOutboxChange, queueOp, saveOutbox, tempThreadId } from '../shared/outbox';
import { restoreSearch, unrestorable } from '../shared/restore';
import type { MetaInfo, Thread, ThreadInput, ThreadStatus } from '../shared/types';
import { MAX_BODY_CHARS } from '../shared/types';
import { composeRequest, connection, contextFor, dataVersion, meta, pendingSelect, refreshCounts, rejectedOps, reportApiDown, startMonitor, useStore } from './state';
import { installSidebarBadges } from './sidebar';

const ADDON_ID = 'communicado';
const PANEL_ID = `${ADDON_ID}/panel`;
const TOOL_ID = `${ADDON_ID}/tool`;
const AUTHOR_KEY = 'communicado:author';
/** v0.6.14 (user directive 2026-10-19: "latest first — I open the panel to
 *  click the latest"): the persisted list-order choice. 'recent' (updatedAt
 *  DESC — newest activity on top) is the DEFAULT; 'story' stays the stable
 *  grouping option. Survives reloads like the author name. */
const SORT_KEY = 'communicado:sort';

/** v0.6.11 (S7-B): toggle the SB bottom panel with OUR panel selected — the
 *  threads surface (the floating drawer is DELETED). One shared helper for
 *  the three entry points (toolbar button, manager-focus ⌥P bridge, preview
 *  ⌥P via the TOGGLE_THREADS_PANEL channel event). SB facts (verified
 *  against 10.6 manager runtime): setSelectedPanel does NOT auto-show the
 *  panel — call BOTH, in that order; togglePanel(false) when hidden is a
 *  no-op; live visibility derives from panel HEIGHTS (layout.showPanel never
 *  flips — it is startup-only), hence getIsPanelShown(); our toggle-off only
 *  fires when OUR panel is the selected AND shown one (never closes someone
 *  else's); selectedPanel persists — the next native open shows ours.
 *  v0.6.12 (S7-AUDIT-C7): the implementation lives in src/shared/panelToggle
 *  (node unit-testable; the truth table + degrade cells are pinned there). */
import { toggleThreadsPanel as sharedToggleThreadsPanel, panelShownNow, type PanelToggleApi, type PanelLayoutState } from '../shared/panelToggle';

const toggleThreadsPanel = (api: PanelToggleApi): void => {
  sharedToggleThreadsPanel(api, PANEL_ID);
};

/* --------------------------------- fetch api --------------------------------- */

async function jfetch(url: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(url, init);
  const text = await res.text();
  // non-JSON error pages (proxy 502s, HTML) must not surface as SyntaxError
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    throw new Error(
      body && typeof body === 'object' && 'error' in body
        ? String((body as { error: unknown }).error)
        : `HTTP ${res.status}${text.slice(0, 120) ? `: ${text.slice(0, 120)}` : ''}`,
    );
  }
  return body;
}

/** Threads + which of them carry plan-b DOM snapshots (sibling field, not
 *  inside Thread payloads). The panel links to viewable evidence. */
const getThreadsAndSnapshots = (storyId?: string): Promise<{ threads: Thread[]; snapshots: Set<string> }> =>
  jfetch(`${API_BASE}/threads${storyId ? `?storyId=${encodeURIComponent(storyId)}` : ''}`).then((b) => {
    const o = b as { threads?: Thread[]; snapshots?: string[] };
    return { threads: o.threads ?? [], snapshots: new Set(o.snapshots ?? []) };
  });

const getExport = (format: 'md' | 'json', storyId?: string): Promise<string> =>
  fetch(
    `${API_BASE}/export?format=${format}${format === 'md' ? '&mode=full' : ''}${storyId ? `&storyId=${encodeURIComponent(storyId)}` : ''}`,
    { cache: 'no-store' },
  ).then((r) => {
    if (!r.ok) throw new Error(`export failed: HTTP ${r.status}`);
    return r.text();
  });

/** Stable list order: story title, then per-story number ascending — resolving
 *  a thread must NEVER reorder or "shrink" the list. */
function stableSort(threads: Thread[]): Thread[] {
  return [...threads].sort((a, b) => {
    const sa = a.story?.title ?? a.storyId;
    const sb = b.story?.title ?? b.storyId;
    if (sa !== sb) return sa < sb ? -1 : 1;
    return (a.number ?? 0) - (b.number ?? 0);
  });
}

/** "12s ago" / "3m ago" for row timestamps. H-E-07: an unparseable
 *  date used to render "NaNh ago" (Math.max(0, NaN) is NaN) — hostile/legacy
 *  timestamps degrade to an empty string instead. */
function ago(iso: string): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return '';
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  return `${Math.round(s / 3600)}h ago`;
}

/** v0.6.14 (sweep 53-d P2-1): the thread's LATEST comment (max createdAt —
 *  the array is append-ordered in practice, but a merge can interleave; the
 *  instant pick is honest either way). Powers the latest-mode row's
 *  last-activity line. Returns null when a row has no comment-shaped entry
 *  (a hostile/degenerate doc must not break the row render). */
function lastActivity(t: Thread): { author: string; body: string; createdAt: string } | null {
  let best: { author: string; body: string; createdAt: string } | null = null;
  let bestT = -Infinity;
  for (const c of t.comments ?? []) {
    if (!c || typeof c.body !== 'string' || !c.body) continue;
    const ts = Date.parse(c.createdAt ?? '');
    if (!Number.isFinite(ts)) continue;
    if (ts > bestT) {
      bestT = ts;
      best = { author: String(c.author ?? '?'), body: c.body, createdAt: c.createdAt };
    }
  }
  return best;
}

const STATUS_LABEL: Record<ThreadStatus, string> = {
  open: 'open',
  fixed: 'ready to check',
  resolved: 'resolved',
  rejected: 'rejected',
};

type ManagerTheme = ReturnType<typeof useTheme>;

/** Status tint from the manager theme. */
function statusColor(theme: ManagerTheme, status: ThreadStatus): string {
  if (status === 'fixed') return theme.color.secondary;
  if (status === 'rejected') return theme.color.negative;
  if (status === 'resolved') return theme.color.positive;
  return theme.color.warning;
}

/** Reload the manager on the note's story with its theme/args, the panel
 *  open on the note. */
function restoreView(t: Thread): void {
  window.location.assign(`${window.location.pathname}${restoreSearch(t, isTempId(t.id) ? undefined : { threadId: t.id })}`);
}

/** theme · viewport · changed args · branch@commit, plus the commit-mismatch
 *  warning and the names Restore view cannot carry. */
function ContextLine(props: { thread: Thread; meta: MetaInfo | null; theme: ManagerTheme }): React.ReactElement | null {
  const { thread: t, meta: m, theme } = props;
  const c = t.context;
  if (!c) return null;
  const parts: string[] = [];
  if (c.theme) parts.push(`theme ${c.theme}`);
  if (c.viewport) parts.push(`${c.viewport.width}×${c.viewport.height}`);
  const args = compactArgs(c.args);
  if (args) parts.push(args);
  if (c.commit) parts.push(`${c.branch ?? '?'}@${c.commit.slice(0, 7)}`);
  const mismatch = !!c.commit && !!m?.commit && !sameCommit(c.commit, m.commit);
  const lost = unrestorable(c);
  return (
    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginTop: 3, fontSize: 10.5, color: theme.textMutedColor, fontFamily: theme.typography.fonts.mono }}>
      {parts.length > 0 && <span>{parts.join(' · ')}</span>}
      {mismatch && (
        <span
          title="This note was left on a different commit from the one running now; the code may have changed since."
          style={{ padding: '0 6px', borderRadius: 999, background: `${theme.color.warning}22`, color: theme.color.warningText ?? theme.color.warning, fontWeight: 700, fontFamily: theme.typography.fonts.base }}
        >
          ⚠ left on {c.commit!.slice(0, 7)}, running {m!.commit!.slice(0, 7)}
        </span>
      )}
      {lost.length > 0 && (
        <span title="Restore view cannot put these in the URL (objects, functions, or unsafe text)" style={{ fontFamily: theme.typography.fonts.base }}>
          not restorable: {lost.join(', ')}
        </span>
      )}
    </div>
  );
}
/* ------------------------------------ panel ----------------------------------- */

/** Last toolbar "Note on story" request a panel instance acted on. */
let composeHandled = 0;

/** SB theme palette fields are NESTED (theme.color.positive) in current
 *  Storybook builds — the historical top-level names (theme.colorPositive…)
 *  are undefined at runtime, which silently blanked every status dot and
 *  error-box tint since v0.6.1 (found live in the v0.6.4 E2E). Resolve both
 *  shapes; the literals are Storybook's defaults. */
const positiveOf = (t: ReturnType<typeof useTheme>): string =>
  (t as { colorPositive?: string }).colorPositive ?? (t as { color?: { positive?: string } }).color?.positive ?? '#66BF3C';
const negativeOf = (t: ReturnType<typeof useTheme>): string =>
  (t as { colorNegative?: string }).colorNegative ?? (t as { color?: { negative?: string } }).color?.negative ?? '#FF4400';

function ReviewPanel(): React.ReactElement {
  const theme = useTheme();
  const positiveColor = positiveOf(theme);
  const negativeColor = negativeOf(theme);
  const storybookApi = useStorybookApi();
  const state = useStorybookState();
  const storyId = state.storyId as string | undefined;
  // v0.6.10 (S6-D3e): empty-state strings render the ACTIVE hotkey map —
  // hardcoded key letters go stale the moment a story customizes (or the
  // defaults change, as they just did).
  const { hk: hkMap, hotkeysOn: hotkeysOnMap, ui: uiState } = useCommunicadoHotkeys();

  const [scope, setScope] = useState<'story' | 'all'>('story');
  const [filter, setFilter] = useState<'open' | 'active' | 'review' | 'rejected' | 'all'>('all');
  /** List order — 'recent' = updatedAt DESC (every reply/status flip bumps
   *  it — the "latest first" working view; v0.6.14 DEFAULT per user
   *  directive: "usually I open up to click on the latest"); 'story' = stable
   *  (story title, then per-story number ascending — resolving never
   *  reorders; the opt-in for scan-reading a story top-to-bottom). The choice
   *  persists (SORT_KEY) — a manual switch survives reloads. */
  const [sortMode, setSortMode] = useState<'story' | 'recent'>(
    () => {
      try {
        return localStorage.getItem(SORT_KEY) === 'story' ? 'story' : 'recent';
      } catch {
        return 'recent';
      }
    },
  );
  const changeSort = (m: 'story' | 'recent'): void => {
    setSortMode(m);
    try {
      localStorage.setItem(SORT_KEY, m);
    } catch {
      /* ignore — a blocked storage must not break sorting */
    }
  };
  const [threads, setThreads] = useState<Thread[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [author, setAuthor] = useState('');
  const [activeThread, setActiveThread] = useState<string | null>(null);
  /** thread ids that carry a DOM snapshot (plan-b evidence, v0.5.0) */
  const [snapshotIds, setSnapshotIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const load = (): void => {
      try {
        setAuthor(localStorage.getItem(AUTHOR_KEY) ?? '');
      } catch {
        /* ignore */
      }
    };
    load();
    // the preview composer names the author on the first pin
    const onStorage = (e: StorageEvent): void => {
      if (e.key === AUTHOR_KEY) load();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const conn = useStore(connection);
  const metaInfo = useStore(meta);
  const version = useStore(dataVersion);
  const pending = useStore(pendingSelect);
  const composeReq = useStore(composeRequest);
  const refused = useStore(rejectedOps);
  const [outbox, setOutbox] = useState(loadOutbox);
  useEffect(() => onOutboxChange(() => setOutbox(loadOutbox())), []);

  // v0.6.16 (56-b P2-2 twin): last-started-wins — the manager's refresh
  // shares the layer's stale-response erase class (an in-flight list landing
  // after a newer refresh overwrote the fresher panel state).
  const fetchSeqRef = useRef(0);
  const refresh = useCallback(async () => {
    const seq = ++fetchSeqRef.current;
    try {
      const { threads: list, snapshots } = await getThreadsAndSnapshots(scope === 'story' ? storyId : undefined);
      if (seq !== fetchSeqRef.current) return;
      setThreads(list);
      setSnapshotIds(snapshots);
      setError(null);
    } catch (e) {
      // v0.6.16 (57-a P4): a superseded refresh that rejects must not flash
      // an error over healthy state — a newer refresh owns the slot.
      if (seq !== fetchSeqRef.current) return;
      if (isNetworkError(e)) reportApiDown();
      else setError(e instanceof Error ? e.message : String(e));
    }
  }, [scope, storyId]);

  useEffect(() => {
    if (conn.api === null) return; // C29: never fetch REST before the probe lands
    void refresh();
  }, [refresh, conn.api === null, version]);

  // without the server channel no THREADS_CHANGED arrives: poll instead
  useEffect(() => {
    if (conn.channel || !conn.api) return undefined;
    const timer = window.setInterval(() => {
      void refresh();
      void refreshCounts();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [conn.channel, conn.api, refresh]);

  /** The server's threads with unsent work overlaid. */
  const view = useMemo(() => applyOutbox(threads, outbox, scope === 'story' ? storyId : undefined), [threads, outbox, scope, storyId]);

  /* whole-story composer (panel + toolbar "Note on story") */
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState('');
  const [draftName, setDraftName] = useState('');
  useEffect(() => {
    // the toolbar may have asked before this panel mounted
    if (composeReq <= composeHandled) return;
    composeHandled = composeReq;
    setScope('story');
    setComposing(true);
  }, [composeReq]);

  /* `?communicado=<id>`: select the note once it is listed */
  useEffect(() => {
    if (!pending) return;
    const t = view.threads.find((x) => x.id === pending);
    if (!t) return;
    pendingSelect.set(null);
    if (t.pinned !== false && t.target) focusThread(t);
    else setActiveThread(t.id);
  }, [pending, view.threads]);

  /* live updates: server WS broadcast (THREADS_CHANGED). */
  useEffect(() => {
    const ch = addons.getChannel();
    const onChange = (payload: ThreadsChangedPayload) => {
      if (scope === 'all' || !payload?.storyId || payload.storyId === storyId) void refresh();
    };
    ch.on(THREADS_CHANGED, onChange);
    return () => {
      ch.removeListener(THREADS_CHANGED, onChange);
    };
  }, [scope, storyId, refresh]);

  const saveAuthor = (value: string): void => {
    setAuthor(value);
    try {
      localStorage.setItem(AUTHOR_KEY, value);
    } catch {
      /* ignore */
    }
  };

  /** The author for an action; '' until the reviewer named themselves. */
  const actingAuthor = author.trim() || 'reviewer';

  const canSaveNote = !busy && !!draft.trim() && !!(author.trim() || draftName.trim());
  const submitStoryNote = async (): Promise<void> => {
    if (!storyId || !draft.trim()) return;
    const name = author.trim() || draftName.trim();
    if (!name) return;
    if (!author.trim()) saveAuthor(name);
    const story = storybookApi.getCurrentStoryData() as { title?: string; name?: string; importPath?: string } | undefined;
    const now = new Date().toISOString();
    const input: ThreadInput = {
      // client id: a retried POST replays instead of duplicating
      id: `th_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      storyId,
      story: { storyId, title: story?.title, name: story?.name, importPath: story?.importPath },
      comments: [{ id: `c_${Date.now().toString(36)}`, author: name, body: draft, createdAt: now }],
      pinned: false,
      context: contextFor(storyId),
    };
    setBusy(true);
    try {
      await jfetch(`${API_BASE}/threads`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) });
      await refresh();
    } catch (e) {
      if (!isNetworkError(e)) {
        setError(e instanceof Error ? e.message : String(e));
        return;
      }
      queueOp({ kind: 'create', threadId: tempThreadId(), input });
      reportApiDown();
    } finally {
      setBusy(false);
    }
    setDraft('');
    setComposing(false);
  };

  const focusThread = (t: Thread): void => {
    if (t.storyId !== storyId) {
      storybookApi.selectStory(t.storyId);
      // Cross-story focus is a RACE: the preview's anchors map still belongs
      // to the previous story until the new story's fetch + resolve passes
      // land (a fixed one-shot delay silently dead-clicks whenever the switch
      // is slower than the delay). Retry-until-ack: the preview emits
      // THREAD_FOCUSED only when the pin actually resolved + flashed — until
      // then, re-emit (max 5 attempts, 400 ms apart).
      const ch = addons.getChannel();
      let attempts = 0;
      // v0.6.13 (S9/DD-3a, 34-b): filter the PAYLOAD — a focus ack for thread
      // Y used to stop thread X's pending loop (a free one-line fix; the
      // preview's guard absorbs the late emits either way).
      const ack = (id: unknown): void => {
        if (id !== t.id) return;
        attempts = 99;
        ch.removeListener(THREAD_FOCUSED, ack);
      };
      ch.on(THREAD_FOCUSED, ack);
      const emitOnce = () => {
        if (attempts >= 5) { ch.removeListener(THREAD_FOCUSED, ack); return; }
        attempts += 1;
        ch.emit(FOCUS_THREAD, t.id);
        window.setTimeout(emitOnce, 400); // re-armed until ack / 5 attempts
      };
      window.setTimeout(emitOnce, 400);
    } else {
      addons.getChannel().emit(FOCUS_THREAD, t.id);
    }
    setActiveThread(t.id);
  };

  /** v0.6.13 (S9/DD-3a belt): a cross-story recall's retry loop is live —
   *  every view chip disables while pending (the loop's own lifetime, keyed
   *  off the attempts counter's window: set at loop start, cleared on ack or
   *  give-up; no new channel). Double-clicks and cross-thread clicks during
   *  the ~2 s window were the overlapping-recall trigger the preview's
   *  in-flight guard now absorbs — this belt keeps the UX honest too: worst
   *  case the view appears with the LAST emit's fetch (~2.4 s).
   *  v0.6.13 (audit 44-c P3-5): a COUNT, not a single slot — two overlapping
   *  cross-story loops used to re-enable every chip when the FIRST ack
   *  landed while the second loop was still mid-flight. Each loop
   *  increments at start and decrements on its OWN exit (its ack or its
   *  give-up — the payload filter keeps loops from acking each other); the
   *  chips re-enable only at 0. Consumers stay truthiness-based (0). */
  const [recallPending, setRecallPending] = useState(0);

  /** v0.6.9 (S5): recall a thread — re-create the exact view at pin time and
   *  show this pin ALONE (focused one-pin-at-a-time review). Same cross-story
   *  retry-until-ack pattern as focusThread; THREAD_RECALLED fires when the
   *  view mounted + the pin flashed, or the honest live-flash fallback ran
   *  (missing/clipped snapshot — the preview says so). */
  const recallThread = (t: Thread): void => {
    if (t.storyId !== storyId) {
      storybookApi.selectStory(t.storyId);
      const ch = addons.getChannel();
      let attempts = 0;
      setRecallPending((n) => n + 1);
      // v0.6.13 (S9/DD-3a, 34-b): payload filter (a recall of thread Y must
      // not ack thread X's pending loop — same free fix as focusThread).
      const ack = (id: unknown): void => {
        if (id !== t.id) return;
        attempts = 99;
        ch.removeListener(THREAD_RECALLED, ack);
        setRecallPending((n) => Math.max(0, n - 1));
      };
      ch.on(THREAD_RECALLED, ack);
      const emitOnce = () => {
        if (attempts >= 5) {
          ch.removeListener(THREAD_RECALLED, ack);
          setRecallPending((n) => Math.max(0, n - 1));
          return;
        }
        attempts += 1;
        ch.emit(RECALL_THREAD, t.id);
        window.setTimeout(emitOnce, 400);
      };
      window.setTimeout(emitOnce, 400);
    } else {
      addons.getChannel().emit(RECALL_THREAD, t.id);
    }
    setActiveThread(t.id);
  };

  const reply = async (t: Thread, body: string): Promise<boolean> => {
    if (!body.trim()) return false;
    setBusy(true);
    try {
      if (isTempId(t.id)) {
        queueOp({ kind: 'comment', threadId: t.id, body, author: actingAuthor });
        return true;
      }
      await jfetch(`${API_BASE}/threads/${encodeURIComponent(t.id)}/comments`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ body, author: actingAuthor }),
      });
      await refresh();
      return true;
    } catch (e) {
      if (isNetworkError(e)) {
        queueOp({ kind: 'comment', threadId: t.id, body, author: actingAuthor });
        reportApiDown();
        return true;
      }
      setError(e instanceof Error ? e.message : String(e));
      return false; // caller keeps the draft — failed replies must not vanish
    } finally {
      setBusy(false);
    }
  };

  /** v0.6.3 generalized status setter (was toggleResolve) — reviewer actions:
   *  confirm (fixed→resolved), reject (fixed→rejected — DURABLE, v0.6.11/S7-A),
   *  direct resolve, reopen (from resolved or rejected). */
  const setStatus = async (t: Thread, status: Thread['status']): Promise<void> => {
    setBusy(true);
    try {
      if (isTempId(t.id)) {
        queueOp({ kind: 'status', threadId: t.id, status, author: actingAuthor });
        return;
      }
      // v0.6.11 (S7-A): PARTIAL patch for status flips — strictly safer than
      // the stale full-doc form (no comments/status race), and statusAuthor
      // is a control field (never stored). The server stamps resolvedAt.
      await jfetch(`${API_BASE}/threads/${encodeURIComponent(t.id)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status, statusAuthor: actingAuthor }),
      });
      await refresh();
    } catch (e) {
      if (isNetworkError(e)) {
        queueOp({ kind: 'status', threadId: t.id, status, author: actingAuthor });
        reportApiDown();
        return;
      }
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  /** v0.6.7 (F15): delete a thread — the destructive escape hatch for junk
   *  feedback. */
  const del = async (t: Thread): Promise<boolean> => {
    if (isTempId(t.id)) {
      // never sent: dropping it from the outbox is the whole delete
      const q = loadOutbox();
      const create = q.find((op) => op.kind === 'create' && op.threadId === t.id);
      if (create) saveOutbox(discard(q, create.id));
      return true;
    }
    setBusy(true);
    try {
      await jfetch(`${API_BASE}/threads/${encodeURIComponent(t.id)}`, { method: 'DELETE' });
      await refresh();
      setNotice(`thread #${t.number} deleted`);
      window.setTimeout(() => setNotice(null), 4000);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text: string, what: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(`${what} copied to clipboard`);
      window.setTimeout(() => setNotice(null), 2500);
    } catch {
      setError('clipboard blocked — use Download instead');
    }
  };

  const exportAny = (format: 'md' | 'json'): Promise<string> => getExport(format, scope === 'story' ? storyId : undefined);

  const doExport = (format: 'md' | 'json', sink: 'copy' | 'download'): void => {
    void exportAny(format)
      .then((text) => (sink === 'copy' ? copy(text, format === 'md' ? 'markdown digest' : 'JSON bundle') : download(text, format === 'md' ? 'communicado-review.md' : 'communicado-review.json')))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  };

  const download = (text: string, filename: string): void => {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const inbox = scope === 'all';
  const merged = view.threads;
  const ordered = useMemo(
    () => (sortMode === 'recent' && !inbox
      ? [...merged].sort((a, b) =>
          // v0.6.14: updatedAt falls back to createdAt (a thread never touched
          // since pinning is "as recent as it was born"); both-missing → ''
          // which already sorts LAST in this DESC comparator (legacy threads
          // sink, they never masquerade as freshest).
          String(b.updatedAt ?? b.createdAt ?? '').localeCompare(String(a.updatedAt ?? a.createdAt ?? '')))
      : stableSort(merged)),
    [merged, sortMode, inbox],
  );
  const shown = useMemo(
    () =>
      ordered.filter((t) =>
        inbox
          ? t.status !== 'resolved' && t.status !== 'rejected' // the inbox: open + ready to check, grouped by story
          : filter === 'all'
          ? true
          : filter === 'open'
            ? t.status !== 'fixed' && t.status !== 'rejected' && t.status !== 'resolved' // v0.6.15 (55-c P3-4, the H-B-15 UI twin): unknown/legacy counts OPEN — the digest buckets do
            : filter === 'active'
              ? t.status !== 'resolved' // v0.6.14 (sweep 53-d P3-7): the unresolved work view — open + to review + rejected, resolved excluded
              : filter === 'review'
                ? t.status === 'fixed'
                : t.status === 'rejected',
      ),
    [ordered, filter, inbox],
  );
  const unpinnedIds = useMemo(() => new Set(scope === 'story' ? uiState?.unanchoredIds ?? [] : []), [scope, uiState]);
  // v0.6.15 (55-c P3-4): unknown → open (the count twin of the filter above)
  const openCount = ordered.filter((t) => t.status !== 'fixed' && t.status !== 'rejected' && t.status !== 'resolved').length;
  const fixedCount = ordered.filter((t) => t.status === 'fixed').length;
  const rejectedCount = ordered.filter((t) => t.status === 'rejected').length;
  const banner = (color: string): React.CSSProperties => ({ margin: '6px 0', padding: '6px 8px', fontSize: 11, borderRadius: 6, background: `${color}22`, color, whiteSpace: 'pre-wrap' });
  const chip = (bg: string, color: string): React.CSSProperties => ({
    background: bg,
    color,
    borderRadius: 999,
    padding: '1px 7px',
    fontSize: 10,
    fontWeight: 700,
    whiteSpace: 'nowrap',
    border: `1px solid ${color}33`,
  });
  const miniBtn = (bg: string, active: boolean): React.CSSProperties => ({
    padding: '3px 10px',
    fontSize: 11,
    fontWeight: 700,
    cursor: 'pointer',
    border: 'none',
    background: active ? bg : 'transparent',
    color: active ? '#fff' : theme.textColor,
  });

  return (
    <div style={{ fontFamily: theme.fontBase, fontSize: 13, padding: '8px 10px', height: '100%', overflow: 'auto', color: theme.textColor }}>
      {/* header row */}
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', paddingBottom: 6, borderBottom: `1px solid ${theme.appBorderColor}` }}>
        <div style={{ display: 'flex', gap: 0, border: `1px solid ${theme.appBorderColor}`, borderRadius: 7, overflow: 'hidden' }}>
          <button style={miniBtn(theme.colorSecondary, scope === 'story')} aria-pressed={scope === 'story'} onClick={() => setScope('story')}>
            This story
          </button>
          <button style={miniBtn(theme.colorSecondary, inbox)} aria-pressed={inbox} onClick={() => setScope('all')} title="Open and ready-to-check notes across every story; click one to restore its view">
            Inbox
          </button>
        </div>
        <button
          style={{ ...miniBtn(theme.colorSecondary, false), border: `1px solid ${theme.appBorderColor}`, borderRadius: 7 }}
          disabled={!storyId}
          onClick={() => {
            setScope('story');
            setComposing((v) => !v);
          }}
          title="A note about the whole story, not one element"
        >
          + Note on story
        </button>
        <div style={{ display: inbox ? 'none' : 'flex', gap: 0, border: `1px solid ${theme.appBorderColor}`, borderRadius: 7, overflow: 'hidden' }}>
          <button style={miniBtn(theme.colorSecondary, filter === 'all')} aria-pressed={filter === 'all'} onClick={() => setFilter('all')} title="Show everything">
            all
          </button>
          <button style={miniBtn(theme.colorSecondary, filter === 'open')} aria-pressed={filter === 'open'} onClick={() => setFilter('open')} title="Show only open (agent work queue)">
            open
          </button>
          <button style={miniBtn(theme.colorSecondary, filter === 'active')} aria-pressed={filter === 'active'} onClick={() => setFilter('active')} title="Everything unresolved — open + to review + rejected (resolved excluded): the full outstanding-work view">
            active
          </button>
          <button style={miniBtn(theme.colorSecondary, filter === 'review')} aria-pressed={filter === 'review'} onClick={() => setFilter('review')} title="Notes the agent marked fixed — awaiting your check">
            ready to check
          </button>
          <button style={miniBtn(theme.colorSecondary, filter === 'rejected')} aria-pressed={filter === 'rejected'} onClick={() => setFilter('rejected')} title="Fixes you rejected — awaiting the agent's re-work (the verdict is durable)">
            rejected
          </button>
        </div>
        <div style={{ display: inbox ? 'none' : 'flex', gap: 0, border: `1px solid ${theme.appBorderColor}`, borderRadius: 7, overflow: 'hidden' }}>
          <button style={miniBtn(theme.colorSecondary, sortMode === 'story')} aria-pressed={sortMode === 'story'} onClick={() => changeSort('story')} title="Stable order: story title, then thread number — resolving never reorders the list">
            by story
          </button>
          <button style={miniBtn(theme.colorSecondary, sortMode === 'recent')} aria-pressed={sortMode === 'recent'} onClick={() => changeSort('recent')} title="Latest first: most recently touched (replies, status flips, new pins) on top — the default (persisted; the 'by story' switch is remembered too)">
            latest
          </button>
        </div>
        <span style={{ fontSize: 11, color: theme.textMutedColor }}>
          {merged.length
            ? `${openCount} open${fixedCount > 0 ? ` · ${fixedCount} ready to check` : ''}${rejectedCount > 0 ? ` · ${rejectedCount} rejected` : ''}${unpinnedIds.size > 0 ? ` · ${unpinnedIds.size} unpinned` : ''} / ${merged.length} notes`
            : 'no notes'}
        </span>
        <span style={{ flex: 1 }} />
        <input
          style={{ padding: '3px 8px', fontSize: 11, borderRadius: 6, border: `1px solid ${theme.input.border}`, background: theme.input.background, color: theme.input.color, width: 110 }}
          value={author}
          onChange={(e) => saveAuthor(e.target.value)}
          placeholder="your name"
          title="Your name on notes and replies (remembered in this browser)"
        />
      </div>

      {conn.api === false && (
        <div role="alert" style={banner(negativeColor)}>
          <b>Offline</b> — the notes API is unreachable. New notes, replies and status changes are kept in this browser as <b>Unsent</b> and go out in order when it is back.
          {outbox.length > 0 && ` (${outbox.length} queued)`}
        </div>
      )}
      {conn.api !== false && !conn.channel && (
        <div role="status" style={banner(theme.color.warning)}>
          Live updates are disconnected (Storybook's server channel dropped); the list refreshes every few seconds. Reload the page to reconnect.
        </div>
      )}
      {refused.length > 0 && (
        <div style={banner(negativeColor)}>
          The server refused {refused.length} queued change{refused.length === 1 ? '' : 's'}: {refused.join('; ')}{' '}
          <MiniButton theme={theme} onClick={() => rejectedOps.set([])}>dismiss</MiniButton>
        </div>
      )}

      {error && (
        <div style={banner(negativeColor)}>
          {error}
        </div>
      )}
      {composing && storyId && (
        <div style={{ margin: '6px 0', padding: 8, borderRadius: 7, border: `1px solid ${theme.color.secondary}`, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 11, color: theme.textMutedColor }}>
            Note on the whole story · {(() => {
              const c = contextFor(storyId);
              return c ? [c.theme && `theme ${c.theme}`, c.viewport && `${c.viewport.width}×${c.viewport.height}`, compactArgs(c.args)].filter(Boolean).join(' · ') || 'default view' : 'context not reported yet';
            })()}
          </div>
          {!author.trim() && (
            <input
              style={{ padding: '3px 8px', fontSize: 12, borderRadius: 6, border: `1px solid ${theme.input.border}`, background: theme.input.background, color: theme.input.color }}
              placeholder="Your name (asked once, remembered here)"
              value={draftName}
              maxLength={80}
              onChange={(e) => setDraftName(e.target.value)}
            />
          )}
          <textarea
            autoFocus
            rows={3}
            style={{ padding: '5px 8px', fontSize: 12, borderRadius: 6, border: `1px solid ${theme.input.border}`, background: theme.input.background, color: theme.input.color, fontFamily: 'inherit', resize: 'vertical' }}
            placeholder="What's wrong with this story? (⌘/Ctrl+Enter to save)"
            value={draft}
            maxLength={MAX_BODY_CHARS}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void submitStoryNote();
              if (e.key === 'Escape') setComposing(false);
            }}
          />
          <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
            <MiniButton theme={theme} onClick={() => setComposing(false)}>cancel</MiniButton>
            <button
              style={{ padding: '2px 8px', fontSize: 10.5, fontWeight: 600, borderRadius: 6, border: `1px solid ${theme.color.secondary}`, background: theme.color.secondary, color: theme.color.lightest, cursor: 'pointer', opacity: canSaveNote ? 1 : 0.5 }}
              disabled={!canSaveNote}
              title={author.trim() || draftName.trim() ? undefined : 'Enter your name first'}
              onClick={() => void submitStoryNote()}
            >
              {busy ? 'saving…' : 'save note'}
            </button>
          </div>
        </div>
      )}
      {notice && (
        <div style={{ margin: '6px 0', padding: '5px 8px', fontSize: 11, borderRadius: 6, background: `${positiveColor}22`, color: positiveColor }}>
          {notice}
        </div>
      )}

      {/* thread list */}
      {shown.length === 0 && (
        <div style={{ padding: '12px 4px', fontSize: 12, color: theme.textMutedColor }}>
          {merged.length === 0
            ? scope === 'story'
              ? hotkeysOnMap
                ? <>No threads for this story. Press <b>{hotkeyLabel(hkMap.pin, DEFAULT_HOTKEYS.pin)}</b> in the canvas and click an element — or <b>{hotkeyLabel(hkMap.region, DEFAULT_HOTKEYS.region)}</b> to drag a region. Everything saves automatically to the dev-server store.</>
                : <>No threads for this story. Click an element with the toolbar Pin button — or drag a region with the toolbar Box button. Everything saves automatically to the dev-server store.</>
              : hotkeysOnMap
                ? <>No threads yet. Press <b>{hotkeyLabel(hkMap.pin, DEFAULT_HOTKEYS.pin)}</b> in the canvas and click an element.</>
                : <>No threads yet. Use the toolbar Pin button, then click an element in the canvas.</>
            : inbox
              ? <>Inbox empty: no open or ready-to-check notes on any story.</>
            : filter === 'open'
              ? <>Nothing open — everything is fixed (awaiting review), rejected (awaiting re-work) or resolved. Switch the filter to “to review”, “rejected” or “all”.</>
              : filter === 'active'
                ? <>Nothing outstanding — every thread is resolved. New pins and agent replies land back here automatically.</> // v0.6.14 (54-a P4): the active filter's own empty state
              : filter === 'review'
                ? <>Nothing awaiting review — no agent fixes pending.</>
                : filter === 'rejected'
                  ? <>Nothing rejected — no fixes awaiting re-work.</>
                  : /* v0.6.13 (S9/U2, 33-d P3): the “All threads resolved 🎉”
                     * branch lived here — UNREACHABLE dead code: under
                     * filter === 'all' the predicate is `true` for every
                     * status, so shown ≡ threads and shown.length === 0 with
                     * threads.length > 0 cannot hold. Removed. */ null}
        </div>
      )}
      {shown.map((t, i) => {
        const active = t.id === activeThread;
        const unsent = view.unsent.has(t.id);
        const color = statusColor(theme, t.status);
        const groupHead = inbox && (i === 0 || shown[i - 1].storyId !== t.storyId);
        return (
          <React.Fragment key={t.id}>
          {groupHead && (
            <div style={{ marginTop: i === 0 ? 6 : 12, fontSize: 11, fontWeight: 700, color: theme.textMutedColor }}>
              {[t.story.title, t.story.name].filter(Boolean).join(' › ') || t.storyId}
            </div>
          )}
          <div
            style={{
              padding: '6px 6px 6px 8px',
              margin: '5px 0',
              borderRadius: 7,
              border: `1px ${unsent ? 'dashed' : 'solid'} ${active ? theme.color.secondary : theme.appBorderColor}`,
              background: active ? `${theme.color.secondary}11` : 'transparent',
              cursor: 'pointer',
              opacity: t.status === 'resolved' ? 0.75 : 1,
            }}
            onClick={() => (inbox ? restoreView(t) : t.pinned === false || !t.target ? setActiveThread(t.id) : focusThread(t))}
            title={inbox ? 'Restore this note’s view (story, theme, args)' : undefined}
          >
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <span
                style={chip(`${color}22`, color)}
                title={
                  t.status === 'fixed'
                    ? 'addressed by the agent — ready for you to check'
                    : t.status === 'rejected'
                      ? 'you rejected the fix — re-work expected'
                      : STATUS_LABEL[t.status] ?? t.status
                }
              >
                {t.number ? `#${t.number} ` : ''}{STATUS_LABEL[t.status] ?? 'open'}
              </span>
              {unsent && <span style={chip(`${theme.color.warning}22`, theme.color.warning)} title="Saved in this browser; sends when the API is reachable">Unsent</span>}
              {(t.pinned === false || !t.target) && <span style={chip(`${theme.color.secondary}18`, theme.color.secondary)} title="A note on the whole story, not one element">Whole story</span>}
              {unpinnedIds.has(t.id) && <span style={chip(`${theme.textMutedColor}22`, theme.textMutedColor)} title="Its element is not in the story right now; the note stays on the story">Unpinned</span>}
              {t.component?.name && <span style={chip(`${theme.color.secondary}18`, theme.color.secondary)}>{t.component.name}</span>}
              {t.transient && (
                <span
                  style={chip('#0c4a6e18', '#0369a1')}
                  title="Pinned inside a frozen view — recall (view) shows the exact state"
                >
                  ❄
                </span>
              )}
              {snapshotIds.has(t.id) && (
                <a
                  href={`${API_BASE}/threads/${encodeURIComponent(t.id)}/snapshot?format=html`}
                  target="_blank"
                  rel="noreferrer"
                  title="Plan-b evidence: story DOM captured at pin time (pinned element highlighted) — opens as a viewable page"
                  style={{ ...chip('#d9770618', '#b45309'), textDecoration: 'none', display: 'inline-flex', gap: 3, alignItems: 'center', cursor: 'pointer' }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <CameraIcon width={10} height={10} /> dom
                </a>
              )}
              {snapshotIds.has(t.id) && (
                <button
                  title={
                    recallPending
                      ? 'Recall pending — the new story is still settling (retries until the view mounts, ~2s worst case)'
                      : 'Recall — re-create the exact view at pin time and show this pin alone (read-only; Esc returns to the live view)'
                  }
                  disabled={!!recallPending}
                  style={{ ...chip('#0c4a6e18', '#0369a1'), border: 'none', font: 'inherit', textDecoration: 'none', display: 'inline-flex', gap: 3, alignItems: 'center', cursor: recallPending ? 'default' : 'pointer', opacity: recallPending ? 0.55 : 1 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    recallThread(t);
                  }}
                >
                  <EyeIcon width={10} height={10} /> view
                </button>
              )}
              {!inbox && (
                <button
                  title="Restore view: reopen this story with the note's theme and args"
                  style={{ ...chip(`${theme.color.secondary}18`, theme.color.secondary), fontFamily: 'inherit', cursor: 'pointer' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    restoreView(t);
                  }}
                >
                  ↺ restore view
                </button>
              )}
              <span style={{ flex: 1 }} />
              {/* v0.6.14 (sweep 53-d P2-1): in latest mode the row's date is
                  the LAST TOUCH (relative — the sort key made visible); the
                  stable view keeps the pinned-on date. */}
              <span style={{ fontSize: 10, color: theme.textMutedColor }} title={`pinned ${t.createdAt.slice(0, 10)}`}>
                {sortMode === 'recent' ? (ago(t.updatedAt ?? t.createdAt) || t.updatedAt?.slice(0, 10) || t.createdAt.slice(0, 10)) : t.createdAt.slice(0, 10)}
              </span>
            </div>
            {/* v0.6.14 (sweep 53-d P2-1): in latest mode the row leads with the
                LAST ACTIVITY (author · time · excerpt) — the thing the sort
                exists for ("what did the agent just say?") — with the original
                pin text muted beneath; the stable by-story view keeps the
                subject-first scan layout. */}
            {sortMode === 'recent' && lastActivity(t) && (
              <div style={{ fontSize: 12, marginTop: 3, color: theme.textColor }}>
                <b>{lastActivity(t)!.author}:</b> {lastActivity(t)!.body.split('\n')[0].slice(0, 120)}
                <span style={{ fontSize: 10, color: theme.textMutedColor }}> · {ago(lastActivity(t)!.createdAt) || ''}</span>
              </div>
            )}
            <div style={{ fontSize: 12, marginTop: 3, color: sortMode === 'recent' && lastActivity(t) ? theme.textMutedColor : theme.textColor, textDecoration: t.status === 'resolved' ? 'line-through' : 'none' }}>
              {t.comments[0]?.body?.split('\n')[0]?.slice(0, 140) ?? '(no text)'}
            </div>
            <ContextLine thread={t} meta={metaInfo} theme={theme} />
            {t.component?.source && (
              <div style={{ fontSize: 10.5, color: theme.textMutedColor, fontFamily: theme.fontMonospace, marginTop: 2 }}>
                {t.component.source.file}
                {t.component.source.line ? `:${t.component.source.line}` : ''}
              </div>
            )}
            {active
              ? t.comments.slice(1).map((c) => (
                  <div key={c.id} style={{ fontSize: 11.5, marginTop: 3, paddingLeft: 8, borderLeft: `2px solid ${theme.appBorderColor}` }}>
                    <b>{c.author}</b> <span style={{ fontSize: 10, color: theme.textMutedColor }}>{ago(c.createdAt)}</span>
                    <div style={{ whiteSpace: 'pre-wrap' }}>{c.body}</div>
                  </div>
                ))
              : t.comments.length > 1 && (
                  <div style={{ fontSize: 10.5, color: theme.textMutedColor, marginTop: 2 }}>+{t.comments.length - 1} replies</div>
                )}
            <ThreadActions thread={t} busy={busy} onReply={reply} onSetStatus={setStatus} onDelete={del} active={active} />
          </div>
          </React.Fragment>
        );
      })}

      {/* footer: exports */}
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', paddingTop: 8, marginTop: 6, borderTop: `1px solid ${theme.appBorderColor}`, position: 'sticky', bottom: 0, background: theme.backgroundBar ?? theme.background }}
      >
        <span style={{ fontSize: 10.5, color: theme.textMutedColor, display: 'inline-flex', gap: 4, alignItems: 'center' }}>
          <CommentIcon width={11} height={11} /> agent digest:
        </span>
        <MiniButton theme={theme} onClick={() => doExport('md', 'copy')}>copy md</MiniButton>
        <MiniButton theme={theme} onClick={() => doExport('json', 'copy')}>copy json</MiniButton>
        <MiniButton theme={theme} onClick={() => doExport('md', 'download')}>download md</MiniButton>
        {/* v0.6.7 (audit 24-a P2): the 65k issue-body clip has pointed at a
         *  "Download JSON" affordance that did not exist — now it does (and
         *  the json download gets the right filename, not the md one). */}
        <MiniButton theme={theme} onClick={() => doExport('json', 'download')}>download json</MiniButton>
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 10, color: theme.textMutedColor, fontFamily: theme.fontMonospace }}>
          {`curl ${API_BASE}/export?format=md`}
        </span>
      </div>
    </div>
  );
}

function ThreadActions(props: {
  thread: Thread;
  busy: boolean;
  active: boolean;
  onReply: (t: Thread, body: string) => Promise<boolean>;
  onSetStatus: (t: Thread, status: Thread['status']) => void;
  onDelete: (t: Thread) => Promise<boolean>;
}): React.ReactElement {
  const [body, setBody] = useState('');
  // F15: two-click destructive confirm — the first click arms for 3s, the
  // second executes. Lighter than a modal (none exists in the panel) and
  // cannot be triggered by a stray click on the reply row.
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  useEffect(() => {
    if (!confirmingDelete) return;
    const reset = window.setTimeout(() => setConfirmingDelete(false), 3000);
    return () => window.clearTimeout(reset);
  }, [confirmingDelete]);
  const theme = useTheme();
  if (!props.active) return <></>;
  return (
    <div style={{ display: 'flex', gap: 6, marginTop: 6 }} onClick={(e) => e.stopPropagation()}>
      <input
        style={{ flex: 1, padding: '3px 8px', fontSize: 12, borderRadius: 6, border: `1px solid ${theme.appBorderColor}`, background: 'transparent', color: theme.textColor }}
        placeholder="reply…"
        value={body}
        maxLength={MAX_BODY_CHARS}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          // C24/H-C-06: every OTHER capture door caps at MAX_BODY_CHARS — this
          // input was the one uncapped path (guaranteed 422 → parked op).
          if (e.key === 'Enter' && body.trim() && body.length <= MAX_BODY_CHARS && !props.busy) {
            // clear ONLY on success — a failed reply must not eat the draft
            void props.onReply(props.thread, body).then((ok) => {
              if (ok) setBody('');
            });
          }
        }}
      />
      {props.thread.status === 'open' && (
        <button
          style={{ padding: '3px 9px', fontSize: 11, fontWeight: 600, cursor: props.busy ? 'default' : 'pointer', borderRadius: 6, border: '1px solid #86efac', background: 'transparent', color: '#15803d', display: 'inline-flex', gap: 4, alignItems: 'center' }}
          disabled={props.busy}
          onClick={() => props.onSetStatus(props.thread, 'resolved')}
          title="Resolve (reviewer-confirmed)"
        >
          <CheckIcon width={11} height={11} />
          resolve
        </button>
      )}
      {props.thread.status === 'fixed' && (
        <>
          <button
            style={{ padding: '3px 9px', fontSize: 11, fontWeight: 600, cursor: props.busy ? 'default' : 'pointer', borderRadius: 6, border: '1px solid #86efac', background: 'transparent', color: '#15803d', display: 'inline-flex', gap: 4, alignItems: 'center' }}
            disabled={props.busy}
            onClick={() => props.onSetStatus(props.thread, 'resolved')}
            title="Confirm the fix — the agent addressed this, you verified it"
          >
            <CheckIcon width={11} height={11} />
            confirm
          </button>
          <button
            style={{ padding: '3px 9px', fontSize: 11, fontWeight: 600, cursor: props.busy ? 'default' : 'pointer', borderRadius: 6, border: '1px solid #fecaca', background: 'transparent', color: '#b91c1c', display: 'inline-flex', gap: 4, alignItems: 'center' }}
            disabled={props.busy}
            onClick={() => props.onSetStatus(props.thread, 'rejected')}
            title="Reject — the fix is not accepted (reply with why); stays rejected until re-addressed"
          >
            reject
          </button>
        </>
      )}
      {props.thread.status === 'rejected' && (
        <>
          <button
            style={{ padding: '3px 9px', fontSize: 11, fontWeight: 600, cursor: props.busy ? 'default' : 'pointer', borderRadius: 6, border: '1px solid #86efac', background: 'transparent', color: '#15803d', display: 'inline-flex', gap: 4, alignItems: 'center' }}
            disabled={props.busy}
            onClick={() => props.onSetStatus(props.thread, 'resolved')}
            title="Confirm after all — you re-verified and accept the fix"
          >
            <CheckIcon width={11} height={11} />
            confirm
          </button>
          <button
            style={{ padding: '3px 9px', fontSize: 11, fontWeight: 600, cursor: props.busy ? 'default' : 'pointer', borderRadius: 6, border: '1px solid #fecaca', background: 'transparent', color: '#b91c1c', display: 'inline-flex', gap: 4, alignItems: 'center' }}
            disabled={props.busy}
            onClick={() => props.onSetStatus(props.thread, 'open')}
            title="Reopen — clears the rejection, back to open"
          >
            reopen
          </button>
        </>
      )}
      {props.thread.status === 'resolved' && (
        <button
          style={{ padding: '3px 9px', fontSize: 11, fontWeight: 600, cursor: props.busy ? 'default' : 'pointer', borderRadius: 6, border: '1px solid #fecaca', background: 'transparent', color: '#b91c1c', display: 'inline-flex', gap: 4, alignItems: 'center' }}
          disabled={props.busy}
          onClick={() => props.onSetStatus(props.thread, 'open')}
        >
          reopen
        </button>
      )}
      {/* v0.6.7 (F15): destructive delete — right-separated + two-click confirm. */}
      <span style={{ flex: 1 }} />
      <button
        style={{ padding: '3px 9px', fontSize: 10, fontWeight: 600, cursor: props.busy ? 'default' : 'pointer', borderRadius: 6, border: `1px solid ${confirmingDelete ? '#b91c1c' : theme.appBorderColor}`, background: 'transparent', color: confirmingDelete ? '#b91c1c' : theme.textMutedColor, display: 'inline-flex', gap: 4, alignItems: 'center' }}
        disabled={props.busy}
        title={confirmingDelete ? 'Click again to DELETE this thread permanently' : 'Delete this thread (two-click confirm)'}
        onClick={() => {
          if (!confirmingDelete) { setConfirmingDelete(true); return; }
          setConfirmingDelete(false);
          void props.onDelete(props.thread);
        }}
      >
        {confirmingDelete ? 'sure?' : 'delete'}
      </button>
    </div>
  );
}

function MiniButton(props: { theme: ReturnType<typeof useTheme>; onClick: () => void; children: React.ReactNode }): React.ReactElement {
  return (
    <button
      style={{ padding: '2px 8px', fontSize: 10.5, fontWeight: 600, cursor: 'pointer', borderRadius: 6, border: `1px solid ${props.theme.appBorderColor}`, background: 'transparent', color: props.theme.textColor }}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
}

/* ------------------------------------ tool ------------------------------------ */

/** v0.6.13 (S9/DD-17d + 33-d P3-1, folded): the last UiState, cached at
 *  MODULE level. ReviewPanel unmounts on every addon-tab switch (render:
 *  active ? <ReviewPanel/> : null), and its useCommunicadoHotkeys copy went NULL
 *  on remount — the unanchored line vanished and the empty-state letters fell
 *  back to the DEFAULTS until the next preview emit, which a quiet canvas
 *  never sends. Both hook instances now seed from and write through this
 *  cache. The design's alternative — a manager→preview re-request ping on
 *  tab select — was rejected after reading the channel code: no ping event
 *  exists to reuse (FOCUS_THREAD requires a thread id; a UI_STATE_REQUEST
 *  would be NEW channel surface), while the preview half of the fix is
 *  ALREADY true (the layer REMOUNTS on every story switch — SB keys the
 *  story subtree — and its mount-time UI_STATE effect re-emits; verified).
 *  Staleness is bounded by one story-transition emit — the same one-render
 *  staleness the UI_STATE pattern already tolerates (index.tsx's own note
 *  at the freeze button). */
let lastUiState: UiState | null = null;

/** v0.6.10 (S6-D3e): the ACTIVE hotkey map + flags from UI_STATE — the
 *  manager's strings render the REAL config (per-story customizations flow
 *  through), falling back to the defaults before the first state lands. */
function useCommunicadoHotkeys(): { hk: Hotkeys; hotkeysOn: boolean; frozenViewEnabled: boolean; ui: UiState | null } {
  const [ui, setUi] = useState<UiState | null>(lastUiState);
  useEffect(() => {
    const ch = addons.getChannel();
    const onState = (s: UiState | undefined) => {
      if (s && typeof s === 'object') {
        lastUiState = s;
        setUi(s);
      }
    };
    ch.on(UI_STATE, onState);
    return () => {
      ch.removeListener(UI_STATE, onState);
    };
  }, []);
  return {
    hk: ui?.hotkeys ?? DEFAULT_HOTKEYS,
    hotkeysOn: ui?.hotkeys !== null, // null while hotkeys === false (the bridge goes inert)
    frozenViewEnabled: ui?.frozenViewEnabled !== false,
    ui,
  };
}

/** Native SB-toolbar button group — v0.5.0 THE entry point for pinning (the
 *  in-canvas launcher is GONE: nothing in the canvas DOM is altered). Commands
 *  travel over the addon channel to the preview layer; the layer reports back
 *  via UI_STATE so the buttons always reflect reality (armed mode, visibility,
 *  thread counts, API up/down) instead of manager-local guesses.
 *  v0.6.11 (S7-B): the threads button opens the SB bottom PANEL (ours
 *  selected) instead of the deleted floating drawer — panel visibility is SB
 *  manager state (derived from panel heights; layout.showPanel never flips). */
function CommunicadoTool(): React.ReactElement {
  const theme = useTheme();
  const { hk, hotkeysOn, frozenViewEnabled, ui } = useCommunicadoHotkeys();
  const storybookApi = useStorybookApi();
  const sbState = useStorybookState();

  const emit = useCallback((command: UiCommand['command']): void => {
    addons.getChannel().emit(UI_COMMAND, { command });
  }, []);

  // v0.6.10 (S6-D3d): the manager-side hotkey BRIDGE — our hotkeys work with
  // ANY focus (manager, sidebar, addon panel, canvas). Native keydowns only
  // (isTrusted): SB forwards preview keydowns to its shortcut system over the
  // CHANNEL, they never appear as manager DOM events (verified live), so the
  // bridge can never double-fire with the preview's own listener. The
  // isTypingTarget guard (shared kernel) keeps panel inputs, the SB search
  // palette, and every other text field from arming anything; hotkeys:false
  // (hotkeysOn false) makes the bridge inert.
  const hkSpecs = useMemo(
    () => ({
      pin: parseHotkey(hk.pin, DEFAULT_HOTKEYS.pin),
      region: parseHotkey(hk.region, DEFAULT_HOTKEYS.region),
      layer: parseHotkey(hk.layer, DEFAULT_HOTKEYS.layer),
      drawer: parseHotkey(hk.drawer, DEFAULT_HOTKEYS.drawer),
      freeze: parseHotkey(hk.freeze, DEFAULT_HOTKEYS.freeze),
    }),
    [hk],
  );
  useEffect(() => {
    if (!hotkeysOn) return undefined;
    const onKey = (e: KeyboardEvent): void => {
      if (!e.isTrusted) return; // synthetic dispatches (incl. SB's channel-forwarded keys)
      if (isTypingTarget(e.target)) return;
      if (hotkeyMatches(e, hkSpecs.pin)) emit('pin');
      else if (hotkeyMatches(e, hkSpecs.region)) emit('region');
      else if (hotkeyMatches(e, hkSpecs.layer)) emit('layer');
      // v0.6.11 (S7-B): ⌥P from ANY manager focus opens our panel (the
      // any-focus contract survives the drawer's deletion); e.repeat guard —
      // a held key must not flap the panel.
      else if (!e.repeat && hotkeyMatches(e, hkSpecs.drawer)) toggleThreadsPanel(storybookApi);
      else if (frozenViewEnabled && hotkeyMatches(e, hkSpecs.freeze)) emit('freeze');
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [hkSpecs, hotkeysOn, frozenViewEnabled, emit, storybookApi]);

  const apiDown = ui?.apiOk === false;
  const armed = (on: boolean): React.CSSProperties => ({
    color: on ? theme.barSelectedColor : theme.barTextColor,
    opacity: on ? 1 : 0.75,
  });

  const btn = (label: string, icon: React.ReactNode, on: boolean, onClick: () => void): React.ReactElement => (
    <button
      key={label}
      title={apiDown ? 'Notes: dev server API down — run `storybook dev`' : label}
      aria-label={label}
      disabled={apiDown}
      style={{
        background: 'transparent',
        border: 'none',
        padding: 4,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        cursor: apiDown ? 'default' : 'pointer',
        ...armed(on),
      }}
      onClick={onClick}
    >
      {icon}
    </button>
  );

  const open = ui?.open ?? 0;
  const fixed = ui?.fixed ?? 0;
  const rejected = ui?.rejected ?? 0;
  const total = ui?.total ?? 0;
  // v0.6.11 (S7-B): active = our panel selected AND shown AND story view.
  // v0.6.13 (S9/DD-14, 34-b 14a/14b): the "shown" term is the runtime's
  // getIsPanelShown ?? the PURE position-scoped layout rule (shared/
  // panelToggle.ts — the exact rule 9.1.16 and 10.6 both implement; verified
  // byte-identical against the shipped 9.1.16 manager-api). Never ?? false:
  // on a runtime without the method the degrade cell must stay CORRECT, not
  // silently dark. The other two terms are unchanged (14b): the finding was
  // only ever about "shown". useStorybookState remains the re-render trigger.
  // v0.6.14 (usability row 8, browser-proven by 53-a2): SB 10.6.0 commits the
  // drag's layout state at RELEASE, not during pointermove (the DD-14
  // premise held on 9.1.16) — the light lands at drag END on 10.6.0, both
  // directions, and the RESTING states are exact. Accepted as the runtime's
  // behavior: a mid-drag light would need DOM scraping of SB's panes (the
  // exact fragility the pure rule exists to avoid — still-correct beats
  // early-but-fragile). The mobile <600px documented case (AGENTS.md — the
  // panel hides behind SB's native "Open addon panel" control) is NOT
  // layout state; it stays documented.
  const layout = (sbState as { layout?: PanelLayoutState }).layout;
  const panelShown =
    sbState.selectedPanel === PANEL_ID &&
    panelShownNow(storybookApi, layout) &&
    sbState.viewMode === 'story';
  // v0.6.10 (audit C-P1-1/C-P2-2): every letter renders from the ACTIVE map,
  // and NO letter renders while hotkeys === false (the keys are dead then —
  // advertising them is the lie the truth-rendering exists to prevent).
  // v0.6.13 (audit 44-c P3-2): the labels carry the DEFAULT as fallback — a
  // degenerate spec ('alt+', whitespace-only) binds the default chord (see
  // parseHotkey) and the label must show the REAL chord, never a bare '⌥'.
  const kPin = hotkeysOn ? ` (${hotkeyLabel(hk.pin, DEFAULT_HOTKEYS.pin)})` : '';
  const kRegion = hotkeysOn ? ` (${hotkeyLabel(hk.region, DEFAULT_HOTKEYS.region)})` : '';
  const kLayer = hotkeysOn ? ` (${hotkeyLabel(hk.layer, DEFAULT_HOTKEYS.layer)})` : '';
  const kDrawer = hotkeysOn ? ` (${hotkeyLabel(hk.drawer, DEFAULT_HOTKEYS.drawer)})` : '';
  const kFreeze = hotkeysOn ? hotkeyLabel(hk.freeze, DEFAULT_HOTKEYS.freeze) : '';
  return (
    <div key="communicado-tool" style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
      {btn(`Pin a comment to an element${kPin}`, <PinIcon width={14} height={14} />, ui?.mode === 'pin', () => emit('pin'))}
      {btn(`Mark a region${kRegion}`, <BoxIcon width={14} height={14} />, ui?.mode === 'region', () => emit('region'))}
      {/* v0.6.10 (S6-D7): the freeze button is GATED by frozenViewEnabled —
          parameters.communicado.frozenView: false hides it (the bridge omits
          freeze too). One-render staleness on story switch is the existing
          UI_STATE pattern. */}
      {frozenViewEnabled &&
        btn(
          ui?.frozen === true
            ? 'Thaw the frozen view (Esc) — pin what you see while it lasts'
            : kFreeze
            ? `Freeze the current view (${kFreeze} — best-effort from the toolbar; the hotkey is the reliable path: no mouse movement, so hover-driven UI cannot close)`
            : 'Freeze the current view (best-effort from the toolbar)',
          <span style={{ fontSize: 14, lineHeight: '14px' }} aria-hidden>
            ❄
          </span>,
          ui?.frozen === true,
          () => emit('freeze'),
        )}
      <button
        key="communicado-story-note"
        title="Note on story — a note about the whole story, not one element"
        aria-label="Note on story"
        style={{ background: 'transparent', border: 'none', padding: 4, display: 'inline-flex', alignItems: 'center', cursor: 'pointer', ...armed(false) }}
        onClick={() => {
          composeRequest.set(composeRequest.get() + 1);
          storybookApi.setSelectedPanel(PANEL_ID);
          storybookApi.togglePanel(true);
        }}
      >
        <CommentIcon width={14} height={14} />
      </button>
      <button
        key="communicado-threads"
        title={
          apiDown
            ? 'Open the Notes panel (dev server API down — the panel explains the state)'
            : `Open the Notes panel${kDrawer} — the bottom dock; SB docks it left/right too`
        }
        aria-label="Notes panel"
        style={{
          background: 'transparent',
          border: 'none',
          padding: 4,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          cursor: 'pointer',
          ...armed(panelShown),
        }}
        onClick={() => toggleThreadsPanel(storybookApi)}
      >
        <CommentsIcon width={14} height={14} />
        {total > 0 && (
          <span
            title={
              open > 0 || fixed > 0 || rejected > 0
                ? `${open} open · ${fixed} fixed (awaiting review) · ${rejected} rejected (re-work) · ${total} total`
                : `${total} threads, all resolved`
            }
            style={{
              // v0.6.3: amber = agent work queued, blue = fixes awaiting the
              // reviewer's verification (0 open + N fixed is NOT "nothing to
              // do"). v0.6.11 (S7-A): red = rejected re-work. Priority keeps
              // the existing open-first semantics (the agent work queue);
              // rejected shows once open+fixed are clear.
              background: open > 0 ? '#d97706' : fixed > 0 ? '#2563eb' : rejected > 0 ? '#dc2626' : '#94a3b8',
              color: '#fff',
              borderRadius: 999,
              minWidth: 16,
              height: 16,
              lineHeight: '16px',
              textAlign: 'center',
              fontSize: 10,
              padding: '0 4px',
              fontWeight: 700,
            }}
          >
            {open > 0 ? open : fixed > 0 ? fixed : rejected > 0 ? rejected : total}
          </span>
        )}
      </button>
      <span key="communicado-sep" style={{ width: 1, height: 16, background: theme.appBorderColor, margin: '0 4px' }} />
      {btn(
        ui?.visible === false ? `Show note pins${kLayer}` : `Hide note pins${kLayer}`,
        ui?.visible === false ? <EyeCloseIcon width={14} height={14} /> : <EyeIcon width={14} height={14} />,
        ui?.visible !== false,
        () => emit('layer'),
      )}
    </div>
  );
}

/* --------------------------------- registration -------------------------------- */

addons.register(ADDON_ID, (api: Parameters<typeof toggleThreadsPanel>[0] & { getChannel?: () => unknown }) => {
  // v0.6.11 (S7-B): preview ⌥P lands here (TOGGLE_THREADS_PANEL — the first
  // reverse-direction COMMAND; the manager owns panel semantics). Via
  // addons.ready() so the channel is the REAL one (a bare getChannel() before
  // ready returns SB's silent mockChannel — the event would vanish).
  void addons.ready().then((ch: { on: (ev: string, fn: () => void) => void }) => {
    ch.on(TOGGLE_THREADS_PANEL, () => toggleThreadsPanel(api));
  });
  startMonitor();
  installSidebarBadges();
  // `?communicado=<id>` (Restore view, shared links): open the panel on it
  if (pendingSelect.get()) {
    api.setSelectedPanel(PANEL_ID);
    api.togglePanel(true);
  }
  addons.add(PANEL_ID, {
    type: types.PANEL,
    title: 'Notes',
    match: ({ viewMode }: { viewMode?: string }) => viewMode === 'story',
    render: ({ active }: { active?: boolean }) => (active ? <ReviewPanel /> : null),
  });

  addons.add(TOOL_ID, {
    type: types.TOOL,
    title: 'Notes',
    match: ({ viewMode }: { viewMode?: string }) => viewMode === 'story',
    render: () => <CommunicadoTool />,
  });
});
