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
function openCounts(threads) {
  const m = /* @__PURE__ */ new Map();
  for (const t of threads) {
    if (t.status === "resolved" || t.status === "fixed" || t.status === "rejected") continue;
    m.set(t.storyId, (m.get(t.storyId) ?? 0) + 1);
    const cut = t.storyId.indexOf("--");
    if (cut > 0) {
      const parent = t.storyId.slice(0, cut);
      m.set(parent, (m.get(parent) ?? 0) + 1);
    }
  }
  return m;
}

export {
  filterGlobals,
  diffArgs,
  buildContext,
  sameCommit,
  compactArgs,
  openCounts
};
