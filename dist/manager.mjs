import {
  API_BASE,
  ATTACHMENT_MIMES,
  AUTHOR_KEY,
  AUTHOR_SET,
  CONTEXT_STATE,
  DEFAULT_HOTKEYS,
  FOCUS_THREAD,
  MAX_ATTACHMENT_BYTES,
  MAX_BODY_CHARS,
  PINS_STATE,
  RECALL_THREAD,
  REQUEST_AUTHOR,
  THEME_STATE,
  THREADS_CHANGED,
  THREAD_FOCUSED,
  THREAD_RECALLED,
  THREAD_SELECTED,
  TOGGLE_THREADS_PANEL,
  UI_COMMAND,
  UI_STATE,
  activeMention,
  apiFetch,
  apiHealthy,
  apiSend,
  applyOutbox,
  authorColor,
  authorInitials,
  compactArgs,
  discard,
  editComment,
  fetchAuthors,
  flushOutbox,
  hotkeyLabel,
  hotkeyMatches,
  insertMention,
  isNetworkError,
  isTempId,
  isTypingTarget,
  knownAuthors,
  loadOutbox,
  markdownToText,
  mentionCandidates,
  mentionsName,
  noteCounts,
  onOutboxChange,
  parseHotkey,
  parseMarkdown,
  parseMentions,
  queueOp,
  registerAuthor,
  rejectThread,
  sameCommit,
  saveOutbox,
  tempThreadId,
  threadPath,
  uploadAttachment
} from "./chunk-FTXDN7XC.mjs";

// src/manager/index.tsx
import React13 from "react";
import { addons as addons8, types } from "storybook/manager-api";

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
import React9, { useEffect as useEffect6, useLayoutEffect, useMemo as useMemo4, useRef as useRef4, useState as useState7 } from "react";
import { createPortal as createPortal3 } from "react-dom";
import { useStorybookApi } from "storybook/manager-api";
import { useTheme as useTheme6 } from "storybook/theming";
import { PinIcon as PinIcon2 } from "@storybook/icons";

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
function countsTitle(c) {
  const parts = [c?.todo && `${c.todo} to do`, c?.check && `${c.check} to check`].filter(Boolean);
  return parts.length ? parts.join(", ") : "nothing waiting";
}
function ago(iso) {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, Math.round((Date.now() - t) / 1e3));
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60) || 1}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  if (s < 30 * 86400) return `${Math.round(s / 86400)}d ago`;
  return new Date(t).toISOString().slice(0, 10);
}
function authorsOf(threads) {
  const seen2 = /* @__PURE__ */ new Set();
  for (const t of threads) for (const c of t.comments) if (c.author) seen2.add(c.author);
  return [...seen2];
}
function matchesSearch(t, query, author) {
  if (author && !t.comments.some((c) => c.author === author)) return false;
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return t.comments.some((c) => c.body.toLowerCase().includes(q) || c.author.toLowerCase().includes(q));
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
var noteLink = (t) => `${window.location.origin}${window.location.pathname}${restoreSearch(t, { threadId: t.id })}`;
var mentions = (t, name) => t.comments.some((c) => mentionsName(c.mentions ?? parseMentions(c.body), name));

// src/manager/Composer.tsx
import React4, { useMemo, useRef as useRef2, useState as useState3 } from "react";
import { useTheme as useTheme2 } from "storybook/theming";

// src/manager/Attachments.tsx
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
var readDataUrl = (file) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result));
  r.onerror = () => reject(r.error ?? new Error("could not read the file"));
  r.readAsDataURL(file);
});
function useAttachmentDraft() {
  const [items, setItems] = useState([]);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState(null);
  const add = (files) => {
    for (const file of files) {
      if (!ATTACHMENT_MIMES.includes(file.type)) {
        setError(`${file.name || "That file"} is not a PNG, JPEG, WebP or GIF image`);
        continue;
      }
      if (file.size > MAX_ATTACHMENT_BYTES) {
        setError(`${file.name || "That image"} is over ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB`);
        continue;
      }
      setError(null);
      setUploading((n) => n + 1);
      void readDataUrl(file).then((dataUrl) => uploadAttachment(file.name || "screenshot.png", dataUrl)).then((info) => setItems((xs) => [...xs, info])).catch((e) => setError(`Upload failed: ${e instanceof Error ? e.message : String(e)}`)).finally(() => setUploading((n) => n - 1));
    }
  };
  return {
    items,
    uploading,
    error,
    add,
    remove: (id) => setItems((xs) => xs.filter((x) => x.id !== id)),
    clear: () => {
      setItems([]);
      setError(null);
    }
  };
}
function imageFiles(data) {
  return data ? [...data.files].filter((f) => f.type.startsWith("image/")) : [];
}
function AttachmentStrip(props) {
  const { theme } = props;
  const [open, setOpen] = useState(null);
  const pending2 = props.pending ?? 0;
  if (!props.items.length && !pending2) return null;
  return /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 8, flexWrap: "wrap", margin: "4px 0" }, onClick: (e) => e.stopPropagation() }, props.items.map((a) => /* @__PURE__ */ React.createElement("span", { key: a.id, style: { position: "relative" } }, /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      title: "Open full size",
      "aria-label": "Open screenshot full size",
      onClick: () => setOpen(a),
      style: { padding: 0, border: `1px solid ${theme.appBorderColor}`, borderRadius: 4, background: "transparent", cursor: "zoom-in", display: "block" }
    },
    /* @__PURE__ */ React.createElement("img", { src: a.url, alt: "", style: { display: "block", width: 72, height: 48, objectFit: "cover", borderRadius: 3 } })
  ), props.onRemove && /* @__PURE__ */ React.createElement(
    "button",
    {
      type: "button",
      "aria-label": "Remove screenshot",
      onClick: () => props.onRemove?.(a.id),
      style: { position: "absolute", top: -6, right: -6, width: 16, height: 16, borderRadius: 8, border: "none", padding: 0, lineHeight: "16px", fontSize: 11, cursor: "pointer", background: theme.color.darkest, color: theme.color.lightest }
    },
    "\xD7"
  ))), Array.from({ length: pending2 }, (_, i) => /* @__PURE__ */ React.createElement(
    "span",
    {
      key: `pending-${i}`,
      role: "status",
      style: { width: 72, height: 48, boxSizing: "border-box", display: "inline-flex", alignItems: "center", justifyContent: "center", border: `1px dashed ${theme.appBorderColor}`, borderRadius: 4, fontSize: 10, color: theme.textMutedColor }
    },
    "Uploading\u2026"
  )), open && /* @__PURE__ */ React.createElement(Lightbox, { item: open, onClose: () => setOpen(null) }));
}
function Lightbox(props) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") props.onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [props.onClose]);
  return createPortal(
    /* @__PURE__ */ React.createElement(
      "div",
      {
        role: "dialog",
        "aria-label": "Screenshot",
        "data-communicado-overlay": "",
        onClick: props.onClose,
        style: { position: "fixed", inset: 0, zIndex: 2e3, background: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "zoom-out" }
      },
      /* @__PURE__ */ React.createElement("img", { src: props.item.url, alt: "Screenshot", style: { maxWidth: "92vw", maxHeight: "92vh", borderRadius: 4, boxShadow: "0 8px 32px rgba(0,0,0,0.5)" } })
    ),
    document.body
  );
}

// src/manager/NameGate.tsx
import React3, { useEffect as useEffect2, useRef, useState as useState2 } from "react";
import { createPortal as createPortal2 } from "react-dom";
import { addons as addons3 } from "storybook/manager-api";
import { useTheme } from "storybook/theming";

// src/manager/state.ts
import { useSyncExternalStore } from "react";
import { addons } from "storybook/manager-api";
import { CHANNEL_CREATED, CHANNEL_WS_DISCONNECT } from "storybook/internal/core-events";

// src/manager/notify.ts
var ENABLED_KEY = "communicado:notify";
var supported = typeof window !== "undefined" && "Notification" in window;
function readEnabled() {
  try {
    return supported && localStorage.getItem(ENABLED_KEY) === "1" && Notification.permission === "granted";
  } catch {
    return false;
  }
}
var notifyEnabled = createStore(readEnabled());
var notifySupported = supported;
async function setNotify(on) {
  const granted = on && supported && (Notification.permission === "granted" || await Notification.requestPermission() === "granted");
  try {
    localStorage.setItem(ENABLED_KEY, granted ? "1" : "0");
  } catch {
  }
  notifyEnabled.set(granted);
  return granted;
}
var seen = null;
function show(t, title, body) {
  const n = new Notification(title, { body: markdownToText(body).slice(0, 180), tag: `communicado-${t.id}` });
  n.onclick = () => {
    window.focus();
    window.location.assign(noteLink(t));
  };
}
function observeThreads(list) {
  const next = new Map(list.map((t) => [t.id, { status: t.status, comments: t.comments.length }]));
  const prev = seen;
  seen = next;
  if (!prev || !notifyEnabled.get()) return;
  const name = authorStore.get();
  for (const t of list) {
    const before = prev.get(t.id);
    const label = `#${t.number} ${[t.story?.title, t.story?.name].filter(Boolean).join(" \u203A ")}`;
    const mention = t.comments.slice(before?.comments ?? 0).find((c) => c.author !== name && mentionsName(c.mentions, name));
    if (mention) {
      show(t, `${mention.author} mentioned you on ${label}`, mention.body);
      continue;
    }
    if (!before) {
      const author = t.comments[0]?.author;
      if (document.hidden && author !== name) show(t, `New note ${label}`, `${author}: ${t.comments[0]?.body ?? ""}`);
      continue;
    }
    const involved = !!name && t.comments.some((c) => c.author === name);
    if (!involved) continue;
    if (before.status !== "fixed" && t.status === "fixed" && t.comments[0]?.author === name) {
      const last = t.comments[t.comments.length - 1];
      show(t, `Ready to check: ${label}`, last ? `${last.author}: ${last.body}` : "");
      continue;
    }
    const fresh = t.comments.slice(before.comments).filter((c) => c.author !== name);
    if (fresh.length) {
      const last = fresh[fresh.length - 1];
      show(t, `Reply on ${label}`, `${last.author}: ${last.body}`);
    }
  }
}

