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

// src/shared/mode.ts
async function probeMode() {
  try {
    const res = await fetch(`${API_BASE}/health`, { cache: "no-store" });
    if (!res.ok) return "down";
    const body = await res.json();
    return body?.ok === true ? "dev" : "down";
  } catch {
    return "down";
  }
}

// src/shared/types.ts
var MAX_BODY_CHARS = 64e3;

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
  probeMode,
  MAX_BODY_CHARS
};
