import {
  API_BASE,
  CONTEXT_STATE,
  DEFAULT_HOTKEYS,
  FOCUS_THREAD,
  MAX_BODY_CHARS,
  RECALL_THREAD,
  THREADS_CHANGED,
  THREAD_FOCUSED,
  THREAD_RECALLED,
  THREAD_SELECTED,
  TOGGLE_THREADS_PANEL,
  UI_COMMAND,
  UI_STATE,
  applyOutbox,
  compactArgs,
  discard,
  flushOutbox,
  hotkeyLabel,
  hotkeyMatches,
  isNetworkError,
  isTempId,
  isTypingTarget,
  loadOutbox,
  onOutboxChange,
  openCounts,
  parseHotkey,
  queueOp,
  sameCommit,
  saveOutbox,
  tempThreadId
} from "./chunk-VTUDYIE5.mjs";

// src/manager/index.tsx
import React10 from "react";
import { addons as addons7, types } from "storybook/manager-api";

// src/shared/panelToggle.ts
function isPanelShownFromLayout(layout) {
  const pos = layout?.panelPosition ?? "bottom";
  return pos === "right" ? (layout?.rightPanelWidth ?? 0) > 0 : (layout?.bottomPanelHeight ?? 0) > 0;
}
function panelShownNow(api, layout) {
  return api.getIsPanelShown?.() ?? isPanelShownFromLayout(layout);
}
function toggleThreadsPanel(api, panelId) {
  const mine = api.getSelectedPanel?.() === panelId;
  const shown = api.getIsPanelShown?.() ?? false;
  if (mine && shown) {
    api.togglePanel(false);
  } else {
    api.setSelectedPanel(panelId);
    api.togglePanel(true);
  }
}

// src/manager/DocsPopover.tsx
import React6, { useEffect as useEffect4, useLayoutEffect, useRef as useRef2, useState as useState5 } from "react";
import { createPortal } from "react-dom";
import { addons as addons3, useStorybookApi } from "storybook/manager-api";
import { useTheme as useTheme5 } from "storybook/theming";
import { PinIcon } from "@storybook/icons";

// src/shared/restore.ts
var SAFE_STRING = /^[a-zA-Z0-9 _-]*$/;
var SAFE_KEY = /^[a-zA-Z0-9_-]+$/;
function encodeValue(v) {
  if (v === null) return "!null";
  if (v === void 0) return "!undefined";
  if (typeof v === "boolean") return String(v);
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : void 0;
  if (typeof v === "string") return SAFE_STRING.test(v) ? v.replace(/ /g, "+") : void 0;
  return void 0;
}
function encodePairs(rec, skipped, prefix = "") {
  if (!rec) return "";
  const out = [];
  for (const [k, v] of Object.entries(rec)) {
    const enc = SAFE_KEY.test(k) ? encodeValue(v) : void 0;
    if (enc === void 0) skipped?.push(prefix + k);
    else out.push(`${k}:${enc}`);
  }
  return out.join(";");
}
function globalsOf(context) {
  if (!context) return void 0;
  const g = { ...context.globals ?? {} };
  if (context.theme !== void 0) g.theme = context.theme;
  return Object.keys(g).length ? g : void 0;
}
function isDocsId(storyId) {
  return storyId.endsWith("--docs");
}
function restoreSearch(t, opts) {
  const parts = [`path=/${isDocsId(t.storyId) ? "docs" : "story"}/${encodeURIComponent(t.storyId)}`];
  const globals = encodePairs(globalsOf(t.context));
  if (globals) parts.push(`globals=${globals}`);
  const args = encodePairs(t.context?.args);
  if (args) parts.push(`args=${args}`);
  if (opts?.threadId) parts.push(`communicado=${encodeURIComponent(opts.threadId)}`);
  return `?${parts.join("&")}`;
}
function unrestorable(context) {
  const skipped = [];
  encodePairs(globalsOf(context), skipped, "globals.");
  encodePairs(context?.args, skipped, "args.");
  return skipped;
}

// src/manager/format.ts
var STATUS_LABEL = {
  open: "open",
  fixed: "ready to check",
  resolved: "resolved",
  rejected: "rejected"
};
var isOpen = (t) => t.status !== "fixed" && t.status !== "rejected" && t.status !== "resolved";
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
    if (!Number.isFinite(ts) || ts <= bestT) continue;
    bestT = ts;
    best = { author: String(c.author ?? "?"), body: c.body, createdAt: c.createdAt };
  }
  return best;
}
function byStory(threads) {
  return [...threads].sort((a, b) => {
    const sa = a.story?.title ?? a.storyId;
    const sb = b.story?.title ?? b.storyId;
    if (sa !== sb) return sa < sb ? -1 : 1;
    return (a.number ?? 0) - (b.number ?? 0);
  });
}
function byRecent(threads) {
  const key = (t) => String(t.updatedAt ?? t.createdAt ?? "");
  return [...threads].sort((a, b) => key(b).localeCompare(key(a)));
}
var isWholeEntry = (t) => t.pinned === false || !t.target;
function restoreView(t) {
  window.location.assign(`${window.location.pathname}${restoreSearch(t, isTempId(t.id) ? void 0 : { threadId: t.id })}`);
}

// src/manager/Composer.tsx
import React2, { useState } from "react";
import { useTheme } from "storybook/theming";

// src/manager/ui.tsx
import React from "react";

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
    const sent = await flushOutbox((op, message2) => {
      rejectedOps.set([...rejectedOps.get(), `${op.kind} on ${op.threadId}: ${message2}`]);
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

// src/manager/ui.tsx
var ADDON_ID = "communicado";
var PANEL_ID = `${ADDON_ID}/panel`;
var TOOL_ID = `${ADDON_ID}/tool`;
function openNotesPanel(api, threadId) {
  if (threadId) pendingSelect.set(threadId);
  api.setSelectedPanel(PANEL_ID);
  api.togglePanel(true);
}
var chip = (bg, color) => ({
  background: bg,
  color,
  borderRadius: 999,
  padding: "1px 7px",
  fontSize: 10,
  fontWeight: 700,
  whiteSpace: "nowrap",
  border: `1px solid ${color}33`
});
var banner = (color) => ({
  margin: "6px 0",
  padding: "6px 8px",
  fontSize: 11,
  borderRadius: 6,
  background: `${color}22`,
  color,
  whiteSpace: "pre-wrap"
});
var inputStyle = (theme) => ({
  padding: "3px 8px",
  fontSize: 12,
  borderRadius: 6,
  border: `1px solid ${theme.input.border}`,
  background: theme.input.background,
  color: theme.input.color,
  fontFamily: "inherit"
});
var buttonStyle = (theme) => ({
  padding: "3px 9px",
  fontSize: 11,
  fontWeight: 600,
  cursor: "pointer",
  borderRadius: 6,
  border: `1px solid ${theme.appBorderColor}`,
  background: theme.base === "dark" ? "rgba(255,255,255,0.08)" : theme.background.app,
  color: theme.base === "dark" ? theme.color.lightest : theme.color.defaultText,
  whiteSpace: "nowrap",
  display: "inline-flex",
  gap: 4,
  alignItems: "center",
  flexShrink: 0
});
function MiniButton(props) {
  return /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { ...buttonStyle(props.theme), padding: "2px 8px", fontSize: 10.5 },
      onClick: props.onClick
    },
    props.children
  );
}
function Segmented(props) {
  const { theme } = props;
  return /* @__PURE__ */ React.createElement("div", { style: { display: "flex", border: `1px solid ${theme.appBorderColor}`, borderRadius: 7, overflow: "hidden" } }, props.options.map((o) => {
    const on = o.value === props.value;
    return /* @__PURE__ */ React.createElement(
      "button",
      {
        key: o.value,
        "aria-pressed": on,
        title: o.title,
        onClick: () => props.onChange(o.value),
        style: { padding: "3px 10px", fontSize: 11, fontWeight: 700, cursor: "pointer", border: "none", background: on ? theme.color.secondary : "transparent", color: on ? "#fff" : theme.base === "dark" ? theme.color.lightest : theme.color.defaultText, whiteSpace: "nowrap" }
      },
      o.label
    );
  }));
}