// src/manager/state.ts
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
var people = createStore([]);
var panelRequest = createStore(null);
var pinsMode = createStore("active");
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
async function refreshMeta() {
  try {
    const body = await apiFetch("/meta");
    if (body && typeof body === "object" && "version" in body) meta.set(body);
  } catch {
  }
}
var countSeq = 0;
async function refreshCounts() {
  const seq = ++countSeq;
  try {
    const body = await apiFetch("/threads");
    const list = body && typeof body === "object" && "threads" in body && Array.isArray(body.threads) ? body.threads : [];
    if (seq !== countSeq) return;
    counts.set(noteCounts(applyOutbox(list, loadOutbox()).threads));
    observeThreads(list);
  } catch {
  }
  await refreshPeople();
}
async function refreshPeople() {
  try {
    people.set(await fetchAuthors());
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
  const ok = await apiHealthy();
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
    ch.on(PINS_STATE, (p) => {
      if (p && typeof p === "object" && "mode" in p && (p.mode === "active" || p.mode === "all" || p.mode === "none")) pinsMode.set(p.mode);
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
import React2 from "react";
import { addons as addons2 } from "storybook/manager-api";
var ADDON_ID = "communicado";
var PANEL_ID = `${ADDON_ID}/panel`;
var TOOL_ID = `${ADDON_ID}/tool`;
function openNotesPanel(api, threadId) {
  if (threadId) pendingSelect.set(threadId);
  api.setSelectedPanel(PANEL_ID);
  api.togglePanel(true);
}
function sendUiCommand(cmd) {
  addons2.getChannel().emit(UI_COMMAND, cmd);
}
var fg = (theme) => theme.base === "dark" ? theme.color.lightest : theme.color.defaultText;
var META = 11;
var STATUS_LABEL = {
  open: "Open",
  fixed: "Ready to check",
  resolved: "Resolved",
  rejected: "Rejected"
};
function statusColor(theme, status) {
  if (status === "fixed") return theme.color.secondary;
  if (status === "rejected") return theme.color.negative;
  if (status === "resolved") return theme.color.positive;
  return theme.color.warning;
}
function StatusDot(props) {
  const color = statusColor(props.theme, props.status);
  return /* @__PURE__ */ React2.createElement("span", { title: props.title, style: { display: "inline-flex", alignItems: "center", gap: 4, fontSize: META, color: props.theme.textMutedColor, whiteSpace: "nowrap" } }, /* @__PURE__ */ React2.createElement("span", { "aria-hidden": true, style: { width: 8, height: 8, borderRadius: "50%", background: color, flexShrink: 0 } }), STATUS_LABEL[props.status]);
}
function buttonStyle(theme, variant = "outline", tone = "neutral") {
  const toneColor = tone === "accent" ? theme.color.secondary : tone === "positive" ? theme.color.positive : tone === "negative" ? theme.color.negative : fg(theme);
  const base = {
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    height: 24,
    padding: "0 8px",
    borderRadius: theme.appBorderRadius,
    fontSize: META,
    fontWeight: theme.typography.weight.bold,
    fontFamily: "inherit",
    lineHeight: 1,
    cursor: "pointer",
    whiteSpace: "nowrap",
    flexShrink: 0
  };
  if (variant === "solid") {
    const bg = tone === "neutral" ? theme.color.secondary : toneColor;
    return { ...base, border: `1px solid ${bg}`, background: bg, color: theme.color.lightest };
  }
  if (variant === "ghost") return { ...base, border: "1px solid transparent", background: "transparent", color: tone === "neutral" ? theme.textMutedColor : toneColor };
  return { ...base, border: `1px solid ${theme.appBorderColor}`, background: theme.base === "dark" ? "rgba(255,255,255,0.06)" : theme.background.content, color: toneColor };
}
function Button(props) {
  const { theme, variant, tone, style, disabled, ...rest } = props;
  return /* @__PURE__ */ React2.createElement("button", { type: "button", disabled, ...rest, style: { ...buttonStyle(theme, variant, tone), ...disabled ? { opacity: 0.5, cursor: "default" } : null, ...style } });
}
function Chip(props) {
  const { theme } = props;
  const color = props.tone === "accent" ? theme.color.secondary : props.tone === "warning" ? theme.color.warning : theme.textMutedColor;
  return /* @__PURE__ */ React2.createElement(
    "span",
    {
      title: props.title,
      style: { display: "inline-flex", alignItems: "center", gap: 4, height: 18, padding: "0 6px", borderRadius: 9, fontSize: 10, fontWeight: theme.typography.weight.bold, whiteSpace: "nowrap", color, border: `1px solid ${theme.appBorderColor}` }
    },
    props.children
  );
}
var banner = (color) => ({
  margin: "8px 0",
  padding: "8px",
  fontSize: META,
  borderRadius: 4,
  background: `${color}22`,
  color,
  whiteSpace: "pre-wrap"
});
var inputStyle = (theme) => ({
  height: 24,
  padding: "0 8px",
  fontSize: 12,
  borderRadius: theme.input.borderRadius ?? 4,
  border: `1px solid ${theme.input.border}`,
  background: theme.input.background,
  color: theme.input.color,
  fontFamily: "inherit",
  boxSizing: "border-box",
  // native controls (select, search clear) follow the manager theme
  colorScheme: theme.base === "dark" ? "dark" : "light"
});
function Segmented(props) {
  const { theme } = props;
  return /* @__PURE__ */ React2.createElement("div", { role: "group", "aria-label": props.label, style: { display: "flex", border: `1px solid ${theme.appBorderColor}`, borderRadius: theme.appBorderRadius, overflow: "hidden", flexShrink: 0 } }, props.options.map((o) => {
    const on = o.value === props.value;
    return /* @__PURE__ */ React2.createElement(
      "button",
      {
        key: o.value,
        type: "button",
        "aria-pressed": on,
        title: o.title,
        onClick: () => props.onChange(o.value),
        style: {
          height: 22,
          padding: "0 8px",
          fontSize: META,
          fontWeight: theme.typography.weight.bold,
          fontFamily: "inherit",
          cursor: "pointer",
          border: "none",
          background: on ? `${theme.color.secondary}22` : "transparent",
          color: on ? theme.color.secondary : fg(theme),
          whiteSpace: "nowrap"
        }
      },
      o.label
    );
  }));
}

// src/manager/NameGate.tsx
function readAuthor() {
  try {
    return localStorage.getItem(AUTHOR_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}
var authorStore = createStore(readAuthor());
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === AUTHOR_KEY) authorStore.set(readAuthor());
  });
}
function writeAuthor(name) {
  try {
    localStorage.setItem(AUTHOR_KEY, name);
  } catch {
  }
  authorStore.set(name);
  if (name) void registerAuthor(name).then(refreshPeople, () => {
  });
}
var dialog = createStore(null);
var pending = null;
function ask(initial) {
  pending ??= new Promise((resolve) => {
    dialog.set({
      initial,
      resolve: (name) => {
        dialog.set(null);
        pending = null;
        if (name) writeAuthor(name);
        resolve(name);
      }
    });
  });
  return pending;
}
function requireAuthor() {
  const name = authorStore.get();
  return name ? Promise.resolve(name) : ask("");
}
function withAuthor(action) {
  void requireAuthor().then((name) => {
    if (name) action(name);
  });
}
function changeAuthor() {
  void ask(authorStore.get()).then((name) => {
    if (!name) return;
    const msg = { name };
    addons3.getChannel().emit(AUTHOR_SET, msg);
  });
}
var useAuthorName = () => useStore(authorStore);
function NameDialog() {
  const d = useStore(dialog);
  return d ? createPortal2(/* @__PURE__ */ React3.createElement(NameForm, { key: d.initial, dialog: d }), document.body) : null;
}
function NameForm(props) {
  const theme = useTheme();
  const [name, setName] = useState2(props.dialog.initial);
  const box = useRef(null);
  const input = useRef(null);
  const done = (value) => props.dialog.resolve(value);
  const ok = name.trim().length > 0;
  useEffect2(() => {
    const before = document.activeElement;
    input.current?.focus();
    input.current?.select();
    return () => before?.focus?.();
  }, []);
  const onKeyDown = (e) => {
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      done(null);
    } else if (e.key === "Enter" && ok) {
      e.preventDefault();
      done(name.trim());
    } else if (e.key === "Tab") {
      const items = [...box.current?.querySelectorAll("input, button:not([disabled])") ?? []];
      if (!items.length) return;
      const i = items.indexOf(document.activeElement);
      const next = e.shiftKey ? i <= 0 ? items.length - 1 : i - 1 : (i + 1) % items.length;
      e.preventDefault();
      items[next].focus();
    }
  };
  const dark = theme.base === "dark";
  return /* @__PURE__ */ React3.createElement(
    "div",
    {
      "data-communicado-overlay": "",
      onMouseDown: (e) => {
        if (e.target === e.currentTarget) done(null);
      },
      style: { position: "fixed", inset: 0, zIndex: 1e5, background: dark ? "rgba(0,0,0,0.6)" : "rgba(0,0,0,0.35)", display: "flex", alignItems: "center", justifyContent: "center" }
    },
    /* @__PURE__ */ React3.createElement(
      "div",
      {
        ref: box,
        role: "dialog",
        "aria-modal": "true",
        "aria-labelledby": "communicado-name-title",
        onKeyDown,
        style: {
          width: 360,
          maxWidth: "calc(100vw - 32px)",
          boxSizing: "border-box",
          padding: 24,
          borderRadius: 8,
          border: `1px solid ${theme.appBorderColor}`,
          background: theme.background.content,
          color: theme.color.defaultText,
          boxShadow: dark ? "0 16px 48px rgba(0,0,0,0.6)" : "0 16px 48px rgba(0,0,0,0.2)",
          fontFamily: theme.typography.fonts.base,
          display: "flex",
          flexDirection: "column",
          gap: 16
        }
      },
      /* @__PURE__ */ React3.createElement("div", { style: { display: "flex", flexDirection: "column", gap: 4 } }, /* @__PURE__ */ React3.createElement("h2", { id: "communicado-name-title", style: { margin: 0, fontSize: theme.typography.size.s3, fontWeight: theme.typography.weight.bold, color: theme.textColor } }, "What name should your notes show?"), /* @__PURE__ */ React3.createElement("p", { style: { margin: 0, fontSize: META, color: theme.textMutedColor } }, "Shown on your notes and replies. Remembered in this browser.")),
      /* @__PURE__ */ React3.createElement(
        "input",
        {
          ref: input,
          "aria-label": "Your name",
          placeholder: "e.g. Ana Lima",
          value: name,
          maxLength: 80,
          onChange: (e) => setName(e.target.value),
          style: { ...inputStyle(theme), height: 32, fontSize: 14 }
        }
      ),
      /* @__PURE__ */ React3.createElement("div", { style: { display: "flex", gap: 8, justifyContent: "flex-end" } }, /* @__PURE__ */ React3.createElement(Button, { theme, variant: "ghost", onClick: () => done(null) }, "Cancel"), /* @__PURE__ */ React3.createElement(Button, { theme, variant: "solid", disabled: !ok, onClick: () => done(name.trim()), style: { height: 28, padding: "0 16px" } }, "Continue"))
    )
  );
}

// src/manager/Composer.tsx
function NoteInput(props) {
  const theme = useTheme2();
  const conn = useStore(connection);
  const [body, setBody] = useState3(props.initial ?? "");
  const box = useRef2(null);
  const mention = useMentionAutocomplete(body, box);
  const draft = useAttachmentDraft();
  const picker = useRef2(null);
  const withImages = props.attachments !== false;
  const offlineImages = draft.items.length > 0 && conn.api === false;
  const canSave = !props.busy && !draft.uploading && !!body.trim() && !offlineImages;
  const submit = () => {
    if (!canSave) return;
    void props.onSubmit({ body, attachments: draft.items.map((a) => a.id) }).then((ok) => {
      if (!ok) return;
      setBody("");
      draft.clear();
    });
  };
  return /* @__PURE__ */ React4.createElement(
    "div",
    {
      style: { display: "flex", flexDirection: "column", gap: 8 },
      onClick: (e) => e.stopPropagation(),
      onDragOver: withImages ? (e) => e.preventDefault() : void 0,
      onDrop: withImages ? (e) => {
        const files = imageFiles(e.dataTransfer);
        if (!files.length) return;
        e.preventDefault();
        draft.add(files);
      } : void 0
    },
    props.heading && /* @__PURE__ */ React4.createElement("div", { style: { fontSize: META, color: theme.textMutedColor } }, props.heading),
    /* @__PURE__ */ React4.createElement(
      "textarea",
      {
        autoFocus: props.autoFocus,
        rows: 3,
        "aria-label": props.placeholder,
        style: { ...inputStyle(theme), height: "auto", padding: 8, resize: "vertical", lineHeight: 1.4 },
        placeholder: `${props.placeholder}${withImages ? " Paste or drop a screenshot." : ""}`,
        ref: box,
        value: body,
        maxLength: MAX_BODY_CHARS,
        "aria-autocomplete": "list",
        "aria-expanded": mention.open,
        onChange: (e) => {
          setBody(e.target.value);
          mention.track(e.target);
        },
        onSelect: (e) => mention.track(e.currentTarget),
        onBlur: mention.dismiss,
        onPaste: withImages ? (e) => {
          const files = imageFiles(e.clipboardData);
          if (!files.length) return;
          e.preventDefault();
          draft.add(files);
        } : void 0,
        onKeyDown: (e) => {
          if (mention.onKeyDown(e, setBody)) return;
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
          if (e.key === "Escape") props.onCancel?.();
        }
      }
    ),
    mention.open && /* @__PURE__ */ React4.createElement("div", { role: "listbox", "aria-label": "Mention someone", style: { display: "flex", flexWrap: "wrap", gap: 4, marginTop: -4 } }, mention.candidates.map((name, i) => /* @__PURE__ */ React4.createElement(
      "button",
      {
        key: name,
        type: "button",
        role: "option",
        "aria-selected": i === mention.index,
        onMouseDown: (e) => {
          e.preventDefault();
          mention.pick(name, setBody);
        },
        style: {
          padding: "2px 8px",
          borderRadius: 10,
          border: `1px solid ${theme.color.secondary}`,
          background: i === mention.index ? theme.color.secondary : "transparent",
          color: i === mention.index ? theme.color.lightest : theme.color.secondary,
          font: "inherit",
          fontSize: META,
          fontWeight: theme.typography.weight.bold,
          cursor: "pointer"
        }
      },
      "@",
      name
    ))),
    /* @__PURE__ */ React4.createElement(AttachmentStrip, { items: draft.items, pending: draft.uploading, theme, onRemove: draft.remove }),
    (draft.error || offlineImages) && /* @__PURE__ */ React4.createElement("div", { role: "alert", style: { fontSize: META, color: theme.color.negative } }, offlineImages ? "Screenshots cannot be kept offline. Remove them, or wait until the notes API is back." : draft.error),
    /* @__PURE__ */ React4.createElement("div", { style: { display: "flex", gap: 8, alignItems: "center" } }, withImages && /* @__PURE__ */ React4.createElement(React4.Fragment, null, /* @__PURE__ */ React4.createElement(
      "input",
      {
        ref: picker,
        type: "file",
        accept: "image/png,image/jpeg,image/webp,image/gif",
        multiple: true,
        hidden: true,
        onChange: (e) => {
          draft.add(e.target.files ?? []);
          e.target.value = "";
        }
      }
    ), /* @__PURE__ */ React4.createElement(Button, { theme, variant: "ghost", onClick: () => picker.current?.click(), disabled: conn.api === false, title: conn.api === false ? "Screenshots need the notes API" : "Attach a screenshot" }, draft.uploading ? "Uploading\u2026" : "+ Screenshot")), /* @__PURE__ */ React4.createElement("span", { style: { flex: 1, fontSize: 10, color: theme.textMutedColor } }, "**bold**, *italic*, `code`, lists, @name"), props.onCancel && /* @__PURE__ */ React4.createElement(Button, { theme, variant: "ghost", onClick: props.onCancel }, "Cancel"), /* @__PURE__ */ React4.createElement(Button, { theme, variant: "solid", tone: props.submitTone ?? "accent", disabled: !canSave, title: "\u2318/Ctrl+Enter", onClick: submit }, props.busy ? "Saving\u2026" : props.submitLabel))
  );
}
function Composer(props) {
  const theme = useTheme2();
  return /* @__PURE__ */ React4.createElement("div", { style: { margin: "8px 0", padding: 8, borderRadius: 4, border: `1px solid ${theme.color.secondary}` } }, /* @__PURE__ */ React4.createElement(NoteInput, { ...props, submitLabel: "Comment", autoFocus: true }));
}
function useMentionAutocomplete(body, box) {
  const me = useAuthorName();
  const roster = useStore(people);
  const authors = useMemo(() => knownAuthors(roster, me), [roster, me]);
  const [active, setActive] = useState3(null);
  const [index, setIndex] = useState3(0);
  const candidates = useMemo(() => active ? mentionCandidates(authors, active.query) : [], [active, authors]);
  const open = candidates.length > 0;
  const track = (el) => {
    const next = el.selectionStart === el.selectionEnd ? activeMention(el.value, el.selectionStart) : null;
    if (next?.start !== active?.start || next?.query !== active?.query) setIndex(0);
    setActive(next);
  };
  const pick = (name, setBody) => {
    const el = box.current;
    if (!active || !el) return;
    const next = insertMention(body, el.selectionStart, active, name);
    setBody(next.text);
    setActive(null);
    requestAnimationFrame(() => el.setSelectionRange(next.caret, next.caret));
  };
  const onKeyDown = (e, setBody) => {
    if (!open) return false;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      setIndex((i) => (i + (e.key === "ArrowDown" ? 1 : candidates.length - 1)) % candidates.length);
    } else if (e.key === "Enter" && !e.metaKey && !e.ctrlKey || e.key === "Tab") {
      pick(candidates[index] ?? candidates[0], setBody);
    } else if (e.key === "Escape") {
      setActive(null);
    } else return false;
    e.preventDefault();
    e.stopPropagation();
    return true;
  };
  return { open, candidates, index, track, pick, onKeyDown, dismiss: () => setActive(null) };
}

