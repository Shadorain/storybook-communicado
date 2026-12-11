// src/shared/events.ts
var THREADS_CHANGED = "communicado/threads-changed";
var FOCUS_THREAD = "communicado/focus-thread";
var THREAD_FOCUSED = "communicado/thread-focused";
var RECALL_THREAD = "communicado/recall-thread";
var THREAD_RECALLED = "communicado/thread-recalled";
var UI_COMMAND = "communicado/ui-command";
var PINS_STATE = "communicado/pins-state";
var TOGGLE_THREADS_PANEL = "communicado/toggle-threads-panel";
var THREAD_SELECTED = "communicado/thread-selected";
var UI_STATE = "communicado/ui-state";
var CONTEXT_STATE = "communicado/context-state";
var API_BASE = "/communicado/api";
var AUTHOR_KEY = "communicado:author";
var REQUEST_AUTHOR = "communicado/request-author";
var AUTHOR_SET = "communicado/author-set";
var THEME_STATE = "communicado/theme-state";

// src/shared/api.ts
var TIMEOUT_MS = 1e4;
var threadPath = (id) => `/threads/${encodeURIComponent(id)}`;
async function apiFetch(path, init = {}) {
  const res = await fetch(`${API_BASE}${path}`, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS), ...init });
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    throw new Error(body && typeof body === "object" && "error" in body ? String(body.error) : `HTTP ${res.status}${text ? `: ${text.slice(0, 120)}` : ""}`);
  }
  return body;
}
function apiSend(path, method, body) {
  return apiFetch(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
}
async function apiHealthy() {
  try {
    const body = await apiFetch("/health");
    return !!body && typeof body === "object" && "ok" in body && body.ok === true;
  } catch {
    return false;
  }
}
async function uploadAttachment(name, dataUrl) {
  return await apiSend("/attachments", "POST", { name, dataUrl });
}
async function editComment(threadId, commentId, author, body) {
  return await apiSend(`${threadPath(threadId)}/comments/${encodeURIComponent(commentId)}`, "PATCH", { author, body });
}
async function rejectThread(threadId, comment) {
  return await apiSend(threadPath(threadId), "PATCH", { status: "rejected", comment });
}
async function repinThread(threadId, target) {
  return await apiSend(threadPath(threadId), "PATCH", { target, pinned: true });
}
async function fetchAuthors() {
  const body = await apiFetch("/authors");
  return body && typeof body === "object" && "authors" in body && Array.isArray(body.authors) ? body.authors.filter((a) => typeof a === "string") : [];
}
async function registerAuthor(name) {
  await apiSend("/authors", "POST", { name });
}

// src/shared/outbox.ts
var OUTBOX_KEY = "communicado:outbox";
var TEMP_PREFIX = "tmp-";
var isTempId = (id) => id.startsWith(TEMP_PREFIX);
function remapThreadId(queue, tempId, realId) {
  if (tempId === realId) return [...queue];
  return queue.map((op) => op.threadId === tempId ? { ...op, threadId: realId } : op);
}
function settle(queue, opId, createdId) {
  const op = queue.find((o) => o.id === opId);
  const rest = queue.filter((o) => o.id !== opId);
  return op?.kind === "create" && createdId ? remapThreadId(rest, op.threadId, createdId) : rest;
}
function discard(queue, opId) {
  const op = queue.find((o) => o.id === opId);
  if (op?.kind === "create") return queue.filter((o) => o.threadId !== op.threadId);
  return queue.filter((o) => o.id !== opId);
}
function applyOutbox(threads, queue, storyId) {
  const byId = new Map(threads.map((t) => [t.id, t]));
  const created = [];
  const unsent = /* @__PURE__ */ new Set();
  for (const op of queue) {
    if (op.kind === "create") {
      if (storyId && op.input.storyId !== storyId) continue;
      const t2 = {
        id: op.threadId,
        number: 0,
        storyId: op.input.storyId,
        status: "open",
        createdAt: op.at,
        updatedAt: op.at,
        author: op.input.comments[0]?.author ?? "",
        story: { ...op.input.story, storyId: op.input.storyId },
        component: op.input.component ?? null,
        target: op.input.target,
        comments: op.input.comments.map((c, i) => ({ id: c.id ?? `${op.id}-${i}`, author: c.author, body: c.body, createdAt: c.createdAt ?? op.at })),
        pinned: op.input.pinned !== false,
        context: op.input.context
      };
      byId.set(t2.id, t2);
      created.push(t2);
      unsent.add(t2.id);
      continue;
    }
    const t = byId.get(op.threadId);
    if (!t) continue;
    unsent.add(t.id);
    byId.set(
      t.id,
      op.kind === "comment" ? { ...t, updatedAt: op.at, comments: [...t.comments, { id: op.id, author: op.author, body: op.body, createdAt: op.at }] } : {
        ...t,
        updatedAt: op.at,
        status: op.status,
        comments: op.comment ? [...t.comments, { id: `${op.id}-c`, author: op.author, body: op.comment, createdAt: op.at }] : t.comments
      }
    );
  }
  const createdIds = new Set(created.map((t) => t.id));
  return {
    threads: [...created.map((t) => byId.get(t.id)), ...threads.map((t) => byId.get(t.id)).filter((t) => !createdIds.has(t.id))],
    unsent
  };
}
function loadOutbox() {
  try {
    const raw = localStorage.getItem(OUTBOX_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function saveOutbox(queue) {
  try {
    if (queue.length) localStorage.setItem(OUTBOX_KEY, JSON.stringify(queue));
    else localStorage.removeItem(OUTBOX_KEY);
  } catch {
  }
  listeners.forEach((fn) => fn());
}
var listeners = /* @__PURE__ */ new Set();
function onOutboxChange(fn) {
  listeners.add(fn);
  const onStorage = (e) => {
    if (e.key === OUTBOX_KEY) fn();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}
var rid = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
var tempThreadId = () => rid(TEMP_PREFIX);
function queueOp(op) {
  const full = { ...op, id: rid("op-"), at: (/* @__PURE__ */ new Date()).toISOString() };
  saveOutbox([...loadOutbox(), full]);
  return full;
}
function isNetworkError(e) {
  if (e instanceof TypeError) return true;
  if (e instanceof DOMException && (e.name === "AbortError" || e.name === "TimeoutError")) return true;
  return e instanceof Error && /\b50[234]\b/.test(e.message);
}
var OfflineError = class extends Error {
};
async function send(op) {
  const req = (path, method, body2) => fetch(`${API_BASE}${path}`, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body2), signal: AbortSignal.timeout(1e4) }).catch(
    (e) => {
      throw new OfflineError(e instanceof Error ? e.message : String(e));
    }
  );
  const res = op.kind === "create" ? await req("/threads", "POST", op.input) : op.kind === "comment" ? await req(`${threadPath(op.threadId)}/comments`, "POST", { id: op.id, body: op.body, author: op.author, createdAt: op.at }) : await req(threadPath(op.threadId), "PATCH", {
    status: op.status,
    statusAuthor: op.author,
    ...op.comment ? { comment: { id: `${op.id}-c`, author: op.author, body: op.comment, createdAt: op.at } } : {}
  });
  if (res.status >= 500 || res.status === 0) throw new OfflineError(`HTTP ${res.status}`);
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = body && typeof body === "object" && "error" in body ? String(body.error) : `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return body && typeof body === "object" && "id" in body && typeof body.id === "string" ? body.id : void 0;
}
async function flushOutbox(onRejected) {
  let sent = 0;
  const run = async () => {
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
  const locks = navigator.locks;
  if (locks) {
    await locks.request("communicado-outbox", { ifAvailable: true }, async (lock) => {
      if (lock) await run();
    });
  } else {
    await run();
  }
  return sent;
}

// src/shared/mentions.ts
var WORD = /^[\p{L}\p{N}._-]+$/u;
var MENTION = /(^|[^\p{L}\p{N}._@-])@(?:\[([^\]\n]{1,80})\]|([\p{L}\p{N}._-]{1,80}))/gu;
function mentionToken(name) {
  return WORD.test(name) ? `@${name}` : `@[${name}]`;
}
function findMentions(text) {
  const masked = text.replace(/```[\s\S]*?```|`[^`\n]*`/g, (m) => " ".repeat(m.length));
  const out = [];
  for (const m of masked.matchAll(MENTION)) {
    const name = (m[2] ?? m[3] ?? "").trim().replace(/[.\-_]+$/, "");
    if (!name) continue;
    const index = (m.index ?? 0) + m[1].length;
    const length = m[2] !== void 0 ? m[2].length + 3 : name.length + 1;
    out.push({ index, length, name });
  }
  return out;
}
function parseMentions(text) {
  const seen = /* @__PURE__ */ new Map();
  for (const m of findMentions(text)) if (!seen.has(m.name.toLowerCase())) seen.set(m.name.toLowerCase(), m.name);
  return [...seen.values()];
}
var mentionsName = (mentions, name) => !!name.trim() && !!mentions?.some((m) => m.toLowerCase() === name.trim().toLowerCase());
function knownAuthors(people, me = "") {
  const self = me.trim().toLowerCase();
  const byKey = /* @__PURE__ */ new Map();
  for (const n of people) {
    const name = n.trim();
    if (name && name.toLowerCase() !== self && !byKey.has(name.toLowerCase())) byKey.set(name.toLowerCase(), name);
  }
  const others = [...byKey.values()].sort((a, b) => a.localeCompare(b));
  return self ? [...others, me.trim()] : others;
}
function activeMention(text, caret) {
  const before = text.slice(0, caret);
  const m = /(^|[\s(])@(\[[^\]\n]*|[\p{L}\p{N}._-]*)$/u.exec(before);
  if (!m) return null;
  const raw = m[2];
  return { start: caret - raw.length - 1, query: raw.startsWith("[") ? raw.slice(1) : raw };
}
function insertMention(text, caret, active, name) {
  const token = `${mentionToken(name)} `;
  const next = text.slice(0, active.start) + token + text.slice(caret);
  return { text: next, caret: active.start + token.length };
}
function mentionCandidates(authors, query, limit = 6) {
  const q = query.toLowerCase();
  const hits = authors.filter((a) => a.toLowerCase().includes(q));
  hits.sort((a, b) => Number(!a.toLowerCase().startsWith(q)) - Number(!b.toLowerCase().startsWith(q)));
  return hits.slice(0, limit);
}

// src/shared/context.ts
var INTERNAL_GLOBALS = /* @__PURE__ */ new Set(["measureEnabled", "outline", "backgrounds", "grid", "locale", "vision", "a11y"]);
function isEmptyViewport(v) {
  if (v == null || v === "") return true;
  if (typeof v === "object" && !Array.isArray(v)) {
    if (Object.keys(v).length === 0) return true;
    return "value" in v && (v.value === void 0 || v.value === "");
  }
  return false;
}
function filterGlobals(globals) {
  const out = {};
  if (!globals) return out;
  for (const [k, v] of Object.entries(globals)) {
    if (INTERNAL_GLOBALS.has(k) || v === void 0 || v === "") continue;
    if (k === "viewport" && isEmptyViewport(v)) continue;
    out[k] = v;
  }
  return out;
}
function sameValue(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a === "function" || typeof b === "function") return false;
  if (a && b && typeof a === "object" && typeof b === "object") {
    try {
      return JSON.stringify(a) === JSON.stringify(b);
    } catch {
      return false;
    }
  }
  return false;
}
function diffArgs(initial, current) {
  const out = {};
  const a = initial ?? {};
  const b = current ?? {};
  for (const k of /* @__PURE__ */ new Set([...Object.keys(a), ...Object.keys(b)])) {
    const next = b[k];
    if (typeof next === "function" || typeof a[k] === "function") continue;
    if (!sameValue(a[k], next)) out[k] = next;
  }
  return out;
}
function buildContext(input) {
  const globals = filterGlobals(input.globals);
  const args = diffArgs(input.initialArgs, input.args);
  const ctx = {};
  if (typeof globals.theme === "string") ctx.theme = globals.theme;
  if (Object.keys(globals).length) ctx.globals = globals;
  if (input.viewport) ctx.viewport = { width: Math.round(input.viewport.width), height: Math.round(input.viewport.height) };
  if (Object.keys(args).length) ctx.args = args;
  return ctx;
}
function sameCommit(a, b) {
  if (!a || !b) return true;
  const n = Math.min(a.length, b.length);
  return n >= 4 && a.slice(0, n) === b.slice(0, n);
}
function compactArgs(args, max = 80) {
  if (!args) return "";
  const parts = Object.entries(args).map(([k, v]) => {
    let s;
    try {
      s = typeof v === "string" ? v : JSON.stringify(v) ?? String(v);
    } catch {
      s = String(v);
    }
    return `${k}=${s.length > 24 ? `${s.slice(0, 23)}\u2026` : s}`;
  });
  const line = parts.join(", ");
  return line.length > max ? `${line.slice(0, max - 1)}\u2026` : line;
}
function noteCounts(threads) {
  const m = /* @__PURE__ */ new Map();
  const bump = (id, key) => {
    const c = m.get(id) ?? { todo: 0, check: 0 };
    c[key]++;
    m.set(id, c);
  };
  for (const t of threads) {
    if (t.status === "resolved") continue;
    const key = t.status === "fixed" ? "check" : "todo";
    bump(t.storyId, key);
    const cut = t.storyId.indexOf("--");
    if (cut > 0) bump(t.storyId.slice(0, cut), key);
  }
  return m;
}

// src/shared/hotkeys.ts
var DEFAULT_HOTKEYS = { pin: "alt+c", region: "alt+b", layer: "alt+l", drawer: "alt+p", help: "?", freeze: "alt+i" };
var ALT_PREFIX = /^(?:alt|option|opt|⌥)\+?/;
function splitSpec(spec) {
  const raw = spec.trim().toLowerCase().replace(/\s+/g, "");
  return { raw, alt: ALT_PREFIX.test(raw), key: raw.replace(ALT_PREFIX, "") };
}
function chordLabel(alt, key) {
  const shown = key.length === 1 ? key.toUpperCase() : key;
  return alt ? `\u2325${shown}` : shown;
}
var warnedPlainKeys = /* @__PURE__ */ new Set();
function warnPlainKeyHotkey(userSpec, raw, withAlt) {
  if (!userSpec || withAlt || raw === "?" || !raw) return;
  if (warnedPlainKeys.has(raw)) return;
  warnedPlainKeys.add(raw);
  console.info(
    `[storybook-communicado] hotkey "${userSpec}" is a plain-key spec: plain keys collide with story interactions, so it fires with \u2325/Alt held \u2014 "${raw}" now means \u2325${raw.toUpperCase()}. Set parameters.communicado.hotkeys to "alt+${raw}" to make the intent explicit (this fires on the physical key via e.code, so macOS Option composition is fine).`
  );
}
var warnedDegenerateKeys = /* @__PURE__ */ new Set();
function noteDegenerateHotkey(userSpec, raw, fbKey, fbAlt) {
  if (!userSpec || warnedDegenerateKeys.has(raw)) return;
  warnedDegenerateKeys.add(raw);
  console.info(
    `[storybook-communicado] hotkey "${userSpec}" is degenerate (no key after the alt prefix / nothing but whitespace) \u2014 it now binds the DEFAULT ${chordLabel(fbAlt, fbKey)}. Set parameters.communicado.hotkeys to a full spec like "${fbAlt ? "alt+" : ""}${fbKey}" to make the binding explicit.`
  );
}
var isCollidable = (key) => /^[a-z0-9]$/.test(key);
function parseHotkey(spec, fallback) {
  const { raw, alt, key } = splitSpec(spec || fallback);
  warnPlainKeyHotkey(spec, raw, alt);
  if (!key) {
    const fb = splitSpec(fallback || "");
    if (fb.key) {
      const fbAlt = fb.alt || isCollidable(fb.key);
      noteDegenerateHotkey(spec, raw, fb.key, fbAlt);
      return { key: fb.key, alt: fbAlt };
    }
  }
  return { key: key || fallback, alt: alt || isCollidable(key) };
}
function isLetterSpecKey(key) {
  return key.length === 1 && key >= "a" && key <= "z";
}
function physicalLetter(e) {
  return e.code.startsWith("Key") ? e.code.slice(3).toLowerCase() : null;
}
function hotkeyMatches(e, spec) {
  const isLetterSpec = isLetterSpecKey(spec.key);
  const keyOk = isLetterSpec ? physicalLetter(e) === spec.key : e.key.toLowerCase() === spec.key;
  if (!keyOk || e.metaKey) return false;
  if (e.ctrlKey && e.getModifierState?.("AltGraph") !== true) return false;
  if (e.shiftKey && isLetterSpec) return false;
  return e.altKey === spec.alt;
}
function altMatches(e, spec) {
  if (hotkeyMatches(e, spec)) return true;
  if (e.shiftKey) return false;
  return !!e.altKey && !spec.alt && physicalLetter(e) === spec.key;
}
function isTypingTarget(t) {
  if (!(t instanceof HTMLElement)) return false;
  return t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable;
}
function hotkeyLabel(spec, fallback) {
  const { raw, alt, key } = splitSpec(spec ?? "");
  if (raw && key) return chordLabel(alt, key);
  if (!fallback) return "";
  const fb = splitSpec(fallback);
  return fb.key ? chordLabel(fb.alt, fb.key) : "";
}

// src/shared/types.ts
var MAX_BODY_CHARS = 64e3;
var ATTACHMENT_MIMES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
var MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024;

// src/shared/markdown.ts
function safeHref(raw) {
  const href = raw.trim();
  if (/^https?:\/\/[^\s]+$/i.test(href)) return href;
  if (/^[/?#]/.test(href) && !href.startsWith("//") && !/\s/.test(href)) return href;
  return null;
}
var MENTION2 = /@(?:\[([^\]\n]{1,80})\]|([\p{L}\p{N}._-]{1,80}))/uy;
var BARE_URL = /https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"\]]/y;
function parseInline(src) {
  const out = [];
  let text = "";
  const flush = () => {
    if (text) out.push({ type: "text", text });
    text = "";
  };
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === "\n") {
      flush();
      out.push({ type: "br" });
      i++;
      continue;
    }
    if (ch === "\\" && i + 1 < src.length && /[\\`*_[\]()]/.test(src[i + 1])) {
      text += src[i + 1];
      i += 2;
      continue;
    }
    if (ch === "`") {
      const end = src.indexOf("`", i + 1);
      if (end > i + 1) {
        flush();
        out.push({ type: "code", text: src.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    if ((ch === "*" || ch === "_") && src[i + 1] === ch) {
      const end = src.indexOf(ch + ch, i + 2);
      if (end > i + 2) {
        flush();
        out.push({ type: "strong", children: parseInline(src.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }
    if ((ch === "*" || ch === "_") && src[i + 1] !== ch && src[i + 1] !== " ") {
      const end = src.indexOf(ch, i + 1);
      const wordy = ch === "_" && (/\w/.test(src[i - 1] ?? "") || /\w/.test(src[end + 1] ?? ""));
      if (end > i + 1 && src[end - 1] !== " " && !wordy) {
        flush();
        out.push({ type: "em", children: parseInline(src.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }
    if (ch === "[") {
      const m = /^\[([^\]\n]+)\]\(([^)\s]+)\)/.exec(src.slice(i));
      if (m) {
        flush();
        const href = safeHref(m[2]);
        if (href) out.push({ type: "link", href, children: parseInline(m[1]) });
        else out.push({ type: "text", text: m[0] });
        i += m[0].length;
        continue;
      }
    }
    if (ch === "@" && !/[\p{L}\p{N}._@-]/u.test(src[i - 1] ?? "")) {
      MENTION2.lastIndex = i;
      const m = MENTION2.exec(src);
      const name = (m?.[1] ?? m?.[2])?.trim().replace(/[.\-_]+$/, "");
      if (m && name) {
        flush();
        out.push({ type: "mention", name });
        i += m[1] !== void 0 ? m[0].length : name.length + 1;
        continue;
      }
    }
    if (ch === "h" && !/\w/.test(src[i - 1] ?? "")) {
      BARE_URL.lastIndex = i;
      const m = BARE_URL.exec(src);
      if (m) {
        flush();
        out.push({ type: "link", href: m[0], children: [{ type: "text", text: m[0] }] });
        i += m[0].length;
        continue;
      }
    }
    text += ch;
    i++;
  }
  flush();
  return out;
}
var LIST_ITEM = /^\s{0,3}(?:([-*+])|(\d{1,9})[.)])\s+(.*)$/;
function parseMarkdown(input) {
  const lines = String(input ?? "").replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let para = [];
  const endPara = () => {
    if (para.length) blocks.push({ type: "paragraph", children: parseInline(para.join("\n")) });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = /^\s{0,3}(```|~~~)\s*([\w+-]*)\s*$/.exec(line);
    if (fence) {
      endPara();
      const body = [];
      for (i++; i < lines.length && !lines[i].trimStart().startsWith(fence[1]); i++) body.push(lines[i]);
      blocks.push({ type: "code", ...fence[2] ? { lang: fence[2] } : {}, text: body.join("\n") });
      continue;
    }
    const item = LIST_ITEM.exec(line);
    if (item) {
      endPara();
      const ordered = !item[1];
      const items = [];
      let cur = item[3];
      for (i++; i < lines.length; i++) {
        const next = LIST_ITEM.exec(lines[i]);
        if (next && !next[1] === ordered) {
          items.push(parseInline(cur));
          cur = next[3];
        } else if (lines[i].trim() && /^\s+/.test(lines[i])) {
          cur += "\n" + lines[i].trim();
        } else break;
      }
      items.push(parseInline(cur));
      i--;
      blocks.push({ type: "list", ordered, items });
      continue;
    }
    if (!line.trim()) endPara();
    else para.push(line);
  }
  endPara();
  return blocks;
}
function markdownToText(text) {
  const flat = (nodes) => nodes.map((n) => "children" in n ? flat(n.children) : n.type === "br" ? " " : n.type === "mention" ? `@${n.name}` : n.text).join("");
  return parseMarkdown(text).map((b) => b.type === "paragraph" ? flat(b.children) : b.type === "code" ? b.text : b.items.map(flat).join(" ")).join(" ").replace(/\s+/g, " ").trim();
}

// src/shared/author.ts
function authorHue(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = h * 31 + name.charCodeAt(i) | 0;
  return Math.abs(h) % 360;
}
function authorColor(name) {
  return `hsl(${authorHue(name)} 70% 45%)`;
}
function authorInitials(name) {
  const words = name.trim().split(/[\s._-]+/).filter(Boolean);
  if (!words.length) return "?";
  return (words.length === 1 ? words[0][0] : words[0][0] + words[words.length - 1][0]).toUpperCase();
}

export {
  THREADS_CHANGED,
  FOCUS_THREAD,
  THREAD_FOCUSED,
  RECALL_THREAD,
  THREAD_RECALLED,
  UI_COMMAND,
  PINS_STATE,
  TOGGLE_THREADS_PANEL,
  THREAD_SELECTED,
  UI_STATE,
  CONTEXT_STATE,
  API_BASE,
  AUTHOR_KEY,
  REQUEST_AUTHOR,
  AUTHOR_SET,
  THEME_STATE,
  threadPath,
  apiFetch,
  apiSend,
  apiHealthy,
  uploadAttachment,
  editComment,
  rejectThread,
  repinThread,
  fetchAuthors,
  registerAuthor,
  isTempId,
  discard,
  applyOutbox,
  loadOutbox,
  saveOutbox,
  onOutboxChange,
  tempThreadId,
  queueOp,
  isNetworkError,
  flushOutbox,
  parseMentions,
  mentionsName,
  knownAuthors,
  activeMention,
  insertMention,
  mentionCandidates,
  MAX_BODY_CHARS,
  ATTACHMENT_MIMES,
  MAX_ATTACHMENT_BYTES,
  buildContext,
  sameCommit,
  compactArgs,
  noteCounts,
  parseMarkdown,
  markdownToText,
  DEFAULT_HOTKEYS,
  parseHotkey,
  hotkeyMatches,
  altMatches,
  isTypingTarget,
  hotkeyLabel,
  authorColor,
  authorInitials
};