// src/manager/Composer.tsx
function Composer(props) {
  const theme = useTheme();
  const [body, setBody] = useState("");
  const [askName] = useState(() => !props.author.trim());
  const author = props.author.trim();
  const canSave = !props.busy && !!body.trim() && !!author;
  const submit = () => {
    if (!canSave) return;
    void props.onSubmit(body, author).then((ok) => {
      if (ok) setBody("");
    });
  };
  return /* @__PURE__ */ React2.createElement("div", { style: { margin: "6px 0", padding: 8, borderRadius: 7, border: `1px solid ${theme.color.secondary}`, display: "flex", flexDirection: "column", gap: 6 } }, /* @__PURE__ */ React2.createElement("div", { style: { fontSize: 11, color: theme.textMutedColor } }, props.heading), askName && /* @__PURE__ */ React2.createElement("input", { style: inputStyle(theme), placeholder: "Your name (asked once, remembered here)", value: props.author, maxLength: 80, onChange: (e) => props.onAuthorChange(e.target.value) }), /* @__PURE__ */ React2.createElement(
    "textarea",
    {
      autoFocus: true,
      rows: 3,
      style: { ...inputStyle(theme), padding: "5px 8px", resize: "vertical" },
      placeholder: `${props.placeholder} (\u2318/Ctrl+Enter to save)`,
      value: body,
      maxLength: MAX_BODY_CHARS,
      onChange: (e) => setBody(e.target.value),
      onKeyDown: (e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
        if (e.key === "Escape") props.onCancel();
      }
    }
  ), /* @__PURE__ */ React2.createElement("div", { style: { display: "flex", gap: 6, justifyContent: "flex-end" } }, /* @__PURE__ */ React2.createElement(MiniButton, { theme, onClick: props.onCancel }, "cancel"), /* @__PURE__ */ React2.createElement(
    "button",
    {
      style: { padding: "2px 8px", fontSize: 10.5, fontWeight: 600, borderRadius: 6, border: `1px solid ${theme.color.secondary}`, background: theme.color.secondary, color: theme.color.lightest, cursor: "pointer", opacity: canSave ? 1 : 0.5 },
      disabled: !canSave,
      title: author ? void 0 : "Enter your name first",
      onClick: submit
    },
    props.busy ? "saving\u2026" : "Comment"
  )));
}

// src/manager/ConnectionBanner.tsx
import React3, { useEffect, useState as useState2 } from "react";
import { useTheme as useTheme2 } from "storybook/theming";
function ConnectionBanner() {
  const theme = useTheme2();
  const conn = useStore(connection);
  const refused = useStore(rejectedOps);
  const [queued, setQueued] = useState2(() => loadOutbox().length);
  useEffect(() => onOutboxChange(() => setQueued(loadOutbox().length)), []);
  return /* @__PURE__ */ React3.createElement(React3.Fragment, null, conn.api === false && /* @__PURE__ */ React3.createElement("div", { role: "alert", style: banner(theme.color.negative) }, /* @__PURE__ */ React3.createElement("b", null, "Offline"), ": the notes API is unreachable. New notes, replies and status changes are kept in this browser as ", /* @__PURE__ */ React3.createElement("b", null, "Unsent"), " and go out in order when it is back.", queued > 0 && ` (${queued} queued)`), conn.api !== false && !conn.channel && /* @__PURE__ */ React3.createElement("div", { role: "status", style: banner(theme.color.warning) }, "Live updates are disconnected (Storybook's server channel dropped); the list refreshes every few seconds. Reload the page to reconnect."), refused.length > 0 && /* @__PURE__ */ React3.createElement("div", { style: banner(theme.color.negative) }, "The server refused ", refused.length, " queued change", refused.length === 1 ? "" : "s", ": ", refused.join("; "), " ", /* @__PURE__ */ React3.createElement(MiniButton, { theme, onClick: () => rejectedOps.set([]) }, "dismiss")));
}

// src/manager/hooks.ts
import { useCallback, useEffect as useEffect2, useMemo, useRef, useState as useState3 } from "react";
import { addons as addons2 } from "storybook/manager-api";

// src/manager/api.ts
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
      body && typeof body === "object" && "error" in body ? String(body.error) : `HTTP ${res.status}${text ? `: ${text.slice(0, 120)}` : ""}`
    );
  }
  return body;
}
var sendJson = (url, method, body) => jfetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
var threadUrl = (id) => `${API_BASE}/threads/${encodeURIComponent(id)}`;
var storyQuery = (storyId) => storyId ? `storyId=${encodeURIComponent(storyId)}` : "";
async function fetchThreads(storyId) {
  const q = storyQuery(storyId);
  const o = await jfetch(`${API_BASE}/threads${q ? `?${q}` : ""}`);
  return { threads: o.threads ?? [], snapshots: new Set(o.snapshots ?? []) };
}
async function fetchExport(format, storyId) {
  const q = [`format=${format}`, format === "md" && "mode=full", storyQuery(storyId)].filter(Boolean).join("&");
  const r = await fetch(`${API_BASE}/export?${q}`, { cache: "no-store" });
  if (!r.ok) throw new Error(`export failed: HTTP ${r.status}`);
  return r.text();
}