// src/manager/ConnectionBanner.tsx
import React5, { useEffect as useEffect3, useState as useState4 } from "react";
import { useTheme as useTheme3 } from "storybook/theming";
function ConnectionBanner() {
  const theme = useTheme3();
  const conn = useStore(connection);
  const refused = useStore(rejectedOps);
  const [queued, setQueued] = useState4(() => loadOutbox().length);
  useEffect3(() => onOutboxChange(() => setQueued(loadOutbox().length)), []);
  return /* @__PURE__ */ React5.createElement(React5.Fragment, null, conn.api === false && /* @__PURE__ */ React5.createElement("div", { role: "alert", style: banner(theme.color.negative) }, /* @__PURE__ */ React5.createElement("b", null, "Offline"), ": the notes API is unreachable. New notes, replies and status changes are kept in this browser as ", /* @__PURE__ */ React5.createElement("b", null, "Unsent"), " and go out in order when it is back.", queued > 0 && ` (${queued} queued)`), conn.api !== false && !conn.channel && /* @__PURE__ */ React5.createElement("div", { role: "status", style: banner(theme.color.warning) }, "Live updates are disconnected (Storybook's server channel dropped); the list refreshes every few seconds. Reload the page to reconnect."), refused.length > 0 && /* @__PURE__ */ React5.createElement("div", { style: banner(theme.color.negative) }, "The server refused ", refused.length, " queued change", refused.length === 1 ? "" : "s", ": ", refused.join("; "), " ", /* @__PURE__ */ React5.createElement(Button, { theme, variant: "ghost", onClick: () => rejectedOps.set([]) }, "Dismiss")));
}

// src/manager/hooks.ts
import { useCallback, useEffect as useEffect4, useMemo as useMemo2, useRef as useRef3, useState as useState5 } from "react";
import { addons as addons4 } from "storybook/manager-api";

// src/manager/api.ts
var storyQuery = (storyId) => storyId ? `storyId=${encodeURIComponent(storyId)}` : "";
async function fetchThreads(storyId) {
  const q = storyQuery(storyId);
  const o = await apiFetch(`/threads${q ? `?${q}` : ""}`);
  return { threads: o?.threads ?? [], snapshots: new Set(o?.snapshots ?? []) };
}
async function fetchExport(format, storyId) {
  const q = [`format=${format}`, format === "md" && "mode=full", storyQuery(storyId)].filter(Boolean).join("&");
  const r = await fetch(`${API_BASE}/export?${q}`, { cache: "no-store" });
  if (!r.ok) throw new Error(`export failed: HTTP ${r.status}`);
  return r.text();
}

