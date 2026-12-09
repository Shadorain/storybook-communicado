import {
  restoreSearch,
  unrestorable
} from "./chunk-Y6EFPP6O.mjs";
import {
  MAX_BODY_CHARS
} from "./chunk-H6NTTO7E.mjs";
import {
  compactArgs,
  openCounts,
  sameCommit
} from "./chunk-LDDW55ES.mjs";
import {
  API_BASE,
  CONTEXT_STATE,
  FOCUS_THREAD,
  RECALL_THREAD,
  THREADS_CHANGED,
  THREAD_FOCUSED,
  THREAD_RECALLED,
  TOGGLE_THREADS_PANEL,
  UI_COMMAND,
  UI_STATE,
  applyOutbox,
  discard,
  flushOutbox,
  isNetworkError,
  isTempId,
  loadOutbox,
  onOutboxChange,
  queueOp,
  saveOutbox,
  tempThreadId
} from "./chunk-OEU6SYAK.mjs";
import {
  DEFAULT_HOTKEYS,
  hotkeyLabel,
  hotkeyMatches,
  isTypingTarget,
  parseHotkey
} from "./chunk-S7CDBWGW.mjs";
import {
  panelShownNow,
  toggleThreadsPanel
} from "./chunk-SA6YJLWN.mjs";

// src/manager/index.tsx
import React2, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addons as addons3, types, useStorybookApi, useStorybookState } from "storybook/manager-api";
import { useTheme as useTheme2 } from "storybook/theming";
import { BoxIcon, CameraIcon, CheckIcon, CommentIcon, CommentsIcon, EyeIcon, EyeCloseIcon, PinIcon } from "@storybook/icons";

