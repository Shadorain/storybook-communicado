import {
  API_BASE,
  FOCUS_THREAD,
  MAX_BODY_CHARS,
  RECALL_THREAD,
  THREADS_CHANGED,
  THREAD_FOCUSED,
  THREAD_RECALLED,
  TOGGLE_THREADS_PANEL,
  UI_COMMAND,
  UI_STATE,
  probeMode
} from "./chunk-2B6XZUB7.mjs";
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
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addons, types, useStorybookApi, useStorybookState } from "storybook/manager-api";
import { useTheme } from "storybook/theming";
import { BoxIcon, CameraIcon, CheckIcon, CommentIcon, CommentsIcon, EyeIcon, EyeCloseIcon, PinIcon } from "@storybook/icons";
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
var positiveOf = (t) => t.colorPositive ?? t.color?.positive ?? "#66BF3C";
var negativeOf = (t) => t.colorNegative ?? t.color?.negative ?? "#FF4400";
function ReviewPanel() {
  const theme = useTheme();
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
  const [author, setAuthor] = useState("reviewer");
  const [activeThread, setActiveThread] = useState(null);
  const [snapshotIds, setSnapshotIds] = useState(/* @__PURE__ */ new Set());
  useEffect(() => {
    try {
      const a = localStorage.getItem(AUTHOR_KEY);
      if (a) setAuthor(a);
    } catch {
    }
  }, []);
  const [modeResolved, setModeResolved] = useState(false);
  const [probeResult, setProbeResult] = useState(null);
  useEffect(() => {
    let alive = true;
    void probeMode().then((m) => {
      if (!alive) return;
      setProbeResult(m);
      setModeResolved(true);
    });
    return () => {
      alive = false;
    };
  }, []);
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
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [scope, storyId]);
  useEffect(() => {
    if (!modeResolved) return;
    void refresh();
  }, [refresh, modeResolved]);
  useEffect(() => {
    const ch = addons.getChannel();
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
  const focusThread = (t) => {
    if (t.storyId !== storyId) {
      storybookApi.selectStory(t.storyId);
      const ch = addons.getChannel();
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
      addons.getChannel().emit(FOCUS_THREAD, t.id);
    }
    setActiveThread(t.id);
  };
  const [recallPending, setRecallPending] = useState(0);
  const recallThread = (t) => {
    if (t.storyId !== storyId) {
      storybookApi.selectStory(t.storyId);
      const ch = addons.getChannel();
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
      addons.getChannel().emit(RECALL_THREAD, t.id);
    }
    setActiveThread(t.id);
  };
  const reply = async (t, body) => {
    if (!body.trim()) return false;
    setBusy(true);
    try {
      await jfetch(`${API_BASE}/threads/${encodeURIComponent(t.id)}/comments`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body, author })
      });
      await refresh();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const setStatus = async (t, status) => {
    setBusy(true);
    try {
      await jfetch(`${API_BASE}/threads/${encodeURIComponent(t.id)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status, statusAuthor: author })
      });
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const del = async (t) => {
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
  const ordered = useMemo(
    () => sortMode === "recent" ? [...threads].sort((a, b) => (
      // v0.6.14: updatedAt falls back to createdAt (a thread never touched
      // since pinning is "as recent as it was born"); both-missing → ''
      // which already sorts LAST in this DESC comparator (legacy threads
      // sink, they never masquerade as freshest).
      String(b.updatedAt ?? b.createdAt ?? "").localeCompare(String(a.updatedAt ?? a.createdAt ?? ""))
    )) : stableSort(threads),
    [threads, sortMode]
  );
  const shown = useMemo(
    () => ordered.filter(
      (t) => filter === "all" ? true : filter === "open" ? t.status !== "fixed" && t.status !== "rejected" && t.status !== "resolved" : filter === "active" ? t.status !== "resolved" : filter === "review" ? t.status === "fixed" : t.status === "rejected"
    ),
    [ordered, filter]
  );
  const openCount = ordered.filter((t) => t.status !== "fixed" && t.status !== "rejected" && t.status !== "resolved").length;
  const fixedCount = ordered.filter((t) => t.status === "fixed").length;
  const rejectedCount = ordered.filter((t) => t.status === "rejected").length;
  const uiUnanchored = scope === "story" ? uiState?.unanchored ?? 0 : 0;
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
  return /* @__PURE__ */ React.createElement("div", { style: { fontFamily: theme.fontBase, fontSize: 13, padding: "8px 10px", height: "100%", overflow: "auto", color: theme.textColor } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", paddingBottom: 6, borderBottom: `1px solid ${theme.appBorderColor}` } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 0, border: `1px solid ${theme.appBorderColor}`, borderRadius: 7, overflow: "hidden" } }, /* @__PURE__ */ React.createElement("button", { style: miniBtn(theme.colorSecondary, scope === "story"), "aria-pressed": scope === "story", onClick: () => setScope("story") }, "This story"), /* @__PURE__ */ React.createElement("button", { style: miniBtn(theme.colorSecondary, scope === "all"), "aria-pressed": scope === "all", onClick: () => setScope("all") }, "All stories")), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 0, border: `1px solid ${theme.appBorderColor}`, borderRadius: 7, overflow: "hidden" } }, /* @__PURE__ */ React.createElement("button", { style: miniBtn(theme.colorSecondary, filter === "all"), "aria-pressed": filter === "all", onClick: () => setFilter("all"), title: "Show everything" }, "all"), /* @__PURE__ */ React.createElement("button", { style: miniBtn(theme.colorSecondary, filter === "open"), "aria-pressed": filter === "open", onClick: () => setFilter("open"), title: "Show only open (agent work queue)" }, "open"), /* @__PURE__ */ React.createElement("button", { style: miniBtn(theme.colorSecondary, filter === "active"), "aria-pressed": filter === "active", onClick: () => setFilter("active"), title: "Everything unresolved \u2014 open + to review + rejected (resolved excluded): the full outstanding-work view" }, "active"), /* @__PURE__ */ React.createElement("button", { style: miniBtn(theme.colorSecondary, filter === "review"), "aria-pressed": filter === "review", onClick: () => setFilter("review"), title: "Threads the agent marked fixed \u2014 awaiting your verification (the check-latest-batch view)" }, "to review"), /* @__PURE__ */ React.createElement("button", { style: miniBtn(theme.colorSecondary, filter === "rejected"), "aria-pressed": filter === "rejected", onClick: () => setFilter("rejected"), title: "Fixes you rejected \u2014 awaiting the agent's re-work (the verdict is durable)" }, "rejected")), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 0, border: `1px solid ${theme.appBorderColor}`, borderRadius: 7, overflow: "hidden" } }, /* @__PURE__ */ React.createElement("button", { style: miniBtn(theme.colorSecondary, sortMode === "story"), "aria-pressed": sortMode === "story", onClick: () => changeSort("story"), title: "Stable order: story title, then thread number \u2014 resolving never reorders the list" }, "by story"), /* @__PURE__ */ React.createElement("button", { style: miniBtn(theme.colorSecondary, sortMode === "recent"), "aria-pressed": sortMode === "recent", onClick: () => changeSort("recent"), title: "Latest first: most recently touched (replies, status flips, new pins) on top \u2014 the default (persisted; the 'by story' switch is remembered too)" }, "latest")), /* @__PURE__ */ React.createElement("span", { style: { fontSize: 11, color: theme.textMutedColor } }, threads.length ? `${openCount} open${fixedCount > 0 ? ` \xB7 ${fixedCount} to review` : ""}${rejectedCount > 0 ? ` \xB7 ${rejectedCount} rejected` : ""}${uiUnanchored > 0 ? ` \xB7 ${uiUnanchored} unanchored` : ""} / ${threads.length} threads` : "no threads"), /* @__PURE__ */ React.createElement("span", { style: { flex: 1 } }), /* @__PURE__ */ React.createElement(
    "input",
    {
      style: { padding: "3px 8px", fontSize: 11, borderRadius: 6, border: `1px solid ${theme.inputBorder || theme.appBorderColor}`, background: theme.inputBackground || "transparent", color: theme.textColor, width: 110 },
      value: author,
      onChange: (e) => saveAuthor(e.target.value),
      placeholder: "your name",
      title: "Author name (shared with the preview composer)"
    }
  )), error && /* @__PURE__ */ React.createElement("div", { style: { margin: "6px 0", padding: "5px 8px", fontSize: 11, borderRadius: 6, background: `${negativeColor}22`, color: negativeColor, whiteSpace: "pre-wrap" } }, error), probeResult === "down" && /* @__PURE__ */ React.createElement("div", { style: { margin: "6px 0", padding: "6px 8px", fontSize: 11, borderRadius: 6, background: `${negativeColor}22`, color: negativeColor, whiteSpace: "pre-wrap" } }, "Notes API unreachable \u2014 pinning is paused. Notes need ", /* @__PURE__ */ React.createElement("b", null, "storybook dev"), " (the API lives on the dev server)."), notice && /* @__PURE__ */ React.createElement("div", { style: { margin: "6px 0", padding: "5px 8px", fontSize: 11, borderRadius: 6, background: `${positiveColor}22`, color: positiveColor } }, notice), shown.length === 0 && /* @__PURE__ */ React.createElement("div", { style: { padding: "12px 4px", fontSize: 12, color: theme.textMutedColor } }, threads.length === 0 ? scope === "story" ? hotkeysOnMap ? /* @__PURE__ */ React.createElement(React.Fragment, null, "No threads for this story. Press ", /* @__PURE__ */ React.createElement("b", null, hotkeyLabel(hkMap.pin, DEFAULT_HOTKEYS.pin)), " in the canvas and click an element \u2014 or ", /* @__PURE__ */ React.createElement("b", null, hotkeyLabel(hkMap.region, DEFAULT_HOTKEYS.region)), " to drag a region. Everything saves automatically to the dev-server store.") : /* @__PURE__ */ React.createElement(React.Fragment, null, "No threads for this story. Click an element with the toolbar Pin button \u2014 or drag a region with the toolbar Box button. Everything saves automatically to the dev-server store.") : hotkeysOnMap ? /* @__PURE__ */ React.createElement(React.Fragment, null, "No threads yet. Press ", /* @__PURE__ */ React.createElement("b", null, hotkeyLabel(hkMap.pin, DEFAULT_HOTKEYS.pin)), " in the canvas and click an element.") : /* @__PURE__ */ React.createElement(React.Fragment, null, "No threads yet. Use the toolbar Pin button, then click an element in the canvas.") : filter === "open" ? /* @__PURE__ */ React.createElement(React.Fragment, null, "Nothing open \u2014 everything is fixed (awaiting review), rejected (awaiting re-work) or resolved. Switch the filter to \u201Cto review\u201D, \u201Crejected\u201D or \u201Call\u201D.") : filter === "active" ? /* @__PURE__ */ React.createElement(React.Fragment, null, "Nothing outstanding \u2014 every thread is resolved. New pins and agent replies land back here automatically.") : filter === "review" ? /* @__PURE__ */ React.createElement(React.Fragment, null, "Nothing awaiting review \u2014 no agent fixes pending.") : filter === "rejected" ? /* @__PURE__ */ React.createElement(React.Fragment, null, "Nothing rejected \u2014 no fixes awaiting re-work.") : (
    /* v0.6.13 (S9/U2, 33-d P3): the “All threads resolved 🎉”
     * branch lived here — UNREACHABLE dead code: under
     * filter === 'all' the predicate is `true` for every
     * status, so shown ≡ threads and shown.length === 0 with
     * threads.length > 0 cannot hold. Removed. */
    null
  )), shown.map((t) => {
    const active = t.id === activeThread;
    return /* @__PURE__ */ React.createElement(
      "div",
      {
        key: t.id,
        style: {
          padding: "6px 6px 6px 8px",
          margin: "5px 0",
          borderRadius: 7,
          border: `1px solid ${active ? theme.colorSecondary : theme.appBorderColor}`,
          background: active ? `${theme.colorSecondary}11` : "transparent",
          cursor: "pointer",
          opacity: t.status === "resolved" ? 0.75 : 1
        },
        onClick: () => focusThread(t)
      },
      /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 6, alignItems: "center" } }, /* @__PURE__ */ React.createElement(
        "span",
        {
          style: chip(
            t.status === "open" ? "#f59e0b22" : t.status === "fixed" ? "#2563eb22" : t.status === "rejected" ? "#dc262622" : "#16a34a22",
            t.status === "open" ? "#b45309" : t.status === "fixed" ? "#1d4ed8" : t.status === "rejected" ? "#b91c1c" : "#15803d"
          ),
          title: t.status === "fixed" ? "addressed by the agent \u2014 awaiting your verification" : t.status === "rejected" ? "you rejected the fix \u2014 re-work expected (durable verdict)" : t.status
        },
        "#",
        t.number,
        " ",
        t.status === "open" ? "open" : t.status === "fixed" ? "fixed" : t.status === "rejected" ? "rejected" : "resolved"
      ), t.component?.name && /* @__PURE__ */ React.createElement("span", { style: chip(`${theme.colorSecondary}18`, theme.colorSecondary) }, t.component.name), t.transient && /* @__PURE__ */ React.createElement(
        "span",
        {
          style: chip("#0c4a6e18", "#0369a1"),
          title: "Pinned inside a frozen view \u2014 recall (view) shows the exact state"
        },
        "\u2744"
      ), snapshotIds.has(t.id) && /* @__PURE__ */ React.createElement(
        "a",
        {
          href: `${API_BASE}/threads/${encodeURIComponent(t.id)}/snapshot?format=html`,
          target: "_blank",
          rel: "noreferrer",
          title: "Plan-b evidence: story DOM captured at pin time (pinned element highlighted) \u2014 opens as a viewable page",
          style: { ...chip("#d9770618", "#b45309"), textDecoration: "none", display: "inline-flex", gap: 3, alignItems: "center", cursor: "pointer" },
          onClick: (e) => e.stopPropagation()
        },
        /* @__PURE__ */ React.createElement(CameraIcon, { width: 10, height: 10 }),
        " dom"
      ), snapshotIds.has(t.id) && /* @__PURE__ */ React.createElement(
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
        /* @__PURE__ */ React.createElement(EyeIcon, { width: 10, height: 10 }),
        " view"
      ), scope === "all" && t.story.name && /* @__PURE__ */ React.createElement("span", { style: chip("#64748b18", theme.textMutedColor) }, t.story.name), /* @__PURE__ */ React.createElement("span", { style: { flex: 1 } }), /* @__PURE__ */ React.createElement("span", { style: { fontSize: 10, color: theme.textMutedColor }, title: `pinned ${t.createdAt.slice(0, 10)}` }, sortMode === "recent" ? ago(t.updatedAt ?? t.createdAt) || t.updatedAt?.slice(0, 10) || t.createdAt.slice(0, 10) : t.createdAt.slice(0, 10))),
      sortMode === "recent" && lastActivity(t) && /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, marginTop: 3, color: theme.textColor } }, /* @__PURE__ */ React.createElement("b", null, lastActivity(t).author, ":"), " ", lastActivity(t).body.split("\n")[0].slice(0, 120), /* @__PURE__ */ React.createElement("span", { style: { fontSize: 10, color: theme.textMutedColor } }, " \xB7 ", ago(lastActivity(t).createdAt) || "")),
      /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, marginTop: 3, color: sortMode === "recent" && lastActivity(t) ? theme.textMutedColor : theme.textColor, textDecoration: t.status === "resolved" ? "line-through" : "none" } }, t.comments[0]?.body?.split("\n")[0]?.slice(0, 140) ?? "(no text)"),
      t.component?.source && /* @__PURE__ */ React.createElement("div", { style: { fontSize: 10.5, color: theme.textMutedColor, fontFamily: theme.fontMonospace, marginTop: 2 } }, t.component.source.file, t.component.source.line ? `:${t.component.source.line}` : ""),
      t.comments.length > 1 && /* @__PURE__ */ React.createElement("div", { style: { fontSize: 10.5, color: theme.textMutedColor, marginTop: 2 } }, "+", t.comments.length - 1, " replies"),
      /* @__PURE__ */ React.createElement(ThreadActions, { thread: t, busy, onReply: reply, onSetStatus: setStatus, onDelete: del, active })
    );
  }), /* @__PURE__ */ React.createElement(
    "div",
    {
      style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", paddingTop: 8, marginTop: 6, borderTop: `1px solid ${theme.appBorderColor}`, position: "sticky", bottom: 0, background: theme.backgroundBar ?? theme.background }
    },
    /* @__PURE__ */ React.createElement("span", { style: { fontSize: 10.5, color: theme.textMutedColor, display: "inline-flex", gap: 4, alignItems: "center" } }, /* @__PURE__ */ React.createElement(CommentIcon, { width: 11, height: 11 }), " agent digest:"),
    /* @__PURE__ */ React.createElement(MiniButton, { theme, onClick: () => doExport("md", "copy") }, "copy md"),
    /* @__PURE__ */ React.createElement(MiniButton, { theme, onClick: () => doExport("json", "copy") }, "copy json"),
    /* @__PURE__ */ React.createElement(MiniButton, { theme, onClick: () => doExport("md", "download") }, "download md"),
    /* @__PURE__ */ React.createElement(MiniButton, { theme, onClick: () => doExport("json", "download") }, "download json"),
    /* @__PURE__ */ React.createElement("span", { style: { flex: 1 } }),
    /* @__PURE__ */ React.createElement("span", { style: { fontSize: 10, color: theme.textMutedColor, fontFamily: theme.fontMonospace } }, `curl ${API_BASE}/export?format=md`)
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
  const theme = useTheme();
  if (!props.active) return /* @__PURE__ */ React.createElement(React.Fragment, null);
  return /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 6, marginTop: 6 }, onClick: (e) => e.stopPropagation() }, /* @__PURE__ */ React.createElement(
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
  ), props.thread.status === "open" && /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { padding: "3px 9px", fontSize: 11, fontWeight: 600, cursor: props.busy ? "default" : "pointer", borderRadius: 6, border: "1px solid #86efac", background: "transparent", color: "#15803d", display: "inline-flex", gap: 4, alignItems: "center" },
      disabled: props.busy,
      onClick: () => props.onSetStatus(props.thread, "resolved"),
      title: "Resolve (reviewer-confirmed)"
    },
    /* @__PURE__ */ React.createElement(CheckIcon, { width: 11, height: 11 }),
    "resolve"
  ), props.thread.status === "fixed" && /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { padding: "3px 9px", fontSize: 11, fontWeight: 600, cursor: props.busy ? "default" : "pointer", borderRadius: 6, border: "1px solid #86efac", background: "transparent", color: "#15803d", display: "inline-flex", gap: 4, alignItems: "center" },
      disabled: props.busy,
      onClick: () => props.onSetStatus(props.thread, "resolved"),
      title: "Confirm the fix \u2014 the agent addressed this, you verified it"
    },
    /* @__PURE__ */ React.createElement(CheckIcon, { width: 11, height: 11 }),
    "confirm"
  ), /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { padding: "3px 9px", fontSize: 11, fontWeight: 600, cursor: props.busy ? "default" : "pointer", borderRadius: 6, border: "1px solid #fecaca", background: "transparent", color: "#b91c1c", display: "inline-flex", gap: 4, alignItems: "center" },
      disabled: props.busy,
      onClick: () => props.onSetStatus(props.thread, "rejected"),
      title: "Reject \u2014 the fix is not accepted (reply with why); stays rejected until re-addressed"
    },
    "reject"
  )), props.thread.status === "rejected" && /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { padding: "3px 9px", fontSize: 11, fontWeight: 600, cursor: props.busy ? "default" : "pointer", borderRadius: 6, border: "1px solid #86efac", background: "transparent", color: "#15803d", display: "inline-flex", gap: 4, alignItems: "center" },
      disabled: props.busy,
      onClick: () => props.onSetStatus(props.thread, "resolved"),
      title: "Confirm after all \u2014 you re-verified and accept the fix"
    },
    /* @__PURE__ */ React.createElement(CheckIcon, { width: 11, height: 11 }),
    "confirm"
  ), /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { padding: "3px 9px", fontSize: 11, fontWeight: 600, cursor: props.busy ? "default" : "pointer", borderRadius: 6, border: "1px solid #fecaca", background: "transparent", color: "#b91c1c", display: "inline-flex", gap: 4, alignItems: "center" },
      disabled: props.busy,
      onClick: () => props.onSetStatus(props.thread, "open"),
      title: "Clear the rejection \u2014 back to plain open (the verdict is erased)"
    },
    "\u21A9 clear"
  )), props.thread.status === "resolved" && /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { padding: "3px 9px", fontSize: 11, fontWeight: 600, cursor: props.busy ? "default" : "pointer", borderRadius: 6, border: "1px solid #fecaca", background: "transparent", color: "#b91c1c", display: "inline-flex", gap: 4, alignItems: "center" },
      disabled: props.busy,
      onClick: () => props.onSetStatus(props.thread, "open")
    },
    "reopen"
  ), /* @__PURE__ */ React.createElement("span", { style: { flex: 1 } }), /* @__PURE__ */ React.createElement(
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
  return /* @__PURE__ */ React.createElement(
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
    const ch = addons.getChannel();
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
  const theme = useTheme();
  const { hk, hotkeysOn, frozenViewEnabled, ui } = useCommunicadoHotkeys();
  const storybookApi = useStorybookApi();
  const sbState = useStorybookState();
  const emit = useCallback((command) => {
    addons.getChannel().emit(UI_COMMAND, { command });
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
  const btn = (label, icon, on, onClick) => /* @__PURE__ */ React.createElement(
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
  return /* @__PURE__ */ React.createElement("div", { key: "communicado-tool", style: { display: "inline-flex", alignItems: "center", gap: 2 } }, btn(`Pin a comment to an element${kPin}`, /* @__PURE__ */ React.createElement(PinIcon, { width: 14, height: 14 }), ui?.mode === "pin", () => emit("pin")), btn(`Mark a region${kRegion}`, /* @__PURE__ */ React.createElement(BoxIcon, { width: 14, height: 14 }), ui?.mode === "region", () => emit("region")), frozenViewEnabled && btn(
    ui?.frozen === true ? "Thaw the frozen view (Esc) \u2014 pin what you see while it lasts" : kFreeze ? `Freeze the current view (${kFreeze} \u2014 best-effort from the toolbar; the hotkey is the reliable path: no mouse movement, so hover-driven UI cannot close)` : "Freeze the current view (best-effort from the toolbar)",
    /* @__PURE__ */ React.createElement("span", { style: { fontSize: 14, lineHeight: "14px" }, "aria-hidden": true }, "\u2744"),
    ui?.frozen === true,
    () => emit("freeze")
  ), /* @__PURE__ */ React.createElement(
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
    /* @__PURE__ */ React.createElement(CommentsIcon, { width: 14, height: 14 }),
    total > 0 && /* @__PURE__ */ React.createElement(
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
  ), /* @__PURE__ */ React.createElement("span", { key: "communicado-sep", style: { width: 1, height: 16, background: theme.appBorderColor, margin: "0 4px" } }), btn(
    ui?.visible === false ? `Show note pins${kLayer}` : `Hide note pins${kLayer}`,
    ui?.visible === false ? /* @__PURE__ */ React.createElement(EyeCloseIcon, { width: 14, height: 14 }) : /* @__PURE__ */ React.createElement(EyeIcon, { width: 14, height: 14 }),
    ui?.visible !== false,
    () => emit("layer")
  ));
}
addons.register(ADDON_ID, (api) => {
  void addons.ready().then((ch) => {
    ch.on(TOGGLE_THREADS_PANEL, () => toggleThreadsPanel2(api));
  });
  addons.add(PANEL_ID, {
    type: types.PANEL,
    title: "Notes",
    match: ({ viewMode }) => viewMode === "story",
    render: ({ active }) => active ? /* @__PURE__ */ React.createElement(ReviewPanel, null) : null
  });
  addons.add(TOOL_ID, {
    type: types.TOOL,
    title: "Notes",
    match: ({ viewMode }) => viewMode === "story",
    render: () => /* @__PURE__ */ React.createElement(CommunicadoTool, null)
  });
});