// src/manager/hooks.ts
var lastUiState = null;
function usePreviewUi() {
  const [ui, setUi] = useState5(lastUiState);
  useEffect4(() => {
    const ch = addons4.getChannel();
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
var message = (e) => e instanceof Error ? e.message : String(e);
function useThreads(storyId) {
  const conn = useStore(connection);
  const version = useStore(dataVersion);
  const [threads, setThreads] = useState5([]);
  const [snapshots, setSnapshots] = useState5(/* @__PURE__ */ new Set());
  const [error, setError] = useState5(null);
  const [notice, setNoticeText] = useState5(null);
  const [busy, setBusy] = useState5(false);
  const [outbox, setOutbox] = useState5(loadOutbox);
  useEffect4(() => onOutboxChange(() => setOutbox(loadOutbox())), []);
  const noticeTimer = useRef3(void 0);
  const setNotice = useCallback((text, ms) => {
    setNoticeText(text);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNoticeText(null), ms);
  }, []);
  const seqRef = useRef3(0);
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
  useEffect4(() => {
    if (probed) void refresh();
  }, [refresh, probed, version]);
  useEffect4(() => {
    if (conn.channel || !conn.api) return void 0;
    const timer = window.setInterval(() => {
      void refresh();
      void refreshCounts();
    }, 5e3);
    return () => window.clearInterval(timer);
  }, [conn.channel, conn.api, refresh]);
  useEffect4(() => {
    const ch = addons4.getChannel();
    const onChange = (p) => {
      if (!storyId || !p?.storyId || p.storyId === storyId) void refresh();
    };
    ch.on(THREADS_CHANGED, onChange);
    return () => {
      ch.removeListener(THREADS_CHANGED, onChange);
    };
  }, [storyId, refresh]);
  const view = useMemo2(() => applyOutbox(threads, outbox, storyId), [threads, outbox, storyId]);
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
  const create = async (n) => {
    const name = await requireAuthor();
    if (!name) return false;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const input = {
      // client id: a retried POST replays instead of duplicating
      id: `th_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      storyId: n.storyId,
      story: n.story,
      comments: [{ id: `c_${Date.now().toString(36)}`, author: name, body: n.body, createdAt: now, attachments: n.attachments?.length ? n.attachments : void 0 }],
      pinned: false,
      context: n.context
    };
    return write(
      () => apiSend("/threads", "POST", input),
      // screenshots are not queued offline; the composer blocks that case
      n.attachments?.length ? void 0 : () => queueOp({ kind: "create", threadId: tempThreadId(), input })
    );
  };
  const reply = async (t, body, attachments = []) => {
    const name = await requireAuthor();
    if (!name) return false;
    const queue = () => {
      queueOp({ kind: "comment", threadId: t.id, body, author: name });
    };
    if (isTempId(t.id) && !attachments.length) {
      queue();
      return true;
    }
    const id = `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    const payload = { id, body, author: name, attachments: attachments.length ? attachments : void 0 };
    return write(() => apiSend(`${threadPath(t.id)}/comments`, "POST", payload), attachments.length ? void 0 : queue);
  };
  const reject = async (t, body, attachments = []) => {
    const name = await requireAuthor();
    if (!name) return false;
    const queue = attachments.length ? void 0 : () => {
      queueOp({ kind: "status", threadId: t.id, status: "rejected", author: name, comment: body });
    };
    if (isTempId(t.id) && queue) {
      queue();
      return true;
    }
    return write(() => rejectThread(t.id, { author: name, body, attachments: attachments.length ? attachments : void 0 }), queue);
  };
  const edit = async (t, commentId, body) => {
    const name = await requireAuthor();
    return !!name && write(() => editComment(t.id, commentId, name, body));
  };
  const setStatus = async (t, status) => {
    const name = await requireAuthor();
    if (!name) return false;
    const queue = () => {
      queueOp({ kind: "status", threadId: t.id, status, author: name });
    };
    if (isTempId(t.id)) {
      queue();
      return true;
    }
    return write(() => apiSend(threadPath(t.id), "PATCH", { status, statusAuthor: name }), queue);
  };
  const remove = async (t) => {
    if (isTempId(t.id)) {
      const q = loadOutbox();
      const op = q.find((o) => o.kind === "create" && o.threadId === t.id);
      if (op) saveOutbox(discard(q, op.id));
      return true;
    }
    const ok = await write(() => apiFetch(threadPath(t.id), { method: "DELETE" }));
    if (ok) setNotice(`note #${t.number} deleted`, 4e3);
    return ok;
  };
  return { view, snapshots, error, setError, notice, setNotice, busy, refresh, create, reply, reject, edit, setStatus, remove };
}

// src/manager/ThreadList.tsx
import React6 from "react";
import { useTheme as useTheme4 } from "storybook/theming";
import { SearchIcon } from "@storybook/icons";
function ThreadList(props) {
  const theme = useTheme4();
  const { threads } = props;
  if (threads.length === 0) return /* @__PURE__ */ React6.createElement("div", { style: { padding: "16px 0", fontSize: 12, color: theme.textMutedColor } }, props.empty);
  return /* @__PURE__ */ React6.createElement(React6.Fragment, null, threads.map((t, i) => /* @__PURE__ */ React6.createElement(React6.Fragment, { key: t.id }, props.grouped && (i === 0 || threads[i - 1].storyId !== t.storyId) && /* @__PURE__ */ React6.createElement("div", { style: { marginTop: i === 0 ? 8 : 16, fontSize: META, fontWeight: 700, color: theme.textMutedColor, textTransform: "uppercase", letterSpacing: "0.04em" } }, [t.story.title, t.story.name].filter(Boolean).join(" \u203A ") || t.storyId), props.renderCard(t))));
}
function SearchBar(props) {
  const { theme, value } = props;
  return /* @__PURE__ */ React6.createElement("div", { style: { display: "flex", gap: 8, alignItems: "center", minWidth: 0, ...props.style } }, /* @__PURE__ */ React6.createElement("label", { style: { position: "relative", flex: 1, minWidth: 120, display: "flex" } }, /* @__PURE__ */ React6.createElement(SearchIcon, { width: 12, height: 12, style: { position: "absolute", left: 8, top: 6, color: theme.textMutedColor, pointerEvents: "none" } }), /* @__PURE__ */ React6.createElement(
    "input",
    {
      type: "search",
      "aria-label": "Search notes",
      placeholder: "Search notes",
      value: value.query,
      onChange: (e) => props.onChange({ ...value, query: e.target.value }),
      style: { ...inputStyle(theme), width: "100%", paddingLeft: 24 }
    }
  )), props.authors.length > 1 && /* @__PURE__ */ React6.createElement("select", { "aria-label": "Filter by author", value: value.author, onChange: (e) => props.onChange({ ...value, author: e.target.value }), style: { ...inputStyle(theme), maxWidth: 140, flexShrink: 0, appearance: "none", WebkitAppearance: "none" } }, /* @__PURE__ */ React6.createElement("option", { value: "" }, "Anyone"), props.authors.map((a) => /* @__PURE__ */ React6.createElement("option", { key: a, value: a }, a))));
}

// src/manager/ThreadView.tsx
import React8, { useEffect as useEffect5, useState as useState6 } from "react";
import { useTheme as useTheme5 } from "storybook/theming";
import { CameraIcon, EyeIcon, LinkIcon, PinIcon, UndoIcon } from "@storybook/icons";

// src/manager/Markdown.tsx
import React7, { useMemo as useMemo3 } from "react";
function Inline(props) {
  const { theme } = props;
  return /* @__PURE__ */ React7.createElement(React7.Fragment, null, props.nodes.map((n, i) => {
    switch (n.type) {
      case "text":
        return /* @__PURE__ */ React7.createElement(React7.Fragment, { key: i }, n.text);
      case "br":
        return /* @__PURE__ */ React7.createElement("br", { key: i });
      case "code":
        return /* @__PURE__ */ React7.createElement("code", { key: i, style: { fontFamily: theme.typography.fonts.mono, fontSize: "0.92em", padding: "0 4px", borderRadius: 3, background: `${theme.textMutedColor}22` } }, n.text);
      case "strong":
        return /* @__PURE__ */ React7.createElement("strong", { key: i }, /* @__PURE__ */ React7.createElement(Inline, { nodes: n.children, theme }));
      case "em":
        return /* @__PURE__ */ React7.createElement("em", { key: i }, /* @__PURE__ */ React7.createElement(Inline, { nodes: n.children, theme }));
      case "mention":
        return /* @__PURE__ */ React7.createElement(Mention, { key: i, name: n.name, theme });
      case "link":
        return /* @__PURE__ */ React7.createElement("a", { key: i, href: n.href, target: "_blank", rel: "noreferrer noopener", onClick: (e) => e.stopPropagation(), style: { color: theme.color.secondary } }, /* @__PURE__ */ React7.createElement(Inline, { nodes: n.children, theme }));
    }
  }));
}
function Mention(props) {
  const { theme } = props;
  const me = mentionsName([props.name], useAuthorName() ?? "");
  return /* @__PURE__ */ React7.createElement(
    "span",
    {
      title: me ? "Mentions you" : void 0,
      style: {
        padding: "0 4px",
        borderRadius: 3,
        fontWeight: theme.typography.weight.bold,
        background: me ? theme.color.secondary : `${theme.color.secondary}22`,
        color: me ? theme.color.lightest : theme.color.secondary
      }
    },
    "@",
    props.name
  );
}
function Markdown(props) {
  const { theme } = props;
  const blocks = useMemo3(() => parseMarkdown(props.text), [props.text]);
  const gap = { margin: "0 0 4px" };
  return /* @__PURE__ */ React7.createElement("div", { style: { overflowWrap: "anywhere", ...props.style } }, blocks.map((b, i) => {
    if (b.type === "paragraph")
      return /* @__PURE__ */ React7.createElement("p", { key: i, style: gap }, /* @__PURE__ */ React7.createElement(Inline, { nodes: b.children, theme }));
    if (b.type === "code")
      return /* @__PURE__ */ React7.createElement("pre", { key: i, style: { ...gap, padding: 8, borderRadius: 4, overflowX: "auto", fontFamily: theme.typography.fonts.mono, fontSize: 11, background: `${theme.textMutedColor}18` } }, b.text);
    const List = b.ordered ? "ol" : "ul";
    return /* @__PURE__ */ React7.createElement(List, { key: i, style: { ...gap, paddingLeft: 20 } }, b.items.map((item, j) => /* @__PURE__ */ React7.createElement("li", { key: j }, /* @__PURE__ */ React7.createElement(Inline, { nodes: item, theme }))));
  }));
}

// src/manager/ThreadView.tsx
var STATUS_TITLE = {
  fixed: "The agent addressed it; ready for you to check",
  rejected: "You rejected the fix; re-work expected"
};
function Avatar(props) {
  const size = props.size ?? 24;
  return /* @__PURE__ */ React8.createElement(
    "span",
    {
      "aria-hidden": true,
      style: {
        width: size,
        height: size,
        borderRadius: "50%",
        flexShrink: 0,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        background: authorColor(props.name),
        color: "#fff",
        fontSize: Math.round(size * 0.42),
        fontWeight: 700
      }
    },
    authorInitials(props.name)
  );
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
  const mismatch = c.commit && m?.commit && !sameCommit(c.commit, m.commit) ? { left: c.commit, running: m.commit } : null;
  const lost = unrestorable(c);
  if (!parts.length && !mismatch && !lost.length) return null;
  return /* @__PURE__ */ React8.createElement("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 10, color: theme.textMutedColor, fontFamily: theme.typography.fonts.mono } }, parts.length > 0 && /* @__PURE__ */ React8.createElement("span", null, parts.join(" \xB7 ")), mismatch && /* @__PURE__ */ React8.createElement("span", { title: "Left on a different commit from the one running now; the code may have changed since.", style: { color: theme.color.warning, fontWeight: 700, fontFamily: theme.typography.fonts.base } }, "\u26A0 left on ", mismatch.left.slice(0, 7), ", running ", mismatch.running.slice(0, 7)), lost.length > 0 && /* @__PURE__ */ React8.createElement("span", { title: "Restore view cannot put these in the URL (objects, functions, or unsafe text)", style: { fontFamily: theme.typography.fonts.base } }, "not restorable: ", lost.join(", ")));
}
function Byline(props) {
  const { comment: c, theme } = props;
  return /* @__PURE__ */ React8.createElement("div", { style: { display: "flex", alignItems: "center", gap: 8, minWidth: 0 } }, /* @__PURE__ */ React8.createElement(Avatar, { name: c.author, size: props.size }), /* @__PURE__ */ React8.createElement("b", { style: { fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, c.author), /* @__PURE__ */ React8.createElement("span", { style: { fontSize: META, color: theme.textMutedColor, whiteSpace: "nowrap" }, title: c.createdAt }, ago(c.createdAt), c.editedAt && /* @__PURE__ */ React8.createElement("span", { title: `edited ${c.editedAt}` }, " \xB7 edited")), props.trailing);
}
function ThreadCard(props) {
  const { thread: t, active, canvas, actions } = props;
  const theme = useTheme5();
  const [hover, setHover] = useState6(false);
  const [copied, setCopied] = useState6(false);
  const first = t.comments[0];
  const replies = t.comments.slice(1);
  const showActions = hover || active;
  const stop = (fn) => (e) => {
    e.stopPropagation();
    fn();
  };
  const copyLink = () => {
    void navigator.clipboard.writeText(noteLink(t)).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      },
      () => actions.setError("Clipboard blocked")
    );
  };
  const whole = isWholeEntry(t);
  return /* @__PURE__ */ React8.createElement(
    "div",
    {
      onMouseEnter: () => setHover(true),
      onMouseLeave: () => setHover(false),
      onFocus: () => setHover(true),
      onBlur: (e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setHover(false);
      },
      style: {
        display: "flex",
        flexDirection: "column",
        gap: 8,
        padding: 8,
        margin: "8px 0",
        borderRadius: 4,
        border: `1px ${props.unsent ? "dashed" : "solid"} ${active ? theme.color.secondary : theme.appBorderColor}`,
        background: active ? `${theme.color.secondary}0d` : theme.background.content,
        opacity: t.status === "resolved" && !active ? 0.7 : 1
      }
    },
    /* @__PURE__ */ React8.createElement(
      "div",
      {
        role: "button",
        tabIndex: 0,
        "aria-expanded": active,
        onClick: props.onClick,
        onKeyDown: (e) => {
          if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            props.onClick();
          }
        },
        title: props.rowTitle,
        style: { display: "flex", flexDirection: "column", gap: 4, cursor: "pointer", outlineOffset: 2 }
      },
      first && /* @__PURE__ */ React8.createElement(
        Byline,
        {
          comment: first,
          theme,
          trailing: /* @__PURE__ */ React8.createElement(React8.Fragment, null, /* @__PURE__ */ React8.createElement("span", { style: { flex: 1 } }), t.number > 0 && /* @__PURE__ */ React8.createElement("span", { style: { fontSize: META, color: theme.textMutedColor } }, "#", t.number), /* @__PURE__ */ React8.createElement(StatusDot, { theme, status: t.status, title: STATUS_TITLE[t.status] }))
        }
      ),
      /* @__PURE__ */ React8.createElement("div", { style: { paddingLeft: 32, display: "flex", flexDirection: "column", gap: 4 } }, /* @__PURE__ */ React8.createElement(
        Markdown,
        {
          text: first?.body ?? "",
          theme,
          style: {
            fontSize: 12,
            lineHeight: 1.45,
            textDecoration: t.status === "resolved" ? "line-through" : void 0,
            ...active ? null : { maxHeight: "4.4em", overflow: "hidden" }
          }
        }
      ), first?.attachments && /* @__PURE__ */ React8.createElement(AttachmentStrip, { items: first.attachments, theme }), /* @__PURE__ */ React8.createElement("div", { style: { display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" } }, props.unsent && /* @__PURE__ */ React8.createElement(Chip, { theme, tone: "warning", title: "Saved in this browser; sends when the API is reachable" }, "Unsent"), whole && /* @__PURE__ */ React8.createElement(Chip, { theme, title: "A note on the whole entry, not one element" }, canvas ? "Whole story" : "Whole page"), canvas?.unpinned && /* @__PURE__ */ React8.createElement(Chip, { theme, tone: "warning", title: "Its element is not in the story right now; the note stays on the story" }, "Unpinned"), t.component?.name && /* @__PURE__ */ React8.createElement(Chip, { theme }, t.component.name), t.transient && /* @__PURE__ */ React8.createElement(Chip, { theme, title: "Left inside a frozen view; View shows the exact state" }, "\u2744 frozen"), !active && replies.length > 0 && /* @__PURE__ */ React8.createElement("span", { style: { fontSize: META, color: theme.textMutedColor } }, replies.length, " ", replies.length === 1 ? "reply" : "replies", " \xB7 last ", ago(replies[replies.length - 1].createdAt))), /* @__PURE__ */ React8.createElement(ContextLine, { thread: t, meta: props.meta, theme }), t.component?.source && /* @__PURE__ */ React8.createElement("div", { style: { fontSize: 10, color: theme.textMutedColor, fontFamily: theme.typography.fonts.mono } }, t.component.source.file, t.component.source.line ? `:${t.component.source.line}` : ""))
    ),
    /* @__PURE__ */ React8.createElement("div", { style: { paddingLeft: 32, display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center", visibility: showActions ? "visible" : "hidden", height: showActions ? void 0 : 0, marginTop: showActions ? 0 : -8 } }, canvas?.hasSnapshot && /* @__PURE__ */ React8.createElement(React8.Fragment, null, /* @__PURE__ */ React8.createElement(
      Button,
      {
        theme,
        variant: "ghost",
        disabled: canvas.recallPending,
        title: canvas.recallPending ? "The story is still loading" : "Re-create the view the note was left on and show its pin alone (Esc returns)",
        onClick: stop(canvas.onRecall)
      },
      /* @__PURE__ */ React8.createElement(EyeIcon, { width: 12, height: 12 }),
      " View"
    ), /* @__PURE__ */ React8.createElement(
      "a",
      {
        href: `${API_BASE}/threads/${encodeURIComponent(t.id)}/snapshot?format=html`,
        target: "_blank",
        rel: "noreferrer",
        title: "The story DOM captured when the note was left, its element highlighted",
        style: { ...ghostLink(theme) },
        onClick: (e) => e.stopPropagation()
      },
      /* @__PURE__ */ React8.createElement(CameraIcon, { width: 12, height: 12 }),
      " DOM"
    )), props.restorable && /* @__PURE__ */ React8.createElement(Button, { theme, variant: "ghost", title: "Reopen this story with the note's theme and args", onClick: stop(() => restoreView(t)) }, /* @__PURE__ */ React8.createElement(UndoIcon, { width: 12, height: 12 }), " Restore view"), props.onRepin && (whole || canvas?.unpinned) && /* @__PURE__ */ React8.createElement(Button, { theme, variant: "ghost", title: "Click an element to attach this note to it (Esc cancels)", onClick: stop(props.onRepin) }, /* @__PURE__ */ React8.createElement(PinIcon, { width: 12, height: 12 }), " ", whole ? "Pin to element" : "Re-attach"), /* @__PURE__ */ React8.createElement(Button, { theme, variant: "ghost", title: "Copy a link that reopens this note", onClick: stop(copyLink) }, /* @__PURE__ */ React8.createElement(LinkIcon, { width: 12, height: 12 }), " ", copied ? "Copied" : "Copy link")),
    active && /* @__PURE__ */ React8.createElement(Conversation, { thread: t, replies, actions, me: props.me, theme })
  );
}
function ghostLink(theme) {
  return { display: "inline-flex", alignItems: "center", gap: 4, height: 24, padding: "0 8px", fontSize: META, fontWeight: 700, color: theme.textMutedColor, textDecoration: "none", borderRadius: 4 };
}
function CommentView(props) {
  const { comment: c, theme, actions } = props;
  const [editing, setEditing] = useState6(false);
  const mine = !!props.me.trim() && props.me.trim() === c.author;
  return /* @__PURE__ */ React8.createElement("div", { style: { display: "flex", flexDirection: "column", gap: 4 } }, /* @__PURE__ */ React8.createElement(
    Byline,
    {
      comment: c,
      theme,
      size: props.size,
      trailing: mine && !editing ? /* @__PURE__ */ React8.createElement(Button, { theme, variant: "ghost", style: { height: 20, padding: "0 4px" }, onClick: () => setEditing(true), "aria-label": "Edit comment" }, "Edit") : null
    }
  ), /* @__PURE__ */ React8.createElement("div", { style: { paddingLeft: (props.size ?? 24) + 8 } }, editing ? /* @__PURE__ */ React8.createElement(
    NoteInput,
    {
      initial: c.body,
      placeholder: "Edit your comment.",
      submitLabel: "Save",
      attachments: false,
      autoFocus: true,
      busy: actions.busy,
      onCancel: () => setEditing(false),
      onSubmit: async ({ body }) => {
        const ok = await actions.edit(props.thread, c.id, body);
        if (ok) setEditing(false);
        return ok;
      }
    }
  ) : /* @__PURE__ */ React8.createElement(React8.Fragment, null, /* @__PURE__ */ React8.createElement(Markdown, { text: c.body, theme, style: { fontSize: 12, lineHeight: 1.45 } }), c.attachments && /* @__PURE__ */ React8.createElement(AttachmentStrip, { items: c.attachments, theme }))));
}
var STATUS_ACTIONS = {
  open: [{ to: "resolved", label: "Resolve", title: "Resolve", tone: "positive" }],
  fixed: [
    { to: "resolved", label: "Confirm fix", title: "You checked the fix", tone: "positive" },
    { to: "rejected", label: "Reject\u2026", title: "Reject the fix; you will be asked why", tone: "negative" }
  ],
  rejected: [
    { to: "resolved", label: "Accept fix", title: "Accept the fix after all", tone: "positive" },
    { to: "open", label: "Reopen", title: "Clear the rejection, back to open", tone: "neutral" }
  ],
  resolved: [{ to: "open", label: "Reopen", title: "Reopen", tone: "neutral" }]
};
function Conversation(props) {
  const { thread: t, actions, theme } = props;
  const [rejecting, setRejecting] = useState6(false);
  const [confirmingDelete, setConfirmingDelete] = useState6(false);
  useEffect5(() => {
    if (!confirmingDelete) return void 0;
    const reset = window.setTimeout(() => setConfirmingDelete(false), 3e3);
    return () => window.clearTimeout(reset);
  }, [confirmingDelete]);
  const first = t.comments[0];
  return /* @__PURE__ */ React8.createElement("div", { style: { display: "flex", flexDirection: "column", gap: 8, paddingLeft: 32 }, onClick: (e) => e.stopPropagation() }, first && props.me.trim() === first.author && /* @__PURE__ */ React8.createElement(OwnFirstEdit, { thread: t, comment: first, actions, me: props.me, theme }), props.replies.map((c) => /* @__PURE__ */ React8.createElement("div", { key: c.id, style: { paddingLeft: 8, borderLeft: `2px solid ${theme.appBorderColor}` } }, /* @__PURE__ */ React8.createElement(CommentView, { thread: t, comment: c, actions, me: props.me, theme, size: 20 }))), /* @__PURE__ */ React8.createElement("div", { style: { display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" } }, STATUS_ACTIONS[t.status].map((a) => /* @__PURE__ */ React8.createElement(
    Button,
    {
      key: a.to,
      theme,
      variant: "outline",
      tone: a.tone,
      disabled: actions.busy,
      title: a.title,
      "aria-pressed": a.to === "rejected" ? rejecting : void 0,
      onClick: () => a.to === "rejected" ? setRejecting((v) => !v) : void actions.setStatus(t, a.to)
    },
    a.label
  )), /* @__PURE__ */ React8.createElement("span", { style: { flex: 1 } }), /* @__PURE__ */ React8.createElement(
    Button,
    {
      theme,
      variant: "ghost",
      tone: confirmingDelete ? "negative" : "neutral",
      disabled: actions.busy,
      title: confirmingDelete ? "Click again to delete this note permanently" : "Delete this note (click twice)",
      onClick: () => {
        if (!confirmingDelete) return setConfirmingDelete(true);
        setConfirmingDelete(false);
        void actions.remove(t);
      }
    },
    confirmingDelete ? "Click again to delete" : "Delete"
  )), rejecting ? /* @__PURE__ */ React8.createElement(
    NoteInput,
    {
      key: "reject",
      placeholder: "Why is the fix not right? The agent sees this reply.",
      submitLabel: "Reject fix",
      submitTone: "negative",
      autoFocus: true,
      busy: actions.busy,
      onCancel: () => setRejecting(false),
      onSubmit: async ({ body, attachments }) => {
        const ok = await actions.reject(t, body, attachments);
        if (ok) setRejecting(false);
        return ok;
      }
    }
  ) : /* @__PURE__ */ React8.createElement(
    NoteInput,
    {
      key: "reply",
      placeholder: "Reply\u2026",
      submitLabel: "Reply",
      busy: actions.busy,
      onSubmit: ({ body, attachments }) => actions.reply(t, body, attachments)
    }
  ));
}
function OwnFirstEdit(props) {
  const [editing, setEditing] = useState6(false);
  if (!editing)
    return /* @__PURE__ */ React8.createElement("div", null, /* @__PURE__ */ React8.createElement(Button, { theme: props.theme, variant: "ghost", style: { height: 20, padding: "0 4px" }, onClick: () => setEditing(true) }, "Edit note"));
  return /* @__PURE__ */ React8.createElement(
    NoteInput,
    {
      initial: props.comment.body,
      placeholder: "Edit your note.",
      submitLabel: "Save",
      attachments: false,
      autoFocus: true,
      busy: props.actions.busy,
      onCancel: () => setEditing(false),
      onSubmit: async ({ body }) => {
        const ok = await props.actions.edit(props.thread, props.comment.id, body);
        if (ok) setEditing(false);
        return ok;
      }
    }
  );
}

// src/manager/DocsPopover.tsx
var POPOVER_WIDTH = 420;
var docsPopover = createStore({ open: false, composing: false, threadId: null });
var openDocsPopover = (patch) => docsPopover.set({ ...docsPopover.get(), open: true, ...patch });
var close = () => docsPopover.set({ open: false, composing: false, threadId: null });
function DocsPopover(props) {
  const state = useStore(docsPopover);
  const [pos, setPos] = useState7(null);
  const box = useRef4(null);
  useLayoutEffect(() => {
    if (!state.open || !props.anchor.current) return;
    const r = props.anchor.current.getBoundingClientRect();
    setPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - POPOVER_WIDTH - 8)) });
  }, [state.open, props.anchor]);
  useEffect6(() => {
    if (!state.open) return void 0;
    const onDown = (e) => {
      const t = e.target;
      if (t instanceof Element && t.closest("[data-communicado-overlay]")) return;
      if (!box.current?.contains(t) && !props.anchor.current?.contains(t)) close();
    };
    const onKey = (e) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    const onBlur = () => {
      setTimeout(() => {
        if (document.activeElement instanceof HTMLIFrameElement) close();
      });
    };
    window.addEventListener("blur", onBlur);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", onBlur);
    };
  }, [state.open, props.anchor]);
  if (!state.open || !pos) return null;
  return createPortal3(
    /* @__PURE__ */ React9.createElement("div", { ref: box, role: "dialog", "aria-label": "Notes on this page", style: { position: "fixed", top: pos.top, left: pos.left, zIndex: 1e3 } }, /* @__PURE__ */ React9.createElement(DocsNotes, { entryId: props.entryId, state })),
    document.body
  );
}
function DocsNotes(props) {
  const { entryId, state } = props;
  const theme = useTheme6();
  const api = useStorybookApi();
  const { ui } = usePreviewUi();
  const metaInfo = useStore(meta);
  const author = useAuthorName();
  const threads = useThreads(entryId);
  const [search, setSearch] = useState7({ query: "", author: "" });
  const all = threads.view.threads;
  const authors = useMemo4(() => authorsOf(all), [all]);
  const list = useMemo4(() => byRecent(all).filter((t) => matchesSearch(t, search.query, search.author)), [all, search]);
  const [activeId, setActiveId] = useState7(state.threadId);
  useEffect6(() => setActiveId(state.threadId), [state.threadId]);
  const canPin = ui?.storyId === entryId;
  const entry = api.getData(entryId);
  const title = `Notes on ${[entry?.title, entry?.name].filter(Boolean).join(" \u203A ") || "this page"}`;
  return /* @__PURE__ */ React9.createElement(
    "div",
    {
      style: {
        width: POPOVER_WIDTH,
        maxHeight: "70vh",
        overflow: "auto",
        boxSizing: "border-box",
        padding: 16,
        borderRadius: 8,
        border: `1px solid ${theme.appBorderColor}`,
        background: theme.background.content,
        boxShadow: theme.base === "dark" ? "0 8px 24px rgba(0,0,0,0.5)" : "0 8px 24px rgba(0,0,0,0.12)",
        color: theme.textColor,
        fontFamily: theme.typography.fonts.base,
        fontSize: 12
      }
    },
    /* @__PURE__ */ React9.createElement("div", { style: { display: "flex", flexDirection: "column", gap: 8, paddingBottom: 8, borderBottom: `1px solid ${theme.appBorderColor}` } }, /* @__PURE__ */ React9.createElement("div", { style: { display: "flex", gap: 8, alignItems: "center" } }, /* @__PURE__ */ React9.createElement("b", { style: { flex: 1, fontSize: theme.typography.size.s2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, title }, title), /* @__PURE__ */ React9.createElement(Button, { theme, variant: "ghost", "aria-label": "Close", title: "Close (Esc)", onClick: close }, "\xD7")), /* @__PURE__ */ React9.createElement("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } }, /* @__PURE__ */ React9.createElement(Button, { theme, variant: "solid", "aria-expanded": state.composing, onClick: () => state.composing ? openDocsPopover({ composing: false }) : withAuthor(() => openDocsPopover({ composing: true })), title: "A note on this whole page" }, "+ Note on page"), canPin && /* @__PURE__ */ React9.createElement(
      Button,
      {
        theme,
        variant: "outline",
        title: "Click an element on the page to leave a note on it",
        onClick: () => withAuthor(() => {
          sendUiCommand({ command: "pin" });
          close();
        })
      },
      /* @__PURE__ */ React9.createElement(PinIcon2, { width: 12, height: 12 }),
      " Pin to element"
    )), all.length > 2 && /* @__PURE__ */ React9.createElement(SearchBar, { theme, value: search, onChange: setSearch, authors })),
    /* @__PURE__ */ React9.createElement(ConnectionBanner, null),
    threads.error && /* @__PURE__ */ React9.createElement("div", { role: "alert", style: banner(theme.color.negative) }, threads.error),
    threads.notice && /* @__PURE__ */ React9.createElement("div", { role: "status", style: banner(theme.color.positive) }, threads.notice),
    state.composing && /* @__PURE__ */ React9.createElement(
      Composer,
      {
        heading: "Note on this whole page",
        placeholder: "What's wrong with this page?",
        busy: threads.busy,
        onCancel: () => openDocsPopover({ composing: false }),
        onSubmit: async ({ body, attachments }) => {
          const ok = await threads.create({
            storyId: entryId,
            story: { storyId: entryId, title: entry?.title, name: entry?.name, importPath: entry?.importPath },
            body,
            attachments
          });
          if (ok) openDocsPopover({ composing: false });
          return ok;
        }
      }
    ),
    /* @__PURE__ */ React9.createElement(
      ThreadList,
      {
        threads: list,
        grouped: false,
        empty: search.query || search.author ? "No notes match the search." : "No notes on this page yet.",
        renderCard: (t) => /* @__PURE__ */ React9.createElement(
          ThreadCard,
          {
            key: t.id,
            thread: t,
            active: t.id === activeId,
            unsent: threads.view.unsent.has(t.id),
            restorable: false,
            meta: metaInfo,
            actions: threads,
            me: author,
            onRepin: canPin ? () => {
              withAuthor(() => {
                sendUiCommand({ command: "repin", threadId: t.id });
                close();
              });
            } : void 0,
            onClick: () => setActiveId(t.id === activeId ? null : t.id)
          }
        )
      }
    )
  );
}

// src/manager/Panel.tsx
import React10, { useEffect as useEffect7, useMemo as useMemo5, useState as useState8 } from "react";
import { addons as addons5, useStorybookApi as useStorybookApi2, useStorybookState } from "storybook/manager-api";
import { useTheme as useTheme7 } from "storybook/theming";
import { BellIcon } from "@storybook/icons";
var SORT_KEY = "communicado:sort";
var FILTERS = {
  active: { label: "Active", title: "Everything not resolved", test: (t) => t.status !== "resolved", empty: "Nothing outstanding: every note is resolved." },
  open: { label: "Open", title: "The agent work queue", test: (t) => t.status === "open", empty: "Nothing open." },
  review: { label: "To check", title: "Fixed by the agent, waiting for you", test: (t) => t.status === "fixed", empty: "Nothing to check." },
  rejected: { label: "Rejected", title: "Waiting for the agent's re-work", test: (t) => t.status === "rejected", empty: "Nothing rejected." },
  all: { label: "All", title: "Every note, resolved included", test: () => true, empty: "" }
};
function emitUntilAck(event, ackEvent, id, onDone) {
  const ch = addons5.getChannel();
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
  tick();
}
var readSort = () => {
  try {
    return localStorage.getItem(SORT_KEY) === "story" ? "story" : "recent";
  } catch {
    return "recent";
  }
};
function NotesPanel() {
  const theme = useTheme7();
  const api = useStorybookApi2();
  const state = useStorybookState();
  const storyId = state.storyId;
  const { ui, hk, hotkeysOn } = usePreviewUi();
  const metaInfo = useStore(meta);
  const pending2 = useStore(pendingSelect);
  const notifying = useStore(notifyEnabled);
  const author = useAuthorName();
  const [scope, setScope] = useState8("story");
  const inbox = scope === "all";
  const [filter, setFilter] = useState8("active");
  const [search, setSearch] = useState8({ query: "", author: "" });
  const [sort, setSortState] = useState8(readSort);
  const setSort = (s) => {
    setSortState(s);
    try {
      localStorage.setItem(SORT_KEY, s);
    } catch {
    }
  };
  const [activeId, setActiveId] = useState8(null);
  const [composing, setComposing] = useState8(false);
  const [recallsPending, setRecallsPending] = useState8(0);
  const [mentionsMe, setMentionsMe] = useState8(false);
  const request = useStore(panelRequest);
  useEffect7(() => {
    if (!request) return;
    panelRequest.set(null);
    setScope(request.inbox ? "all" : "story");
    if (request.compose) setComposing(true);
  }, [request]);
  const threads = useThreads(inbox ? void 0 : storyId);
  const all = threads.view.threads;
  const focus = (t) => {
    setActiveId(t.id);
    if (t.storyId === storyId) return addons5.getChannel().emit(FOCUS_THREAD, t.id);
    api.selectStory(t.storyId);
    emitUntilAck(FOCUS_THREAD, THREAD_FOCUSED, t.id, () => {
    });
  };
  const recall = (t) => {
    setActiveId(t.id);
    if (t.storyId === storyId) return addons5.getChannel().emit(RECALL_THREAD, t.id);
    api.selectStory(t.storyId);
    setRecallsPending((n) => n + 1);
    emitUntilAck(RECALL_THREAD, THREAD_RECALLED, t.id, () => setRecallsPending((n) => n - 1));
  };
  const select = (t) => {
    if (t.id === activeId) return setActiveId(null);
    if (isWholeEntry(t)) setActiveId(t.id);
    else focus(t);
  };
  useEffect7(() => {
    if (!pending2) return;
    const t = all.find((x) => x.id === pending2);
    if (!t) return;
    pendingSelect.set(null);
    setScope("story");
    if (!FILTERS[filter].test(t)) setFilter("all");
    if (isWholeEntry(t)) setActiveId(t.id);
    else focus(t);
  }, [pending2, all]);
  const ordered = useMemo5(() => sort === "recent" && !inbox ? byRecent(all) : byStory(all), [all, sort, inbox]);
  const authors = useMemo5(() => authorsOf(all), [all]);
  const shown = useMemo5(
    () => ordered.filter(
      (t) => (inbox ? t.status !== "resolved" : FILTERS[filter].test(t)) && matchesSearch(t, search.query, search.author) && (!mentionsMe || mentions(t, author))
    ),
    [ordered, filter, inbox, search, mentionsMe, author]
  );
  const unpinnedIds = useMemo5(() => new Set(inbox ? [] : ui?.unanchoredIds ?? []), [inbox, ui]);
  const count = (s) => all.filter((t) => t.status === s).length;
  const summary = all.length ? [`${count("open")} open`, count("fixed") && `${count("fixed")} to check`, count("rejected") && `${count("rejected")} rejected`].filter(Boolean).join(" \xB7 ") : "";
  const exportTo = (format, sink) => {
    void fetchExport(format, inbox ? void 0 : storyId).then(async (text) => {
      if (sink === "download") return download(text, `communicado-review${inbox || !storyId ? "" : `-${storyId}`}.${format}`);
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
  const searching = !!search.query.trim() || !!search.author || mentionsMe;
  const pinKey = hotkeyLabel(hk.pin, DEFAULT_HOTKEYS.pin);
  const empty = searching ? "No notes match the search." : all.length ? FILTERS[filter].empty : inbox ? "Nothing waiting on any story." : /* @__PURE__ */ React10.createElement(React10.Fragment, null, "No notes yet. Click ", /* @__PURE__ */ React10.createElement("b", null, "Comment"), " in the toolbar", hotkeysOn ? /* @__PURE__ */ React10.createElement(React10.Fragment, null, " (or press ", /* @__PURE__ */ React10.createElement("b", null, pinKey), ")") : null, ", then click an element.");
  return /* @__PURE__ */ React10.createElement("div", { style: { fontFamily: theme.typography.fonts.base, fontSize: 12, padding: "8px 16px 0", height: "100%", display: "flex", flexDirection: "column", overflow: "hidden", boxSizing: "border-box", color: theme.textColor } }, /* @__PURE__ */ React10.createElement("div", { style: { flexShrink: 0, display: "flex", flexDirection: "column", gap: 8, paddingBottom: 8, borderBottom: `1px solid ${theme.appBorderColor}` } }, /* @__PURE__ */ React10.createElement("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } }, /* @__PURE__ */ React10.createElement(
    Segmented,
    {
      theme,
      label: "Scope",
      value: scope,
      onChange: setScope,
      options: [
        { value: "story", label: "This story" },
        { value: "all", label: "Inbox", title: "Unresolved notes on every story; click one to restore its view" }
      ]
    }
  ), !inbox && /* @__PURE__ */ React10.createElement(
    Segmented,
    {
      theme,
      label: "Status",
      value: filter,
      onChange: setFilter,
      options: Object.keys(FILTERS).map((f) => ({ value: f, label: FILTERS[f].label, title: FILTERS[f].title }))
    }
  ), !inbox && /* @__PURE__ */ React10.createElement(
    Segmented,
    {
      theme,
      label: "Order",
      value: sort,
      onChange: setSort,
      options: [
        { value: "recent", label: "Latest", title: "Most recently touched first" },
        { value: "story", label: "By number", title: "Note number: resolving never reorders the list" }
      ]
    }
  ), /* @__PURE__ */ React10.createElement("span", { style: { flex: 1 } }), notifySupported && /* @__PURE__ */ React10.createElement(
    Button,
    {
      theme,
      variant: "ghost",
      tone: notifying ? "accent" : "neutral",
      "aria-pressed": notifying,
      title: notifying ? "Desktop notifications on: click to turn off" : "Notify me when my notes are ready to check or get a reply, when someone @mentions you, and of new notes while this tab is hidden",
      onClick: () => void setNotify(!notifying).then((ok) => !ok && !notifying && threads.setError("Notifications are blocked for this site in the browser settings"))
    },
    /* @__PURE__ */ React10.createElement(BellIcon, { width: 12, height: 12 }),
    " ",
    notifying ? "Notifying" : "Notify me"
  ), /* @__PURE__ */ React10.createElement("span", { style: { fontSize: META, color: theme.textMutedColor, whiteSpace: "nowrap" } }, author ? /* @__PURE__ */ React10.createElement(React10.Fragment, null, "Commenting as ", /* @__PURE__ */ React10.createElement("b", { style: { color: theme.textColor } }, author), " \xB7", " ") : null, /* @__PURE__ */ React10.createElement(
    "button",
    {
      type: "button",
      onClick: changeAuthor,
      style: { padding: 0, border: "none", background: "none", font: "inherit", color: theme.color.secondary, cursor: "pointer", textDecoration: "underline" }
    },
    author ? "change" : "Set your name"
  ))), /* @__PURE__ */ React10.createElement("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } }, /* @__PURE__ */ React10.createElement(SearchBar, { theme, value: search, onChange: setSearch, authors, style: { flex: "1 1 260px", maxWidth: 480 } }), /* @__PURE__ */ React10.createElement(
    Button,
    {
      theme,
      variant: "ghost",
      tone: mentionsMe ? "accent" : "neutral",
      "aria-pressed": mentionsMe,
      disabled: !author,
      title: author ? `Only notes that mention @${author}` : "Set your name to find notes that mention you",
      onClick: () => setMentionsMe(!mentionsMe)
    },
    "@ Mentions me"
  ), /* @__PURE__ */ React10.createElement("span", { style: { fontSize: META, color: theme.textMutedColor, whiteSpace: "nowrap" } }, summary), /* @__PURE__ */ React10.createElement("span", { style: { flex: 1 } }), /* @__PURE__ */ React10.createElement(
    Button,
    {
      theme,
      variant: "outline",
      disabled: !storyId,
      "aria-expanded": composing,
      onClick: () => {
        if (composing) return setComposing(false);
        withAuthor(() => {
          setScope("story");
          setComposing(true);
        });
      },
      title: "A note on the whole story, not one element"
    },
    "+ Note on story"
  ))), /* @__PURE__ */ React10.createElement("div", { style: { flex: 1, minHeight: 0, overflowY: "auto" } }, /* @__PURE__ */ React10.createElement(ConnectionBanner, null), threads.error && /* @__PURE__ */ React10.createElement("div", { role: "alert", style: banner(theme.color.negative) }, threads.error), composing && storyId && /* @__PURE__ */ React10.createElement(
    Composer,
    {
      heading: `Note on the whole story \xB7 ${contextText}`,
      placeholder: "What's wrong with this story?",
      busy: threads.busy,
      onCancel: () => setComposing(false),
      onSubmit: async ({ body, attachments }) => {
        const story = api.getCurrentStoryData();
        const ok = await threads.create({
          storyId,
          story: { storyId, title: story?.title, name: story?.name, importPath: story?.importPath },
          body,
          context,
          attachments
        });
        if (ok) setComposing(false);
        return ok;
      }
    }
  ), threads.notice && /* @__PURE__ */ React10.createElement("div", { role: "status", style: banner(theme.color.positive) }, threads.notice), /* @__PURE__ */ React10.createElement(
    ThreadList,
    {
      threads: shown,
      grouped: inbox,
      empty,
      renderCard: (t) => /* @__PURE__ */ React10.createElement(
        ThreadCard,
        {
          key: t.id,
          thread: t,
          active: t.id === activeId,
          unsent: threads.view.unsent.has(t.id),
          restorable: !inbox,
          meta: metaInfo,
          actions: threads,
          me: author,
          canvas: { hasSnapshot: threads.snapshots.has(t.id), unpinned: unpinnedIds.has(t.id), recallPending: recallsPending > 0, onRecall: () => recall(t) },
          onRepin: inbox || t.storyId !== storyId ? void 0 : () => withAuthor(() => sendUiCommand({ command: "repin", threadId: t.id })),
          onClick: () => inbox ? restoreView(t) : select(t),
          rowTitle: inbox ? "Restore this note\u2019s view (story, theme, args)" : void 0
        }
      )
    }
  )), /* @__PURE__ */ React10.createElement("div", { style: { flexShrink: 0, display: "flex", gap: 4, alignItems: "center", flexWrap: "wrap", padding: "4px 0", borderTop: `1px solid ${theme.appBorderColor}`, minWidth: 0 } }, /* @__PURE__ */ React10.createElement("span", { style: { fontSize: META, color: theme.textMutedColor, marginRight: 4 } }, "Agent digest"), /* @__PURE__ */ React10.createElement(Button, { theme, variant: "ghost", onClick: () => exportTo("md", "copy") }, "Copy Markdown"), /* @__PURE__ */ React10.createElement(Button, { theme, variant: "ghost", onClick: () => exportTo("json", "copy") }, "Copy JSON"), /* @__PURE__ */ React10.createElement(Button, { theme, variant: "ghost", onClick: () => exportTo("md", "download") }, "Download .md"), /* @__PURE__ */ React10.createElement(Button, { theme, variant: "ghost", onClick: () => exportTo("json", "download") }, "Download .json"), /* @__PURE__ */ React10.createElement("code", { style: { flex: "1 1 0", minWidth: 0, textAlign: "right", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 10, color: theme.textMutedColor, fontFamily: theme.typography.fonts.mono } }, `curl ${API_BASE}/export?format=md`)));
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
import React11 from "react";
import { addons as addons6 } from "storybook/manager-api";
import { useTheme as useTheme8 } from "storybook/theming";
var WRAPPED = /* @__PURE__ */ Symbol.for("communicado.renderLabel");
function CountBadge({ id }) {
  const c = useStore(counts).get(id);
  const theme = useTheme8();
  if (!c) return null;
  return /* @__PURE__ */ React11.createElement(
    "span",
    {
      title: countsTitle(c),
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
        background: c.todo ? theme.color.warning : theme.color.secondary,
        color: theme.color.lightest,
        flexShrink: 0
      }
    },
    [c.todo || "", c.check ? `${c.check}\u2713` : ""].filter(Boolean).join(" \xB7 ")
  );
}
function installSidebarBadges() {
  const sidebar = addons6.getConfig().sidebar ?? {};
  const inner = sidebar.renderLabel;
  if (inner?.[WRAPPED]) return;
  const renderLabel = (item, api) => {
    const label = inner ? inner(item, api) : void 0;
    if (item.type !== "story" && item.type !== "component") return label;
    return /* @__PURE__ */ React11.createElement("span", { style: { display: "inline-flex", alignItems: "center", minWidth: 0 } }, /* @__PURE__ */ React11.createElement("span", { style: { overflow: "hidden", textOverflow: "ellipsis" } }, label ?? item.name), /* @__PURE__ */ React11.createElement(CountBadge, { id: item.id }));
  };
  renderLabel[WRAPPED] = true;
  addons6.setConfig({ sidebar: { ...sidebar, renderLabel } });
}

// src/manager/Toolbar.tsx
import React12, { useEffect as useEffect8, useMemo as useMemo6, useRef as useRef5, useState as useState9 } from "react";
import { addons as addons7, useStorybookApi as useStorybookApi3, useStorybookState as useStorybookState2 } from "storybook/manager-api";
import { PopoverProvider, ToggleButton } from "storybook/internal/components";
import { useTheme as useTheme9 } from "storybook/theming";
import { BoxIcon, ChevronDownIcon, CommentAddIcon, CommentIcon, CommentsIcon, DocumentIcon, PinIcon as PinIcon3, EmailIcon } from "@storybook/icons";
var INBOX_PAGE = API_BASE.replace(/\/api$/, "");
function Toolbar() {
  const theme = useTheme9();
  const api = useStorybookApi3();
  const sb = useStorybookState2();
  const { ui, hk, hotkeysOn, frozenViewEnabled } = usePreviewUi();
  const entryId = sb.storyId;
  const docs = sb.viewMode === "docs";
  const noteCount = useStore(counts).get(entryId ?? "");
  const todo = noteCount?.todo ?? 0;
  const check = noteCount?.check ?? 0;
  const popover = useStore(docsPopover);
  const pins = useStore(pinsMode);
  const anchor = useRef5(null);
  const [menuOpen, setMenuOpen] = useState9(false);
  const keys = useMemo6(
    () => ({
      pin: parseHotkey(hk.pin, DEFAULT_HOTKEYS.pin),
      region: parseHotkey(hk.region, DEFAULT_HOTKEYS.region),
      layer: parseHotkey(hk.layer, DEFAULT_HOTKEYS.layer),
      drawer: parseHotkey(hk.drawer, DEFAULT_HOTKEYS.drawer),
      freeze: parseHotkey(hk.freeze, DEFAULT_HOTKEYS.freeze)
    }),
    [hk]
  );
  useEffect8(() => {
    if (!hotkeysOn) return void 0;
    const onKey = (e) => {
      if (!e.isTrusted || isTypingTarget(e.target)) return;
      if (hotkeyMatches(e, keys.pin)) withAuthor(() => sendUiCommand({ command: "pin" }));
      else if (hotkeyMatches(e, keys.region)) withAuthor(() => sendUiCommand({ command: "region" }));
      else if (hotkeyMatches(e, keys.layer)) sendUiCommand({ command: "layer" });
      else if (!e.repeat && hotkeyMatches(e, keys.drawer)) docs ? openDocsPopover({}) : toggleThreadsPanel(api, PANEL_ID);
      else if (frozenViewEnabled && hotkeyMatches(e, keys.freeze)) sendUiCommand({ command: "freeze" });
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [keys, hotkeysOn, frozenViewEnabled, api, docs]);
  const mode = ui?.mode;
  useEffect8(() => {
    if (!docs && (mode === "pin" || mode === "region")) openNotesPanel(api);
  }, [mode, docs, api]);
  const base = theme.base === "dark" ? "dark" : "light";
  const previewStory = ui?.storyId;
  useEffect8(() => {
    const msg = { base };
    addons7.getChannel().emit(THEME_STATE, msg);
  }, [base, previewStory]);
  const apiDown = ui?.apiOk === false;
  const key = (spec, fallback) => hotkeysOn ? hotkeyLabel(spec, fallback) : void 0;
  const panelShown = !docs && sb.selectedPanel === PANEL_ID && panelShownNow(api, sb.layout);
  const canvasReady = ui?.storyId === entryId && !apiDown;
  const run = (fn) => {
    setMenuOpen(false);
    fn();
  };
  const pick = (command) => run(
    () => withAuthor(() => {
      if (docs) docsPopover.set({ ...docsPopover.get(), open: false });
      sendUiCommand({ command });
    })
  );
  const noteOnEntry = () => run(
    () => withAuthor(() => {
      if (docs) return openDocsPopover({ composing: true, threadId: null });
      panelRequest.set({ compose: true });
      openNotesPanel(api);
    })
  );
  const showList = () => run(() => {
    if (docs) return openDocsPopover({ composing: false });
    if (panelShown) toggleThreadsPanel(api, PANEL_ID);
    else openNotesPanel(api);
  });
  const openInbox = () => run(() => {
    if (!docs) {
      panelRequest.set({ inbox: true });
      return openNotesPanel(api);
    }
    window.open(INBOX_PAGE, "_blank", "noopener");
  });
  const label = `Notes: ${countsTitle(noteCount)}`;
  const armed = mode === "pin" || mode === "region";
  const listOpen = docs ? popover.open : panelShown;
  return /* @__PURE__ */ React12.createElement("div", { ref: anchor, style: { display: "inline-flex", alignItems: "center" } }, /* @__PURE__ */ React12.createElement(
    PopoverProvider,
    {
      ariaLabel: "Notes menu",
      placement: "bottom-start",
      padding: 0,
      visible: menuOpen,
      onVisibleChange: setMenuOpen,
      popover: /* @__PURE__ */ React12.createElement("div", { role: "menu", "aria-label": "Notes", style: { width: 268, padding: 4, fontFamily: theme.typography.fonts.base, fontSize: 12, color: fg(theme) } }, /* @__PURE__ */ React12.createElement(MenuItem, { theme, icon: /* @__PURE__ */ React12.createElement(CommentAddIcon, null), label: "Leave a note", hint: key(hk.pin, DEFAULT_HOTKEYS.pin), sub: "Click an element to pin it", disabled: !canvasReady, onClick: () => pick("pin") }), /* @__PURE__ */ React12.createElement(MenuItem, { theme, icon: /* @__PURE__ */ React12.createElement(BoxIcon, null), label: "Mark a region", hint: key(hk.region, DEFAULT_HOTKEYS.region), sub: "Drag a box over the canvas", disabled: !canvasReady, onClick: () => pick("region") }), frozenViewEnabled && !docs && /* @__PURE__ */ React12.createElement(
        MenuItem,
        {
          theme,
          icon: /* @__PURE__ */ React12.createElement("span", { "aria-hidden": true }, "\u2744"),
          label: ui?.frozen ? "Thaw the frozen view" : "Freeze the view",
          hint: ui?.frozen ? "Esc" : key(hk.freeze, DEFAULT_HOTKEYS.freeze),
          sub: "Keeps hover UI open while you comment",
          disabled: !canvasReady,
          onClick: () => run(() => sendUiCommand({ command: "freeze" }))
        }
      ), /* @__PURE__ */ React12.createElement(MenuItem, { theme, icon: /* @__PURE__ */ React12.createElement(DocumentIcon, null), label: docs ? "Note on this page" : "Note on this story", sub: "Not tied to one element", disabled: !entryId, onClick: noteOnEntry }), /* @__PURE__ */ React12.createElement(Divider, { theme }), /* @__PURE__ */ React12.createElement(
        MenuItem,
        {
          theme,
          icon: /* @__PURE__ */ React12.createElement(CommentsIcon, null),
          label: docs ? "Notes on this page" : "Notes on this story",
          sub: countsTitle(noteCount),
          hint: docs ? void 0 : key(hk.drawer, DEFAULT_HOTKEYS.drawer),
          pressed: listOpen,
          onClick: showList,
          trailing: /* @__PURE__ */ React12.createElement(Counts, { theme, todo, check })
        }
      ), /* @__PURE__ */ React12.createElement(MenuItem, { theme, icon: /* @__PURE__ */ React12.createElement(EmailIcon, null), label: "Open inbox", sub: "Unresolved notes on every story", onClick: openInbox }), !docs && /* @__PURE__ */ React12.createElement(React12.Fragment, null, /* @__PURE__ */ React12.createElement(Divider, { theme }), /* @__PURE__ */ React12.createElement("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "6px 8px" } }, /* @__PURE__ */ React12.createElement("span", { style: { display: "inline-flex", alignItems: "center", gap: 6, fontSize: META, color: theme.textMutedColor }, title: hotkeysOn ? `Cycle with ${key(hk.layer, DEFAULT_HOTKEYS.layer)}` : void 0 }, /* @__PURE__ */ React12.createElement(PinIcon3, { width: 12, height: 12 }), " Pins"), /* @__PURE__ */ React12.createElement(
        Segmented,
        {
          theme,
          label: "Pins shown",
          value: pins,
          onChange: (m) => sendUiCommand({ command: "pins", mode: m }),
          options: [
            { value: "active", label: "Active", title: "Hide resolved notes" },
            { value: "all", label: "All" },
            { value: "none", label: "None" }
          ]
        }
      ))))
    },
    /* @__PURE__ */ React12.createElement(
      ToggleButton,
      {
        variant: "ghost",
        padding: "small",
        ariaLabel: `${label}. Open the notes menu`,
        tooltip: apiDown ? "Notes API down; new notes are kept in this browser until it is back" : void 0,
        "aria-haspopup": "menu",
        "aria-expanded": menuOpen,
        pressed: armed || menuOpen,
        style: { gap: 6 }
      },
      /* @__PURE__ */ React12.createElement(CommentIcon, null),
      /* @__PURE__ */ React12.createElement("span", null, "Comment"),
      todo > 0 && /* @__PURE__ */ React12.createElement(Badge, { theme, color: theme.color.warning }, todo),
      check > 0 && /* @__PURE__ */ React12.createElement(Badge, { theme, color: theme.color.secondary, title: `${check} to check` }, check),
      /* @__PURE__ */ React12.createElement(ChevronDownIcon, { width: 10, height: 10 })
    )
  ), docs && entryId && /* @__PURE__ */ React12.createElement(DocsPopover, { anchor, entryId }), /* @__PURE__ */ React12.createElement(NameDialog, null));
}
function Badge(props) {
  return /* @__PURE__ */ React12.createElement(
    "span",
    {
      title: props.title,
      style: { minWidth: 16, height: 16, padding: "0 4px", boxSizing: "border-box", borderRadius: 8, background: props.color, color: props.theme.color.lightest, fontSize: 10, lineHeight: "16px", fontWeight: props.theme.typography.weight.bold, textAlign: "center" }
    },
    props.children
  );
}
function Counts(props) {
  const { theme } = props;
  return /* @__PURE__ */ React12.createElement("span", { style: { display: "inline-flex", gap: 4 } }, /* @__PURE__ */ React12.createElement(Badge, { theme, color: props.todo ? theme.color.warning : theme.color.mediumdark, title: `${props.todo} open` }, props.todo), props.check > 0 && /* @__PURE__ */ React12.createElement(Badge, { theme, color: theme.color.secondary, title: `${props.check} to check` }, props.check));
}
function Divider(props) {
  return /* @__PURE__ */ React12.createElement("div", { role: "separator", style: { height: 1, margin: "4px 0", background: props.theme.appBorderColor } });
}
function MenuItem(props) {
  const { theme } = props;
  const [hover, setHover] = useState9(false);
  return /* @__PURE__ */ React12.createElement(
    "button",
    {
      type: "button",
      role: "menuitem",
      disabled: props.disabled,
      "aria-pressed": props.pressed,
      onClick: props.onClick,
      onMouseEnter: () => setHover(true),
      onMouseLeave: () => setHover(false),
      onFocus: () => setHover(true),
      onBlur: () => setHover(false),
      style: {
        display: "flex",
        alignItems: "center",
        gap: 10,
        width: "100%",
        padding: "6px 8px",
        border: "none",
        borderRadius: theme.appBorderRadius,
        background: hover && !props.disabled ? `${theme.color.secondary}1f` : "transparent",
        color: fg(theme),
        font: "inherit",
        textAlign: "left",
        cursor: props.disabled ? "default" : "pointer",
        opacity: props.disabled ? 0.5 : 1
      }
    },
    /* @__PURE__ */ React12.createElement("span", { "aria-hidden": true, style: { display: "inline-flex", width: 14, justifyContent: "center", color: props.pressed ? theme.color.secondary : theme.textMutedColor } }, props.icon),
    /* @__PURE__ */ React12.createElement("span", { style: { flex: 1, minWidth: 0, display: "flex", flexDirection: "column" } }, /* @__PURE__ */ React12.createElement("span", { style: { fontWeight: theme.typography.weight.bold } }, props.label), props.sub && /* @__PURE__ */ React12.createElement("span", { style: { fontSize: META, color: theme.textMutedColor } }, props.sub)),
    props.trailing,
    props.hint && /* @__PURE__ */ React12.createElement("kbd", { style: { fontSize: 10, fontFamily: theme.typography.fonts.mono, color: theme.textMutedColor } }, props.hint)
  );
}

// src/manager/index.tsx
function PanelTitle(props) {
  const n = useStore(counts).get(props.storyId ?? "")?.todo ?? 0;
  return /* @__PURE__ */ React13.createElement(React13.Fragment, null, n ? `Notes (${n})` : "Notes");
}
addons8.register(ADDON_ID, (api) => {
  void addons8.ready().then((ch) => {
    ch.on(TOGGLE_THREADS_PANEL, () => toggleThreadsPanel(api, PANEL_ID));
    ch.on(REQUEST_AUTHOR, (req) => {
      if (!req || typeof req !== "object" || !("requestId" in req) || typeof req.requestId !== "string") return;
      const requestId = req.requestId;
      void requireAuthor().then((name) => {
        const msg = { requestId, name };
        addons8.getChannel().emit(AUTHOR_SET, msg);
      });
    });
    ch.on(THREAD_SELECTED, (id) => {
      if (typeof id !== "string") return;
      if (api.getUrlState().viewMode === "docs") openDocsPopover({ threadId: id, composing: false });
      else openNotesPanel(api, id);
    });
  });
  startMonitor();
  installSidebarBadges();
  if (pendingSelect.get()) openNotesPanel(api);
  addons8.add(PANEL_ID, {
    type: types.PANEL,
    title: () => /* @__PURE__ */ React13.createElement(PanelTitle, { storyId: api.getUrlState().storyId }),
    match: ({ viewMode }) => viewMode === "story",
    render: ({ active }) => active ? /* @__PURE__ */ React13.createElement(NotesPanel, null) : null
  });
  addons8.add(TOOL_ID, {
    type: types.TOOL,
    title: "Comment",
    match: ({ viewMode }) => viewMode === "story" || viewMode === "docs",
    render: () => /* @__PURE__ */ React13.createElement(Toolbar, null)
  });
});