// src/manager/state.ts
import { useSyncExternalStore } from "react";
import { addons } from "storybook/manager-api";
import { CHANNEL_CREATED, CHANNEL_WS_DISCONNECT } from "storybook/internal/core-events";
function createStore(initial) {
  let value = initial;
  const subs = /* @__PURE__ */ new Set();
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
    }
  };
}
function useStore(store) {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}
var connection = createStore({ api: null, channel: true });
var meta = createStore(null);
var counts = createStore(/* @__PURE__ */ new Map());
var previewContext = createStore(null);
var pendingSelect = createStore(readUrlThread());
var composeRequest = createStore(0);
var dataVersion = createStore(0);
var rejectedOps = createStore([]);
function readUrlThread() {
  try {
    return new URLSearchParams(window.location.search).get("communicado");
  } catch {
    return null;
  }
}
function contextFor(storyId) {
  const c = previewContext.get();
  return c && c.storyId === storyId ? c.context : void 0;
}
async function fetchJson(path) {
  const res = await fetch(`${API_BASE}${path}`, { cache: "no-store", signal: AbortSignal.timeout(8e3) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
async function refreshMeta() {
  try {
    const body = await fetchJson("/meta");
    if (body && typeof body === "object" && "version" in body) meta.set(body);
  } catch {
  }
}
var countSeq = 0;
async function refreshCounts() {
  const seq = ++countSeq;
  try {
    const body = await fetchJson("/threads");
    const list = body && typeof body === "object" && "threads" in body && Array.isArray(body.threads) ? body.threads : [];
    if (seq === countSeq) counts.set(openCounts(applyOutbox(list, loadOutbox()).threads));
  } catch {
  }
}
function reportApiDown() {
  if (connection.get().api !== false) connection.set({ ...connection.get(), api: false });
  schedule(0);
}
var probeTimer;
var flushing = false;
async function flush() {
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
async function probe() {
  let ok = false;
  try {
    const body = await fetchJson("/health");
    ok = !!body && typeof body === "object" && "ok" in body && body.ok === true;
  } catch {
    ok = false;
  }
  const was = connection.get().api;
  if (was !== ok) connection.set({ ...connection.get(), api: ok });
  if (ok && was !== true) {
    await refreshMeta();
    await flush();
    void refreshCounts();
    dataVersion.set(dataVersion.get() + 1);
  } else if (ok && loadOutbox().length) {
    await flush();
  }
  schedule(ok ? 2e4 : 4e3);
}
function schedule(ms) {
  clearTimeout(probeTimer);
  probeTimer = setTimeout(() => void probe(), ms);
}
var started = false;
function startMonitor() {
  if (started) return;
  started = true;
  void addons.ready().then((ch) => {
    ch.on(CHANNEL_WS_DISCONNECT, () => connection.set({ ...connection.get(), channel: false }));
    ch.on(CHANNEL_CREATED, () => connection.set({ ...connection.get(), channel: true }));
    ch.on(THREADS_CHANGED, () => {
      if (!connection.get().channel) connection.set({ ...connection.get(), channel: true });
      void refreshCounts();
    });
    ch.on(CONTEXT_STATE, (p) => {
      if (p && typeof p === "object" && "storyId" in p && "context" in p) previewContext.set(p);
    });
  });
  onOutboxChange(() => {
    void refreshCounts();
    if (connection.get().api) void flush();
  });
  window.addEventListener("online", () => schedule(0));
  window.addEventListener("offline", () => reportApiDown());
  void probe();
}

// src/manager/sidebar.tsx
import React from "react";
import { addons as addons2 } from "storybook/manager-api";
import { useTheme } from "storybook/theming";
var WRAPPED = /* @__PURE__ */ Symbol.for("communicado.renderLabel");
function CountBadge({ id }) {
  const n = useStore(counts).get(id) ?? 0;
  const theme = useTheme();
  if (!n) return null;
  return /* @__PURE__ */ React.createElement(
    "span",
    {
      title: `${n} open note${n === 1 ? "" : "s"}`,
      style: {
        marginLeft: 6,
        padding: "0 5px",
        minWidth: 14,
        height: 14,
        lineHeight: "14px",
        borderRadius: 999,
        fontSize: 9,
        fontWeight: theme.typography.weight.bold,
        textAlign: "center",
        background: theme.color.warning,
        color: theme.color.lightest,
        flexShrink: 0
      }
    },
    n
  );
}
function installSidebarBadges() {
  const sidebar = addons2.getConfig().sidebar ?? {};
  const inner = sidebar.renderLabel;
  if (inner?.[WRAPPED]) return;
  const renderLabel = (item, api) => {
    const label = inner ? inner(item, api) : void 0;
    if (item.type !== "story" && item.type !== "component") return label;
    return /* @__PURE__ */ React.createElement("span", { style: { display: "inline-flex", alignItems: "center", minWidth: 0 } }, /* @__PURE__ */ React.createElement("span", { style: { overflow: "hidden", textOverflow: "ellipsis" } }, label ?? item.name), /* @__PURE__ */ React.createElement(CountBadge, { id: item.id }));
  };
  renderLabel[WRAPPED] = true;
  addons2.setConfig({ sidebar: { ...sidebar, renderLabel } });
}

// src/manager/index.tsx
var ADDON_ID = "communicado";
var PANEL_ID = `${ADDON_ID}/panel`;
var TOOL_ID = `${ADDON_ID}/tool`;
var AUTHOR_KEY = "communicado:author";
var SORT_KEY = "communicado:sort";
var toggleThreadsPanel2 = (api) => {
  toggleThreadsPanel(api, PANEL_ID);
};
async function jfetch(url, init) {
  const res = await fetch(url, init);
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    throw new Error(
      body && typeof body === "object" && "error" in body ? String(body.error) : `HTTP ${res.status}${text.slice(0, 120) ? `: ${text.slice(0, 120)}` : ""}`
    );
  }
  return body;
}
var getThreadsAndSnapshots = (storyId) => jfetch(`${API_BASE}/threads${storyId ? `?storyId=${encodeURIComponent(storyId)}` : ""}`).then((b) => {
  const o = b;
  return { threads: o.threads ?? [], snapshots: new Set(o.snapshots ?? []) };
});
var getExport = (format, storyId) => fetch(
  `${API_BASE}/export?format=${format}${format === "md" ? "&mode=full" : ""}${storyId ? `&storyId=${encodeURIComponent(storyId)}` : ""}`,
  { cache: "no-store" }
).then((r) => {
  if (!r.ok) throw new Error(`export failed: HTTP ${r.status}`);
  return r.text();
});
function stableSort(threads) {
  return [...threads].sort((a, b) => {
    const sa = a.story?.title ?? a.storyId;
    const sb = b.story?.title ?? b.storyId;
    if (sa !== sb) return sa < sb ? -1 : 1;
    return (a.number ?? 0) - (b.number ?? 0);
  });
}
function ago(iso) {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, Math.round((Date.now() - t) / 1e3));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  return `${Math.round(s / 3600)}h ago`;
}
function lastActivity(t) {
  let best = null;
  let bestT = -Infinity;
  for (const c of t.comments ?? []) {
    if (!c || typeof c.body !== "string" || !c.body) continue;
    const ts = Date.parse(c.createdAt ?? "");
    if (!Number.isFinite(ts)) continue;
    if (ts > bestT) {
      bestT = ts;
      best = { author: String(c.author ?? "?"), body: c.body, createdAt: c.createdAt };
    }
  }
  return best;
}
var STATUS_LABEL = {
  open: "open",
  fixed: "ready to check",
  resolved: "resolved",
  rejected: "rejected"
};
function statusColor(theme, status) {
  if (status === "fixed") return theme.color.secondary;
  if (status === "rejected") return theme.color.negative;
  if (status === "resolved") return theme.color.positive;
  return theme.color.warning;
}
function restoreView(t) {
  window.location.assign(`${window.location.pathname}${restoreSearch(t, isTempId(t.id) ? void 0 : { threadId: t.id })}`);
}
function ContextLine(props) {
  const { thread: t, meta: m, theme } = props;
  const c = t.context;
  if (!c) return null;
  const parts = [];
  if (c.theme) parts.push(`theme ${c.theme}`);
  if (c.viewport) parts.push(`${c.viewport.width}\xD7${c.viewport.height}`);
  const args = compactArgs(c.args);
  if (args) parts.push(args);
  if (c.commit) parts.push(`${c.branch ?? "?"}@${c.commit.slice(0, 7)}`);
  const mismatch = !!c.commit && !!m?.commit && !sameCommit(c.commit, m.commit);
  const lost = unrestorable(c);
  return /* @__PURE__ */ React2.createElement("div", { style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 3, fontSize: 10.5, color: theme.textMutedColor, fontFamily: theme.typography.fonts.mono } }, parts.length > 0 && /* @__PURE__ */ React2.createElement("span", null, parts.join(" \xB7 ")), mismatch && /* @__PURE__ */ React2.createElement(
    "span",
    {
      title: "This note was left on a different commit from the one running now; the code may have changed since.",
      style: { padding: "0 6px", borderRadius: 999, background: `${theme.color.warning}22`, color: theme.color.warningText ?? theme.color.warning, fontWeight: 700, fontFamily: theme.typography.fonts.base }
    },
    "\u26A0 left on ",
    c.commit.slice(0, 7),
    ", running ",
    m.commit.slice(0, 7)
  ), lost.length > 0 && /* @__PURE__ */ React2.createElement("span", { title: "Restore view cannot put these in the URL (objects, functions, or unsafe text)", style: { fontFamily: theme.typography.fonts.base } }, "not restorable: ", lost.join(", ")));
}
var composeHandled = 0;
var positiveOf = (t) => t.colorPositive ?? t.color?.positive ?? "#66BF3C";
var negativeOf = (t) => t.colorNegative ?? t.color?.negative ?? "#FF4400";
function ReviewPanel() {
  const theme = useTheme2();
  const positiveColor = positiveOf(theme);
  const negativeColor = negativeOf(theme);
  const storybookApi = useStorybookApi();
  const state = useStorybookState();
  const storyId = state.storyId;
  const { hk: hkMap, hotkeysOn: hotkeysOnMap, ui: uiState } = useCommunicadoHotkeys();
  const [scope, setScope] = useState("story");
  const [filter, setFilter] = useState("all");
  const [sortMode, setSortMode] = useState(
    () => {
      try {
        return localStorage.getItem(SORT_KEY) === "story" ? "story" : "recent";
      } catch {
        return "recent";
      }
    }
  );
  const changeSort = (m) => {
    setSortMode(m);
    try {
      localStorage.setItem(SORT_KEY, m);
    } catch {
    }
  };
  const [threads, setThreads] = useState([]);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [author, setAuthor] = useState("");
  const [activeThread, setActiveThread] = useState(null);
  const [snapshotIds, setSnapshotIds] = useState(/* @__PURE__ */ new Set());
  useEffect(() => {
    const load = () => {
      try {
        setAuthor(localStorage.getItem(AUTHOR_KEY) ?? "");
      } catch {
      }
    };
    load();
    const onStorage = (e) => {
      if (e.key === AUTHOR_KEY) load();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const conn = useStore(connection);
  const metaInfo = useStore(meta);
  const version = useStore(dataVersion);
  const pending = useStore(pendingSelect);
  const composeReq = useStore(composeRequest);
  const refused = useStore(rejectedOps);
  const [outbox, setOutbox] = useState(loadOutbox);
  useEffect(() => onOutboxChange(() => setOutbox(loadOutbox())), []);
  const fetchSeqRef = useRef(0);
  const refresh = useCallback(async () => {
    const seq = ++fetchSeqRef.current;
    try {
      const { threads: list, snapshots } = await getThreadsAndSnapshots(scope === "story" ? storyId : void 0);
      if (seq !== fetchSeqRef.current) return;
      setThreads(list);
      setSnapshotIds(snapshots);
      setError(null);
    } catch (e) {
      if (seq !== fetchSeqRef.current) return;
      if (isNetworkError(e)) reportApiDown();
      else setError(e instanceof Error ? e.message : String(e));
    }
  }, [scope, storyId]);
  useEffect(() => {
    if (conn.api === null) return;
    void refresh();
  }, [refresh, conn.api === null, version]);
  useEffect(() => {
    if (conn.channel || !conn.api) return void 0;
    const timer = window.setInterval(() => {
      void refresh();
      void refreshCounts();
    }, 5e3);
    return () => window.clearInterval(timer);
  }, [conn.channel, conn.api, refresh]);
  const view = useMemo(() => applyOutbox(threads, outbox, scope === "story" ? storyId : void 0), [threads, outbox, scope, storyId]);
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState("");
  const [draftName, setDraftName] = useState("");
  useEffect(() => {
    if (composeReq <= composeHandled) return;
    composeHandled = composeReq;
    setScope("story");
    setComposing(true);
  }, [composeReq]);
  useEffect(() => {
    if (!pending) return;
    const t = view.threads.find((x) => x.id === pending);
    if (!t) return;
    pendingSelect.set(null);
    if (t.pinned !== false && t.target) focusThread(t);
    else setActiveThread(t.id);
  }, [pending, view.threads]);
  useEffect(() => {
    const ch = addons3.getChannel();
    const onChange = (payload) => {
      if (scope === "all" || !payload?.storyId || payload.storyId === storyId) void refresh();
    };
    ch.on(THREADS_CHANGED, onChange);
    return () => {
      ch.removeListener(THREADS_CHANGED, onChange);
    };
  }, [scope, storyId, refresh]);
  const saveAuthor = (value) => {
    setAuthor(value);
    try {
      localStorage.setItem(AUTHOR_KEY, value);
    } catch {
    }
  };
  const actingAuthor = author.trim() || "reviewer";
  const canSaveNote = !busy && !!draft.trim() && !!(author.trim() || draftName.trim());
  const submitStoryNote = async () => {
    if (!storyId || !draft.trim()) return;
    const name = author.trim() || draftName.trim();
    if (!name) return;
    if (!author.trim()) saveAuthor(name);
    const story = storybookApi.getCurrentStoryData();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const input = {
      // client id: a retried POST replays instead of duplicating
      id: `th_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      storyId,
      story: { storyId, title: story?.title, name: story?.name, importPath: story?.importPath },
      comments: [{ id: `c_${Date.now().toString(36)}`, author: name, body: draft, createdAt: now }],
      pinned: false,
      context: contextFor(storyId)
    };
    setBusy(true);
    try {
      await jfetch(`${API_BASE}/threads`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(input) });
      await refresh();
    } catch (e) {
      if (!isNetworkError(e)) {
        setError(e instanceof Error ? e.message : String(e));
        return;
      }
      queueOp({ kind: "create", threadId: tempThreadId(), input });
      reportApiDown();
    } finally {
      setBusy(false);
    }
    setDraft("");
    setComposing(false);
  };
  const focusThread = (t) => {
    if (t.storyId !== storyId) {
      storybookApi.selectStory(t.storyId);
      const ch = addons3.getChannel();
      let attempts = 0;
      const ack = (id) => {
        if (id !== t.id) return;
        attempts = 99;
        ch.removeListener(THREAD_FOCUSED, ack);
      };
      ch.on(THREAD_FOCUSED, ack);
      const emitOnce = () => {
        if (attempts >= 5) {
          ch.removeListener(THREAD_FOCUSED, ack);
          return;
        }
        attempts += 1;
        ch.emit(FOCUS_THREAD, t.id);
        window.setTimeout(emitOnce, 400);
      };
      window.setTimeout(emitOnce, 400);
    } else {
      addons3.getChannel().emit(FOCUS_THREAD, t.id);
    }
    setActiveThread(t.id);
  };
  const [recallPending, setRecallPending] = useState(0);
  const recallThread = (t) => {
    if (t.storyId !== storyId) {
      storybookApi.selectStory(t.storyId);
      const ch = addons3.getChannel();
      let attempts = 0;
      setRecallPending((n) => n + 1);
      const ack = (id) => {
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
      addons3.getChannel().emit(RECALL_THREAD, t.id);
    }
    setActiveThread(t.id);
  };
  const reply = async (t, body) => {
    if (!body.trim()) return false;
    setBusy(true);
    try {
      if (isTempId(t.id)) {
        queueOp({ kind: "comment", threadId: t.id, body, author: actingAuthor });
        return true;
      }
      await jfetch(`${API_BASE}/threads/${encodeURIComponent(t.id)}/comments`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body, author: actingAuthor })
      });
      await refresh();
      return true;
    } catch (e) {
      if (isNetworkError(e)) {
        queueOp({ kind: "comment", threadId: t.id, body, author: actingAuthor });
        reportApiDown();
        return true;
      }
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const setStatus = async (t, status) => {
    setBusy(true);
    try {
      if (isTempId(t.id)) {
        queueOp({ kind: "status", threadId: t.id, status, author: actingAuthor });
        return;
      }
      await jfetch(`${API_BASE}/threads/${encodeURIComponent(t.id)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status, statusAuthor: actingAuthor })
      });
      await refresh();
    } catch (e) {
      if (isNetworkError(e)) {
        queueOp({ kind: "status", threadId: t.id, status, author: actingAuthor });
        reportApiDown();
        return;
      }
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const del = async (t) => {
    if (isTempId(t.id)) {
      const q = loadOutbox();
      const create = q.find((op) => op.kind === "create" && op.threadId === t.id);
      if (create) saveOutbox(discard(q, create.id));
      return true;
    }
    setBusy(true);
    try {
      await jfetch(`${API_BASE}/threads/${encodeURIComponent(t.id)}`, { method: "DELETE" });
      await refresh();
      setNotice(`thread #${t.number} deleted`);
      window.setTimeout(() => setNotice(null), 4e3);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const copy = async (text, what) => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(`${what} copied to clipboard`);
      window.setTimeout(() => setNotice(null), 2500);
    } catch {
      setError("clipboard blocked \u2014 use Download instead");
    }
  };
  const exportAny = (format) => getExport(format, scope === "story" ? storyId : void 0);
  const doExport = (format, sink) => {
    void exportAny(format).then((text) => sink === "copy" ? copy(text, format === "md" ? "markdown digest" : "JSON bundle") : download(text, format === "md" ? "communicado-review.md" : "communicado-review.json")).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  };
  const download = (text, filename) => {
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };
  const inbox = scope === "all";
  const merged = view.threads;
  const ordered = useMemo(
    () => sortMode === "recent" && !inbox ? [...merged].sort((a, b) => (
      // v0.6.14: updatedAt falls back to createdAt (a thread never touched
      // since pinning is "as recent as it was born"); both-missing → ''
      // which already sorts LAST in this DESC comparator (legacy threads
      // sink, they never masquerade as freshest).
      String(b.updatedAt ?? b.createdAt ?? "").localeCompare(String(a.updatedAt ?? a.createdAt ?? ""))
    )) : stableSort(merged),
    [merged, sortMode, inbox]
  );
  const shown = useMemo(
    () => ordered.filter(
      (t) => inbox ? t.status !== "resolved" && t.status !== "rejected" : filter === "all" ? true : filter === "open" ? t.status !== "fixed" && t.status !== "rejected" && t.status !== "resolved" : filter === "active" ? t.status !== "resolved" : filter === "review" ? t.status === "fixed" : t.status === "rejected"
    ),
    [ordered, filter, inbox]
  );
  const unpinnedIds = useMemo(() => new Set(scope === "story" ? uiState?.unanchoredIds ?? [] : []), [scope, uiState]);
  const openCount = ordered.filter((t) => t.status !== "fixed" && t.status !== "rejected" && t.status !== "resolved").length;
  const fixedCount = ordered.filter((t) => t.status === "fixed").length;
  const rejectedCount = ordered.filter((t) => t.status === "rejected").length;
  const banner = (color) => ({ margin: "6px 0", padding: "6px 8px", fontSize: 11, borderRadius: 6, background: `${color}22`, color, whiteSpace: "pre-wrap" });
  const chip = (bg, color) => ({
    background: bg,
    color,
    borderRadius: 999,
    padding: "1px 7px",
    fontSize: 10,
    fontWeight: 700,
    whiteSpace: "nowrap",
    border: `1px solid ${color}33`
  });
  const miniBtn = (bg, active) => ({
    padding: "3px 10px",
    fontSize: 11,
    fontWeight: 700,
    cursor: "pointer",
    border: "none",
    background: active ? bg : "transparent",
    color: active ? "#fff" : theme.textColor
  });
  return /* @__PURE__ */ React2.createElement("div", { style: { fontFamily: theme.fontBase, fontSize: 13, padding: "8px 10px", height: "100%", overflow: "auto", color: theme.textColor } }, /* @__PURE__ */ React2.createElement("div", { style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", paddingBottom: 6, borderBottom: `1px solid ${theme.appBorderColor}` } }, /* @__PURE__ */ React2.createElement("div", { style: { display: "flex", gap: 0, border: `1px solid ${theme.appBorderColor}`, borderRadius: 7, overflow: "hidden" } }, /* @__PURE__ */ React2.createElement("button", { style: miniBtn(theme.colorSecondary, scope === "story"), "aria-pressed": scope === "story", onClick: () => setScope("story") }, "This story"), /* @__PURE__ */ React2.createElement("button", { style: miniBtn(theme.colorSecondary, inbox), "aria-pressed": inbox, onClick: () => setScope("all"), title: "Open and ready-to-check notes across every story; click one to restore its view" }, "Inbox")), /* @__PURE__ */ React2.createElement(
    "button",
    {
      style: { ...miniBtn(theme.colorSecondary, false), border: `1px solid ${theme.appBorderColor}`, borderRadius: 7 },
      disabled: !storyId,
      onClick: () => {
        setScope("story");
        setComposing((v) => !v);
      },
      title: "A note about the whole story, not one element"
    },
    "+ Note on story"
  ), /* @__PURE__ */ React2.createElement("div", { style: { display: inbox ? "none" : "flex", gap: 0, border: `1px solid ${theme.appBorderColor}`, borderRadius: 7, overflow: "hidden" } }, /* @__PURE__ */ React2.createElement("button", { style: miniBtn(theme.colorSecondary, filter === "all"), "aria-pressed": filter === "all", onClick: () => setFilter("all"), title: "Show everything" }, "all"), /* @__PURE__ */ React2.createElement("button", { style: miniBtn(theme.colorSecondary, filter === "open"), "aria-pressed": filter === "open", onClick: () => setFilter("open"), title: "Show only open (agent work queue)" }, "open"), /* @__PURE__ */ React2.createElement("button", { style: miniBtn(theme.colorSecondary, filter === "active"), "aria-pressed": filter === "active", onClick: () => setFilter("active"), title: "Everything unresolved \u2014 open + to review + rejected (resolved excluded): the full outstanding-work view" }, "active"), /* @__PURE__ */ React2.createElement("button", { style: miniBtn(theme.colorSecondary, filter === "review"), "aria-pressed": filter === "review", onClick: () => setFilter("review"), title: "Notes the agent marked fixed \u2014 awaiting your check" }, "ready to check"), /* @__PURE__ */ React2.createElement("button", { style: miniBtn(theme.colorSecondary, filter === "rejected"), "aria-pressed": filter === "rejected", onClick: () => setFilter("rejected"), title: "Fixes you rejected \u2014 awaiting the agent's re-work (the verdict is durable)" }, "rejected")), /* @__PURE__ */ React2.createElement("div", { style: { display: inbox ? "none" : "flex", gap: 0, border: `1px solid ${theme.appBorderColor}`, borderRadius: 7, overflow: "hidden" } }, /* @__PURE__ */ React2.createElement("button", { style: miniBtn(theme.colorSecondary, sortMode === "story"), "aria-pressed": sortMode === "story", onClick: () => changeSort("story"), title: "Stable order: story title, then thread number \u2014 resolving never reorders the list" }, "by story"), /* @__PURE__ */ React2.createElement("button", { style: miniBtn(theme.colorSecondary, sortMode === "recent"), "aria-pressed": sortMode === "recent", onClick: () => changeSort("recent"), title: "Latest first: most recently touched (replies, status flips, new pins) on top \u2014 the default (persisted; the 'by story' switch is remembered too)" }, "latest")), /* @__PURE__ */ React2.createElement("span", { style: { fontSize: 11, color: theme.textMutedColor } }, merged.length ? `${openCount} open${fixedCount > 0 ? ` \xB7 ${fixedCount} ready to check` : ""}${rejectedCount > 0 ? ` \xB7 ${rejectedCount} rejected` : ""}${unpinnedIds.size > 0 ? ` \xB7 ${unpinnedIds.size} unpinned` : ""} / ${merged.length} notes` : "no notes"), /* @__PURE__ */ React2.createElement("span", { style: { flex: 1 } }), /* @__PURE__ */ React2.createElement(
    "input",
    {
      style: { padding: "3px 8px", fontSize: 11, borderRadius: 6, border: `1px solid ${theme.input.border}`, background: theme.input.background, color: theme.input.color, width: 110 },
      value: author,
      onChange: (e) => saveAuthor(e.target.value),
      placeholder: "your name",
      title: "Your name on notes and replies (remembered in this browser)"
    }
  )), conn.api === false && /* @__PURE__ */ React2.createElement("div", { role: "alert", style: banner(negativeColor) }, /* @__PURE__ */ React2.createElement("b", null, "Offline"), " \u2014 the notes API is unreachable. New notes, replies and status changes are kept in this browser as ", /* @__PURE__ */ React2.createElement("b", null, "Unsent"), " and go out in order when it is back.", outbox.length > 0 && ` (${outbox.length} queued)`), conn.api !== false && !conn.channel && /* @__PURE__ */ React2.createElement("div", { role: "status", style: banner(theme.color.warning) }, "Live updates are disconnected (Storybook's server channel dropped); the list refreshes every few seconds. Reload the page to reconnect."), refused.length > 0 && /* @__PURE__ */ React2.createElement("div", { style: banner(negativeColor) }, "The server refused ", refused.length, " queued change", refused.length === 1 ? "" : "s", ": ", refused.join("; "), " ", /* @__PURE__ */ React2.createElement(MiniButton, { theme, onClick: () => rejectedOps.set([]) }, "dismiss")), error && /* @__PURE__ */ React2.createElement("div", { style: banner(negativeColor) }, error), composing && storyId && /* @__PURE__ */ React2.createElement("div", { style: { margin: "6px 0", padding: 8, borderRadius: 7, border: `1px solid ${theme.color.secondary}`, display: "flex", flexDirection: "column", gap: 6 } }, /* @__PURE__ */ React2.createElement("div", { style: { fontSize: 11, color: theme.textMutedColor } }, "Note on the whole story \xB7 ", (() => {
    const c = contextFor(storyId);
    return c ? [c.theme && `theme ${c.theme}`, c.viewport && `${c.viewport.width}\xD7${c.viewport.height}`, compactArgs(c.args)].filter(Boolean).join(" \xB7 ") || "default view" : "context not reported yet";
  })()), !author.trim() && /* @__PURE__ */ React2.createElement(
    "input",
    {
      style: { padding: "3px 8px", fontSize: 12, borderRadius: 6, border: `1px solid ${theme.input.border}`, background: theme.input.background, color: theme.input.color },
      placeholder: "Your name (asked once, remembered here)",
      value: draftName,
      maxLength: 80,
      onChange: (e) => setDraftName(e.target.value)
    }
  ), /* @__PURE__ */ React2.createElement(
    "textarea",
    {
      autoFocus: true,
      rows: 3,
      style: { padding: "5px 8px", fontSize: 12, borderRadius: 6, border: `1px solid ${theme.input.border}`, background: theme.input.background, color: theme.input.color, fontFamily: "inherit", resize: "vertical" },
      placeholder: "What's wrong with this story? (\u2318/Ctrl+Enter to save)",
      value: draft,
      maxLength: MAX_BODY_CHARS,
      onChange: (e) => setDraft(e.target.value),
      onKeyDown: (e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void submitStoryNote();
        if (e.key === "Escape") setComposing(false);
      }
    }
  ), /* @__PURE__ */ React2.createElement("div", { style: { display: "flex", gap: 6, justifyContent: "flex-end" } }, /* @__PURE__ */ React2.createElement(MiniButton, { theme, onClick: () => setComposing(false) }, "cancel"), /* @__PURE__ */ React2.createElement(
    "button",
    {
      style: { padding: "2px 8px", fontSize: 10.5, fontWeight: 600, borderRadius: 6, border: `1px solid ${theme.color.secondary}`, background: theme.color.secondary, color: theme.color.lightest, cursor: "pointer", opacity: canSaveNote ? 1 : 0.5 },
      disabled: !canSaveNote,
      title: author.trim() || draftName.trim() ? void 0 : "Enter your name first",
      onClick: () => void submitStoryNote()
    },
    busy ? "saving\u2026" : "save note"
  ))), notice && /* @__PURE__ */ React2.createElement("div", { style: { margin: "6px 0", padding: "5px 8px", fontSize: 11, borderRadius: 6, background: `${positiveColor}22`, color: positiveColor } }, notice), shown.length === 0 && /* @__PURE__ */ React2.createElement("div", { style: { padding: "12px 4px", fontSize: 12, color: theme.textMutedColor } }, merged.length === 0 ? scope === "story" ? hotkeysOnMap ? /* @__PURE__ */ React2.createElement(React2.Fragment, null, "No threads for this story. Press ", /* @__PURE__ */ React2.createElement("b", null, hotkeyLabel(hkMap.pin, DEFAULT_HOTKEYS.pin)), " in the canvas and click an element \u2014 or ", /* @__PURE__ */ React2.createElement("b", null, hotkeyLabel(hkMap.region, DEFAULT_HOTKEYS.region)), " to drag a region. Everything saves automatically to the dev-server store.") : /* @__PURE__ */ React2.createElement(React2.Fragment, null, "No threads for this story. Click an element with the toolbar Pin button \u2014 or drag a region with the toolbar Box button. Everything saves automatically to the dev-server store.") : hotkeysOnMap ? /* @__PURE__ */ React2.createElement(React2.Fragment, null, "No threads yet. Press ", /* @__PURE__ */ React2.createElement("b", null, hotkeyLabel(hkMap.pin, DEFAULT_HOTKEYS.pin)), " in the canvas and click an element.") : /* @__PURE__ */ React2.createElement(React2.Fragment, null, "No threads yet. Use the toolbar Pin button, then click an element in the canvas.") : inbox ? /* @__PURE__ */ React2.createElement(React2.Fragment, null, "Inbox empty: no open or ready-to-check notes on any story.") : filter === "open" ? /* @__PURE__ */ React2.createElement(React2.Fragment, null, "Nothing open \u2014 everything is fixed (awaiting review), rejected (awaiting re-work) or resolved. Switch the filter to \u201Cto review\u201D, \u201Crejected\u201D or \u201Call\u201D.") : filter === "active" ? /* @__PURE__ */ React2.createElement(React2.Fragment, null, "Nothing outstanding \u2014 every thread is resolved. New pins and agent replies land back here automatically.") : filter === "review" ? /* @__PURE__ */ React2.createElement(React2.Fragment, null, "Nothing awaiting review \u2014 no agent fixes pending.") : filter === "rejected" ? /* @__PURE__ */ React2.createElement(React2.Fragment, null, "Nothing rejected \u2014 no fixes awaiting re-work.") : (
    /* v0.6.13 (S9/U2, 33-d P3): the “All threads resolved 🎉”
     * branch lived here — UNREACHABLE dead code: under
     * filter === 'all' the predicate is `true` for every
     * status, so shown ≡ threads and shown.length === 0 with
     * threads.length > 0 cannot hold. Removed. */
    null
  )), shown.map((t, i) => {
    const active = t.id === activeThread;
    const unsent = view.unsent.has(t.id);
    const color = statusColor(theme, t.status);
    const groupHead = inbox && (i === 0 || shown[i - 1].storyId !== t.storyId);
    return /* @__PURE__ */ React2.createElement(React2.Fragment, { key: t.id }, groupHead && /* @__PURE__ */ React2.createElement("div", { style: { marginTop: i === 0 ? 6 : 12, fontSize: 11, fontWeight: 700, color: theme.textMutedColor } }, [t.story.title, t.story.name].filter(Boolean).join(" \u203A ") || t.storyId), /* @__PURE__ */ React2.createElement(
      "div",
      {
        style: {
          padding: "6px 6px 6px 8px",
          margin: "5px 0",
          borderRadius: 7,
          border: `1px ${unsent ? "dashed" : "solid"} ${active ? theme.color.secondary : theme.appBorderColor}`,
          background: active ? `${theme.color.secondary}11` : "transparent",
          cursor: "pointer",
          opacity: t.status === "resolved" ? 0.75 : 1
        },
        onClick: () => inbox ? restoreView(t) : t.pinned === false || !t.target ? setActiveThread(t.id) : focusThread(t),
        title: inbox ? "Restore this note\u2019s view (story, theme, args)" : void 0
      },
      /* @__PURE__ */ React2.createElement("div", { style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" } }, /* @__PURE__ */ React2.createElement(
        "span",
        {
          style: chip(`${color}22`, color),
          title: t.status === "fixed" ? "addressed by the agent \u2014 ready for you to check" : t.status === "rejected" ? "you rejected the fix \u2014 re-work expected" : STATUS_LABEL[t.status] ?? t.status
        },
        t.number ? `#${t.number} ` : "",
        STATUS_LABEL[t.status] ?? "open"
      ), unsent && /* @__PURE__ */ React2.createElement("span", { style: chip(`${theme.color.warning}22`, theme.color.warning), title: "Saved in this browser; sends when the API is reachable" }, "Unsent"), (t.pinned === false || !t.target) && /* @__PURE__ */ React2.createElement("span", { style: chip(`${theme.color.secondary}18`, theme.color.secondary), title: "A note on the whole story, not one element" }, "Whole story"), unpinnedIds.has(t.id) && /* @__PURE__ */ React2.createElement("span", { style: chip(`${theme.textMutedColor}22`, theme.textMutedColor), title: "Its element is not in the story right now; the note stays on the story" }, "Unpinned"), t.component?.name && /* @__PURE__ */ React2.createElement("span", { style: chip(`${theme.color.secondary}18`, theme.color.secondary) }, t.component.name), t.transient && /* @__PURE__ */ React2.createElement(
        "span",
        {
          style: chip("#0c4a6e18", "#0369a1"),
          title: "Pinned inside a frozen view \u2014 recall (view) shows the exact state"
        },
        "\u2744"
      ), snapshotIds.has(t.id) && /* @__PURE__ */ React2.createElement(
        "a",
        {
          href: `${API_BASE}/threads/${encodeURIComponent(t.id)}/snapshot?format=html`,
          target: "_blank",
          rel: "noreferrer",
          title: "Plan-b evidence: story DOM captured at pin time (pinned element highlighted) \u2014 opens as a viewable page",
          style: { ...chip("#d9770618", "#b45309"), textDecoration: "none", display: "inline-flex", gap: 3, alignItems: "center", cursor: "pointer" },
          onClick: (e) => e.stopPropagation()
        },
        /* @__PURE__ */ React2.createElement(CameraIcon, { width: 10, height: 10 }),
        " dom"
      ), snapshotIds.has(t.id) && /* @__PURE__ */ React2.createElement(
        "button",
        {
          title: recallPending ? "Recall pending \u2014 the new story is still settling (retries until the view mounts, ~2s worst case)" : "Recall \u2014 re-create the exact view at pin time and show this pin alone (read-only; Esc returns to the live view)",
          disabled: !!recallPending,
          style: { ...chip("#0c4a6e18", "#0369a1"), border: "none", font: "inherit", textDecoration: "none", display: "inline-flex", gap: 3, alignItems: "center", cursor: recallPending ? "default" : "pointer", opacity: recallPending ? 0.55 : 1 },
          onClick: (e) => {
            e.stopPropagation();
            recallThread(t);
          }
        },
        /* @__PURE__ */ React2.createElement(EyeIcon, { width: 10, height: 10 }),
        " view"
      ), !inbox && /* @__PURE__ */ React2.createElement(
        "button",
        {
          title: "Restore view: reopen this story with the note's theme and args",
          style: { ...chip(`${theme.color.secondary}18`, theme.color.secondary), fontFamily: "inherit", cursor: "pointer" },
          onClick: (e) => {
            e.stopPropagation();
            restoreView(t);
          }
        },
        "\u21BA restore view"
      ), /* @__PURE__ */ React2.createElement("span", { style: { flex: 1 } }), /* @__PURE__ */ React2.createElement("span", { style: { fontSize: 10, color: theme.textMutedColor }, title: `pinned ${t.createdAt.slice(0, 10)}` }, sortMode === "recent" ? ago(t.updatedAt ?? t.createdAt) || t.updatedAt?.slice(0, 10) || t.createdAt.slice(0, 10) : t.createdAt.slice(0, 10))),
      sortMode === "recent" && lastActivity(t) && /* @__PURE__ */ React2.createElement("div", { style: { fontSize: 12, marginTop: 3, color: theme.textColor } }, /* @__PURE__ */ React2.createElement("b", null, lastActivity(t).author, ":"), " ", lastActivity(t).body.split("\n")[0].slice(0, 120), /* @__PURE__ */ React2.createElement("span", { style: { fontSize: 10, color: theme.textMutedColor } }, " \xB7 ", ago(lastActivity(t).createdAt) || "")),
      /* @__PURE__ */ React2.createElement("div", { style: { fontSize: 12, marginTop: 3, color: sortMode === "recent" && lastActivity(t) ? theme.textMutedColor : theme.textColor, textDecoration: t.status === "resolved" ? "line-through" : "none" } }, t.comments[0]?.body?.split("\n")[0]?.slice(0, 140) ?? "(no text)"),
      /* @__PURE__ */ React2.createElement(ContextLine, { thread: t, meta: metaInfo, theme }),
      t.component?.source && /* @__PURE__ */ React2.createElement("div", { style: { fontSize: 10.5, color: theme.textMutedColor, fontFamily: theme.fontMonospace, marginTop: 2 } }, t.component.source.file, t.component.source.line ? `:${t.component.source.line}` : ""),
      active ? t.comments.slice(1).map((c) => /* @__PURE__ */ React2.createElement("div", { key: c.id, style: { fontSize: 11.5, marginTop: 3, paddingLeft: 8, borderLeft: `2px solid ${theme.appBorderColor}` } }, /* @__PURE__ */ React2.createElement("b", null, c.author), " ", /* @__PURE__ */ React2.createElement("span", { style: { fontSize: 10, color: theme.textMutedColor } }, ago(c.createdAt)), /* @__PURE__ */ React2.createElement("div", { style: { whiteSpace: "pre-wrap" } }, c.body))) : t.comments.length > 1 && /* @__PURE__ */ React2.createElement("div", { style: { fontSize: 10.5, color: theme.textMutedColor, marginTop: 2 } }, "+", t.comments.length - 1, " replies"),
      /* @__PURE__ */ React2.createElement(ThreadActions, { thread: t, busy, onReply: reply, onSetStatus: setStatus, onDelete: del, active })
    ));
  }), /* @__PURE__ */ React2.createElement(
    "div",
    {
      style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", paddingTop: 8, marginTop: 6, borderTop: `1px solid ${theme.appBorderColor}`, position: "sticky", bottom: 0, background: theme.backgroundBar ?? theme.background }
    },
    /* @__PURE__ */ React2.createElement("span", { style: { fontSize: 10.5, color: theme.textMutedColor, display: "inline-flex", gap: 4, alignItems: "center" } }, /* @__PURE__ */ React2.createElement(CommentIcon, { width: 11, height: 11 }), " agent digest:"),
    /* @__PURE__ */ React2.createElement(MiniButton, { theme, onClick: () => doExport("md", "copy") }, "copy md"),
    /* @__PURE__ */ React2.createElement(MiniButton, { theme, onClick: () => doExport("json", "copy") }, "copy json"),
    /* @__PURE__ */ React2.createElement(MiniButton, { theme, onClick: () => doExport("md", "download") }, "download md"),
    /* @__PURE__ */ React2.createElement(MiniButton, { theme, onClick: () => doExport("json", "download") }, "download json"),
    /* @__PURE__ */ React2.createElement("span", { style: { flex: 1 } }),
    /* @__PURE__ */ React2.createElement("span", { style: { fontSize: 10, color: theme.textMutedColor, fontFamily: theme.fontMonospace } }, `curl ${API_BASE}/export?format=md`)
  ));
}
function ThreadActions(props) {
  const [body, setBody] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  useEffect(() => {
    if (!confirmingDelete) return;
    const reset = window.setTimeout(() => setConfirmingDelete(false), 3e3);
    return () => window.clearTimeout(reset);
  }, [confirmingDelete]);
  const theme = useTheme2();
  if (!props.active) return /* @__PURE__ */ React2.createElement(React2.Fragment, null);
  return /* @__PURE__ */ React2.createElement("div", { style: { display: "flex", gap: 6, marginTop: 6 }, onClick: (e) => e.stopPropagation() }, /* @__PURE__ */ React2.createElement(
    "input",
    {
      style: { flex: 1, padding: "3px 8px", fontSize: 12, borderRadius: 6, border: `1px solid ${theme.appBorderColor}`, background: "transparent", color: theme.textColor },
      placeholder: "reply\u2026",
      value: body,
      maxLength: MAX_BODY_CHARS,
      onChange: (e) => setBody(e.target.value),
      onKeyDown: (e) => {
        if (e.key === "Enter" && body.trim() && body.length <= MAX_BODY_CHARS && !props.busy) {
          void props.onReply(props.thread, body).then((ok) => {
            if (ok) setBody("");
          });
        }
      }
    }
  ), props.thread.status === "open" && /* @__PURE__ */ React2.createElement(
    "button",
    {
      style: { padding: "3px 9px", fontSize: 11, fontWeight: 600, cursor: props.busy ? "default" : "pointer", borderRadius: 6, border: "1px solid #86efac", background: "transparent", color: "#15803d", display: "inline-flex", gap: 4, alignItems: "center" },
      disabled: props.busy,
      onClick: () => props.onSetStatus(props.thread, "resolved"),
      title: "Resolve (reviewer-confirmed)"
    },
    /* @__PURE__ */ React2.createElement(CheckIcon, { width: 11, height: 11 }),
    "resolve"
  ), props.thread.status === "fixed" && /* @__PURE__ */ React2.createElement(React2.Fragment, null, /* @__PURE__ */ React2.createElement(
    "button",
    {
      style: { padding: "3px 9px", fontSize: 11, fontWeight: 600, cursor: props.busy ? "default" : "pointer", borderRadius: 6, border: "1px solid #86efac", background: "transparent", color: "#15803d", display: "inline-flex", gap: 4, alignItems: "center" },
      disabled: props.busy,
      onClick: () => props.onSetStatus(props.thread, "resolved"),
      title: "Confirm the fix \u2014 the agent addressed this, you verified it"
    },
    /* @__PURE__ */ React2.createElement(CheckIcon, { width: 11, height: 11 }),
    "confirm"
  ), /* @__PURE__ */ React2.createElement(
    "button",
    {
      style: { padding: "3px 9px", fontSize: 11, fontWeight: 600, cursor: props.busy ? "default" : "pointer", borderRadius: 6, border: "1px solid #fecaca", background: "transparent", color: "#b91c1c", display: "inline-flex", gap: 4, alignItems: "center" },
      disabled: props.busy,
      onClick: () => props.onSetStatus(props.thread, "rejected"),
      title: "Reject \u2014 the fix is not accepted (reply with why); stays rejected until re-addressed"
    },
    "reject"
  )), props.thread.status === "rejected" && /* @__PURE__ */ React2.createElement(React2.Fragment, null, /* @__PURE__ */ React2.createElement(
    "button",
    {
      style: { padding: "3px 9px", fontSize: 11, fontWeight: 600, cursor: props.busy ? "default" : "pointer", borderRadius: 6, border: "1px solid #86efac", background: "transparent", color: "#15803d", display: "inline-flex", gap: 4, alignItems: "center" },
      disabled: props.busy,
      onClick: () => props.onSetStatus(props.thread, "resolved"),
      title: "Confirm after all \u2014 you re-verified and accept the fix"
    },
    /* @__PURE__ */ React2.createElement(CheckIcon, { width: 11, height: 11 }),
    "confirm"
  ), /* @__PURE__ */ React2.createElement(
    "button",
    {
      style: { padding: "3px 9px", fontSize: 11, fontWeight: 600, cursor: props.busy ? "default" : "pointer", borderRadius: 6, border: "1px solid #fecaca", background: "transparent", color: "#b91c1c", display: "inline-flex", gap: 4, alignItems: "center" },
      disabled: props.busy,
      onClick: () => props.onSetStatus(props.thread, "open"),
      title: "Reopen \u2014 clears the rejection, back to open"
    },
    "reopen"
  )), props.thread.status === "resolved" && /* @__PURE__ */ React2.createElement(
    "button",
    {
      style: { padding: "3px 9px", fontSize: 11, fontWeight: 600, cursor: props.busy ? "default" : "pointer", borderRadius: 6, border: "1px solid #fecaca", background: "transparent", color: "#b91c1c", display: "inline-flex", gap: 4, alignItems: "center" },
      disabled: props.busy,
      onClick: () => props.onSetStatus(props.thread, "open")
    },
    "reopen"
  ), /* @__PURE__ */ React2.createElement("span", { style: { flex: 1 } }), /* @__PURE__ */ React2.createElement(
    "button",
    {
      style: { padding: "3px 9px", fontSize: 10, fontWeight: 600, cursor: props.busy ? "default" : "pointer", borderRadius: 6, border: `1px solid ${confirmingDelete ? "#b91c1c" : theme.appBorderColor}`, background: "transparent", color: confirmingDelete ? "#b91c1c" : theme.textMutedColor, display: "inline-flex", gap: 4, alignItems: "center" },
      disabled: props.busy,
      title: confirmingDelete ? "Click again to DELETE this thread permanently" : "Delete this thread (two-click confirm)",
      onClick: () => {
        if (!confirmingDelete) {
          setConfirmingDelete(true);
          return;
        }
        setConfirmingDelete(false);
        void props.onDelete(props.thread);
      }
    },
    confirmingDelete ? "sure?" : "delete"
  ));
}
function MiniButton(props) {
  return /* @__PURE__ */ React2.createElement(
    "button",
    {
      style: { padding: "2px 8px", fontSize: 10.5, fontWeight: 600, cursor: "pointer", borderRadius: 6, border: `1px solid ${props.theme.appBorderColor}`, background: "transparent", color: props.theme.textColor },
      onClick: props.onClick
    },
    props.children
  );
}
var lastUiState = null;
function useCommunicadoHotkeys() {
  const [ui, setUi] = useState(lastUiState);
  useEffect(() => {
    const ch = addons3.getChannel();
    const onState = (s) => {
      if (s && typeof s === "object") {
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
    hotkeysOn: ui?.hotkeys !== null,
    // null while hotkeys === false (the bridge goes inert)
    frozenViewEnabled: ui?.frozenViewEnabled !== false,
    ui
  };
}
function CommunicadoTool() {
  const theme = useTheme2();
  const { hk, hotkeysOn, frozenViewEnabled, ui } = useCommunicadoHotkeys();
  const storybookApi = useStorybookApi();
  const sbState = useStorybookState();
  const emit = useCallback((command) => {
    addons3.getChannel().emit(UI_COMMAND, { command });
  }, []);
  const hkSpecs = useMemo(
    () => ({
      pin: parseHotkey(hk.pin, DEFAULT_HOTKEYS.pin),
      region: parseHotkey(hk.region, DEFAULT_HOTKEYS.region),
      layer: parseHotkey(hk.layer, DEFAULT_HOTKEYS.layer),
      drawer: parseHotkey(hk.drawer, DEFAULT_HOTKEYS.drawer),
      freeze: parseHotkey(hk.freeze, DEFAULT_HOTKEYS.freeze)
    }),
    [hk]
  );
  useEffect(() => {
    if (!hotkeysOn) return void 0;
    const onKey = (e) => {
      if (!e.isTrusted) return;
      if (isTypingTarget(e.target)) return;
      if (hotkeyMatches(e, hkSpecs.pin)) emit("pin");
      else if (hotkeyMatches(e, hkSpecs.region)) emit("region");
      else if (hotkeyMatches(e, hkSpecs.layer)) emit("layer");
      else if (!e.repeat && hotkeyMatches(e, hkSpecs.drawer)) toggleThreadsPanel2(storybookApi);
      else if (frozenViewEnabled && hotkeyMatches(e, hkSpecs.freeze)) emit("freeze");
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, [hkSpecs, hotkeysOn, frozenViewEnabled, emit, storybookApi]);
  const apiDown = ui?.apiOk === false;
  const armed = (on) => ({
    color: on ? theme.barSelectedColor : theme.barTextColor,
    opacity: on ? 1 : 0.75
  });
  const btn = (label, icon, on, onClick) => /* @__PURE__ */ React2.createElement(
    "button",
    {
      key: label,
      title: apiDown ? "Notes: dev server API down \u2014 run `storybook dev`" : label,
      "aria-label": label,
      disabled: apiDown,
      style: {
        background: "transparent",
        border: "none",
        padding: 4,
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        cursor: apiDown ? "default" : "pointer",
        ...armed(on)
      },
      onClick
    },
    icon
  );
  const open = ui?.open ?? 0;
  const fixed = ui?.fixed ?? 0;
  const rejected = ui?.rejected ?? 0;
  const total = ui?.total ?? 0;
  const layout = sbState.layout;
  const panelShown = sbState.selectedPanel === PANEL_ID && panelShownNow(storybookApi, layout) && sbState.viewMode === "story";
  const kPin = hotkeysOn ? ` (${hotkeyLabel(hk.pin, DEFAULT_HOTKEYS.pin)})` : "";
  const kRegion = hotkeysOn ? ` (${hotkeyLabel(hk.region, DEFAULT_HOTKEYS.region)})` : "";
  const kLayer = hotkeysOn ? ` (${hotkeyLabel(hk.layer, DEFAULT_HOTKEYS.layer)})` : "";
  const kDrawer = hotkeysOn ? ` (${hotkeyLabel(hk.drawer, DEFAULT_HOTKEYS.drawer)})` : "";
  const kFreeze = hotkeysOn ? hotkeyLabel(hk.freeze, DEFAULT_HOTKEYS.freeze) : "";
  return /* @__PURE__ */ React2.createElement("div", { key: "communicado-tool", style: { display: "inline-flex", alignItems: "center", gap: 2 } }, btn(`Pin a comment to an element${kPin}`, /* @__PURE__ */ React2.createElement(PinIcon, { width: 14, height: 14 }), ui?.mode === "pin", () => emit("pin")), btn(`Mark a region${kRegion}`, /* @__PURE__ */ React2.createElement(BoxIcon, { width: 14, height: 14 }), ui?.mode === "region", () => emit("region")), frozenViewEnabled && btn(
    ui?.frozen === true ? "Thaw the frozen view (Esc) \u2014 pin what you see while it lasts" : kFreeze ? `Freeze the current view (${kFreeze} \u2014 best-effort from the toolbar; the hotkey is the reliable path: no mouse movement, so hover-driven UI cannot close)` : "Freeze the current view (best-effort from the toolbar)",
    /* @__PURE__ */ React2.createElement("span", { style: { fontSize: 14, lineHeight: "14px" }, "aria-hidden": true }, "\u2744"),
    ui?.frozen === true,
    () => emit("freeze")
  ), /* @__PURE__ */ React2.createElement(
    "button",
    {
      key: "communicado-story-note",
      title: "Note on story \u2014 a note about the whole story, not one element",
      "aria-label": "Note on story",
      style: { background: "transparent", border: "none", padding: 4, display: "inline-flex", alignItems: "center", cursor: "pointer", ...armed(false) },
      onClick: () => {
        composeRequest.set(composeRequest.get() + 1);
        storybookApi.setSelectedPanel(PANEL_ID);
        storybookApi.togglePanel(true);
      }
    },
    /* @__PURE__ */ React2.createElement(CommentIcon, { width: 14, height: 14 })
  ), /* @__PURE__ */ React2.createElement(
    "button",
    {
      key: "communicado-threads",
      title: apiDown ? "Open the Notes panel (dev server API down \u2014 the panel explains the state)" : `Open the Notes panel${kDrawer} \u2014 the bottom dock; SB docks it left/right too`,
      "aria-label": "Notes panel",
      style: {
        background: "transparent",
        border: "none",
        padding: 4,
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        cursor: "pointer",
        ...armed(panelShown)
      },
      onClick: () => toggleThreadsPanel2(storybookApi)
    },
    /* @__PURE__ */ React2.createElement(CommentsIcon, { width: 14, height: 14 }),
    total > 0 && /* @__PURE__ */ React2.createElement(
      "span",
      {
        title: open > 0 || fixed > 0 || rejected > 0 ? `${open} open \xB7 ${fixed} fixed (awaiting review) \xB7 ${rejected} rejected (re-work) \xB7 ${total} total` : `${total} threads, all resolved`,
        style: {
          // v0.6.3: amber = agent work queued, blue = fixes awaiting the
          // reviewer's verification (0 open + N fixed is NOT "nothing to
          // do"). v0.6.11 (S7-A): red = rejected re-work. Priority keeps
          // the existing open-first semantics (the agent work queue);
          // rejected shows once open+fixed are clear.
          background: open > 0 ? "#d97706" : fixed > 0 ? "#2563eb" : rejected > 0 ? "#dc2626" : "#94a3b8",
          color: "#fff",
          borderRadius: 999,
          minWidth: 16,
          height: 16,
          lineHeight: "16px",
          textAlign: "center",
          fontSize: 10,
          padding: "0 4px",
          fontWeight: 700
        }
      },
      open > 0 ? open : fixed > 0 ? fixed : rejected > 0 ? rejected : total
    )
  ), /* @__PURE__ */ React2.createElement("span", { key: "communicado-sep", style: { width: 1, height: 16, background: theme.appBorderColor, margin: "0 4px" } }), btn(
    ui?.visible === false ? `Show note pins${kLayer}` : `Hide note pins${kLayer}`,
    ui?.visible === false ? /* @__PURE__ */ React2.createElement(EyeCloseIcon, { width: 14, height: 14 }) : /* @__PURE__ */ React2.createElement(EyeIcon, { width: 14, height: 14 }),
    ui?.visible !== false,
    () => emit("layer")
  ));
}
addons3.register(ADDON_ID, (api) => {
  void addons3.ready().then((ch) => {
    ch.on(TOGGLE_THREADS_PANEL, () => toggleThreadsPanel2(api));
  });
  startMonitor();
  installSidebarBadges();
  if (pendingSelect.get()) {
    api.setSelectedPanel(PANEL_ID);
    api.togglePanel(true);
  }
  addons3.add(PANEL_ID, {
    type: types.PANEL,
    title: "Notes",
    match: ({ viewMode }) => viewMode === "story",
    render: ({ active }) => active ? /* @__PURE__ */ React2.createElement(ReviewPanel, null) : null
  });
  addons3.add(TOOL_ID, {
    type: types.TOOL,
    title: "Notes",
    match: ({ viewMode }) => viewMode === "story",
    render: () => /* @__PURE__ */ React2.createElement(CommunicadoTool, null)
  });
});
