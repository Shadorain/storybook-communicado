// src/shared/events.ts
var THREADS_CHANGED = "communicado/threads-changed";
var FOCUS_THREAD = "communicado/focus-thread";
var THREAD_FOCUSED = "communicado/thread-focused";
var TOGGLE_LAYER = "communicado/toggle-layer";
var RECALL_THREAD = "communicado/recall-thread";
var THREAD_RECALLED = "communicado/thread-recalled";
var LAYER_STATE = "communicado/layer-state";
var UI_COMMAND = "communicado/ui-command";
var TOGGLE_THREADS_PANEL = "communicado/toggle-threads-panel";
var UI_STATE = "communicado/ui-state";
var CONTEXT_STATE = "communicado/context-state";
var API_BASE = "/communicado/api";

// src/shared/outbox.ts
var OUTBOX_KEY = "communicado:outbox";
var TEMP_PREFIX = "tmp-";
var isTempId = (id) => id.startsWith(TEMP_PREFIX);
function enqueue(queue, op) {
  return [...queue, op];
}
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
function nextOp(queue) {
  return queue[0];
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
        comments: op.input.comments,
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
      op.kind === "comment" ? { ...t, updatedAt: op.at, comments: [...t.comments, { id: op.id, author: op.author, body: op.body, createdAt: op.at }] } : { ...t, updatedAt: op.at, status: op.status }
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
  saveOutbox(enqueue(loadOutbox(), full));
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
  const tid = encodeURIComponent(op.threadId);
  const res = op.kind === "create" ? await req("/threads", "POST", op.input) : op.kind === "comment" ? await req(`/threads/${tid}/comments`, "POST", { body: op.body, author: op.author, createdAt: op.at }) : await req(`/threads/${tid}`, "PATCH", { status: op.status, statusAuthor: op.author });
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
    for (let op = nextOp(loadOutbox()); op; op = nextOp(loadOutbox())) {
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

export {
  THREADS_CHANGED,
  FOCUS_THREAD,
  THREAD_FOCUSED,
  TOGGLE_LAYER,
  RECALL_THREAD,
  THREAD_RECALLED,
  LAYER_STATE,
  UI_COMMAND,
  TOGGLE_THREADS_PANEL,
  UI_STATE,
  CONTEXT_STATE,
  API_BASE,
  OUTBOX_KEY,
  TEMP_PREFIX,
  isTempId,
  enqueue,
  remapThreadId,
  settle,
  discard,
  nextOp,
  applyOutbox,
  loadOutbox,
  saveOutbox,
  onOutboxChange,
  tempThreadId,
  queueOp,
  isNetworkError,
  OfflineError,
  flushOutbox
};
