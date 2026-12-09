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
function restoreSearch(t, opts) {
  const parts = [`path=/story/${encodeURIComponent(t.storyId)}`];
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

export {
  restoreSearch,
  unrestorable
};