// src/manager/hooks.ts
var AUTHOR_KEY = "communicado:author";
var lastUiState = null;
function usePreviewUi() {
  const [ui, setUi] = useState3(lastUiState);
  useEffect2(() => {
    const ch = addons2.getChannel();
    const onState = (s) => {
      if (!s || typeof s !== "object") return;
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
    frozenViewEnabled: ui?.frozenViewEnabled !== false
  };
}
function useAuthor() {
  const read = () => {
    try {
      return localStorage.getItem(AUTHOR_KEY) ?? "";
    } catch {
      return "";
    }
  };
  const [author, setAuthor] = useState3(read);
  useEffect2(() => {
    const onStorage = (e) => {
      if (e.key === AUTHOR_KEY) setAuthor(read());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const save = useCallback((name) => {
    setAuthor(name);
    try {
      localStorage.setItem(AUTHOR_KEY, name);
    } catch {
    }
  }, []);
  return [author, save];
}
var message = (e) => e instanceof Error ? e.message : String(e);
function useThreads(storyId, author) {
  const conn = useStore(connection);
  const version = useStore(dataVersion);
  const [threads, setThreads] = useState3([]);
  const [snapshots, setSnapshots] = useState3(/* @__PURE__ */ new Set());
  const [error, setError] = useState3(null);
  const [notice, setNoticeText] = useState3(null);
  const [busy, setBusy] = useState3(false);
  const [outbox, setOutbox] = useState3(loadOutbox);
  useEffect2(() => onOutboxChange(() => setOutbox(loadOutbox())), []);
  const noticeTimer = useRef(void 0);
  const setNotice = useCallback((text, ms) => {
    setNoticeText(text);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNoticeText(null), ms);
  }, []);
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
  useEffect2(() => {
    if (probed) void refresh();
  }, [refresh, probed, version]);
  useEffect2(() => {
    if (conn.channel || !conn.api) return void 0;
    const timer = window.setInterval(() => {
      void refresh();
      void refreshCounts();
    }, 5e3);
    return () => window.clearInterval(timer);
  }, [conn.channel, conn.api, refresh]);
  useEffect2(() => {
    const ch = addons2.getChannel();
    const onChange = (p) => {
      if (!storyId || !p?.storyId || p.storyId === storyId) void refresh();
    };
    ch.on(THREADS_CHANGED, onChange);
    return () => {
      ch.removeListener(THREADS_CHANGED, onChange);
    };
  }, [storyId, refresh]);
  const view = useMemo(() => applyOutbox(threads, outbox, storyId), [threads, outbox, storyId]);
  const actingAuthor = author.trim() || "reviewer";
  const write = async (send, offline) => {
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
  const create = (n) => {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const input = {
      // client id: a retried POST replays instead of duplicating
      id: `th_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      storyId: n.storyId,
      story: n.story,
      comments: [{ id: `c_${Date.now().toString(36)}`, author: n.author, body: n.body, createdAt: now }],
      pinned: false,
      context: n.context
    };
    return write(
      () => sendJson(`${API_BASE}/threads`, "POST", input),
      () => queueOp({ kind: "create", threadId: tempThreadId(), input })
    );
  };
  const reply = (t, body) => {
    const queue = () => {
      queueOp({ kind: "comment", threadId: t.id, body, author: actingAuthor });
    };
    if (isTempId(t.id)) {
      queue();
      return Promise.resolve(true);
    }
    return write(() => sendJson(`${threadUrl(t.id)}/comments`, "POST", { body, author: actingAuthor }), queue);
  };
  const setStatus = (t, status) => {
    const queue = () => {
      queueOp({ kind: "status", threadId: t.id, status, author: actingAuthor });
    };
    if (isTempId(t.id)) {
      queue();
      return Promise.resolve(true);
    }
    return write(() => sendJson(threadUrl(t.id), "PATCH", { status, statusAuthor: actingAuthor }), queue);
  };
  const remove = async (t) => {
    if (isTempId(t.id)) {
      const q = loadOutbox();
      const op = q.find((o) => o.kind === "create" && o.threadId === t.id);
      if (op) saveOutbox(discard(q, op.id));
      return true;
    }
    const ok = await write(() => jfetch(threadUrl(t.id), { method: "DELETE" }));
    if (ok) setNotice(`note #${t.number} deleted`, 4e3);
    return ok;
  };
  return { view, snapshots, error, setError, notice, setNotice, busy, refresh, create, reply, setStatus, remove };
}

// src/manager/ThreadList.tsx
import React4 from "react";
import { useTheme as useTheme3 } from "storybook/theming";
function ThreadList(props) {
  const theme = useTheme3();
  const { threads } = props;
  if (threads.length === 0) return /* @__PURE__ */ React4.createElement("div", { style: { padding: "12px 4px", fontSize: 12, color: theme.textMutedColor } }, props.empty);
  return /* @__PURE__ */ React4.createElement(React4.Fragment, null, threads.map((t, i) => /* @__PURE__ */ React4.createElement(React4.Fragment, { key: t.id }, props.grouped && (i === 0 || threads[i - 1].storyId !== t.storyId) && /* @__PURE__ */ React4.createElement("div", { style: { marginTop: i === 0 ? 6 : 12, fontSize: 11, fontWeight: 700, color: theme.textMutedColor } }, [t.story.title, t.story.name].filter(Boolean).join(" \u203A ") || t.storyId), props.renderCard(t))));
}

// src/manager/ThreadView.tsx
import React5, { useEffect as useEffect3, useState as useState4 } from "react";
import { useTheme as useTheme4 } from "storybook/theming";
import { CameraIcon, CheckIcon, EyeIcon } from "@storybook/icons";
function statusColor(theme, status) {
  if (status === "fixed") return theme.color.secondary;
  if (status === "rejected") return theme.color.negative;
  if (status === "resolved") return theme.color.positive;
  return theme.color.warning;
}
var STATUS_TITLE = {
  fixed: "addressed by the agent, ready for you to check",
  rejected: "you rejected the fix; re-work expected"
};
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
  const mismatch = c.commit && m?.commit && !sameCommit(c.commit, m.commit) ? { left: c.commit, running: m.commit } : null;
  const lost = unrestorable(c);
  return /* @__PURE__ */ React5.createElement("div", { style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 3, fontSize: 10.5, color: theme.textMutedColor, fontFamily: theme.typography.fonts.mono } }, parts.length > 0 && /* @__PURE__ */ React5.createElement("span", null, parts.join(" \xB7 ")), mismatch && /* @__PURE__ */ React5.createElement(
    "span",
    {
      title: "This note was left on a different commit from the one running now; the code may have changed since.",
      style: { padding: "0 6px", borderRadius: 999, background: `${theme.color.warning}22`, color: theme.color.warningText ?? theme.color.warning, fontWeight: 700, fontFamily: theme.typography.fonts.base }
    },
    "\u26A0 left on ",
    mismatch.left.slice(0, 7),
    ", running ",
    mismatch.running.slice(0, 7)
  ), lost.length > 0 && /* @__PURE__ */ React5.createElement("span", { title: "Restore view cannot put these in the URL (objects, functions, or unsafe text)", style: { fontFamily: theme.typography.fonts.base } }, "not restorable: ", lost.join(", ")));
}
function ThreadCard(props) {
  const { thread: t, active, canvas } = props;
  const theme = useTheme4();
  const color = statusColor(theme, t.status);
  const latest = props.latestFirst && t.comments.length > 1 ? lastActivity(t) : null;
  const stop = (fn) => (e) => {
    e.stopPropagation();
    fn();
  };
  return /* @__PURE__ */ React5.createElement(
    "div",
    {
      style: {
        padding: "6px 6px 6px 8px",
        margin: "5px 0",
        borderRadius: 7,
        border: `1px ${props.unsent ? "dashed" : "solid"} ${active ? theme.color.secondary : theme.appBorderColor}`,
        background: active ? `${theme.color.secondary}11` : "transparent",
        cursor: "pointer",
        opacity: t.status === "resolved" ? 0.75 : 1
      },
      onClick: props.onClick,
      title: props.rowTitle
    },
    /* @__PURE__ */ React5.createElement("div", { style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" } }, /* @__PURE__ */ React5.createElement("span", { style: chip(`${color}22`, color), title: STATUS_TITLE[t.status] ?? STATUS_LABEL[t.status] ?? t.status }, t.number ? `#${t.number} ` : "", STATUS_LABEL[t.status] ?? "open"), props.unsent && /* @__PURE__ */ React5.createElement("span", { style: chip(`${theme.color.warning}22`, theme.color.warning), title: "Saved in this browser; sends when the API is reachable" }, "Unsent"), isWholeEntry(t) && /* @__PURE__ */ React5.createElement("span", { style: chip(`${theme.color.secondary}18`, theme.color.secondary), title: "A note on the whole entry, not one element" }, canvas ? "Whole story" : "Whole page"), canvas?.unpinned && /* @__PURE__ */ React5.createElement("span", { style: chip(`${theme.textMutedColor}22`, theme.textMutedColor), title: "Its element is not in the story right now; the note stays on the story" }, "Unpinned"), t.component?.name && /* @__PURE__ */ React5.createElement("span", { style: chip(`${theme.color.secondary}18`, theme.color.secondary) }, t.component.name), t.transient && /* @__PURE__ */ React5.createElement("span", { style: chip("#0c4a6e18", "#0369a1"), title: "Pinned inside a frozen view; \u201Cview\u201D shows the exact state" }, "\u2744"), canvas?.hasSnapshot && /* @__PURE__ */ React5.createElement(React5.Fragment, null, /* @__PURE__ */ React5.createElement(
      "a",
      {
        href: `${API_BASE}/threads/${encodeURIComponent(t.id)}/snapshot?format=html`,
        target: "_blank",
        rel: "noreferrer",
        title: "The story DOM captured when the note was left, its element highlighted",
        style: { ...chip("#d9770618", "#b45309"), textDecoration: "none", display: "inline-flex", gap: 3, alignItems: "center" },
        onClick: (e) => e.stopPropagation()
      },
      /* @__PURE__ */ React5.createElement(CameraIcon, { width: 10, height: 10 }),
      " dom"
    ), /* @__PURE__ */ React5.createElement(
      "button",
      {
        title: canvas.recallPending ? "The story is still loading" : "Re-create the view the note was left on and show its pin alone (Esc returns)",
        disabled: canvas.recallPending,
        style: { ...chip("#0c4a6e18", "#0369a1"), font: "inherit", display: "inline-flex", gap: 3, alignItems: "center", cursor: canvas.recallPending ? "default" : "pointer", opacity: canvas.recallPending ? 0.55 : 1 },
        onClick: stop(canvas.onRecall)
      },
      /* @__PURE__ */ React5.createElement(EyeIcon, { width: 10, height: 10 }),
      " view"
    )), props.restorable && /* @__PURE__ */ React5.createElement(
      "button",
      {
        title: "Reopen this story with the note's theme and args",
        style: { ...chip(`${theme.color.secondary}18`, theme.color.secondary), fontFamily: "inherit", cursor: "pointer" },
        onClick: stop(() => restoreView(t))
      },
      "\u21BA restore view"
    ), /* @__PURE__ */ React5.createElement("span", { style: { flex: 1 } }), /* @__PURE__ */ React5.createElement("span", { style: { fontSize: 10, color: theme.textMutedColor }, title: `left ${t.createdAt.slice(0, 10)}` }, props.latestFirst ? ago(t.updatedAt ?? t.createdAt) || (t.updatedAt ?? t.createdAt).slice(0, 10) : t.createdAt.slice(0, 10))),
    latest && /* @__PURE__ */ React5.createElement("div", { style: { fontSize: 12, marginTop: 3 } }, /* @__PURE__ */ React5.createElement("b", null, latest.author, ":"), " ", latest.body.split("\n")[0].slice(0, 120), /* @__PURE__ */ React5.createElement("span", { style: { fontSize: 10, color: theme.textMutedColor } }, " \xB7 ", ago(latest.createdAt))),
    /* @__PURE__ */ React5.createElement("div", { style: { fontSize: 12, marginTop: 3, color: latest ? theme.textMutedColor : theme.textColor, textDecoration: t.status === "resolved" ? "line-through" : "none" } }, t.comments[0]?.body?.split("\n")[0]?.slice(0, 140) ?? "(no text)"),
    /* @__PURE__ */ React5.createElement(ContextLine, { thread: t, meta: props.meta, theme }),
    t.component?.source && /* @__PURE__ */ React5.createElement("div", { style: { fontSize: 10.5, color: theme.textMutedColor, fontFamily: theme.typography.fonts.mono, marginTop: 2 } }, t.component.source.file, t.component.source.line ? `:${t.component.source.line}` : ""),
    active ? /* @__PURE__ */ React5.createElement(React5.Fragment, null, t.comments.slice(1).map((c) => /* @__PURE__ */ React5.createElement("div", { key: c.id, style: { fontSize: 11.5, marginTop: 3, paddingLeft: 8, borderLeft: `2px solid ${theme.appBorderColor}` } }, /* @__PURE__ */ React5.createElement("b", null, c.author), " ", /* @__PURE__ */ React5.createElement("span", { style: { fontSize: 10, color: theme.textMutedColor } }, ago(c.createdAt)), /* @__PURE__ */ React5.createElement("div", { style: { whiteSpace: "pre-wrap" } }, c.body))), /* @__PURE__ */ React5.createElement(ThreadActions, { thread: t, actions: props.actions })) : t.comments.length > 1 && /* @__PURE__ */ React5.createElement("div", { style: { fontSize: 10.5, color: theme.textMutedColor, marginTop: 2 } }, "+", t.comments.length - 1, " replies")
  );
}
var STATUS_ACTIONS = {
  open: [{ to: "resolved", label: "resolve", title: "Resolve", positive: true }],
  fixed: [
    { to: "resolved", label: "confirm", title: "Confirm the fix: you checked it", positive: true },
    { to: "rejected", label: "reject", title: "Reject the fix (reply with why); it stays rejected until re-addressed", positive: false }
  ],
  rejected: [
    { to: "resolved", label: "confirm", title: "Accept the fix after all", positive: true },
    { to: "open", label: "reopen", title: "Clear the rejection, back to open", positive: false }
  ],
  resolved: [{ to: "open", label: "reopen", title: "Reopen", positive: false }]
};
function ThreadActions(props) {
  const { thread: t, actions } = props;
  const theme = useTheme4();
  const [body, setBody] = useState4("");
  const [confirmingDelete, setConfirmingDelete] = useState4(false);
  useEffect3(() => {
    if (!confirmingDelete) return void 0;
    const reset = window.setTimeout(() => setConfirmingDelete(false), 3e3);
    return () => window.clearTimeout(reset);
  }, [confirmingDelete]);
  const button = (color, border) => ({
    padding: "3px 9px",
    fontSize: 11,
    fontWeight: 600,
    cursor: actions.busy ? "default" : "pointer",
    borderRadius: 6,
    border: `1px solid ${border}`,
    background: "transparent",
    color,
    display: "inline-flex",
    gap: 4,
    alignItems: "center"
  });
  return /* @__PURE__ */ React5.createElement("div", { style: { display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }, onClick: (e) => e.stopPropagation() }, /* @__PURE__ */ React5.createElement(
    "input",
    {
      style: { flex: 1, minWidth: 120, padding: "3px 8px", fontSize: 12, borderRadius: 6, border: `1px solid ${theme.appBorderColor}`, background: "transparent", color: theme.textColor },
      placeholder: "Reply\u2026",
      "aria-label": "Reply",
      value: body,
      maxLength: MAX_BODY_CHARS,
      onChange: (e) => setBody(e.target.value),
      onKeyDown: (e) => {
        if (e.key !== "Enter" || !body.trim() || actions.busy) return;
        void actions.reply(t, body).then((ok) => ok && setBody(""));
      }
    }
  ), (STATUS_ACTIONS[t.status] ?? STATUS_ACTIONS.open).map((a) => /* @__PURE__ */ React5.createElement(
    "button",
    {
      key: a.to,
      style: a.positive ? button("#15803d", "#86efac") : button("#b91c1c", "#fecaca"),
      disabled: actions.busy,
      title: a.title,
      onClick: () => void actions.setStatus(t, a.to)
    },
    a.positive && /* @__PURE__ */ React5.createElement(CheckIcon, { width: 11, height: 11 }),
    a.label
  )), /* @__PURE__ */ React5.createElement("span", { style: { flex: 1 } }), /* @__PURE__ */ React5.createElement(
    "button",
    {
      style: { ...button(confirmingDelete ? "#b91c1c" : theme.textMutedColor, confirmingDelete ? "#b91c1c" : theme.appBorderColor), fontSize: 10 },
      disabled: actions.busy,
      title: confirmingDelete ? "Click again to delete this note permanently" : "Delete this note (click twice)",
      onClick: () => {
        if (!confirmingDelete) return setConfirmingDelete(true);
        setConfirmingDelete(false);
        void actions.remove(t);
      }
    },
    confirmingDelete ? "sure?" : "delete"
  ));
}

// src/manager/DocsPopover.tsx
var POPOVER_WIDTH = 420;
var docsPopover = createStore({ open: false, composing: false, threadId: null });
var openDocsPopover = (patch) => docsPopover.set({ ...docsPopover.get(), open: true, ...patch });
var close = () => docsPopover.set({ open: false, composing: false, threadId: null });
function DocsPopover(props) {
  const state = useStore(docsPopover);
  const [pos, setPos] = useState5(null);
  const box = useRef2(null);
  useLayoutEffect(() => {
    if (!state.open || !props.anchor.current) return;
    const r = props.anchor.current.getBoundingClientRect();
    setPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - POPOVER_WIDTH - 8)) });
  }, [state.open, props.anchor]);
  useEffect4(() => {
    if (!state.open) return void 0;
    const onDown = (e) => {
      const t = e.target;
      if (!box.current?.contains(t) && !props.anchor.current?.contains(t)) close();
    };
    const onKey = (e) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("blur", close);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", close);
    };
  }, [state.open, props.anchor]);
  if (!state.open || !pos) return null;
  return createPortal(
    /* @__PURE__ */ React6.createElement("div", { ref: box, role: "dialog", "aria-label": "Notes on this page", style: { position: "fixed", top: pos.top, left: pos.left, zIndex: 1e3 } }, /* @__PURE__ */ React6.createElement(DocsNotes, { entryId: props.entryId, state })),
    document.body
  );
}
function DocsNotes(props) {
  const { entryId, state } = props;
  const theme = useTheme5();
  const api = useStorybookApi();
  const { ui } = usePreviewUi();
  const metaInfo = useStore(meta);
  const [author, saveAuthor] = useAuthor();
  const threads = useThreads(entryId, author);
  const list = byRecent(threads.view.threads);
  const [activeId, setActiveId] = useState5(state.threadId);
  useEffect4(() => setActiveId(state.threadId), [state.threadId]);
  const canPin = ui?.storyId === entryId;
  const entry = api.getData(entryId);
  const title = `Notes on ${[entry?.title, entry?.name].filter(Boolean).join(" \u203A ") || "this page"}`;
  return /* @__PURE__ */ React6.createElement(
    "div",
    {
      style: {
        width: POPOVER_WIDTH,
        maxHeight: "70vh",
        overflow: "auto",
        padding: "8px 10px",
        borderRadius: 8,
        border: `1px solid ${theme.appBorderColor}`,
        background: theme.background.content,
        boxShadow: "0 8px 28px rgba(0,0,0,0.18)",
        color: theme.textColor,
        fontFamily: theme.typography.fonts.base,
        fontSize: 13
      }
    },
    /* @__PURE__ */ React6.createElement("div", { style: { display: "flex", flexDirection: "column", gap: 6, paddingBottom: 6, borderBottom: `1px solid ${theme.appBorderColor}` } }, /* @__PURE__ */ React6.createElement("b", { style: { fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, title }, title), /* @__PURE__ */ React6.createElement("div", { style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" } }, canPin && /* @__PURE__ */ React6.createElement(
      "button",
      {
        style: buttonStyle(theme),
        title: "Click an element on the page to leave a note on it",
        onClick: () => {
          const cmd = { command: "pin" };
          addons3.getChannel().emit(UI_COMMAND, cmd);
          close();
        }
      },
      /* @__PURE__ */ React6.createElement(PinIcon, { width: 11, height: 11 }),
      " Pin to element"
    ), /* @__PURE__ */ React6.createElement("button", { style: buttonStyle(theme), onClick: () => openDocsPopover({ composing: !state.composing }), title: "A note on this whole page" }, "+ Note on page"), /* @__PURE__ */ React6.createElement("button", { style: { ...buttonStyle(theme), marginLeft: "auto" }, "aria-label": "Close", title: "Close (Esc)", onClick: close }, "\xD7"))),
    /* @__PURE__ */ React6.createElement(ConnectionBanner, null),
    threads.error && /* @__PURE__ */ React6.createElement("div", { style: banner(theme.color.negative) }, threads.error),
    threads.notice && /* @__PURE__ */ React6.createElement("div", { style: banner(theme.color.positive) }, threads.notice),
    state.composing && /* @__PURE__ */ React6.createElement(
      Composer,
      {
        heading: "Note on this whole page",
        placeholder: "What's wrong with this page?",
        author,
        onAuthorChange: saveAuthor,
        busy: threads.busy,
        onCancel: () => openDocsPopover({ composing: false }),
        onSubmit: async (body, name) => {
          const ok = await threads.create({
            storyId: entryId,
            story: { storyId: entryId, title: entry?.title, name: entry?.name, importPath: entry?.importPath },
            body,
            author: name
          });
          if (ok) openDocsPopover({ composing: false });
          return ok;
        }
      }
    ),
    /* @__PURE__ */ React6.createElement(
      ThreadList,
      {
        threads: list,
        grouped: false,
        empty: "No notes on this page yet. Use Note on page to start one.",
        renderCard: (t) => /* @__PURE__ */ React6.createElement(
          ThreadCard,
          {
            key: t.id,
            thread: t,
            active: t.id === activeId,
            unsent: threads.view.unsent.has(t.id),
            latestFirst: true,
            restorable: false,
            meta: metaInfo,
            actions: threads,
            onClick: () => setActiveId(t.id === activeId ? null : t.id)
          }
        )
      }
    )
  );
}

// src/manager/Panel.tsx
import React7, { useEffect as useEffect5, useMemo as useMemo2, useState as useState6 } from "react";
import { addons as addons4, useStorybookApi as useStorybookApi2, useStorybookState } from "storybook/manager-api";
import { useTheme as useTheme6 } from "storybook/theming";
import { CommentIcon } from "@storybook/icons";
var SORT_KEY = "communicado:sort";
var FILTERS = {
  all: { label: "all", title: "Show everything", test: () => true, empty: "" },
  open: { label: "open", title: "Only open notes (the agent work queue)", test: isOpen, empty: "Nothing open: every note is ready to check, rejected or resolved." },
  active: { label: "active", title: "Everything not resolved", test: (t) => t.status !== "resolved", empty: "Nothing outstanding: every note is resolved." },
  review: { label: "ready to check", title: "Notes the agent marked fixed, waiting for you", test: (t) => t.status === "fixed", empty: "Nothing ready to check." },
  rejected: { label: "rejected", title: "Fixes you rejected, waiting for the agent's re-work", test: (t) => t.status === "rejected", empty: "Nothing rejected." }
};
function emitUntilAck(event, ackEvent, id, onDone) {
  const ch = addons4.getChannel();
  let attempts = 0;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    ch.removeListener(ackEvent, ack);
    onDone();
  };
  const ack = (acked) => {
    if (acked === id) finish();
  };
  ch.on(ackEvent, ack);
  const tick = () => {
    if (done) return;
    if (attempts++ >= 5) return finish();
    ch.emit(event, id);
    window.setTimeout(tick, 400);
  };
  window.setTimeout(tick, 400);
}
var readSort = () => {
  try {
    return localStorage.getItem(SORT_KEY) === "story" ? "story" : "recent";
  } catch {
    return "recent";
  }
};
function NotesPanel() {
  const theme = useTheme6();
  const api = useStorybookApi2();
  const state = useStorybookState();
  const storyId = state.storyId;
  const { ui, hk, hotkeysOn } = usePreviewUi();
  const metaInfo = useStore(meta);
  const pending = useStore(pendingSelect);
  const [author, saveAuthor] = useAuthor();
  const [scope, setScope] = useState6("story");
  const inbox = scope === "all";
  const [filter, setFilter] = useState6("all");
  const [sort, setSortState] = useState6(readSort);
  const setSort = (s) => {
    setSortState(s);
    try {
      localStorage.setItem(SORT_KEY, s);
    } catch {
    }
  };
  const [activeId, setActiveId] = useState6(null);
  const [composing, setComposing] = useState6(false);
  const [recallsPending, setRecallsPending] = useState6(0);
  const threads = useThreads(inbox ? void 0 : storyId, author);
  const all = threads.view.threads;
  const focus = (t) => {
    setActiveId(t.id);
    if (t.storyId === storyId) return addons4.getChannel().emit(FOCUS_THREAD, t.id);
    api.selectStory(t.storyId);
    emitUntilAck(FOCUS_THREAD, THREAD_FOCUSED, t.id, () => {
    });
  };
  const recall = (t) => {
    setActiveId(t.id);
    if (t.storyId === storyId) return addons4.getChannel().emit(RECALL_THREAD, t.id);
    api.selectStory(t.storyId);
    setRecallsPending((n) => n + 1);
    emitUntilAck(RECALL_THREAD, THREAD_RECALLED, t.id, () => setRecallsPending((n) => n - 1));
  };
  const select = (t) => isWholeEntry(t) ? setActiveId(t.id) : focus(t);
  useEffect5(() => {
    if (!pending) return;
    const t = all.find((x) => x.id === pending);
    if (!t) return;
    pendingSelect.set(null);
    setScope("story");
    select(t);
  }, [pending, all]);
  const ordered = useMemo2(() => sort === "recent" && !inbox ? byRecent(all) : byStory(all), [all, sort, inbox]);
  const shown = useMemo2(
    () => ordered.filter(inbox ? (t) => t.status !== "resolved" && t.status !== "rejected" : FILTERS[filter].test),
    [ordered, filter, inbox]
  );
  const unpinnedIds = useMemo2(() => new Set(inbox ? [] : ui?.unanchoredIds ?? []), [inbox, ui]);
  const fixedCount = ordered.filter((t) => t.status === "fixed").length;
  const rejectedCount = ordered.filter((t) => t.status === "rejected").length;
  const summary = all.length ? [
    `${ordered.filter(isOpen).length} open`,
    fixedCount && `${fixedCount} ready to check`,
    rejectedCount && `${rejectedCount} rejected`,
    unpinnedIds.size && `${unpinnedIds.size} unpinned`
  ].filter(Boolean).join(" \xB7 ") + ` / ${all.length} notes` : "no notes";
  const exportTo = (format, sink) => {
    void fetchExport(format, inbox ? void 0 : storyId).then(async (text) => {
      if (sink === "download") return download(text, `communicado-review.${format}`);
      try {
        await navigator.clipboard.writeText(text);
        threads.setNotice(`${format === "md" ? "Markdown digest" : "JSON bundle"} copied to clipboard`, 2500);
      } catch {
        threads.setError("Clipboard blocked; use Download instead");
      }
    }).catch((e) => threads.setError(e instanceof Error ? e.message : String(e)));
  };
  const context = contextFor(storyId);
  const contextText = context ? [context.theme && `theme ${context.theme}`, context.viewport && `${context.viewport.width}\xD7${context.viewport.height}`, compactArgs(context.args)].filter(Boolean).join(" \xB7 ") || "default view" : "context not reported yet";
  const pinKey = hotkeyLabel(hk.pin, DEFAULT_HOTKEYS.pin);
  const regionKey = hotkeyLabel(hk.region, DEFAULT_HOTKEYS.region);
  const empty = all.length ? FILTERS[filter].empty : inbox ? "Inbox empty: no open or ready-to-check notes on any story." : hotkeysOn ? /* @__PURE__ */ React7.createElement(React7.Fragment, null, "No notes on this story. Click ", /* @__PURE__ */ React7.createElement("b", null, "Comment"), " in the toolbar (or press ", /* @__PURE__ */ React7.createElement("b", null, pinKey), ") and click an element, press ", /* @__PURE__ */ React7.createElement("b", null, regionKey), " to mark a region, or use ", /* @__PURE__ */ React7.createElement("b", null, "Note on story"), " above.") : /* @__PURE__ */ React7.createElement(React7.Fragment, null, "No notes on this story. Click ", /* @__PURE__ */ React7.createElement("b", null, "Comment"), " in the toolbar and click an element, or use ", /* @__PURE__ */ React7.createElement("b", null, "Note on story"), " above.");
  return /* @__PURE__ */ React7.createElement("div", { style: { fontFamily: theme.typography.fonts.base, fontSize: 13, padding: "8px 10px", height: "100%", overflow: "auto", color: theme.textColor } }, /* @__PURE__ */ React7.createElement("div", { style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", paddingBottom: 6, borderBottom: `1px solid ${theme.appBorderColor}` } }, /* @__PURE__ */ React7.createElement(
    Segmented,
    {
      theme,
      value: scope,
      onChange: setScope,
      options: [
        { value: "story", label: "This story" },
        { value: "all", label: "Inbox", title: "Open and ready-to-check notes on every story; click one to restore its view" }
      ]
    }
  ), /* @__PURE__ */ React7.createElement(
    "button",
    {
      style: buttonStyle(theme),
      disabled: !storyId,
      onClick: () => {
        setScope("story");
        setComposing((v) => !v);
      },
      title: "A note on the whole story, not one element"
    },
    "+ Note on story"
  ), !inbox && /* @__PURE__ */ React7.createElement(React7.Fragment, null, /* @__PURE__ */ React7.createElement(Segmented, { theme, value: filter, onChange: setFilter, options: Object.keys(FILTERS).map((f) => ({ value: f, label: FILTERS[f].label, title: FILTERS[f].title })) }), /* @__PURE__ */ React7.createElement(
    Segmented,
    {
      theme,
      value: sort,
      onChange: setSort,
      options: [
        { value: "story", label: "by story", title: "Story, then note number: resolving never reorders the list" },
        { value: "recent", label: "latest", title: "Most recently touched first" }
      ]
    }
  )), /* @__PURE__ */ React7.createElement("span", { style: { fontSize: 11, color: theme.textMutedColor } }, summary), /* @__PURE__ */ React7.createElement("span", { style: { flex: 1 } }), /* @__PURE__ */ React7.createElement(
    "input",
    {
      style: { ...inputStyle(theme), fontSize: 11, width: 110 },
      value: author,
      onChange: (e) => saveAuthor(e.target.value),
      placeholder: "your name",
      title: "Your name on notes and replies (remembered in this browser)"
    }
  )), /* @__PURE__ */ React7.createElement(ConnectionBanner, null), threads.error && /* @__PURE__ */ React7.createElement("div", { style: banner(theme.color.negative) }, threads.error), composing && storyId && /* @__PURE__ */ React7.createElement(
    Composer,
    {
      heading: `Note on the whole story \xB7 ${contextText}`,
      placeholder: "What's wrong with this story?",
      author,
      onAuthorChange: saveAuthor,
      busy: threads.busy,
      onCancel: () => setComposing(false),
      onSubmit: async (body, name) => {
        const story = api.getCurrentStoryData();
        const ok = await threads.create({
          storyId,
          story: { storyId, title: story?.title, name: story?.name, importPath: story?.importPath },
          body,
          author: name,
          context
        });
        if (ok) setComposing(false);
        return ok;
      }
    }
  ), threads.notice && /* @__PURE__ */ React7.createElement("div", { style: banner(theme.color.positive) }, threads.notice), /* @__PURE__ */ React7.createElement(
    ThreadList,
    {
      threads: shown,
      grouped: inbox,
      empty,
      renderCard: (t) => /* @__PURE__ */ React7.createElement(
        ThreadCard,
        {
          key: t.id,
          thread: t,
          active: t.id === activeId,
          unsent: threads.view.unsent.has(t.id),
          latestFirst: sort === "recent" && !inbox,
          restorable: !inbox,
          meta: metaInfo,
          actions: threads,
          canvas: { hasSnapshot: threads.snapshots.has(t.id), unpinned: unpinnedIds.has(t.id), recallPending: recallsPending > 0, onRecall: () => recall(t) },
          onClick: () => inbox ? restoreView(t) : select(t),
          rowTitle: inbox ? "Restore this note\u2019s view (story, theme, args)" : void 0
        }
      )
    }
  ), /* @__PURE__ */ React7.createElement("div", { style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", paddingTop: 8, marginTop: 6, borderTop: `1px solid ${theme.appBorderColor}`, position: "sticky", bottom: 0, background: theme.barBg ?? theme.background.app } }, /* @__PURE__ */ React7.createElement("span", { style: { fontSize: 10.5, color: theme.textMutedColor, display: "inline-flex", gap: 4, alignItems: "center" } }, /* @__PURE__ */ React7.createElement(CommentIcon, { width: 11, height: 11 }), " agent digest:"), /* @__PURE__ */ React7.createElement(MiniButton, { theme, onClick: () => exportTo("md", "copy") }, "copy md"), /* @__PURE__ */ React7.createElement(MiniButton, { theme, onClick: () => exportTo("json", "copy") }, "copy json"), /* @__PURE__ */ React7.createElement(MiniButton, { theme, onClick: () => exportTo("md", "download") }, "download md"), /* @__PURE__ */ React7.createElement(MiniButton, { theme, onClick: () => exportTo("json", "download") }, "download json"), /* @__PURE__ */ React7.createElement("span", { style: { flex: 1 } }), /* @__PURE__ */ React7.createElement("span", { style: { fontSize: 10, color: theme.textMutedColor, fontFamily: theme.typography.fonts.mono } }, `curl ${API_BASE}/export?format=md`)));
}
function download(text, filename) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// src/manager/sidebar.tsx
import React8 from "react";
import { addons as addons5 } from "storybook/manager-api";
import { useTheme as useTheme7 } from "storybook/theming";
var WRAPPED = /* @__PURE__ */ Symbol.for("communicado.renderLabel");
function CountBadge({ id }) {
  const n = useStore(counts).get(id) ?? 0;
  const theme = useTheme7();
  if (!n) return null;
  return /* @__PURE__ */ React8.createElement(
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
  const sidebar = addons5.getConfig().sidebar ?? {};
  const inner = sidebar.renderLabel;
  if (inner?.[WRAPPED]) return;
  const renderLabel = (item, api) => {
    const label = inner ? inner(item, api) : void 0;
    if (item.type !== "story" && item.type !== "component") return label;
    return /* @__PURE__ */ React8.createElement("span", { style: { display: "inline-flex", alignItems: "center", minWidth: 0 } }, /* @__PURE__ */ React8.createElement("span", { style: { overflow: "hidden", textOverflow: "ellipsis" } }, label ?? item.name), /* @__PURE__ */ React8.createElement(CountBadge, { id: item.id }));
  };
  renderLabel[WRAPPED] = true;
  addons5.setConfig({ sidebar: { ...sidebar, renderLabel } });
}

// src/manager/Toolbar.tsx
import React9, { useEffect as useEffect6, useMemo as useMemo3, useRef as useRef3 } from "react";
import { addons as addons6, useStorybookApi as useStorybookApi3, useStorybookState as useStorybookState2 } from "storybook/manager-api";
import { useTheme as useTheme8 } from "storybook/theming";
import { BoxIcon, CommentIcon as CommentIcon2, EyeCloseIcon, EyeIcon as EyeIcon2 } from "@storybook/icons";
var emit = (command) => {
  const cmd = { command };
  addons6.getChannel().emit(UI_COMMAND, cmd);
};
function IconButton(props) {
  return /* @__PURE__ */ React9.createElement(
    "button",
    {
      title: props.label,
      "aria-label": props.label,
      disabled: props.disabled,
      onClick: props.onClick,
      style: {
        background: "transparent",
        border: "none",
        padding: 4,
        display: "inline-flex",
        alignItems: "center",
        cursor: props.disabled ? "default" : "pointer",
        color: props.on ? props.theme.barSelectedColor : props.theme.barTextColor,
        opacity: props.on ? 1 : 0.75
      }
    },
    props.children
  );
}
function Toolbar() {
  const theme = useTheme8();
  const api = useStorybookApi3();
  const sb = useStorybookState2();
  const { ui, hk, hotkeysOn, frozenViewEnabled } = usePreviewUi();
  const entryId = sb.storyId;
  const docs = sb.viewMode === "docs";
  const openCount = useStore(counts).get(entryId ?? "") ?? 0;
  const popover = useStore(docsPopover);
  const anchor = useRef3(null);
  const keys = useMemo3(
    () => ({
      pin: parseHotkey(hk.pin, DEFAULT_HOTKEYS.pin),
      region: parseHotkey(hk.region, DEFAULT_HOTKEYS.region),
      layer: parseHotkey(hk.layer, DEFAULT_HOTKEYS.layer),
      drawer: parseHotkey(hk.drawer, DEFAULT_HOTKEYS.drawer),
      freeze: parseHotkey(hk.freeze, DEFAULT_HOTKEYS.freeze)
    }),
    [hk]
  );
  useEffect6(() => {
    if (!hotkeysOn) return void 0;
    const onKey = (e) => {
      if (!e.isTrusted || isTypingTarget(e.target)) return;
      if (hotkeyMatches(e, keys.pin)) emit("pin");
      else if (hotkeyMatches(e, keys.region)) emit("region");
      else if (hotkeyMatches(e, keys.layer)) emit("layer");
      else if (!e.repeat && hotkeyMatches(e, keys.drawer)) docs ? openDocsPopover({}) : toggleThreadsPanel(api, PANEL_ID);
      else if (frozenViewEnabled && hotkeyMatches(e, keys.freeze)) emit("freeze");
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [keys, hotkeysOn, frozenViewEnabled, api, docs]);
  const mode = ui?.mode;
  useEffect6(() => {
    if (!docs && (mode === "pin" || mode === "region")) openNotesPanel(api);
  }, [mode, docs, api]);
  const apiDown = ui?.apiOk === false;
  const key = (spec, fallback) => hotkeysOn ? ` (${hotkeyLabel(spec, fallback)})` : "";
  const panelShown = !docs && sb.selectedPanel === PANEL_ID && panelShownNow(api, sb.layout);
  const picking = mode === "pin";
  const comment = () => {
    if (docs) return popover.open ? docsPopover.set({ ...popover, open: false }) : openDocsPopover({ composing: true, threadId: null });
    emit("pin");
    openNotesPanel(api);
  };
  const showList = () => {
    if (docs) return popover.open ? docsPopover.set({ ...popover, open: false }) : openDocsPopover({ composing: false });
    toggleThreadsPanel(api, PANEL_ID);
  };
  const pill = {
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    height: 28,
    padding: "0 10px",
    borderRadius: 4,
    fontSize: 12,
    fontWeight: 700,
    cursor: "pointer",
    fontFamily: theme.typography.fonts.base
  };
  return /* @__PURE__ */ React9.createElement("div", { ref: anchor, style: { display: "inline-flex", alignItems: "center", gap: 4 } }, /* @__PURE__ */ React9.createElement(
    "button",
    {
      "aria-pressed": picking,
      title: docs ? "Comment on this page" : apiDown ? "Notes API down; new notes are kept in this browser until it is back" : `Comment: click an element to leave a note${key(hk.pin, DEFAULT_HOTKEYS.pin)}`,
      onClick: comment,
      style: {
        ...pill,
        border: `1px solid ${theme.color.secondary}`,
        background: picking ? theme.color.secondary : `${theme.color.secondary}14`,
        color: picking ? theme.color.lightest : theme.color.secondary
      }
    },
    /* @__PURE__ */ React9.createElement(CommentIcon2, { width: 14, height: 14 }),
    "Comment"
  ), /* @__PURE__ */ React9.createElement(
    "button",
    {
      "aria-label": `Notes: ${openCount} open`,
      "aria-expanded": docs ? popover.open : panelShown,
      title: `${openCount} open note${openCount === 1 ? "" : "s"} here; show the list${docs ? "" : key(hk.drawer, DEFAULT_HOTKEYS.drawer)}`,
      onClick: showList,
      style: {
        ...pill,
        padding: "0 8px",
        border: `1px solid ${theme.appBorderColor}`,
        background: (docs ? popover.open : panelShown) ? `${theme.color.secondary}14` : "transparent",
        color: theme.barTextColor
      }
    },
    "Notes",
    /* @__PURE__ */ React9.createElement(
      "span",
      {
        style: {
          minWidth: 16,
          height: 16,
          lineHeight: "16px",
          padding: "0 4px",
          borderRadius: 999,
          fontSize: 10,
          textAlign: "center",
          background: openCount ? theme.color.warning : theme.appBorderColor,
          color: openCount ? theme.color.lightest : theme.barTextColor
        }
      },
      openCount
    )
  ), !docs && /* @__PURE__ */ React9.createElement(React9.Fragment, null, /* @__PURE__ */ React9.createElement(IconButton, { theme, label: `Mark a region${key(hk.region, DEFAULT_HOTKEYS.region)}`, on: mode === "region", disabled: apiDown, onClick: () => emit("region") }, /* @__PURE__ */ React9.createElement(BoxIcon, { width: 14, height: 14 })), frozenViewEnabled && /* @__PURE__ */ React9.createElement(
    IconButton,
    {
      theme,
      label: ui?.frozen ? "Thaw the frozen view (Esc)" : `Freeze the current view to comment on it${key(hk.freeze, DEFAULT_HOTKEYS.freeze)}; the hotkey is more reliable, since moving the mouse can close hover UI`,
      on: ui?.frozen === true,
      disabled: apiDown,
      onClick: () => emit("freeze")
    },
    /* @__PURE__ */ React9.createElement("span", { style: { fontSize: 14, lineHeight: "14px" }, "aria-hidden": true }, "\u2744")
  ), /* @__PURE__ */ React9.createElement(
    IconButton,
    {
      theme,
      label: `${ui?.visible === false ? "Show" : "Hide"} note pins${key(hk.layer, DEFAULT_HOTKEYS.layer)}`,
      on: ui?.visible !== false,
      onClick: () => emit("layer")
    },
    ui?.visible === false ? /* @__PURE__ */ React9.createElement(EyeCloseIcon, { width: 14, height: 14 }) : /* @__PURE__ */ React9.createElement(EyeIcon2, { width: 14, height: 14 })
  )), docs && entryId && /* @__PURE__ */ React9.createElement(DocsPopover, { anchor, entryId }));
}

// src/manager/index.tsx
function PanelTitle(props) {
  const n = useStore(counts).get(props.storyId ?? "") ?? 0;
  return /* @__PURE__ */ React10.createElement(React10.Fragment, null, n ? `Notes (${n})` : "Notes");
}
addons7.register(ADDON_ID, (api) => {
  void addons7.ready().then((ch) => {
    ch.on(TOGGLE_THREADS_PANEL, () => toggleThreadsPanel(api, PANEL_ID));
    ch.on(THREAD_SELECTED, (id) => {
      if (typeof id !== "string") return;
      if (api.getUrlState().viewMode === "docs") openDocsPopover({ threadId: id, composing: false });
      else openNotesPanel(api, id);
    });
  });
  startMonitor();
  installSidebarBadges();
  if (pendingSelect.get()) openNotesPanel(api);
  addons7.add(PANEL_ID, {
    type: types.PANEL,
    title: () => /* @__PURE__ */ React10.createElement(PanelTitle, { storyId: api.getUrlState().storyId }),
    match: ({ viewMode }) => viewMode === "story",
    render: ({ active }) => active ? /* @__PURE__ */ React10.createElement(NotesPanel, null) : null
  });
  addons7.add(TOOL_ID, {
    type: types.TOOL,
    title: "Comment",
    match: ({ viewMode }) => viewMode === "story" || viewMode === "docs",
    render: () => /* @__PURE__ */ React10.createElement(Toolbar, null)
  });
});
