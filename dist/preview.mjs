import {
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
  altMatches,
  apiFetch,
  apiHealthy,
  apiSend,
  applyOutbox,
  authorColor,
  authorInitials,
  buildContext,
  editComment,
  fetchAuthors,
  hotkeyLabel,
  hotkeyMatches,
  insertMention,
  isNetworkError,
  isTempId,
  isTypingTarget,
  knownAuthors,
  loadOutbox,
  mentionCandidates,
  onOutboxChange,
  parseHotkey,
  parseMarkdown,
  queueOp,
  rejectThread,
  repinThread,
  tempThreadId,
  threadPath,
  uploadAttachment
} from "./chunk-FTXDN7XC.mjs";

// src/preview/index.ts
import React5 from "react";
import { createRoot } from "react-dom/client";
import { CURRENT_STORY_WAS_SET, DOCS_RENDERED } from "storybook/internal/core-events";

// src/preview/layer.tsx
import React4, { useCallback as useCallback5, useEffect as useEffect5, useMemo as useMemo2, useRef as useRef6, useState as useState7 } from "react";

// node_modules/@medv/finder/finder.js
var acceptedAttrNames = /* @__PURE__ */ new Set(["role", "name", "aria-label", "rel", "href"]);
function attr(name, value) {
  let nameIsOk = acceptedAttrNames.has(name);
  nameIsOk ||= name.startsWith("data-") && wordLike(name);
  let valueIsOk = wordLike(value) && value.length < 100;
  valueIsOk ||= value.startsWith("#") && wordLike(value.slice(1));
  return nameIsOk && valueIsOk;
}
function idName(name) {
  return wordLike(name);
}
function className(name) {
  return wordLike(name);
}
function tagName(name) {
  return true;
}
function finder(input, options) {
  if (input.nodeType !== Node.ELEMENT_NODE) {
    throw new Error(`Can't generate CSS selector for non-element node type.`);
  }
  if (input.tagName.toLowerCase() === "html") {
    return "html";
  }
  const defaults = {
    root: document.body,
    idName,
    className,
    tagName,
    attr,
    timeoutMs: 1e3,
    seedMinLength: 3,
    optimizedMinLength: 2,
    maxNumberOfPathChecks: Infinity
  };
  const startTime = /* @__PURE__ */ new Date();
  const config = { ...defaults, ...options };
  const rootDocument = findRootDocument(config.root, defaults);
  let foundPath;
  let count = 0;
  for (const candidate of search(input, config, rootDocument)) {
    const elapsedTimeMs = (/* @__PURE__ */ new Date()).getTime() - startTime.getTime();
    if (elapsedTimeMs > config.timeoutMs || count >= config.maxNumberOfPathChecks) {
      const fPath = fallback(input, rootDocument);
      if (!fPath) {
        throw new Error(`Timeout: Can't find a unique selector after ${config.timeoutMs}ms`);
      }
      return selector(fPath);
    }
    count++;
    if (unique(candidate, rootDocument)) {
      foundPath = candidate;
      break;
    }
  }
  if (!foundPath) {
    throw new Error(`Selector was not found.`);
  }
  const optimized = [
    ...optimize(foundPath, input, config, rootDocument, startTime)
  ];
  optimized.sort(byPenalty);
  if (optimized.length > 0) {
    return selector(optimized[0]);
  }
  return selector(foundPath);
}
function* search(input, config, rootDocument) {
  const stack = [];
  let paths = [];
  let current = input;
  let i = 0;
  while (current && current !== rootDocument) {
    const level = tie(current, config);
    for (const node of level) {
      node.level = i;
    }
    stack.push(level);
    current = current.parentElement;
    i++;
    paths.push(...combinations(stack));
    if (i >= config.seedMinLength) {
      paths.sort(byPenalty);
      for (const candidate of paths) {
        yield candidate;
      }
      paths = [];
    }
  }
  paths.sort(byPenalty);
  for (const candidate of paths) {
    yield candidate;
  }
}
function wordLike(name) {
  if (/^[a-z\-]{3,}$/i.test(name)) {
    const words = name.split(/-|[A-Z]/);
    for (const word of words) {
      if (word.length <= 2) {
        return false;
      }
      if (/[^aeiou]{4,}/i.test(word)) {
        return false;
      }
    }
    return true;
  }
  return false;
}
function tie(element, config) {
  const level = [];
  const elementId = element.getAttribute("id");
  if (elementId && config.idName(elementId)) {
    level.push({
      name: "#" + CSS.escape(elementId),
      penalty: 0
    });
  }
  for (let i = 0; i < element.classList.length; i++) {
    const name = element.classList[i];
    if (config.className(name)) {
      level.push({
        name: "." + CSS.escape(name),
        penalty: 1
      });
    }
  }
  for (let i = 0; i < element.attributes.length; i++) {
    const attr2 = element.attributes[i];
    if (config.attr(attr2.name, attr2.value)) {
      level.push({
        name: `[${CSS.escape(attr2.name)}="${CSS.escape(attr2.value)}"]`,
        penalty: 2
      });
    }
  }
  const tagName2 = element.tagName.toLowerCase();
  if (config.tagName(tagName2)) {
    level.push({
      name: tagName2,
      penalty: 5
    });
    const index2 = indexOf(element, tagName2);
    if (index2 !== void 0) {
      level.push({
        name: nthOfType(tagName2, index2),
        penalty: 10
      });
    }
  }
  const nth = indexOf(element);
  if (nth !== void 0) {
    level.push({
      name: nthChild(tagName2, nth),
      penalty: 50
    });
  }
  return level;
}
function selector(path) {
  let node = path[0];
  let query = node.name;
  for (let i = 1; i < path.length; i++) {
    const level = path[i].level || 0;
    if (node.level === level - 1) {
      query = `${path[i].name} > ${query}`;
    } else {
      query = `${path[i].name} ${query}`;
    }
    node = path[i];
  }
  return query;
}
function penalty(path) {
  return path.map((node) => node.penalty).reduce((acc, i) => acc + i, 0);
}
function byPenalty(a, b) {
  return penalty(a) - penalty(b);
}
function indexOf(input, tagName2) {
  const parent = input.parentNode;
  if (!parent) {
    return void 0;
  }
  let child = parent.firstChild;
  if (!child) {
    return void 0;
  }
  let i = 0;
  while (child) {
    if (child.nodeType === Node.ELEMENT_NODE && (tagName2 === void 0 || child.tagName.toLowerCase() === tagName2)) {
      i++;
    }
    if (child === input) {
      break;
    }
    child = child.nextSibling;
  }
  return i;
}
function fallback(input, rootDocument) {
  let i = 0;
  let current = input;
  const path = [];
  while (current && current !== rootDocument) {
    const tagName2 = current.tagName.toLowerCase();
    const index2 = indexOf(current, tagName2);
    if (index2 === void 0) {
      return;
    }
    path.push({
      name: nthOfType(tagName2, index2),
      penalty: NaN,
      level: i
    });
    current = current.parentElement;
    i++;
  }
  if (unique(path, rootDocument)) {
    return path;
  }
}
function nthChild(tagName2, index2) {
  if (tagName2 === "html") {
    return "html";
  }
  return `${tagName2}:nth-child(${index2})`;
}
function nthOfType(tagName2, index2) {
  if (tagName2 === "html") {
    return "html";
  }
  return `${tagName2}:nth-of-type(${index2})`;
}
function* combinations(stack, path = []) {
  if (stack.length > 0) {
    for (let node of stack[0]) {
      yield* combinations(stack.slice(1, stack.length), path.concat(node));
    }
  } else {
    yield path;
  }
}
function findRootDocument(rootNode, defaults) {
  if (rootNode.nodeType === Node.DOCUMENT_NODE) {
    return rootNode;
  }
  if (rootNode === defaults.root) {
    return rootNode.ownerDocument;
  }
  return rootNode;
}
function unique(path, rootDocument) {
  const css = selector(path);
  switch (rootDocument.querySelectorAll(css).length) {
    case 0:
      throw new Error(`Can't select any node with this selector: ${css}`);
    case 1:
      return true;
    default:
      return false;
  }
}
function* optimize(path, input, config, rootDocument, startTime) {
  if (path.length > 2 && path.length > config.optimizedMinLength) {
    for (let i = 1; i < path.length - 1; i++) {
      const elapsedTimeMs = (/* @__PURE__ */ new Date()).getTime() - startTime.getTime();
      if (elapsedTimeMs > config.timeoutMs) {
        return;
      }
      const newPath = [...path];
      newPath.splice(i, 1);
      if (unique(newPath, rootDocument) && rootDocument.querySelector(selector(newPath)) === input) {
        yield newPath;
        yield* optimize(newPath, input, config, rootDocument, startTime);
      }
    }
  }
}

// src/preview/hittest.ts
var OVERLAY_ATTR = "data-communicado-overlay";
function defaultGetRect(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}
function inOverlay(el) {
  return !!el && el.closest(`[${OVERLAY_ATTR}]`) != null;
}
var GreyedGate = class {
  has = /* @__PURE__ */ new WeakMap();
  deps;
  constructor(deps = {}) {
    this.deps = deps;
  }
  invalidate() {
    this.has = /* @__PURE__ */ new WeakMap();
  }
  /** True when scopeEl contains at least one non-overlay pe:none element
   *  (and is worth walking). */
  check(scopeEl) {
    const cached = this.has.get(scopeEl);
    if (cached !== void 0) return cached;
    let found = false;
    const pe = this.deps.getPointerEvents ?? ((el) => getComputedStyle(el).pointerEvents);
    for (const el of Array.from(scopeEl.querySelectorAll("*"))) {
      if (inOverlay(el)) continue;
      if (pe(el) === "none") {
        found = true;
        break;
      }
    }
    this.has.set(scopeEl, found);
    return found;
  }
};
function deepestGreyedAt(x, y, scopeEl, stack, deps = {}) {
  const getRect = deps.getRect ?? defaultGetRect;
  const pe = deps.getPointerEvents ?? ((el) => getComputedStyle(el).pointerEvents);
  const visible = deps.isVisible ?? ((el) => {
    const cs = getComputedStyle(el);
    return cs.display !== "none" && cs.visibility !== "hidden";
  });
  const stackSet = new Set(stack);
  const top = stack[0] ?? null;
  if (!top) return null;
  let best = null;
  let bestDepth = -1;
  let bestArea = Number.POSITIVE_INFINITY;
  const depthOf = (el) => {
    let d = 0;
    let cur = el;
    while (cur && cur !== scopeEl) {
      d++;
      cur = cur.parentElement;
    }
    return d;
  };
  for (const el of Array.from(scopeEl.querySelectorAll("*"))) {
    if (inOverlay(el)) continue;
    if (stackSet.has(el)) continue;
    if (!top.contains(el)) continue;
    const r = getRect(el);
    if (r.w < 1 || r.h < 1) continue;
    if (x < r.x || x >= r.x + r.w || y < r.y || y >= r.y + r.h) continue;
    if (pe(el) !== "none") continue;
    if (!visible(el)) continue;
    const depth = depthOf(el);
    const area = r.w * r.h;
    if (depth > bestDepth || depth === bestDepth && area < bestArea) {
      best = el;
      bestDepth = depth;
      bestArea = area;
    }
  }
  return best;
}
function isPinnableTarget(target, scopeEl) {
  return !!target && target !== scopeEl && scopeEl.contains(target);
}
function hitTest(x, y, scopeEl, gate, deps = {}) {
  const efp = deps.elementsFromPoint ?? ((px, py) => document.elementsFromPoint(px, py));
  const stack = efp(x, y).filter((el) => !inOverlay(el));
  const top = stack[0] ?? null;
  if (!gate.check(scopeEl)) return top;
  const greyed = deepestGreyedAt(x, y, scopeEl, stack, deps);
  return greyed ?? top;
}

// src/preview/anchor.ts
var FINGERPRINT_ATTRS = [
  "aria-label",
  "title",
  "placeholder",
  "alt",
  "name",
  "type",
  "href",
  "data-testid"
];
var TEXT_SIM_THRESHOLD = 0.6;
var IOU_THRESHOLD = 0.3;
var WIDTH_TOLERANCE = 2;
function normalizeText(s) {
  return s.replace(/\s+/g, " ").trim().toLowerCase();
}
function clip(s, max) {
  const t = s.trim();
  return t.length <= max ? t : `${t.slice(0, max - 1)}\u2026`;
}
function tokenJaccard(a, b) {
  const ta = new Set(normalizeText(a).split(" ").filter(Boolean));
  const tb = new Set(normalizeText(b).split(" ").filter(Boolean));
  if (ta.size === 0 && tb.size === 0) return 1;
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  return inter / (ta.size + tb.size - inter);
}
function iou(a, b) {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.w * a.h + b.w * b.h - inter;
  return union <= 0 ? 0 : inter / union;
}
function isSkippable(node) {
  return node instanceof HTMLElement && (inOverlay(node) || ["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE"].includes(node.tagName));
}
function collectTextNodes(root) {
  const out = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent || isSkippable(parent)) return NodeFilter.FILTER_REJECT;
      return normalizeText(node.data ?? "").length > 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    }
  });
  let current = walker.nextNode();
  while (current) {
    out.push(current);
    current = walker.nextNode();
  }
  return out;
}
function bboxOf(el, root) {
  const r = el.getBoundingClientRect();
  const rr = root.getBoundingClientRect();
  return {
    x: Math.round((r.left - rr.left) * 10) / 10,
    y: Math.round((r.top - rr.top) * 10) / 10,
    w: Math.round(r.width * 10) / 10,
    h: Math.round(r.height * 10) / 10
  };
}
function rootWidth(root) {
  return root.getBoundingClientRect().width;
}
function cssPath(el, root) {
  try {
    return finder(el, {
      root,
      idName: () => false,
      className: (name) => name.length > 3 && !name.startsWith("_") && !/(?:^|[-_])(?:css|scss|module)/.test(name)
    });
  } catch {
    return void 0;
  }
}
function extractTextQuote(el, textNodes) {
  let own = null;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let n = walker.nextNode();
  while (n) {
    if (normalizeText(n.data ?? "").length > 0) {
      own = n;
      break;
    }
    n = walker.nextNode();
  }
  if (!own) return void 0;
  const exact = normalizeText(own.data).slice(0, 80).trim();
  if (!exact) return void 0;
  const idx = textNodes.indexOf(own);
  const quote = { exact };
  if (idx > 0) quote.prefix = clip(normalizeText(textNodes[idx - 1].data), 24) || void 0;
  if (idx >= 0 && idx < textNodes.length - 1) {
    quote.suffix = clip(normalizeText(textNodes[idx + 1].data), 24) || void 0;
  }
  let occurrence = 0;
  for (const t of textNodes) {
    if (normalizeText(t.data).includes(exact)) {
      if (t === own) break;
      occurrence++;
    }
  }
  quote.occurrenceIndex = occurrence;
  return quote;
}
function extractFingerprint(el) {
  const attrs = [];
  for (const name of FINGERPRINT_ATTRS) {
    const v = el.getAttribute(name);
    if (v && v.trim()) attrs.push({ name, value: clip(v, 80) });
  }
  let neighborText;
  let sib = el.previousElementSibling;
  while (sib && !neighborText) {
    neighborText = clip(normalizeText(sib.textContent ?? ""), 60) || void 0;
    sib = sib.previousElementSibling;
  }
  if (!neighborText) {
    sib = el.nextElementSibling;
    while (sib && !neighborText) {
      neighborText = clip(normalizeText(sib.textContent ?? ""), 60) || void 0;
      sib = sib.nextElementSibling;
    }
  }
  const ownText = clip(normalizeText(el.textContent ?? ""), 60) || void 0;
  return { tag: el.tagName.toLowerCase(), attrs, neighborText, ownText };
}
function nthOfTag(el) {
  const parent = el.parentElement;
  if (!parent) return void 0;
  let n = 0;
  let total = 0;
  for (const child of parent.children) {
    if (child.tagName === el.tagName) {
      total++;
      if (child === el) n = total;
    }
  }
  return total > 1 ? n : void 0;
}
function formValue(el) {
  const input = el;
  if (typeof input.value !== "string" || !input.value) return void 0;
  const v = clip(input.value, 60);
  return input.type === "password" ? "\u2022".repeat(Math.min(8, input.value.length)) : v;
}
function formLabel(el) {
  const isFormControl = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || el instanceof HTMLButtonElement;
  if (!isFormControl) return void 0;
  try {
    if (el.id) {
      const lab = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      const t = lab?.textContent?.trim();
      if (t) return clip(t, 60);
    }
    const wrap = el.closest("label");
    const wt = wrap?.textContent?.trim();
    if (wt && !wt.includes(el.textContent?.trim() ?? "\0")) return clip(wt, 60);
    const lb = el.getAttribute("aria-labelledby");
    if (lb) {
      const t = document.getElementById(lb)?.textContent?.trim();
      if (t) return clip(t, 60);
    }
  } catch {
  }
  return void 0;
}
function captureAnchor(el, root) {
  const textNodes = collectTextNodes(root);
  const bbox = bboxOf(el, root);
  const classes = el.getAttribute("class");
  const context = {
    tag: el.tagName.toLowerCase(),
    role: el.getAttribute("role") ?? void 0,
    ariaLabel: el.getAttribute("aria-label") ?? void 0,
    text: clip(el.innerText ?? "", 120) || void 0,
    id: el.id || void 0,
    classes: classes ? clip(classes.replace(/\s+/g, " "), 120) || void 0 : void 0,
    testid: el.getAttribute("data-testid") ?? el.getAttribute("data-test") ?? el.getAttribute("data-test-id") ?? void 0,
    nth: nthOfTag(el),
    name: el.getAttribute("name") ?? void 0,
    value: formValue(el),
    placeholder: el.getAttribute("placeholder") ?? void 0,
    alt: el.getAttribute("alt") ?? void 0,
    label: formLabel(el),
    outerHTML: clip(el.outerHTML.replace(/\s+/g, " ").trim(), 200)
  };
  return {
    selector: {
      cssSelector: cssPath(el, root),
      textQuote: extractTextQuote(el, textNodes),
      fragment: { ...bbox }
    },
    fingerprint: extractFingerprint(el),
    context,
    bbox,
    captureViewportWidth: Math.round(rootWidth(root))
  };
}
function attrsMatch(cand, fp) {
  if (!fp.attrs?.length) return false;
  return fp.attrs.some(({ name, value }) => cand.getAttribute(name) === value);
}
function scoreCandidate(cand, ann, root) {
  const fp = ann.fingerprint;
  const wantTag = fp?.tag ?? ann.context.tag;
  if (cand.tagName.toLowerCase() !== wantTag) return false;
  const textOk = !!ann.context.text && tokenJaccard(cand.innerText ?? "", ann.context.text) >= TEXT_SIM_THRESHOLD;
  const attrOk = !!fp && attrsMatch(cand, fp);
  if (!textOk && !attrOk) return false;
  const widthNow = rootWidth(root);
  if (Math.abs(widthNow - ann.captureViewportWidth) <= WIDTH_TOLERANCE) {
    if (iou(bboxOf(cand, root), ann.bbox) < IOU_THRESHOLD) return false;
  }
  return true;
}
function textQuoteGate(bboxNow, bboxThen, widthNow, widthThen) {
  if (Math.abs(widthNow - widthThen) > WIDTH_TOLERANCE) return true;
  return iou(bboxNow, bboxThen) >= IOU_THRESHOLD;
}
function fingerprintOwnTextOk(candidateText, recordedOwnText) {
  if (recordedOwnText === void 0) return true;
  return clip(normalizeText(candidateText ?? ""), 60) === recordedOwnText;
}
function findByTextQuote(ann, root) {
  const q = ann.selector.textQuote;
  if (!q?.exact) return null;
  const norm = (s) => normalizeText(s);
  const all = collectTextNodes(root);
  const matches = [];
  for (const t of all) {
    if (norm(t.data).includes(norm(q.exact))) matches.push(t);
  }
  if (matches.length === 0) return null;
  const pick = typeof q.occurrenceIndex === "number" && q.occurrenceIndex < matches.length ? matches[q.occurrenceIndex] : matches[0];
  let chosen = pick;
  if (matches.length > 1 && (q.prefix || q.suffix)) {
    const i = all.indexOf(pick);
    const prev = i > 0 ? norm(all[i - 1].data) : "";
    const next = i >= 0 && i < all.length - 1 ? norm(all[i + 1].data) : "";
    const prefixOk = !q.prefix || prev.endsWith(norm(q.prefix)) || prev.includes(norm(q.prefix));
    const suffixOk = !q.suffix || next.startsWith(norm(q.suffix)) || next.includes(norm(q.suffix));
    if (!prefixOk || !suffixOk) {
      for (const m of matches) {
        if (m === pick) continue;
        const j = all.indexOf(m);
        const p = j > 0 ? norm(all[j - 1].data) : "";
        const s = j >= 0 && j < all.length - 1 ? norm(all[j + 1].data) : "";
        if ((!q.prefix || p.endsWith(norm(q.prefix))) && (!q.suffix || s.startsWith(norm(q.suffix)))) {
          chosen = m;
          break;
        }
      }
    }
  }
  let el = chosen.parentElement;
  if (!el || inOverlay(el)) return null;
  const wantTag = ann.fingerprint?.tag ?? ann.context.tag;
  let hops = 0;
  while (el && el !== root && el.tagName.toLowerCase() !== wantTag && hops < 3) {
    el = el.parentElement;
    hops++;
  }
  if (!el || el === root || inOverlay(el)) return null;
  return el;
}
function findByFingerprint(ann, root) {
  const fp = ann.fingerprint;
  if (!fp?.attrs?.length) return null;
  for (const { name, value } of fp.attrs) {
    if (name === "name" || name === "type" || name === "href" || name === "src") continue;
    try {
      const hits = root.querySelectorAll(`[${name}="${CSS.escape(value)}"]`);
      for (const hit of hits) {
        if (inOverlay(hit)) continue;
        if (hit.tagName.toLowerCase() === fp.tag) return hit;
      }
    } catch {
    }
  }
  if (fp.neighborText) {
    const needle = normalizeText(fp.neighborText);
    for (const t of collectTextNodes(root)) {
      if (normalizeText(t.data).includes(needle.slice(0, 24))) {
        const parent = t.parentElement;
        if (!parent || inOverlay(parent)) continue;
        let el = parent;
        let hops = 0;
        while (el && el !== root && el.tagName.toLowerCase() !== fp.tag && hops < 3) {
          el = el.parentElement;
          hops++;
        }
        if (!el || el === root || el.tagName.toLowerCase() !== fp.tag || inOverlay(el)) continue;
        const idAttr = fp.attrs.find((a) => a.name === "id" || a.name === "data-testid");
        if (idAttr && el.getAttribute(idAttr.name) !== idAttr.value) continue;
        if (fp.ownText !== void 0 && fingerprintOwnTextOk(el.textContent, fp.ownText) === false) continue;
        if (!ann.bbox || !textQuoteGate(bboxOf(el, root), ann.bbox, rootWidth(root), ann.captureViewportWidth)) continue;
        return el;
      }
    }
  }
  return null;
}
function resolveAnchor(ann, root) {
  if (ann.selector.cssSelector) {
    try {
      const cand = root.querySelector(ann.selector.cssSelector);
      if (cand && !inOverlay(cand) && scoreCandidate(cand, ann, root)) {
        return { element: cand, status: "resolved" };
      }
    } catch {
    }
  }
  const byText = findByTextQuote(ann, root);
  if (byText && textQuoteGate(bboxOf(byText, root), ann.bbox, rootWidth(root), ann.captureViewportWidth)) {
    return { element: byText, status: "approx" };
  }
  const byAttr = findByFingerprint(ann, root);
  if (byAttr) return { element: byAttr, status: "approx" };
  return { element: null, status: "unanchored" };
}

// src/preview/content.tsx
import React, { createContext, useContext, useRef, useState } from "react";
function Inline({ nodes }) {
  return /* @__PURE__ */ React.createElement(React.Fragment, null, nodes.map((n, i) => {
    switch (n.type) {
      case "text":
        return /* @__PURE__ */ React.createElement(React.Fragment, { key: i }, n.text);
      case "code":
        return /* @__PURE__ */ React.createElement("code", { key: i }, n.text);
      case "strong":
        return /* @__PURE__ */ React.createElement("strong", { key: i }, /* @__PURE__ */ React.createElement(Inline, { nodes: n.children }));
      case "em":
        return /* @__PURE__ */ React.createElement("em", { key: i }, /* @__PURE__ */ React.createElement(Inline, { nodes: n.children }));
      case "link":
        return /* @__PURE__ */ React.createElement("a", { key: i, href: n.href, target: "_blank", rel: "noopener noreferrer" }, /* @__PURE__ */ React.createElement(Inline, { nodes: n.children }));
      case "br":
        return /* @__PURE__ */ React.createElement("br", { key: i });
      case "mention":
        return /* @__PURE__ */ React.createElement("span", { key: i, className: "communicado-mention" }, "@", n.name);
    }
  }));
}
function Block({ block }) {
  switch (block.type) {
    case "paragraph":
      return /* @__PURE__ */ React.createElement("p", null, /* @__PURE__ */ React.createElement(Inline, { nodes: block.children }));
    case "list": {
      const items = block.items.map((item, i) => /* @__PURE__ */ React.createElement("li", { key: i }, /* @__PURE__ */ React.createElement(Inline, { nodes: item })));
      return block.ordered ? /* @__PURE__ */ React.createElement("ol", null, items) : /* @__PURE__ */ React.createElement("ul", null, items);
    }
    case "code":
      return /* @__PURE__ */ React.createElement("pre", null, /* @__PURE__ */ React.createElement("code", null, block.text));
  }
}
function Markdown({ text }) {
  return /* @__PURE__ */ React.createElement("div", { className: "communicado-md" }, parseMarkdown(text).map((b, i) => /* @__PURE__ */ React.createElement(Block, { key: i, block: b })));
}
function Avatar({ name }) {
  return /* @__PURE__ */ React.createElement("span", { className: "communicado-avatar", style: { background: authorColor(name) }, "aria-hidden": "true" }, authorInitials(name));
}
var RELATIVE = new Intl.RelativeTimeFormat(void 0, { numeric: "auto", style: "short" });
function relativeTime(iso, now = Date.now()) {
  const s = Math.round((Date.parse(iso) - now) / 1e3);
  const abs = Math.abs(s);
  if (abs < 45) return "just now";
  if (abs < 3600) return RELATIVE.format(Math.round(s / 60), "minute");
  if (abs < 86400) return RELATIVE.format(Math.round(s / 3600), "hour");
  if (abs < 86400 * 30) return RELATIVE.format(Math.round(s / 86400), "day");
  return new Date(iso).toLocaleDateString();
}
var STATUS_TEXT = {
  open: "Open",
  fixed: "Ready to check",
  rejected: "Rejected",
  resolved: "Resolved"
};
function StatusDot({ status }) {
  return /* @__PURE__ */ React.createElement("span", { className: `communicado-status is-${status}` }, STATUS_TEXT[status]);
}
function Byline(props) {
  return /* @__PURE__ */ React.createElement("div", { className: "communicado-byline" }, /* @__PURE__ */ React.createElement(Avatar, { name: props.author }), /* @__PURE__ */ React.createElement("b", null, props.author), /* @__PURE__ */ React.createElement("span", { className: "communicado-grow", title: new Date(props.at).toLocaleString() }, relativeTime(props.at), props.edited && " \xB7 edited"), props.children);
}
function Attachments(props) {
  if (!props.items?.length) return null;
  return /* @__PURE__ */ React.createElement("div", { className: "communicado-attachments" }, props.items.map((a) => /* @__PURE__ */ React.createElement("a", { key: a.id, href: a.url, target: "_blank", rel: "noopener noreferrer" }, /* @__PURE__ */ React.createElement("img", { src: a.url, alt: "Attached screenshot", width: a.width, height: a.height, loading: "lazy" }))));
}
var AuthorsContext = createContext([]);
function MentionTextarea({ value, onValueChange, textareaRef, onKeyDown, ...rest }) {
  const authors = useContext(AuthorsContext);
  const own = useRef(null);
  const ref = textareaRef ?? own;
  const [active, setActive] = useState(null);
  const [index2, setIndex] = useState(0);
  const options = active ? mentionCandidates(authors, active.query) : [];
  const open = options.length > 0;
  const track = (el) => {
    setActive(activeMention(el.value, el.selectionStart));
    setIndex(0);
  };
  const choose = (name) => {
    const el = ref.current;
    if (!el || !active) return;
    const next = insertMention(el.value, el.selectionStart, active, name);
    onValueChange(next.text);
    setActive(null);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(next.caret, next.caret);
    });
  };
  return /* @__PURE__ */ React.createElement("div", { className: "communicado-mention-wrap" }, /* @__PURE__ */ React.createElement(
    "textarea",
    {
      ...rest,
      ref,
      value,
      "aria-autocomplete": "list",
      "aria-expanded": open,
      onChange: (e) => {
        onValueChange(e.target.value);
        track(e.target);
      },
      onClick: (e) => track(e.currentTarget),
      onBlur: () => setActive(null),
      onKeyDown: (e) => {
        if (open) {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setIndex((i) => (i + (e.key === "ArrowDown" ? 1 : options.length - 1)) % options.length);
            return;
          }
          if (e.key === "Enter" && !e.metaKey && !e.ctrlKey || e.key === "Tab") {
            e.preventDefault();
            choose(options[index2]);
            return;
          }
          if (e.key === "Escape") {
            e.stopPropagation();
            setActive(null);
            return;
          }
        }
        onKeyDown?.(e);
      }
    }
  ), open && /* @__PURE__ */ React.createElement("ul", { className: "communicado-mention-list", role: "listbox", "aria-label": "Mention someone" }, options.map((name, i) => /* @__PURE__ */ React.createElement(
    "li",
    {
      key: name,
      role: "option",
      "aria-selected": i === index2,
      className: i === index2 ? "is-active" : void 0,
      onMouseDown: (e) => {
        e.preventDefault();
        choose(name);
      }
    },
    /* @__PURE__ */ React.createElement(Avatar, { name }),
    name
  ))));
}

// src/preview/cards.tsx
import React2, { useCallback, useEffect, useLayoutEffect, useRef as useRef2, useState as useState2 } from "react";

// src/shared/describe.ts
function clip2(s, n) {
  const t = s.trim();
  return t.length > n ? `${t.slice(0, n)}\u2026` : t;
}
function elementSummary(ctx) {
  if (!ctx || !ctx.tag) return "(unknown element)";
  const parts = [ctx.tag];
  if (ctx.id) parts.push(`#${ctx.id}`);
  if (ctx.classes) {
    const classes = ctx.classes.split(/\s+/).filter(Boolean).slice(0, 3);
    if (classes.length) parts.push(classes.map((c) => `.${c}`).join(""));
  }
  if (ctx.nth && ctx.nth > 0) parts.push(`:nth(${ctx.nth})`);
  const attrs = [];
  if (ctx.testid) attrs.push(`testid=${ctx.testid}`);
  if (ctx.name) attrs.push(`name=${ctx.name}`);
  if (ctx.label) attrs.push(`label="${clip2(ctx.label, 30)}"`);
  if (ctx.placeholder) attrs.push(`placeholder="${clip2(ctx.placeholder, 30)}"`);
  if (ctx.alt) attrs.push(`alt="${clip2(ctx.alt, 30)}"`);
  if (ctx.value) attrs.push(`value="${clip2(ctx.value, 30)}"`);
  if (ctx.ariaLabel && !ctx.text) attrs.push(`aria-label="${clip2(ctx.ariaLabel, 30)}"`);
  if (attrs.length) parts.push(` [${attrs.join(" ")}]`);
  if (ctx.text) parts.push(` "${clip2(ctx.text.replace(/\s+/g, " "), 48)}"`);
  return `<${parts.join("")}>`;
}

// src/preview/dom.ts
import { addons } from "storybook/preview-api";
function channel() {
  return addons.getChannel();
}
function emit(event, payload) {
  try {
    channel().emit(event, payload);
  } catch {
  }
}
function readPref(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writePref(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
  }
}
var COMMENT_ORDER_KEY = "communicado:commentOrder";
var HINT_SEEN_KEY = "communicado:firstRunHintSeen";
var PINS_MODE_KEY = "communicado:pinsMode";
var storedAuthor = () => readPref(AUTHOR_KEY)?.trim() ?? "";
var getAuthor = () => storedAuthor() || "reviewer";
var newestFirstPref = () => readPref(COMMENT_ORDER_KEY) !== "oldest";
var saveNewestFirst = (v) => writePref(COMMENT_ORDER_KEY, v ? "newest" : "oldest");
function storedPinsMode() {
  const v = readPref(PINS_MODE_KEY);
  return v === "all" || v === "none" ? v : "active";
}
var savePinsMode = (m) => writePref(PINS_MODE_KEY, m);
var firstRunHintSeen = () => readPref(HINT_SEEN_KEY) === "1";
var dismissFirstRunHint = () => writePref(HINT_SEEN_KEY, "1");
var themeBase = null;
var themeListeners = /* @__PURE__ */ new Set();
function setThemeBase(base) {
  themeBase = base;
  themeListeners.forEach((l) => l());
}
function currentTheme() {
  return themeBase ?? (window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light");
}
function onThemeChange(l) {
  themeListeners.add(l);
  return () => themeListeners.delete(l);
}
function reviewRoot(docs) {
  const id = docs ? "storybook-docs" : "storybook-root";
  return document.getElementById(id) ?? document.body;
}
function embeddedStoryId(el) {
  const anchor = el.closest('[id^="anchor--"]');
  if (anchor) return anchor.id.replace(/^anchor--(primary--)?/, "");
  return el.closest('[id^="story--"]')?.id.replace(/^story--|(--primary)?-inner$|--primary$/g, "");
}
function clamp(v, min, max) {
  return Math.min(Math.max(v, min), max < min ? min : max);
}
function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
function inertOutside(keep) {
  const overlays = Array.from(document.querySelectorAll(`[${OVERLAY_ATTR}]`));
  const onPath = (el) => overlays.some((o) => el.contains(o)) || keep != null && el.contains(keep);
  const inerted = [];
  const walk = (parent) => {
    for (const child of Array.from(parent.children)) {
      if (onPath(child)) {
        if (!overlays.includes(child) && child !== keep) walk(child);
      } else if (!child.hasAttribute("inert")) {
        child.setAttribute("inert", "");
        inerted.push(child);
      }
    }
  };
  walk(document.body);
  return inerted;
}
function liftInert(els) {
  for (const el of els) el.removeAttribute("inert");
}

// src/preview/cards.tsx
function useClampedPosition(x, y) {
  const ref = useRef2(null);
  const [pos, setPos] = useState2({ left: x, top: y });
  const apply = useCallback(() => {
    const w = ref.current?.offsetWidth ?? 340;
    const h = ref.current?.offsetHeight ?? 260;
    setPos({
      left: clamp(x - w / 2, 8, window.innerWidth - w - 8),
      top: clamp(y - 40, 8, window.innerHeight - h - 8)
    });
  }, [x, y]);
  useLayoutEffect(apply, [apply]);
  useEffect(() => {
    window.addEventListener("resize", apply);
    return () => window.removeEventListener("resize", apply);
  }, [apply]);
  return { ref, style: pos };
}
function prettyName(name) {
  if (!name) return null;
  return /^[A-Za-z$_][A-Za-z0-9$_]?$/.test(name) ? null : name;
}
function SourceLine({ source }) {
  if (!source) return null;
  return /* @__PURE__ */ React2.createElement("div", null, /* @__PURE__ */ React2.createElement("b", null, "jsx:"), " ", source.file, source.line ? `:${source.line}` : "");
}
function useAttachments(onError) {
  const [items, setItems] = useState2([]);
  const [uploading, setUploading] = useState2(0);
  const [dragging, setDragging] = useState2(false);
  const input = useRef2(null);
  const add = (list) => {
    const all = Array.from(list);
    const files = all.filter((f) => ATTACHMENT_MIMES.includes(f.type));
    if (all.length && !files.length) onError("Only PNG, JPEG, WebP or GIF screenshots can be attached");
    for (const file of files) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        onError(`Screenshot too large (max ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB)`);
        continue;
      }
      setUploading((n) => n + 1);
      const reader = new FileReader();
      reader.onerror = () => {
        onError("Could not read that file");
        setUploading((n) => n - 1);
      };
      reader.onload = () => void uploadAttachment(file.name || "screenshot.png", String(reader.result)).then((a) => setItems((prev) => [...prev, a])).catch(
        (err) => onError(isNetworkError(err) ? "Offline \u2014 screenshots can't be attached until the server is back" : `Upload failed: ${err instanceof Error ? err.message : String(err)}`)
      ).finally(() => setUploading((n) => n - 1));
      reader.readAsDataURL(file);
    }
    return files.length > 0;
  };
  const hasFiles = (e) => Array.from(e.dataTransfer.types).includes("Files");
  return {
    items,
    ids: items.map((a) => a.id),
    uploading: uploading > 0,
    dragging,
    input,
    pick: () => input.current?.click(),
    onInput: (e) => {
      if (e.target.files) add(e.target.files);
      e.target.value = "";
    },
    onPaste: (e) => {
      if (e.clipboardData.files.length && add(e.clipboardData.files)) e.preventDefault();
    },
    dropProps: {
      onDragOver: (e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setDragging(true);
      },
      onDragLeave: () => setDragging(false),
      onDrop: (e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setDragging(false);
        add(e.dataTransfer.files);
      }
    },
    remove: (id) => setItems((prev) => prev.filter((a) => a.id !== id)),
    clear: () => setItems([])
  };
}
function ScreenshotButton({ files }) {
  return /* @__PURE__ */ React2.createElement(React2.Fragment, null, /* @__PURE__ */ React2.createElement("button", { type: "button", className: "communicado-btn is-small is-ghost", onClick: files.pick, disabled: files.uploading, title: "Attach a screenshot (or paste / drop one)" }, files.uploading ? "Uploading\u2026" : "+ Screenshot"), /* @__PURE__ */ React2.createElement("input", { ref: files.input, type: "file", accept: ATTACHMENT_MIMES.join(","), multiple: true, hidden: true, onChange: files.onInput }));
}
function PendingAttachments({ files }) {
  if (!files.items.length && !files.uploading) return null;
  return /* @__PURE__ */ React2.createElement("div", { className: "communicado-attachments", "aria-live": "polite" }, files.items.map((a) => /* @__PURE__ */ React2.createElement("span", { key: a.id, className: "communicado-thumb" }, /* @__PURE__ */ React2.createElement("img", { src: a.url, alt: "Attached screenshot" }), /* @__PURE__ */ React2.createElement("button", { className: "communicado-btn is-small", onClick: () => files.remove(a.id), "aria-label": "Remove screenshot" }, "\u2715"))), files.uploading && /* @__PURE__ */ React2.createElement("span", { className: "communicado-thumb is-uploading", role: "status" }, "Uploading\u2026"));
}
function ComposerCard(props) {
  const [body, setBody] = useState2("");
  const [discardArmed, setDiscardArmed] = useState2(false);
  const [localError, setLocalError] = useState2(null);
  const files = useAttachments(setLocalError);
  const { ref, style } = useClampedPosition(props.x, props.y);
  const canSubmit = !!body.trim() && body.length <= MAX_BODY_CHARS && !props.busy && !files.uploading;
  const submit = () => props.onSubmit(body, files.ids);
  const componentName2 = prettyName(props.component?.name);
  const error = localError ?? props.error;
  return /* @__PURE__ */ React2.createElement("div", { ref, className: `communicado-card communicado-composer${files.dragging ? " is-dropping" : ""}`, style, role: "dialog", "aria-label": "New note", ...files.dropProps }, /* @__PURE__ */ React2.createElement("div", { className: "communicado-card-header" }, /* @__PURE__ */ React2.createElement("span", { className: "communicado-grow" }, "New note"), /* @__PURE__ */ React2.createElement("span", { className: "communicado-chip" }, "<", props.context.tag, ">")), /* @__PURE__ */ React2.createElement("div", { className: "communicado-meta-rows" }, /* @__PURE__ */ React2.createElement("div", { className: "communicado-element-summary", title: props.context.outerHTML }, elementSummary(props.context)), componentName2 && /* @__PURE__ */ React2.createElement("div", null, /* @__PURE__ */ React2.createElement("b", null, componentName2), props.component?.key != null && ` key="${props.component.key}"`), /* @__PURE__ */ React2.createElement(SourceLine, { source: props.component?.source }), props.frozenView && !props.component && /* @__PURE__ */ React2.createElement("div", null, "\u2744 frozen capture (static, no live component data)")), error && /* @__PURE__ */ React2.createElement("div", { className: "communicado-status-banner is-error" }, error), discardArmed && body.trim() && /* @__PURE__ */ React2.createElement("div", { className: "communicado-status-banner", role: "status" }, "Press Esc again to discard this note."), /* @__PURE__ */ React2.createElement("div", { style: { padding: "8px 12px" } }, /* @__PURE__ */ React2.createElement(
    MentionTextarea,
    {
      className: "communicado-textarea",
      autoFocus: true,
      "aria-label": "Note",
      placeholder: "What's wrong here? @mention people; Markdown and screenshots work.",
      value: body,
      maxLength: MAX_BODY_CHARS,
      onPaste: files.onPaste,
      onValueChange: (text) => {
        setDiscardArmed(false);
        setLocalError(null);
        setBody(text);
        props.onDraftChange(text);
      },
      onKeyDown: (e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && canSubmit) {
          e.preventDefault();
          submit();
        }
        if (e.key === "Escape") {
          e.stopPropagation();
          if (body.trim() && !discardArmed) {
            setDiscardArmed(true);
            return;
          }
          props.onCancel();
        }
      }
    }
  ), /* @__PURE__ */ React2.createElement(PendingAttachments, { files }), body.length > MAX_BODY_CHARS - 2e3 && /* @__PURE__ */ React2.createElement("div", { className: "communicado-status-banner", style: { margin: "4px 0 0" } }, MAX_BODY_CHARS - body.length, " characters left")), /* @__PURE__ */ React2.createElement("div", { className: "communicado-reply-row" }, /* @__PURE__ */ React2.createElement(ScreenshotButton, { files }), /* @__PURE__ */ React2.createElement("span", { className: "communicado-grow communicado-byline" }, "\u2318/Ctrl+\u21B5"), /* @__PURE__ */ React2.createElement("button", { className: "communicado-btn is-ghost", onClick: props.onCancel }, "Cancel"), /* @__PURE__ */ React2.createElement("button", { className: "communicado-btn is-primary", disabled: !canSubmit, onClick: submit }, "Pin note")));
}
var ACTIONS = {
  open: [["Resolve", "resolved", "is-ok", "Resolve (reviewer-confirmed)"]],
  fixed: [["\u2713 Confirm", "resolved", "is-ok", "Confirm the fix: the agent addressed this and you verified it"]],
  rejected: [
    ["\u2713 Confirm", "resolved", "is-ok", "Confirm after all: you re-verified and accept the fix"],
    ["Reopen", "open", "is-danger", "Reopen: clears the rejection, back to open"]
  ],
  resolved: [["Reopen", "open", "is-danger", "Reopen"]]
};
function CommentView(props) {
  const c = props.comment;
  const [draft, setDraft] = useState2(null);
  const save = () => {
    if (draft === null || !draft.trim()) return;
    void props.onEdit(draft).then((ok) => ok && setDraft(null));
  };
  return /* @__PURE__ */ React2.createElement("div", { className: "communicado-comment" }, /* @__PURE__ */ React2.createElement(Byline, { author: c.author, at: c.createdAt, edited: !!c.editedAt }, props.mine && draft === null && /* @__PURE__ */ React2.createElement("button", { className: "communicado-btn is-small is-ghost communicado-comment-actions", onClick: () => setDraft(c.body) }, "Edit")), draft === null ? /* @__PURE__ */ React2.createElement(Markdown, { text: c.body }) : /* @__PURE__ */ React2.createElement("div", { style: { marginTop: 4 } }, /* @__PURE__ */ React2.createElement(
    MentionTextarea,
    {
      className: "communicado-textarea",
      autoFocus: true,
      "aria-label": "Edit comment",
      value: draft,
      maxLength: MAX_BODY_CHARS,
      onValueChange: setDraft,
      onKeyDown: (e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
        if (e.key === "Escape") {
          e.stopPropagation();
          setDraft(null);
        }
      }
    }
  ), /* @__PURE__ */ React2.createElement("div", { style: { display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 4 } }, /* @__PURE__ */ React2.createElement("button", { className: "communicado-btn is-small is-ghost", onClick: () => setDraft(null) }, "Cancel"), /* @__PURE__ */ React2.createElement("button", { className: "communicado-btn is-small is-primary", disabled: props.busy || !draft.trim(), onClick: save }, "Save"))), /* @__PURE__ */ React2.createElement(Attachments, { items: c.attachments }));
}
function ThreadCard(props) {
  const t = props.thread;
  const [replyBody, setReplyBody] = useState2("");
  const [rejecting, setRejecting] = useState2(false);
  const [localError, setLocalError] = useState2(null);
  const files = useAttachments(setLocalError);
  const [newestFirst, setNewestFirst] = useState2(newestFirstPref);
  const replyRef = useRef2(null);
  const { near } = props;
  const { ref, style } = useClampedPosition(near ? near.x + (near.x > window.innerWidth / 2 ? -120 : 120) : 40, near ? near.y : 60);
  const comp = t.component;
  const compName = prettyName(comp?.name);
  const me = storedAuthor();
  const prevCount = useRef2(t.comments.length);
  useEffect(() => {
    const grew = t.comments.length > prevCount.current;
    prevCount.current = t.comments.length;
    if (grew && newestFirst && ref.current) ref.current.scrollTop = 0;
  }, [t.comments.length, newestFirst, ref]);
  const toggleOrder = () => {
    saveNewestFirst(!newestFirst);
    setNewestFirst(!newestFirst);
  };
  const send = () => {
    if (!replyBody.trim() || props.busy || files.uploading) return;
    const go = rejecting ? props.onReject : props.onReply;
    void go(t, replyBody, files.ids).then((ok) => {
      if (!ok) return;
      setReplyBody("");
      setRejecting(false);
      files.clear();
    });
  };
  const error = localError ?? props.error;
  return /* @__PURE__ */ React2.createElement("div", { ref, className: `communicado-card${files.dragging ? " is-dropping" : ""}`, style, role: "dialog", "aria-label": `Note #${t.number}`, ...files.dropProps }, /* @__PURE__ */ React2.createElement("div", { className: "communicado-card-header" }, /* @__PURE__ */ React2.createElement("span", { className: "communicado-grow" }, "#", t.number), /* @__PURE__ */ React2.createElement(StatusDot, { status: t.status }), compName && /* @__PURE__ */ React2.createElement("span", { className: "communicado-chip" }, compName), t.transient && /* @__PURE__ */ React2.createElement("span", { className: "communicado-chip", title: "Pinned inside a frozen view; use the panel's view action to recall the exact state" }, "\u2744 frozen"), /* @__PURE__ */ React2.createElement(
    "button",
    {
      className: "communicado-btn is-small is-ghost",
      onClick: toggleOrder,
      title: newestFirst ? "Newest first; click for oldest first" : "Oldest first; click for newest first"
    },
    newestFirst ? "\u21C5 latest" : "\u21C5 oldest"
  ), /* @__PURE__ */ React2.createElement("button", { className: "communicado-btn is-small is-ghost", onClick: props.onClose, "aria-label": "Close" }, "\u2715")), /* @__PURE__ */ React2.createElement("div", { className: "communicado-meta-rows" }, t.story.importPath && /* @__PURE__ */ React2.createElement("div", null, t.story.title, "/", t.story.name, " \xB7 ", t.story.importPath), /* @__PURE__ */ React2.createElement(SourceLine, { source: comp?.source }), t.target.selector.cssSelector && /* @__PURE__ */ React2.createElement("div", null, t.target.selector.cssSelector)), props.unanchored && /* @__PURE__ */ React2.createElement("div", { className: "communicado-status-banner", role: "status", style: { display: "flex", alignItems: "center", gap: 8 } }, /* @__PURE__ */ React2.createElement("span", { className: "communicado-grow" }, "The pinned element isn't on this page anymore."), /* @__PURE__ */ React2.createElement("button", { className: "communicado-btn is-small", onClick: () => props.onRepin(t) }, "Re-attach")), (newestFirst ? [...t.comments].reverse() : t.comments).map((c) => /* @__PURE__ */ React2.createElement(CommentView, { key: c.id, comment: c, mine: !!me && c.author === me, busy: props.busy, onEdit: (body) => props.onEdit(t, c.id, body) })), error && /* @__PURE__ */ React2.createElement("div", { className: "communicado-status-banner is-error" }, error), /* @__PURE__ */ React2.createElement("div", { className: "communicado-reply-row", style: { flexDirection: "column" } }, /* @__PURE__ */ React2.createElement(
    MentionTextarea,
    {
      textareaRef: replyRef,
      className: "communicado-textarea",
      style: { minHeight: 40 },
      "aria-label": rejecting ? "Reason for rejecting" : "Reply",
      placeholder: rejecting ? "Why is the fix not accepted? (required)" : "Reply\u2026 (\u2318/Ctrl+\u21B5 sends, paste screenshots)",
      value: replyBody,
      maxLength: MAX_BODY_CHARS,
      onPaste: files.onPaste,
      onValueChange: (text) => {
        setLocalError(null);
        setReplyBody(text);
      },
      onKeyDown: (e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          send();
        }
        if (e.key === "Escape" && rejecting) {
          e.stopPropagation();
          setRejecting(false);
        }
      }
    }
  ), /* @__PURE__ */ React2.createElement(PendingAttachments, { files }), /* @__PURE__ */ React2.createElement("div", { style: { display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" } }, /* @__PURE__ */ React2.createElement(ScreenshotButton, { files }), /* @__PURE__ */ React2.createElement("span", { className: "communicado-grow" }), rejecting ? /* @__PURE__ */ React2.createElement(React2.Fragment, null, /* @__PURE__ */ React2.createElement("button", { className: "communicado-btn is-ghost", onClick: () => setRejecting(false) }, "Cancel"), /* @__PURE__ */ React2.createElement("button", { className: "communicado-btn is-danger", disabled: props.busy || !replyBody.trim(), onClick: send }, "Reject with reason")) : /* @__PURE__ */ React2.createElement(React2.Fragment, null, ACTIONS[t.status].map(([label, next, cls, title]) => /* @__PURE__ */ React2.createElement("button", { key: label, className: `communicado-btn ${cls}`, disabled: props.busy, onClick: () => props.onSetStatus(t, next), title }, label)), t.status === "fixed" && /* @__PURE__ */ React2.createElement(
    "button",
    {
      className: "communicado-btn is-danger",
      disabled: props.busy,
      onClick: () => {
        setRejecting(true);
        replyRef.current?.focus();
      },
      title: "Reject: explain why the fix is not accepted"
    },
    "Reject\u2026"
  ), /* @__PURE__ */ React2.createElement("button", { className: "communicado-btn is-primary", disabled: props.busy || !replyBody.trim() || files.uploading, onClick: send }, "Reply")))));
}
function HelpCard(props) {
  const rows = [
    ["pin", "pin an element (click it)"],
    ["region", "mark a region (drag)"],
    ...props.frozenView ? [["freeze", "freeze / thaw the current view \u2014 works without moving the mouse (catches hover-driven UI)"]] : [],
    ["layer", "show / hide pins"],
    ["drawer", "open the threads panel"]
  ];
  return /* @__PURE__ */ React2.createElement("div", { className: "communicado-card communicado-help" }, /* @__PURE__ */ React2.createElement("div", { className: "communicado-card-header" }, /* @__PURE__ */ React2.createElement("span", { className: "communicado-grow" }, "Notes shortcuts"), /* @__PURE__ */ React2.createElement("button", { className: "communicado-btn is-small", onClick: props.onClose }, "\u2715")), /* @__PURE__ */ React2.createElement("table", null, /* @__PURE__ */ React2.createElement("tbody", null, rows.map(([key, text]) => /* @__PURE__ */ React2.createElement("tr", { key }, /* @__PURE__ */ React2.createElement("td", null, /* @__PURE__ */ React2.createElement("span", { className: "communicado-kbd" }, hotkeyLabel(props.hotkeys[key], DEFAULT_HOTKEYS[key]))), /* @__PURE__ */ React2.createElement("td", null, text))), /* @__PURE__ */ React2.createElement("tr", null, /* @__PURE__ */ React2.createElement("td", null, /* @__PURE__ */ React2.createElement("span", { className: "communicado-kbd" }, "Esc")), /* @__PURE__ */ React2.createElement("td", null, "cancel / close")), /* @__PURE__ */ React2.createElement("tr", null, /* @__PURE__ */ React2.createElement("td", null, /* @__PURE__ */ React2.createElement("span", { className: "communicado-kbd" }, "\u2318/Ctrl+\u21B5")), /* @__PURE__ */ React2.createElement("td", null, "submit comment")))), /* @__PURE__ */ React2.createElement("div", { style: { padding: "0 12px 10px", fontSize: 11, color: "#64748b" } }, "Shortcuts are ", /* @__PURE__ */ React2.createElement("b", null, "Alt/\u2325-prefixed"), "; plain letters belong to the story. Customize via", " ", /* @__PURE__ */ React2.createElement("code", null, "parameters.communicado.hotkeys"), ". The toolbar buttons trigger the same actions; notes live in the Notes panel."));
}
function FirstRunHint(props) {
  return /* @__PURE__ */ React2.createElement("div", { className: "communicado-first-run", role: "note" }, /* @__PURE__ */ React2.createElement("span", null, props.pinKey ? /* @__PURE__ */ React2.createElement(React2.Fragment, null, /* @__PURE__ */ React2.createElement("span", { className: "communicado-kbd" }, props.pinKey), " or the") : "The", " ", /* @__PURE__ */ React2.createElement("b", null, "Comment"), " button to leave a note"), /* @__PURE__ */ React2.createElement("button", { className: "communicado-btn is-small is-ghost", onClick: props.onDismiss, "aria-label": "Dismiss" }, "\u2715"));
}

// src/preview/context.ts
import { addons as addons2 } from "storybook/preview-api";
import { GLOBALS_UPDATED, STORY_ARGS_UPDATED, STORY_RENDERED } from "storybook/internal/core-events";
var live = { storyId: "" };
var wired = false;
var lastSent = "";
function currentContext() {
  return buildContext({
    globals: live.globals,
    args: live.args,
    initialArgs: live.initialArgs,
    viewport: { width: window.innerWidth, height: window.innerHeight }
  });
}
function publish() {
  if (!live.storyId) return;
  const state = { storyId: live.storyId, context: currentContext() };
  const key = JSON.stringify(state);
  if (key === lastSent) return;
  lastSent = key;
  emit(CONTEXT_STATE, state);
}
function wire() {
  if (wired) return;
  wired = true;
  const ch = addons2.getChannel();
  ch.on(GLOBALS_UPDATED, (p) => {
    if (p?.globals) live.globals = p.globals;
    publish();
  });
  ch.on(STORY_ARGS_UPDATED, (p) => {
    if (p?.storyId === live.storyId && p.args) live.args = p.args;
    publish();
  });
  ch.on(STORY_RENDERED, publish);
  window.addEventListener("resize", publish);
}
function trackStoryContext(ctx) {
  wire();
  live.storyId = ctx.id ?? live.storyId;
  live.globals = ctx.globals;
  live.args = ctx.args;
  live.initialArgs = ctx.initialArgs;
  queueMicrotask(publish);
}
function trackDocsContext(globals, docsId) {
  wire();
  if (docsId) {
    live.storyId = docsId;
    live.args = void 0;
    live.initialArgs = void 0;
  }
  if (globals) live.globals = globals;
  queueMicrotask(publish);
}

// src/preview/fiber.ts
var COMPONENT_TAGS = /* @__PURE__ */ new Set([0, 1, 11, 14, 15, 16, 22]);
var INTERNAL_NAMES = /* @__PURE__ */ new Set([
  "ErrorBoundary",
  "DecorateFn",
  "WithCallback",
  "unboundStoryFn",
  "hookified",
  "playFunction",
  "storyFn",
  "StoryRender"
]);
function isAppComponentName(name) {
  if (INTERNAL_NAMES.has(name)) return false;
  return /^[A-Z]/.test(name);
}
function componentName(fiber) {
  const t = fiber.type;
  if (!t || typeof t === "string") return null;
  const name = t.displayName || t.name || (typeof t.render === "function" ? t.render.name : void 0);
  return typeof name === "string" && name ? name : null;
}
function fiberKeyOf(el) {
  for (const key of Object.keys(el)) {
    if (key.startsWith("__reactFiber$")) return key;
  }
  return null;
}
function closestFiber(el) {
  let node = el;
  const key0 = fiberKeyOf(el);
  if (key0) return el[key0];
  while (node && !fiberKeyOf(node)) node = node.parentElement;
  if (!node) return null;
  const key = fiberKeyOf(node);
  return key ? node[key] : null;
}
function react18Fallback(el) {
  try {
    const hook = window.__REACT_DEVTOOLS_GLOBAL_HOOK__;
    for (const renderer of hook?.renderers?.values() ?? []) {
      const found = renderer?.findFiberByHostInstance?.(el);
      if (found) return found;
    }
  } catch {
  }
  return null;
}
var STACK_FRAME_RE = /^\s*at\s+(?:(.+?)\s+\()?((?:https?|file):\/\/[^\s)]+):(\d+):(\d+)\)?\s*$/;
function parseStack(stack) {
  const frames = [];
  for (const line of stack.split("\n")) {
    const m = STACK_FRAME_RE.exec(line);
    if (!m) continue;
    frames.push({ name: m[1]?.trim() || void 0, file: m[2], line: Number(m[3]), column: Number(m[4]) });
  }
  return frames;
}
function isInternalFrame(frame) {
  return frame.file.includes("node_modules") || frame.file.includes("/sb-vite/");
}
function sourceFromStack(fiber, preferNamed) {
  const frames = parseStack(fiber._debugStack?.stack ?? "").filter((f) => !isInternalFrame(f));
  const chosen = (preferNamed ? frames.find((f) => f.name) : void 0) ?? frames[0];
  return chosen && { file: toRelativePath(chosen.file), line: chosen.line, column: chosen.column };
}
function toRelativePath(file) {
  try {
    return decodeURIComponent(new URL(file).pathname.replace(/^\//, ""));
  } catch {
    return file.split("?")[0] ?? file;
  }
}
var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function decodeVLQ(str) {
  const out = [];
  let shift = 0;
  let value = 0;
  for (const ch of str) {
    const d = B64.indexOf(ch);
    if (d < 0) throw new Error(`bad vlq char: ${ch}`);
    const cont = d & 32;
    value += (d & 31) << shift;
    shift += 5;
    if (!cont) {
      const neg = value & 1;
      value >>>= 1;
      out.push(neg ? -value : value);
      value = 0;
      shift = 0;
    }
  }
  return out;
}
function decodeMappings(mappings) {
  const lines = /* @__PURE__ */ new Map();
  let srcIdx = 0;
  let srcLine = 0;
  let srcCol = 0;
  const rows = mappings.split(";");
  for (let genLine = 0; genLine < rows.length; genLine++) {
    let genCol = 0;
    const segs = [];
    const row = rows[genLine] ?? "";
    if (row) {
      for (const seg of row.split(",")) {
        if (!seg) continue;
        const v = decodeVLQ(seg);
        genCol += v[0] ?? 0;
        if (v.length >= 4) {
          srcIdx += v[1] ?? 0;
          srcLine += v[2] ?? 0;
          srcCol += v[3] ?? 0;
          segs.push({ genCol, srcIdx, srcLine, srcCol });
        }
      }
    }
    if (segs.length) lines.set(genLine, segs);
  }
  return lines;
}
function mapPosition(lines, genLine, genCol) {
  const segs = lines.get(genLine);
  if (!segs) return null;
  let best = null;
  for (const s of segs) {
    if (s.genCol <= genCol) best = s;
    else break;
  }
  return best ? { line: best.srcLine + 1, column: best.srcCol + 1 } : null;
}
var smCache = /* @__PURE__ */ new Map();
function loadSourceMap(modulePath) {
  let p = smCache.get(modulePath);
  if (!p) {
    const attempt = (async () => {
      try {
        const url = typeof location !== "undefined" ? `${location.origin}/${modulePath}` : modulePath;
        const text = await (await fetch(url)).text();
        const m = /\/\/# sourceMappingURL=data:application\/json;base64,([A-Za-z0-9+/=]+)/.exec(text);
        if (!m?.[1]) return null;
        const map = JSON.parse(atob(m[1]));
        return map.mappings ? decodeMappings(map.mappings) : null;
      } catch {
        return null;
      }
    })();
    p = attempt.then(
      (v) => {
        if (v === null) smCache.delete(modulePath);
        return v;
      },
      () => {
        smCache.delete(modulePath);
        return null;
      }
    );
    smCache.set(modulePath, p);
  }
  return p;
}
function isLikelyAppSource(file) {
  return !file.startsWith("node_modules/") && !file.includes("/sb-vite/") && /\.(tsx?|jsx|mjs)$/.test(file);
}
async function correctSource(source) {
  if (!isLikelyAppSource(source.file)) return source;
  if (source.line == null || source.column == null) return source;
  try {
    const lines = await loadSourceMap(source.file);
    if (!lines) return source;
    const orig = mapPosition(lines, source.line - 1, source.column - 1);
    return orig ? { ...source, line: orig.line, column: orig.column } : source;
  } catch {
    return source;
  }
}
function summarizeProps(props) {
  if (!props) return void 0;
  const out = {};
  let count = 0;
  let visited = 0;
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith("_")) continue;
    if (count >= 8) break;
    if (++visited > 200) break;
    const s = propValueToString(value);
    if (s === null) continue;
    out[key] = s;
    count++;
  }
  return Object.keys(out).length ? out : void 0;
}
function propValueToString(value) {
  if (value === null) return "null";
  switch (typeof value) {
    case "string":
      return value.length <= 80 ? `"${value}"` : null;
    case "number":
    case "boolean":
      return String(value);
    default:
      return null;
  }
}
function inspectComponent(el) {
  try {
    return inspectComponentRaw(el);
  } catch {
    return null;
  }
}
function inspectComponentRaw(el) {
  if (el.closest?.("[data-communicado-frozen]")) return null;
  let fiber = closestFiber(el);
  if (!fiber) fiber = react18Fallback(el);
  if (!fiber) return null;
  const chain = [];
  let nearest = null;
  let cursor = fiber;
  let hops = 0;
  while (cursor && hops < 24) {
    if (COMPONENT_TAGS.has(cursor.tag ?? -1)) {
      const name2 = componentName(cursor);
      if (name2) {
        if (!nearest) nearest = cursor;
        if (isAppComponentName(name2)) {
          if (chain.length === 0 || chain[chain.length - 1] !== name2) chain.push(name2);
          if (chain.length >= 6) break;
        }
      }
    }
    cursor = cursor.return ?? null;
    hops++;
  }
  if (!nearest) return null;
  let name = componentName(nearest);
  let storyOwned = false;
  if (name && !isAppComponentName(name)) {
    name = "story render (Storybook wrapper)";
    storyOwned = true;
  }
  const source = sourceFromStack(fiber, true) ?? sourceFromStack(nearest, false) ?? fromDebugSourceObject(nearest);
  const ref = {
    name: name ?? void 0,
    chain: chain.slice().reverse(),
    // root-first, target last
    source,
    props: storyOwned ? void 0 : summarizeProps(nearest.memoizedProps),
    // React list key of the nearest component — the exact .map() item identity
    key: typeof nearest.key === "string" && nearest.key ? nearest.key : void 0
  };
  if (!ref.name && !ref.chain.length && !ref.source) return null;
  return ref;
}
function fromDebugSourceObject(fiber) {
  const ds = fiber._debugSource;
  if (!ds?.fileName) return void 0;
  return {
    file: toRelativePath(ds.fileName),
    line: ds.lineNumber,
    column: ds.columnNumber
  };
}

// src/preview/frozen.ts
import { useCallback as useCallback2, useEffect as useEffect2, useRef as useRef3, useState as useState3 } from "react";

// src/shared/recall.ts
function applyRecallScroll(snap, container, liveScroll) {
  const s = snap?.scroll;
  if (!s) return false;
  const x = Number(s.x);
  const y = Number(s.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const frozen = snap?.surface === "frozen";
  container.scrollLeft = Math.max(0, Math.round(frozen ? x : x - liveScroll.x));
  container.scrollTop = Math.max(0, Math.round(frozen ? y : y - liveScroll.y));
  return true;
}

// src/preview/api.ts
function asThread(body, what) {
  if (body && typeof body === "object" && "id" in body && typeof body.id === "string") return body;
  throw new Error(`communicado: malformed ${what} response (expected a thread document)`);
}
async function getThreads(storyId) {
  const body = await apiFetch(`/threads?storyId=${encodeURIComponent(storyId)}`);
  if (body && typeof body === "object" && "threads" in body && Array.isArray(body.threads)) return body.threads;
  throw new Error("communicado: malformed threads envelope (expected {threads: []})");
}
async function createThread(input) {
  return asThread(await apiSend("/threads", "POST", input), "createThread");
}
async function patchThread(thread, statusAuthor) {
  return asThread(await apiSend(threadPath(thread.id), "PATCH", { ...thread, statusAuthor }), "patchThread");
}
async function addComment(threadId, body, author, attachments = []) {
  const input = { id: uid("c"), body, author, ...attachments.length ? { attachments } : {} };
  return asThread(await apiSend(`${threadPath(threadId)}/comments`, "POST", input), "addComment");
}
async function postSnapshot(threadId, snapshot) {
  await apiSend(`${threadPath(threadId)}/snapshot`, "PUT", snapshot);
}
async function getSnapshot(threadId) {
  return await apiFetch(`${threadPath(threadId)}/snapshot`);
}

// src/preview/snapshot.ts
var CAP = 32768;
var MARK = "data-communicado-snap";
function stripSecretValueAttrs(el) {
  el.querySelectorAll("input[type=password], input[type=hidden]").forEach((n) => n.removeAttribute("value"));
}
function captureSnapshot(root, pinned) {
  const rect = root.getBoundingClientRect();
  if (pinned) {
    try {
      pinned.setAttribute(MARK, "1");
    } catch {
    }
  }
  const temp = root.cloneNode(true);
  if (pinned) {
    try {
      pinned.removeAttribute(MARK);
    } catch {
    }
  }
  stripSecretValueAttrs(temp);
  let html = temp.outerHTML;
  let clipped = false;
  if (html.length > CAP) {
    html = html.replace(/\sstyle="[^"]*"/g, "");
  }
  if (html.length > CAP) {
    html = html.slice(0, CAP);
    clipped = true;
  }
  return {
    format: "dom",
    html,
    clipped,
    capturedAt: (/* @__PURE__ */ new Date()).toISOString(),
    width: Math.max(1, Math.round(rect.width)),
    height: Math.max(1, Math.round(rect.height)),
    // The SB preview document is the scroller, not the story root, so record window scroll.
    scroll: { x: Math.max(0, Math.round(window.scrollX || 0)), y: Math.max(0, Math.round(window.scrollY || 0)) }
  };
}
var FROZEN_BUDGET = 9e4;
var byteLen = (() => {
  const enc = new TextEncoder();
  return (s) => enc.encode(s).length;
})();
var PORTAL_SKIP_TAGS = /* @__PURE__ */ new Set(["SCRIPT", "STYLE", "LINK", "META", "TITLE", "NOSCRIPT"]);
function opaqueBg(el) {
  const bg = getComputedStyle(el).backgroundColor;
  return bg && bg !== "transparent" && bg !== "rgba(0, 0, 0, 0)" ? bg : null;
}
function frozenBackground(liveRoot) {
  return opaqueBg(liveRoot) ?? opaqueBg(document.body) ?? opaqueBg(document.documentElement) ?? "#ffffff";
}
function stripDangerousAttrs(el) {
  const jsUrl = /^\s*javascript:/i;
  for (const attr2 of Array.from(el.attributes)) {
    if (/^on/i.test(attr2.name)) el.removeAttribute(attr2.name);
    else if ((attr2.name === "href" || attr2.name === "src") && jsUrl.test(attr2.value)) el.setAttribute(attr2.name, "#");
  }
}
function cleanCloneTree(root) {
  root.querySelectorAll("[data-communicado-overlay]").forEach((n) => n.remove());
  root.querySelectorAll("[inert]").forEach((n) => n.removeAttribute("inert"));
  if (root.hasAttribute("inert")) root.removeAttribute("inert");
  root.querySelectorAll("*").forEach(stripDangerousAttrs);
  stripDangerousAttrs(root);
}
function unsqueezeContainer(container, mustFit) {
  const deficit = mustFit.offsetWidth - container.clientWidth;
  if (deficit <= 0) return;
  const ownScrollbar = Math.max(0, container.offsetWidth - container.clientWidth);
  container.style.width = `${mustFit.offsetWidth + ownScrollbar}px`;
}
function buildFrozenContainer(liveRoot) {
  const container = document.createElement("div");
  container.setAttribute("data-communicado-frozen", "1");
  container.style.cssText = `position:fixed;inset:0;z-index:2147482000;pointer-events:auto;overflow:auto;background:${frozenBackground(liveRoot)};`;
  const stopDefault = (e) => {
    e.preventDefault();
  };
  container.addEventListener("pointerdown", stopDefault, true);
  container.addEventListener("mousedown", stopDefault, true);
  container.addEventListener("click", stopDefault, true);
  container.addEventListener(
    "focusin",
    (e) => {
      const t = e.target;
      if (t instanceof HTMLElement) t.blur();
    },
    true
  );
  return container;
}
function captureFrozenView(liveRoot) {
  const rect = liveRoot.getBoundingClientRect();
  const storyClone = liveRoot.cloneNode(true);
  cleanCloneTree(storyClone);
  storyClone.setAttribute("data-communicado-frozen-story", "1");
  storyClone.style.position = "absolute";
  storyClone.style.left = `${rect.left}px`;
  storyClone.style.top = `${rect.top}px`;
  storyClone.style.width = `${Math.max(1, liveRoot.clientWidth || Math.round(rect.width))}px`;
  storyClone.style.height = `${Math.max(1, rect.height)}px`;
  storyClone.style.margin = "0";
  const portals = [];
  for (const child of Array.from(document.body.children)) {
    if (!(child instanceof HTMLElement)) continue;
    if (child === liveRoot) continue;
    if (PORTAL_SKIP_TAGS.has(child.tagName)) continue;
    if (child.closest("[data-communicado-overlay]")) continue;
    if (child.closest("[data-communicado-frozen]")) continue;
    if (child.hasAttribute("aria-live") || child.hasAttribute("data-sb-error")) continue;
    if (child.id === "storybook-docs" || child.id === "storybook-highlights-root") continue;
    if ([...child.classList].some((c) => c.startsWith("sb-"))) continue;
    const cr = child.getBoundingClientRect();
    if (cr.width < 1 || cr.height < 1) continue;
    const pc = child.cloneNode(true);
    cleanCloneTree(pc);
    portals.push([child, pc]);
  }
  const container = buildFrozenContainer(liveRoot);
  container.appendChild(storyClone);
  for (const [, pc] of portals) container.appendChild(pc);
  document.body.appendChild(container);
  unsqueezeContainer(container, storyClone);
  copyDynamicState(liveRoot, storyClone);
  for (const [livePortal, pc] of portals) copyDynamicState(livePortal, pc);
  requestAnimationFrame(() => copyScroll(liveRoot, storyClone));
  return { container, storyClone, teardown: () => container.remove() };
}
function copyScroll(liveRoot, cloneRoot) {
  try {
    const filter = {
      acceptNode: (n) => n.closest?.("[data-communicado-overlay]") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    };
    const liveWalker = document.createTreeWalker(liveRoot, NodeFilter.SHOW_ELEMENT, filter);
    const cloneWalker = document.createTreeWalker(cloneRoot, NodeFilter.SHOW_ELEMENT);
    let a = liveWalker.nextNode();
    let b = cloneWalker.nextNode();
    while (a && b) {
      if (a.scrollTop > 0 || a.scrollLeft > 0) {
        try {
          b.scrollTop = a.scrollTop;
          b.scrollLeft = a.scrollLeft;
        } catch {
        }
      }
      a = liveWalker.nextNode();
      b = cloneWalker.nextNode();
    }
  } catch {
  }
}
function copyFormState(live2, clone) {
  try {
    if (live2 instanceof HTMLTextAreaElement && clone instanceof HTMLTextAreaElement) {
      clone.value = live2.value;
      clone.textContent = live2.value;
      return;
    }
    if (live2 instanceof HTMLSelectElement && clone instanceof HTMLSelectElement) {
      for (let i = 0; i < live2.options.length && i < clone.options.length; i++) {
        const lo = live2.options[i];
        const co = clone.options[i];
        co.selected = lo.selected;
        if (lo.selected) co.setAttribute("selected", "");
        else co.removeAttribute("selected");
      }
      if (!clone.multiple) clone.selectedIndex = live2.selectedIndex;
      return;
    }
    if (live2 instanceof HTMLInputElement && clone instanceof HTMLInputElement) {
      if (live2.type === "checkbox" || live2.type === "radio") {
        clone.checked = live2.checked;
        if (live2.checked) clone.setAttribute("checked", "");
        else clone.removeAttribute("checked");
        return;
      }
      if (live2.type === "file" || live2.type === "image") return;
      clone.value = live2.value;
      if (live2.type === "password" || live2.type === "hidden") {
        clone.removeAttribute("value");
        return;
      }
      clone.setAttribute("value", live2.value);
    }
  } catch {
  }
}
function copyCanvasBitmap(live2, clone) {
  if (!(live2 instanceof HTMLCanvasElement && clone instanceof HTMLCanvasElement)) return;
  clone.setAttribute("data-communicado-canvas", `${live2.width}x${live2.height}`);
  try {
    const ctx = clone.getContext("2d");
    if (ctx) ctx.drawImage(live2, 0, 0);
  } catch {
  }
}
function copyShadowRoot(live2, clone) {
  if (!(live2 instanceof HTMLElement && clone instanceof HTMLElement)) return;
  const liveShadow = live2.shadowRoot;
  if (!liveShadow || clone.shadowRoot) return;
  try {
    const cs = clone.attachShadow({ mode: "open" });
    for (const child of Array.from(liveShadow.childNodes)) {
      cs.appendChild(child.cloneNode(true));
    }
    cs.querySelectorAll("*").forEach(stripDangerousAttrs);
  } catch {
  }
}
function copyDynamicState(liveRoot, cloneRoot) {
  const walk = (liveParent, cloneParent) => {
    const liveKids = Array.from(liveParent.childNodes).filter(
      (n2) => !(n2 instanceof Element && n2.closest("[data-communicado-overlay]"))
    );
    const cloneKids = Array.from(cloneParent.childNodes);
    const n = Math.min(liveKids.length, cloneKids.length);
    for (let i = 0; i < n; i++) {
      const a = liveKids[i];
      const b = cloneKids[i];
      if (!(a instanceof Element && b instanceof Element)) continue;
      copyFormState(a, b);
      copyCanvasBitmap(a, b);
      copyShadowRoot(a, b);
      walk(a, b);
      if (a.shadowRoot && b.shadowRoot && a.shadowRoot.childNodes.length === b.shadowRoot.childNodes.length) {
        walk(a.shadowRoot, b.shadowRoot);
      }
    }
  };
  try {
    walk(liveRoot, cloneRoot);
  } catch {
  }
}
function captureFrozenSnapshot(mount, pinned) {
  const rect = mount.storyClone.getBoundingClientRect();
  let marked = false;
  if (pinned) {
    try {
      pinned.setAttribute(MARK, "1");
      marked = true;
    } catch {
    }
  }
  const temp = mount.container.cloneNode(true);
  if (marked) {
    try {
      pinned?.removeAttribute(MARK);
    } catch {
    }
  }
  let html = temp.outerHTML;
  if (byteLen(html) > FROZEN_BUDGET) {
    temp.querySelectorAll("[data-communicado-frozen-story] *").forEach((n) => {
      if (n instanceof HTMLElement) n.removeAttribute("style");
    });
    html = temp.outerHTML;
  }
  if (byteLen(html) > FROZEN_BUDGET) {
    while (byteLen(html) > FROZEN_BUDGET && temp.children.length > 1) {
      let drop = temp.lastElementChild;
      while (drop && (drop.matches(`[${MARK}]`) || drop.querySelector(`[${MARK}]`))) drop = drop.previousElementSibling;
      if (!drop || drop === temp.firstElementChild) break;
      drop.remove();
      html = temp.outerHTML;
    }
  }
  let clipped = false;
  if (byteLen(html) > FROZEN_BUDGET) {
    let cut = Math.floor(html.length * (FROZEN_BUDGET / byteLen(html)));
    while (cut > 0 && byteLen(html.slice(0, cut)) > FROZEN_BUDGET) cut -= 64;
    if (cut > 0 && cut < html.length) {
      const before = html.charCodeAt(cut - 1);
      if (before >= 55296 && before <= 56319) cut -= 1;
    }
    html = cut > 0 ? html.slice(0, cut) : "";
    clipped = true;
  }
  return {
    format: "dom",
    html,
    clipped,
    capturedAt: (/* @__PURE__ */ new Date()).toISOString(),
    width: Math.max(1, Math.round(rect.width)),
    height: Math.max(1, Math.round(rect.height)),
    surface: "frozen",
    // container scroll only — freeze-time window scroll is already in the clone's inline top
    scroll: { x: Math.max(0, Math.round(mount.container.scrollLeft || 0)), y: Math.max(0, Math.round(mount.container.scrollTop || 0)) }
  };
}
var DROP_TAGS = /* @__PURE__ */ new Set([
  "script",
  "style",
  "link",
  "base",
  "meta",
  "title",
  "noscript",
  "template",
  "iframe",
  "frame",
  "frameset",
  "object",
  "embed",
  "applet",
  "portal",
  "audio",
  "video",
  "source",
  "track",
  "math",
  "foreignobject",
  "animate",
  "animatemotion",
  "animatetransform",
  "set",
  "image",
  "feimage"
]);
var ALLOWED_TAGS = /* @__PURE__ */ new Set([
  "a",
  "abbr",
  "address",
  "article",
  "aside",
  "b",
  "bdi",
  "bdo",
  "blockquote",
  "br",
  "button",
  "canvas",
  "caption",
  "cite",
  "code",
  "col",
  "colgroup",
  "data",
  "dd",
  "del",
  "details",
  "dfn",
  "dialog",
  "div",
  "dl",
  "dt",
  "em",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "header",
  "hgroup",
  "hr",
  "i",
  "img",
  "input",
  "ins",
  "kbd",
  "label",
  "legend",
  "li",
  "main",
  "mark",
  "menu",
  "meter",
  "nav",
  "ol",
  "optgroup",
  "option",
  "output",
  "p",
  "pre",
  "progress",
  "q",
  "rp",
  "rt",
  "ruby",
  "s",
  "samp",
  "section",
  "select",
  "small",
  "span",
  "strong",
  "sub",
  "summary",
  "sup",
  "table",
  "tbody",
  "td",
  "textarea",
  "tfoot",
  "th",
  "thead",
  "time",
  "tr",
  "u",
  "ul",
  "var",
  "wbr",
  "svg",
  "g",
  "path",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "rect",
  "text",
  "tspan",
  "defs",
  "lineargradient",
  "radialgradient",
  "stop",
  "clippath",
  "mask",
  "pattern",
  "symbol",
  "use",
  "desc"
]);
var ALLOWED_ATTRS = /* @__PURE__ */ new Set([
  "class",
  "id",
  "style",
  "title",
  "role",
  "dir",
  "lang",
  "hidden",
  "alt",
  "width",
  "height",
  "type",
  "value",
  "placeholder",
  "checked",
  "disabled",
  "selected",
  "readonly",
  "multiple",
  "min",
  "max",
  "step",
  "rows",
  "cols",
  "name",
  "for",
  "open",
  "colspan",
  "rowspan",
  "span",
  "scope",
  "headers",
  "datetime",
  "label",
  "start",
  "reversed",
  "high",
  "low",
  "optimum",
  "viewbox",
  "xmlns",
  "d",
  "fill",
  "fill-rule",
  "fill-opacity",
  "clip-rule",
  "clip-path",
  "mask",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-dasharray",
  "stroke-dashoffset",
  "stroke-opacity",
  "stroke-miterlimit",
  "opacity",
  "transform",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "points",
  "offset",
  "stop-color",
  "stop-opacity",
  "gradientunits",
  "gradienttransform",
  "patternunits",
  "preserveaspectratio",
  "text-anchor",
  "dominant-baseline",
  "font-size",
  "font-family",
  "font-weight",
  "vector-effect",
  "shape-rendering"
]);
var UNSAFE_STYLE = /url\s*\(\s*(?!['"]?\s*(?:data:image\/|#))|expression\s*\(|@import|-moz-binding|behavior\s*:/i;
var URL_VALUED = /url\s*\(\s*(?!['"]?\s*#)/i;
function sameOriginImage(value) {
  if (/^\s*data:image\//i.test(value)) return true;
  if (typeof location === "undefined") return false;
  try {
    return new URL(value, location.href).origin === location.origin;
  } catch {
    return false;
  }
}
function attrAllowed(tag, name, value) {
  if (name.startsWith("aria-") || name.startsWith("data-") && name !== "data-communicado-overlay") return true;
  if (name === "src") return tag === "img" && sameOriginImage(value);
  if (name === "href" || name === "xlink:href") return tag === "use" && value.trim().startsWith("#");
  if (!ALLOWED_ATTRS.has(name)) return false;
  if (name === "style") return !UNSAFE_STYLE.test(value);
  if (name === "fill" || name === "stroke" || name === "clip-path" || name === "mask") return !URL_VALUED.test(value);
  return true;
}
function sanitizeRecalledTree(root) {
  for (const el of Array.from(root.querySelectorAll("*"))) {
    if (!root.contains(el)) continue;
    const tag = el.tagName.toLowerCase();
    if (DROP_TAGS.has(tag) || el.hasAttribute("data-communicado-overlay")) {
      el.remove();
      continue;
    }
    let node = el;
    if (!ALLOWED_TAGS.has(tag)) {
      node = el.ownerDocument.createElement("div");
      while (el.firstChild) node.appendChild(el.firstChild);
      for (const attr2 of Array.from(el.attributes)) node.setAttribute(attr2.name, attr2.value);
      el.parentNode?.replaceChild(node, el);
    }
    const nodeTag = node.tagName.toLowerCase();
    for (const attr2 of Array.from(node.attributes)) {
      if (!attrAllowed(nodeTag, attr2.name.toLowerCase(), attr2.value)) node.removeAttribute(attr2.name);
    }
  }
  stripSecretValueAttrs(root);
}
function parseRecalled(html) {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  sanitizeRecalledTree(tpl.content);
  return tpl.content;
}
function mountRecalledView(snap, liveRoot) {
  const rect = liveRoot.getBoundingClientRect();
  const container = buildFrozenContainer(liveRoot);
  const content = parseRecalled(snap.html);
  if (snap.surface === "frozen") {
    container.appendChild(content);
  } else {
    const holder = document.createElement("div");
    holder.style.cssText = `position:absolute;left:${rect.left}px;top:${rect.top}px;width:${Math.max(1, Math.round(snap.width || rect.width))}px;`;
    holder.appendChild(content);
    container.appendChild(holder);
  }
  document.body.appendChild(container);
  const storyClone = container.querySelector("[data-communicado-frozen-story]") ?? container.querySelector("#storybook-root") ?? container.firstElementChild ?? container;
  unsqueezeContainer(container, storyClone);
  return { container, storyClone, teardown: () => container.remove() };
}

// src/preview/frozen.ts
function useFrozenView(mountRef, deps) {
  const [frozen, setFrozen] = useState3(null);
  const frozenRef = useRef3(frozen);
  frozenRef.current = frozen;
  const veil = useRef3([]);
  const recallSeq = useRef3(0);
  const scrollRestored = useRef3(false);
  const d = useRef3(deps);
  d.current = deps;
  const lift = useCallback2(() => {
    liftInert(veil.current);
    veil.current = [];
  }, []);
  const drop = useCallback2(() => {
    mountRef.current?.teardown();
    mountRef.current = null;
    lift();
  }, [lift]);
  const install = useCallback2(
    (mount, state) => {
      mountRef.current = mount;
      lift();
      veil.current = inertOutside(mount.container);
      setFrozen(state);
    },
    [lift]
  );
  useEffect2(() => drop, [drop]);
  const exit = useCallback2(() => {
    drop();
    d.current.clearHint();
    if (frozenRef.current) setFrozen(null);
    d.current.resolveAll();
  }, [drop]);
  const toggleFreeze = useCallback2(() => {
    if (frozenRef.current?.kind === "freeze") return exit();
    drop();
    d.current.disarm();
    install(captureFrozenView(d.current.liveRoot()), { kind: "freeze" });
    d.current.showHint(d.current.freezeHint);
    d.current.resolveAll();
  }, [drop, exit, install]);
  const recall = useCallback2(
    async (threadId) => {
      const early = d.current.blocker();
      if (early) return d.current.showHint(early);
      d.current.disarm();
      const seq = ++recallSeq.current;
      scrollRestored.current = false;
      drop();
      setFrozen(null);
      const snap = await getSnapshot(threadId).catch(() => null);
      if (seq !== recallSeq.current) return;
      emit(THREAD_RECALLED, threadId);
      const late = d.current.blocker();
      if (late) return d.current.showHint(late);
      d.current.disarm();
      if (!snap?.html?.trim() || snap.clipped) {
        d.current.showHint("No recoverable snapshot for this thread \u2014 flashing the pin on the live view");
        d.current.onFallback(threadId);
        return;
      }
      drop();
      const mount = mountRecalledView(snap, d.current.liveRoot());
      const scroller = mount.container.querySelector(":scope > [data-communicado-frozen]") ?? mount.container;
      scrollRestored.current = applyRecallScroll(snap, scroller, { x: window.scrollX, y: window.scrollY });
      install(mount, { kind: "recall", threadId });
      d.current.showHint(d.current.recallHint(threadId));
      d.current.onRecalled(threadId);
      d.current.resolveAll();
    },
    [drop, install]
  );
  return { frozen, frozenRef, scrollRestored, toggleFreeze, recall, exit };
}

// src/preview/pick.ts
import { useCallback as useCallback3, useEffect as useEffect3, useRef as useRef4, useState as useState4 } from "react";
var CURSOR_CLASS = "communicado-cursor";
function usePickMode(opts) {
  const [mode, setMode] = useState4("idle");
  const [hoverBox, setHoverBox] = useState4(null);
  const [dragRect, setDragRect] = useState4(null);
  const modeRef = useRef4(mode);
  modeRef.current = mode;
  const dragStart = useRef4(null);
  const lastAct = useRef4(null);
  const pointerDown = useRef4(null);
  const optsRef = useRef4(opts);
  optsRef.current = opts;
  const enter = useCallback3((m) => {
    setMode(m);
    document.documentElement.classList.toggle(CURSOR_CLASS, m !== "idle");
  }, []);
  const exit = useCallback3(() => {
    setMode("idle");
    setHoverBox(null);
    setDragRect(null);
    dragStart.current = null;
    document.documentElement.classList.remove(CURSOR_CLASS);
  }, []);
  useEffect3(() => () => document.documentElement.classList.remove(CURSOR_CLASS), []);
  useEffect3(() => {
    if (mode === "idle") return void 0;
    const o = () => optsRef.current;
    let lastRaw = null;
    let lastFullAt = 0;
    const pick = (x, y, hit) => {
      const scope = o().hitScope();
      const target = hit ?? hitTest(x, y, scope, o().gate);
      if (!target) return;
      if (!isPinnableTarget(target, scope)) {
        o().onDeadClick();
        return;
      }
      const anchor = captureAnchor(target, o().captureRoot(target));
      o().onPick({ x, y, target: { kind: "pin", ...anchor }, element: target });
      exit();
    };
    const startDrag = (e) => {
      if (mode !== "region" || e.button !== 0 || e.target instanceof Element && inOverlay(e.target)) return;
      e.preventDefault();
      dragStart.current ??= { x: e.clientX, y: e.clientY };
    };
    const finishDrag = (x, y) => {
      const s = dragStart.current;
      if (!s) return;
      dragStart.current = null;
      setDragRect(null);
      const rect = { x: Math.min(s.x, x), y: Math.min(s.y, y), w: Math.abs(x - s.x), h: Math.abs(y - s.y) };
      if (rect.w < 8 || rect.h < 8) return;
      const rootRect = o().regionRoot().getBoundingClientRect();
      const fragment = {
        x: Math.round(rect.x - rootRect.left),
        y: Math.round(rect.y - rootRect.top),
        w: Math.round(rect.w),
        h: Math.round(rect.h)
      };
      o().onPick({
        x: rect.x + rect.w / 2,
        y: rect.y + 8,
        target: { kind: "region", selector: { fragment }, context: { tag: "region" }, bbox: fragment, captureViewportWidth: Math.round(rootRect.width) },
        element: null
      });
      exit();
    };
    const onClick = (e) => {
      if (mode !== "pin" || e.target instanceof Element && inOverlay(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      const la = lastAct.current;
      if (la && Math.abs(e.clientX - la.x) < 8 && Math.abs(e.clientY - la.y) < 8 && Date.now() - la.t < 50) return;
      pick(e.clientX, e.clientY);
    };
    const onPointerDown = (e) => {
      pointerDown.current = { x: e.clientX, y: e.clientY, t: Date.now(), pointerId: e.pointerId };
      startDrag(e);
    };
    const onPointerUp = (e) => {
      if (mode === "region") {
        if (dragStart.current && e.button === 0) finishDrag(e.clientX, e.clientY);
        return;
      }
      const d = pointerDown.current;
      pointerDown.current = null;
      if (!d || e.pointerId !== d.pointerId || e.button !== 0) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10 || Date.now() - d.t > 1e3) return;
      const el = hitTest(e.clientX, e.clientY, o().hitScope(), o().gate);
      if (!el?.matches(":disabled")) return;
      lastAct.current = { x: e.clientX, y: e.clientY, t: Date.now() };
      pick(e.clientX, e.clientY, el);
    };
    const onPointerCancel = () => {
      pointerDown.current = null;
      if (dragStart.current) {
        dragStart.current = null;
        setDragRect(null);
      }
    };
    const onMove = (e) => {
      if (mode === "pin") {
        const raw = document.elementFromPoint(e.clientX, e.clientY);
        if (raw === lastRaw && performance.now() - lastFullAt < 120) return;
        lastRaw = raw;
        lastFullAt = performance.now();
        const r = hitTest(e.clientX, e.clientY, o().hitScope(), o().gate)?.getBoundingClientRect();
        setHoverBox(r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null);
      } else if (dragStart.current) {
        const s = dragStart.current;
        setDragRect({ x: Math.min(s.x, e.clientX), y: Math.min(s.y, e.clientY), w: Math.abs(e.clientX - s.x), h: Math.abs(e.clientY - s.y) });
      }
    };
    const onMouseUp = (e) => {
      if (mode === "region" && dragStart.current) finishDrag(e.clientX, e.clientY);
    };
    const capture = { capture: true };
    document.addEventListener("click", onClick, capture);
    document.addEventListener("pointerdown", onPointerDown, capture);
    document.addEventListener("pointerup", onPointerUp, capture);
    document.addEventListener("pointercancel", onPointerCancel, capture);
    document.addEventListener("mousedown", startDrag, capture);
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onMouseUp);
    return () => {
      document.removeEventListener("click", onClick, capture);
      document.removeEventListener("pointerdown", onPointerDown, capture);
      document.removeEventListener("pointerup", onPointerUp, capture);
      document.removeEventListener("pointercancel", onPointerCancel, capture);
      document.removeEventListener("mousedown", startDrag, capture);
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onMouseUp);
    };
  }, [mode, exit]);
  return { mode, modeRef, enter, exit, hoverBox, dragRect };
}

// src/preview/pins.tsx
import React3, { useState as useState5 } from "react";

// src/shared/cascade.ts
var PIN_OFFSET_X = 4;
var PIN_OFFSET_Y = 26;
var MIN_POS = 2;
var PIN_SIZE = 26;
var SLOT_BUCKET = 12;
var CASCADE_STEP = 10;
function cascadeSlots(pins, vw, vh) {
  const maxX = Math.max(vw - PIN_SIZE, MIN_POS);
  const maxY = Math.max(vh - PIN_SIZE, MIN_POS);
  const clamp2 = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const slotCount = /* @__PURE__ */ new Map();
  return pins.map((p) => {
    let x = clamp2(p.x - PIN_OFFSET_X, MIN_POS, maxX);
    let y = clamp2(p.y - PIN_OFFSET_Y, MIN_POS, maxY);
    if (p.region) return { x, y };
    const key = `${Math.round(x / SLOT_BUCKET)}:${Math.round(y / SLOT_BUCKET)}`;
    const n = slotCount.get(key) ?? 0;
    slotCount.set(key, n + 1);
    if (n > 0) {
      x = x >= maxX - 0.5 ? Math.max(x - n * CASCADE_STEP, MIN_POS) : Math.min(x + n * CASCADE_STEP, maxX);
      y = y >= maxY - 0.5 ? Math.max(y - n * CASCADE_STEP, MIN_POS) : Math.min(y + n * CASCADE_STEP, maxY);
    }
    return { x, y };
  });
}

// src/preview/pins.tsx
var hasPin = (t) => t.pinned !== false && !!t.target;
function computePinViews(threads, anchors, root, opts) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const rootRect = root.getBoundingClientRect();
  const out = [];
  for (const t of threads) {
    if (opts.soloId && t.id !== opts.soloId) continue;
    const pin = t.target.kind === "region" ? null : anchors.get(t.id);
    let box;
    if (pin?.el) {
      const r = pin.el.getBoundingClientRect();
      box = { x: r.left, y: r.top, w: r.width, h: r.height };
    } else {
      const f = t.target.selector.fragment ?? t.target.bbox;
      box = { x: rootRect.left + f.x, y: rootRect.top + f.y, w: f.w, h: f.h };
    }
    if (opts.onlyInView && (box.y + box.h < 0 || box.y > vh || box.x + box.w < 0 || box.x > vw)) continue;
    const status = t.target.kind === "region" ? "resolved" : pin?.status ?? "unanchored";
    out.push({ thread: t, box, at: { x: 0, y: 0 }, status, el: pin?.el });
  }
  const slots = cascadeSlots(
    out.map((v) => ({ ...pinCorner(v), region: v.thread.target.kind === "region" })),
    vw,
    vh
  );
  out.forEach((v, i) => v.at = slots[i] ?? { x: 2, y: 2 });
  return out;
}
var PIN_SIZE2 = 26;
var CASCADE_DX = 4;
var CASCADE_DY = 26;
function clipRect(el) {
  for (let p = el?.parentElement; p && p !== document.body; p = p.parentElement) {
    const s = getComputedStyle(p);
    if (/(auto|scroll|hidden|clip)/.test(s.overflowX + s.overflowY)) {
      const r = p.getBoundingClientRect();
      return { left: Math.max(r.left, 0), top: Math.max(r.top, 0) };
    }
  }
  return { left: 0, top: 0 };
}
function pinCorner(v) {
  if (v.thread.target.kind === "region") return { x: v.box.x, y: v.box.y };
  const clip3 = clipRect(v.el ?? null);
  const x = v.box.x - PIN_SIZE2;
  const y = v.box.y - PIN_SIZE2;
  if (x < clip3.left || y < clip3.top) return { x: v.box.x, y: v.box.y };
  return { x: x + CASCADE_DX, y: y + CASCADE_DY };
}
function statusClasses(t, extra) {
  return [t.status !== "open" && `is-${t.status}`, ...extra].filter(Boolean).join(" ");
}
function openOnKey(e, open) {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    open();
  }
}
function Preview({ view }) {
  const t = view.thread;
  const first = t.comments[0];
  const replies = t.comments.length - 1;
  const left = clamp(view.at.x + 32, 8, window.innerWidth - 280);
  const top = clamp(view.at.y - 4, 8, window.innerHeight - 140);
  return /* @__PURE__ */ React3.createElement("div", { className: "communicado-pin-preview", style: { left, top }, role: "tooltip" }, first && /* @__PURE__ */ React3.createElement(Byline, { author: first.author, at: first.createdAt, edited: !!first.editedAt }, t.status !== "open" && /* @__PURE__ */ React3.createElement(StatusDot, { status: t.status })), /* @__PURE__ */ React3.createElement(Markdown, { text: first?.body ?? "" }), /* @__PURE__ */ React3.createElement("div", { className: "communicado-pin-preview-foot" }, "#", t.number, replies > 0 && ` \xB7 ${replies === 1 ? "1 reply" : `${replies} replies`}`, " \xB7 click to open"));
}
function PinMarkers(props) {
  const [hoverId, setHoverId] = useState5(null);
  const hovered = hoverId && hoverId !== props.activeId ? props.views.find((v) => v.thread.id === hoverId) : void 0;
  return /* @__PURE__ */ React3.createElement(React3.Fragment, null, props.views.map((view) => {
    const { thread: t, box, at, status } = view;
    const open = () => props.onOpen(t.id);
    const common = {
      onClick: open,
      onKeyDown: (e) => openOnKey(e, open),
      onMouseEnter: () => setHoverId(t.id),
      onMouseLeave: () => setHoverId((id) => id === t.id ? null : id),
      onFocus: () => setHoverId(t.id),
      onBlur: () => setHoverId((id) => id === t.id ? null : id),
      tabIndex: 0,
      role: "button"
    };
    const accent = { "--communicado-pin-accent": t.comments[0] ? authorColor(t.comments[0].author) : void 0 };
    if (t.target.kind === "region") {
      return /* @__PURE__ */ React3.createElement(
        "div",
        {
          key: t.id,
          ...common,
          className: `communicado-region ${statusClasses(t, [t.id === props.activeId && "is-active"])}`,
          style: {
            ...accent,
            left: clamp(box.x, 0, window.innerWidth - box.w),
            top: clamp(box.y, 0, window.innerHeight - box.h),
            width: box.w,
            height: box.h
          },
          "aria-label": `Open region note #${t.number} (${t.status})`
        },
        /* @__PURE__ */ React3.createElement("span", { className: "communicado-region-tag" }, "#", t.number)
      );
    }
    return /* @__PURE__ */ React3.createElement(
      "div",
      {
        key: t.id,
        ...common,
        className: `communicado-pin ${statusClasses(t, [status === "unanchored" && "is-unanchored", t.id === props.activeId && "is-active"])}`,
        style: { ...accent, left: at.x, top: at.y },
        "aria-label": `Open note #${t.number} (${t.status})${status === "unanchored" ? ", element not found" : ""}`
      },
      t.number
    );
  }), hovered && /* @__PURE__ */ React3.createElement(Preview, { view: hovered }));
}

// src/preview/story-meta.ts
var index = null;
async function loadIndex() {
  const candidates = /* @__PURE__ */ new Set([new URL("index.json", document.baseURI).href, new URL("/index.json", window.location.origin).href]);
  for (const url of candidates) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) continue;
      const body = await res.json();
      if (body && typeof body === "object" && "entries" in body) return body.entries;
    } catch {
    }
  }
  return null;
}
async function buildStoryRef(storyId, context = {}) {
  index ??= loadIndex();
  const entry = (await index)?.[storyId];
  const kind = entry?.type === "docs" ? "docs" : "story";
  return {
    storyId,
    title: context.title ?? entry?.title,
    name: context.name ?? entry?.name,
    url: new URL(`?path=/${kind}/${storyId}`, new URL(".", document.baseURI)).href,
    importPath: entry?.importPath,
    componentPath: entry?.componentPath
  };
}

// src/preview/styles.ts
var OVERLAY_CSS = `
.communicado-root {
  --c-accent: #029cfd;
  --c-accent-fg: #fff;
  --c-bg: #fff;
  --c-bg-subtle: #f6f9fc;
  --c-fg: #2e3438;
  --c-muted: #5c6870;
  --c-border: rgba(38, 85, 115, .15);
  --c-shadow: 0 1px 2px rgba(0, 0, 0, .06), 0 8px 24px rgba(0, 0, 0, .12);
  --c-open: #e69d00;
  --c-fixed: #029cfd;
  --c-rejected: #e0433b;
  --c-resolved: #7a8a96;
  --c-ok: #448028;
  --c-danger: #d43900;
  --c-focus: 0 0 0 2px var(--c-bg), 0 0 0 4px var(--c-accent);
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  pointer-events: none;
  font-family: "Nunito Sans", -apple-system, ".SFNSText-Regular", "San Francisco", BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif;
  font-size: 13px;
  line-height: 20px;
  color: var(--c-fg);
  -webkit-font-smoothing: antialiased;
}
.communicado-root.is-dark {
  --c-bg: #222425;
  --c-bg-subtle: #2b2d2e;
  --c-fg: #c9cdcf;
  --c-muted: #a3aab0;
  --c-border: rgba(255, 255, 255, .12);
  --c-shadow: 0 1px 2px rgba(0, 0, 0, .3), 0 8px 24px rgba(0, 0, 0, .45);
  --c-resolved: #8a969e;
  --c-ok: #6dba48;
  --c-danger: #ff6a4d;
}
.communicado-root * { box-sizing: border-box; }
.communicado-root button, .communicado-root textarea, .communicado-root input { font: inherit; color: inherit; }
.communicado-root :focus-visible { outline: none; box-shadow: var(--c-focus); }

/* z-stack: 10 passive overlays (pointer-events none so they never hide or
 * swallow a pin), 20 pins and regions, 25 hover preview, 30 invoked cards. */

/* ---------- pins ---------- */
.communicado-pin {
  --pin-bg: var(--communicado-pin-accent, var(--c-accent));
  position: fixed;
  z-index: 20;
  pointer-events: auto;
  min-width: 24px;
  height: 24px;
  padding: 0 7px;
  border-radius: 12px 12px 12px 4px;
  background: var(--pin-bg);
  color: #fff;
  font-size: 12px;
  font-weight: 800;
  line-height: 20px;
  text-align: center;
  cursor: pointer;
  border: 2px solid #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, .3);
  user-select: none;
  transition: transform .12s ease;
}
.communicado-pin::before {
  content: '';
  position: absolute;
  right: -5px;
  top: -5px;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  border: 2px solid #fff;
  background: var(--pin-status, transparent);
  display: var(--pin-status-display, none);
}
.communicado-pin.is-fixed { --pin-status: var(--c-fixed); --pin-status-display: block; }
.communicado-pin.is-rejected { --pin-status: var(--c-rejected); --pin-status-display: block; }
.communicado-pin.is-resolved { --pin-bg: var(--c-resolved); opacity: .8; }
.communicado-pin.is-unanchored { background: var(--c-bg); color: var(--c-muted); border: 2px dashed var(--c-resolved); }
.communicado-pin:hover { transform: scale(1.1); }
.communicado-pin.is-active { box-shadow: 0 0 0 2px var(--c-bg), 0 0 0 4px var(--pin-bg); }
.communicado-pin:not(.is-resolved):not(.is-unanchored)::after {
  content: '';
  position: absolute;
  inset: -2px;
  border-radius: inherit;
  animation: communicado-pin-pulse 2.4s ease-out 3;
  pointer-events: none;
}
@keyframes communicado-pin-pulse {
  0% { box-shadow: 0 0 0 0 var(--pin-bg); opacity: .5; }
  100% { box-shadow: 0 0 0 10px var(--pin-bg); opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .communicado-pin::after { animation: none !important; }
  .communicado-pin { transition: none; }
}

/* ---------- surfaces ---------- */
.communicado-card, .communicado-pin-preview, .communicado-first-run {
  background: var(--c-bg);
  color: var(--c-fg);
  border: 1px solid var(--c-border);
  border-radius: 8px;
  box-shadow: var(--c-shadow);
}
.communicado-card {
  position: fixed;
  z-index: 30;
  pointer-events: auto;
  width: 344px;
  max-height: 60vh;
  overflow: auto;
  overflow-anchor: none;
}
.communicado-pin-preview {
  position: fixed;
  z-index: 25;
  width: 272px;
  pointer-events: none;
  padding: 8px 12px;
}
.communicado-pin-preview .communicado-md { display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
.communicado-pin-preview-foot { margin-top: 4px; font-size: 12px; color: var(--c-muted); }

.communicado-byline { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--c-muted); }
.communicado-byline b { color: var(--c-fg); font-weight: 700; }
.communicado-byline .communicado-grow { flex: 1; }
.communicado-avatar {
  flex: none;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  color: #fff;
  font-size: 10px;
  font-weight: 800;
  line-height: 20px;
  text-align: center;
}
.communicado-status { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: var(--c-muted); }
.communicado-status::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--dot, var(--c-open)); }
.communicado-status.is-fixed { --dot: var(--c-fixed); }
.communicado-status.is-rejected { --dot: var(--c-rejected); }
.communicado-status.is-resolved { --dot: var(--c-resolved); }

.communicado-first-run {
  position: fixed;
  z-index: 10;
  right: 16px;
  bottom: 16px;
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 4px 4px 12px;
  font-size: 13px;
}

/* ---------- regions ---------- */
.communicado-region {
  position: fixed;
  z-index: 20;
  pointer-events: auto;
  border: 2px dashed var(--communicado-pin-accent, var(--c-accent));
  border-radius: 4px;
  cursor: pointer;
}
.communicado-region.is-resolved { border-color: var(--c-resolved); }
.communicado-region.is-active { border-style: solid; }
.communicado-region .communicado-region-tag {
  position: absolute;
  top: -22px;
  left: -2px;
  background: var(--communicado-pin-accent, var(--c-accent));
  color: #fff;
  font-size: 12px;
  font-weight: 800;
  line-height: 18px;
  padding: 0 8px;
  border-radius: 9px;
}
.communicado-region.is-resolved .communicado-region-tag { background: var(--c-resolved); }

/* ---------- pick mode ---------- */
.communicado-capture-hint {
  position: fixed;
  z-index: 10;
  top: 8px;
  left: 50%;
  transform: translateX(-50%);
  background: #2e3438;
  color: #fff;
  padding: 4px 16px;
  border-radius: 16px;
  font-size: 12px;
  font-weight: 700;
  pointer-events: none;
  box-shadow: var(--c-shadow);
}
.communicado-hover-box, .communicado-drag-rect {
  position: fixed;
  z-index: 10;
  border: 2px solid var(--c-accent);
  background: rgba(2, 156, 253, .08);
  border-radius: 4px;
  pointer-events: none;
}
html.communicado-cursor, html.communicado-cursor * { cursor: crosshair !important; }
.communicado-pick-bar {
  position: fixed;
  z-index: 30;
  top: 8px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 4px 4px 16px;
  border-radius: 20px;
  background: var(--c-bg);
  color: var(--c-fg);
  border: 1px solid var(--c-border);
  box-shadow: var(--c-shadow), 0 0 0 2px var(--c-accent);
  font-size: 13px;
  font-weight: 700;
  pointer-events: auto;
  white-space: nowrap;
}
.communicado-pick-bar, .communicado-pick-bar * { cursor: default !important; }
.communicado-pick-bar button { cursor: pointer !important; }

/* ---------- card parts ---------- */
.communicado-card-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--c-border);
  font-weight: 700;
}
.communicado-grow { flex: 1; min-width: 0; }
.communicado-chip {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  padding: 0 8px;
  border-radius: 10px;
  background: var(--c-bg-subtle);
  border: 1px solid var(--c-border);
  color: var(--c-muted);
  font-size: 11px;
  font-weight: 700;
  line-height: 18px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.communicado-meta-rows { padding: 8px 12px; border-bottom: 1px solid var(--c-border); }
.communicado-meta-rows div, .communicado-element-summary {
  font-family: ui-monospace, Menlo, Monaco, "Courier New", monospace;
  font-size: 11px;
  line-height: 16px;
  color: var(--c-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.communicado-meta-rows b { color: var(--c-fg); font-weight: 600; }

.communicado-comment { padding: 8px 12px; border-bottom: 1px solid var(--c-border); }
.communicado-comment:hover .communicado-comment-actions, .communicado-comment:focus-within .communicado-comment-actions { opacity: 1; }
.communicado-comment-actions { opacity: 0; transition: opacity .1s; }
.communicado-comment .communicado-md { margin-top: 4px; }

.communicado-md { overflow-wrap: anywhere; }
.communicado-md > * { margin: 0 0 4px; }
.communicado-md > *:last-child { margin-bottom: 0; }
.communicado-md ul { padding-left: 20px; list-style: disc; }
.communicado-md ol { padding-left: 20px; list-style: decimal; }
.communicado-md code { font-family: ui-monospace, Menlo, monospace; font-size: 12px; background: var(--c-bg-subtle); border: 1px solid var(--c-border); border-radius: 4px; padding: 0 4px; }
.communicado-md pre { font-family: ui-monospace, Menlo, monospace; font-size: 12px; background: var(--c-bg-subtle); border: 1px solid var(--c-border); border-radius: 4px; padding: 8px; overflow: auto; white-space: pre; }
.communicado-md pre code { border: none; padding: 0; background: none; }
.communicado-md a { color: var(--c-accent); }
.communicado-mention { display: inline-block; padding: 0 6px; border-radius: 10px; background: color-mix(in srgb, var(--c-accent) 16%, transparent); color: var(--c-accent); font-weight: 700; line-height: 18px; }
.communicado-mention-wrap { position: relative; width: 100%; }
.communicado-mention-list { margin: 4px 0 0; padding: 4px; list-style: none; background: var(--c-bg); border: 1px solid var(--c-border); border-radius: 8px; box-shadow: var(--c-shadow); max-height: 192px; overflow: auto; }
.communicado-mention-list li { display: flex; align-items: center; gap: 8px; padding: 4px 8px; border-radius: 4px; cursor: pointer; }
.communicado-mention-list li.is-active, .communicado-mention-list li:hover { background: var(--c-bg-subtle); }

.communicado-attachments { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.communicado-attachments a, .communicado-attachments .communicado-thumb { position: relative; display: block; }
.communicado-attachments img { display: block; max-width: 136px; max-height: 96px; border-radius: 4px; border: 1px solid var(--c-border); object-fit: cover; }
.communicado-thumb.is-uploading { display: flex; align-items: center; justify-content: center; width: 96px; height: 64px; border: 1px dashed var(--c-border); border-radius: 4px; font-size: 11px; color: var(--c-muted); }
.communicado-card.is-dropping { box-shadow: var(--c-shadow), 0 0 0 2px var(--c-accent); }
.communicado-thumb button { position: absolute; top: -8px; right: -8px; width: 20px; height: 20px; padding: 0; border-radius: 50%; }

.communicado-reply-row {
  display: flex;
  gap: 8px;
  padding: 8px 12px;
  border-top: 1px solid var(--c-border);
  position: sticky;
  bottom: 0;
  background: var(--c-bg);
}
.communicado-input, .communicado-textarea {
  width: 100%;
  border: 1px solid var(--c-border);
  border-radius: 4px;
  padding: 4px 8px;
  background: var(--c-bg);
  outline: none;
}
.communicado-textarea { min-height: 72px; resize: vertical; }
.communicado-input::placeholder, .communicado-textarea::placeholder { color: var(--c-muted); opacity: 1; }
.communicado-input:focus, .communicado-textarea:focus { border-color: var(--c-accent); box-shadow: 0 0 0 1px var(--c-accent); }

.communicado-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  padding: 0 12px;
  border: 1px solid var(--c-border);
  border-radius: 4px;
  background: transparent;
  color: var(--c-fg);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}
.communicado-btn:hover { background: var(--c-bg-subtle); }
.communicado-btn.is-primary { background: var(--c-accent); border-color: var(--c-accent); color: var(--c-accent-fg); }
.communicado-btn.is-primary:hover { filter: brightness(1.06); }
.communicado-btn.is-ghost { border-color: transparent; color: var(--c-muted); }
.communicado-btn.is-ghost:hover { color: var(--c-fg); }
.communicado-btn.is-danger { color: var(--c-danger); }
.communicado-btn.is-ok { color: var(--c-ok); }
.communicado-btn.is-small { height: 24px; padding: 0 8px; font-size: 11px; }
.communicado-btn:disabled, .communicado-btn.is-primary:disabled {
  background: var(--c-bg-subtle);
  border-color: var(--c-border);
  color: var(--c-muted);
  filter: none;
  cursor: default;
}

.communicado-status-banner { margin: 8px 12px; padding: 8px 12px; border-radius: 4px; font-size: 12px; border: 1px solid var(--c-border); background: var(--c-bg-subtle); }
.communicado-status-banner.is-error { color: var(--c-danger); }

/* ---------- help ---------- */
.communicado-help { left: 50%; bottom: 56px; transform: translateX(-50%); width: 320px; }
.communicado-help table { width: 100%; border-collapse: collapse; margin: 8px 12px; }
.communicado-help td { padding: 2px 0; font-size: 12px; color: var(--c-muted); }
.communicado-help td:first-child { width: 72px; }
.communicado-kbd {
  display: inline-block;
  min-width: 20px;
  padding: 0 4px;
  border: 1px solid var(--c-border);
  border-bottom-width: 2px;
  border-radius: 4px;
  background: var(--c-bg-subtle);
  font-family: ui-monospace, Menlo, monospace;
  font-size: 11px;
  font-weight: 700;
  line-height: 16px;
  text-align: center;
}

/* ---------- toast ---------- */
.communicado-toast {
  position: fixed;
  z-index: 10;
  top: 8px;
  right: 16px;
  pointer-events: none;
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: 384px;
  padding: 8px 12px;
  border-radius: 8px;
  background: var(--c-bg);
  color: var(--c-danger);
  border: 1px solid var(--c-border);
  box-shadow: var(--c-shadow);
  font-size: 12px;
  font-weight: 700;
}
.communicado-toast .communicado-btn { pointer-events: auto; }

/* ---------- flash highlight on the story element ---------- */
@keyframes communicado-flash {
  0% { box-shadow: 0 0 0 0 rgba(2, 156, 253, .55); }
  25% { box-shadow: 0 0 0 4px rgba(2, 156, 253, .35), 0 0 24px 4px rgba(2, 156, 253, .3); }
  100% { box-shadow: 0 0 0 16px rgba(2, 156, 253, 0), 0 0 40px 12px rgba(2, 156, 253, 0); }
}
[data-communicado-flash] { animation: communicado-flash 1.5s cubic-bezier(.16,.84,.44,1) 2 !important; }
`;
function injectOverlayCss() {
  if (document.getElementById("communicado-overlay-style")) return;
  const style = document.createElement("style");
  style.id = "communicado-overlay-style";
  style.textContent = OVERLAY_CSS;
  document.head.appendChild(style);
}

// src/preview/sync.ts
import { useCallback as useCallback4, useEffect as useEffect4, useMemo, useRef as useRef5, useState as useState6 } from "react";
var OFFLINE_ATTACHMENTS = "Offline \u2014 notes with screenshots can't be saved as Unsent; remove the screenshot or retry when the server is back";
var errorText = (e) => e instanceof Error ? e.message : String(e);
function useThreads(storyId) {
  const [apiOk, setApiOk] = useState6(null);
  const [serverThreads, setThreads] = useState6([]);
  const [outbox, setOutbox] = useState6(loadOutbox);
  const [error, setError] = useState6(null);
  const [busy, setBusy] = useState6(false);
  const threads = useMemo(() => applyOutbox(serverThreads, outbox, storyId).threads, [serverThreads, outbox, storyId]);
  const storyIdRef = useRef5(storyId);
  storyIdRef.current = storyId;
  const mounted = useRef5(true);
  const retryTimer = useRef5(void 0);
  const retryCount = useRef5(0);
  const fetchSeq = useRef5(0);
  useEffect4(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(retryTimer.current);
    };
  }, []);
  const refresh = useCallback4(async () => {
    const seq = ++fetchSeq.current;
    try {
      const list = await getThreads(storyIdRef.current);
      if (!mounted.current || seq !== fetchSeq.current) return;
      retryCount.current = 0;
      setThreads(list);
      setError(null);
    } catch (e) {
      if (!mounted.current || seq !== fetchSeq.current) return;
      if (retryCount.current < 5) {
        const delay = 400 * 2 ** retryCount.current++;
        clearTimeout(retryTimer.current);
        retryTimer.current = setTimeout(() => void refresh(), delay);
        return;
      }
      if (!isNetworkError(e)) setError(errorText(e));
    }
  }, []);
  useEffect4(() => {
    let alive = true;
    let attempt = 0;
    let timer;
    const settle = (ok) => {
      if (!alive) return;
      if (ok) {
        setApiOk(true);
        return;
      }
      if (attempt < 4) {
        timer = window.setTimeout(tryProbe, 400 * ++attempt);
        return;
      }
      setApiOk(false);
      attempt = 0;
      timer = window.setTimeout(tryProbe, 5e3);
    };
    const tryProbe = () => void apiHealthy().then(settle);
    tryProbe();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);
  useEffect4(() => {
    if (!apiOk) return;
    retryCount.current = 0;
    void refresh();
  }, [storyId, apiOk, refresh]);
  useEffect4(() => {
    const ch = channel();
    const onChange = (payload) => {
      if (!payload?.storyId || payload.storyId === storyIdRef.current) void refresh();
    };
    ch.on(THREADS_CHANGED, onChange);
    const offOutbox = onOutboxChange(() => {
      setOutbox(loadOutbox());
      void refresh();
    });
    return () => {
      ch.removeListener(THREADS_CHANGED, onChange);
      offOutbox();
    };
  }, [refresh]);
  const upsert = useCallback4((t) => setThreads((prev) => [t, ...prev.filter((p) => p.id !== t.id)]), []);
  const replace = useCallback4((t) => setThreads((prev) => prev.map((p) => p.id === t.id ? t : p)), []);
  const write = useCallback4(
    async (send, queue) => {
      setBusy(true);
      try {
        replace(await send());
        void refresh();
        return true;
      } catch (e) {
        if (queue && isNetworkError(e)) {
          queue();
          return true;
        }
        setError(isNetworkError(e) ? OFFLINE_ATTACHMENTS : errorText(e));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [refresh, replace]
  );
  const create = useCallback4(
    async (input, snapshot) => {
      setBusy(true);
      try {
        const created = await createThread(input);
        upsert(created);
        if (snapshot) void postSnapshot(created.id, snapshot).catch(() => void 0);
        void refresh();
        return created;
      } catch (e) {
        if (!isNetworkError(e)) throw e;
        if (input.comments.some((c) => c.attachments?.length)) throw new Error(OFFLINE_ATTACHMENTS);
        queueOp({ kind: "create", threadId: tempThreadId(), input });
        return null;
      } finally {
        setBusy(false);
      }
    },
    [refresh, upsert]
  );
  const reply = useCallback4(
    (thread, body, attachments = []) => {
      if (!body.trim()) return Promise.resolve(false);
      const author = getAuthor();
      const queue = attachments.length ? void 0 : () => void queueOp({ kind: "comment", threadId: thread.id, body, author });
      if (isTempId(thread.id) && queue) return queue(), Promise.resolve(true);
      return write(() => addComment(thread.id, body, author, attachments), queue);
    },
    [write]
  );
  const reject = useCallback4(
    (thread, body, attachments = []) => body.trim() ? write(() => rejectThread(thread.id, { author: getAuthor(), body, attachments })) : Promise.resolve(false),
    [write]
  );
  const editBody = useCallback4(
    (thread, commentId, body) => write(() => editComment(thread.id, commentId, getAuthor(), body)),
    [write]
  );
  const repin = useCallback4((threadId, target) => write(() => repinThread(threadId, target)), [write]);
  const setStatus = useCallback4(
    async (thread, status) => {
      const author = getAuthor();
      const queue = () => void queueOp({ kind: "status", threadId: thread.id, status, author });
      if (isTempId(thread.id)) return queue();
      const next = { ...thread, status, resolvedAt: status === "resolved" ? thread.resolvedAt ?? (/* @__PURE__ */ new Date()).toISOString() : void 0 };
      await write(() => patchThread(next, author), queue);
    },
    [write]
  );
  return { apiOk, threads, error, setError, busy, create, reply, reject, editBody, repin, setStatus };
}

// src/preview/layer.tsx
var HINT_MS = 2600;
var FLASH_MS = 3400;
var API_DOWN = "Notes API unreachable \u2014 is `storybook dev` running?";
var FINISH_COMPOSER = "Submit or cancel the open comment first (Esc)";
var CLOSE_CARD = "Close the open thread card first (Esc)";
var RECALL_READ_ONLY = "This is the recalled past \u2014 Esc to return to the live view";
function flash(el, center) {
  if (center) el.scrollIntoView({ block: "center", behavior: "smooth" });
  el.setAttribute("data-communicado-flash", "1");
  window.setTimeout(() => el.removeAttribute("data-communicado-flash"), FLASH_MS);
}
async function componentOf(el) {
  const raw = inspectComponent(el);
  if (!raw?.source) return raw;
  const source = await correctSource(raw.source);
  return source === raw.source ? raw : { ...raw, source };
}
function CommunicadoLayer({ storyId, title, name, hotkeys, frozenView = true, docs = false }) {
  const data = useThreads(storyId);
  const { apiOk, threads: allThreads } = data;
  const threads = useMemo2(() => allThreads.filter(hasPin), [allThreads]);
  const [people, setPeople] = useState7([]);
  useEffect5(() => {
    let live2 = true;
    fetchAuthors().then((names) => live2 && setPeople(names), () => void 0);
    return () => {
      live2 = false;
    };
  }, [allThreads]);
  const authors = useMemo2(() => knownAuthors(people, storedAuthor()), [people]);
  const [visible, setVisible] = useState7(true);
  const [composer, setComposer] = useState7(null);
  const [composerMeta, setComposerMeta] = useState7(null);
  const [activeThread, setActiveThread] = useState7(null);
  const [helpOpen, setHelpOpen] = useState7(false);
  const [pinsMode, setPinsModeState] = useState7(storedPinsMode);
  const setPinsMode = useCallback5((m) => {
    savePinsMode(m);
    setPinsModeState(m);
  }, []);
  useEffect5(() => emit(PINS_STATE, { mode: pinsMode }), [pinsMode]);
  const repinning = useRef6(null);
  const [repinNumber, setRepinNumber] = useState7(null);
  const [showFirstRun, setShowFirstRun] = useState7(() => !firstRunHintSeen());
  const [anchors, setAnchors] = useState7(/* @__PURE__ */ new Map());
  const [, setTick] = useState7(0);
  const rerender = useCallback5(() => setTick((n) => n + 1), []);
  const [hint, setHint] = useState7(null);
  const hintTimer = useRef6(void 0);
  const showHint = useCallback5((text) => {
    setHint(text);
    window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setHint(null), HINT_MS);
  }, []);
  const clearHint = useCallback5(() => {
    window.clearTimeout(hintTimer.current);
    setHint(null);
  }, []);
  useEffect5(() => () => window.clearTimeout(hintTimer.current), []);
  const composerRef = useRef6(composer);
  composerRef.current = composer;
  const activeThreadRef = useRef6(activeThread);
  activeThreadRef.current = activeThread;
  const draftBody = useRef6("");
  const discardArmed = useRef6(false);
  const draftId = useRef6(null);
  const hk = useMemo2(() => ({ ...DEFAULT_HOTKEYS, ...hotkeys || {} }), [hotkeys]);
  const keys = useMemo2(
    () => ({
      pin: parseHotkey(hk.pin, DEFAULT_HOTKEYS.pin),
      region: parseHotkey(hk.region, DEFAULT_HOTKEYS.region),
      layer: parseHotkey(hk.layer, DEFAULT_HOTKEYS.layer),
      drawer: parseHotkey(hk.drawer, DEFAULT_HOTKEYS.drawer),
      help: parseHotkey(hk.help, DEFAULT_HOTKEYS.help),
      freeze: parseHotkey(hk.freeze, DEFAULT_HOTKEYS.freeze)
    }),
    [hk]
  );
  const pinKey = hotkeys === false ? null : hotkeyLabel(hk.pin, DEFAULT_HOTKEYS.pin);
  const mountRef = useRef6(null);
  const liveRoot = useCallback5(() => reviewRoot(docs), [docs]);
  const activeRoot = useCallback5(() => mountRef.current?.storyClone ?? liveRoot(), [liveRoot]);
  const gate = useMemo2(() => new GreyedGate(), []);
  useEffect5(injectOverlayCss, []);
  const [theme, setTheme] = useState7(currentTheme);
  useEffect5(() => onThemeChange(() => setTheme(currentTheme())), []);
  const authorWaits = useRef6(/* @__PURE__ */ new Map());
  useEffect5(() => {
    const ch = channel();
    const onSet = (p) => {
      const id = p?.requestId;
      const done = id ? authorWaits.current.get(id) : void 0;
      if (!id || !done) return;
      authorWaits.current.delete(id);
      done(!!p.name);
    };
    ch.on(AUTHOR_SET, onSet);
    const waits = authorWaits.current;
    return () => {
      ch.removeListener(AUTHOR_SET, onSet);
      waits.forEach((done) => done(false));
      waits.clear();
    };
  }, []);
  const ensureAuthor = useCallback5(() => {
    if (storedAuthor()) return Promise.resolve(true);
    const requestId = uid("ask");
    return new Promise((resolve) => {
      authorWaits.current.set(requestId, resolve);
      emit(REQUEST_AUTHOR, { requestId });
    });
  }, []);
  const gated = (fn, cancelled) => async (...args) => await ensureAuthor() ? fn(...args) : cancelled;
  const pick = usePickMode({
    hitScope: () => mountRef.current?.container ?? liveRoot(),
    // body-portal clones (menus, tooltips) anchor to the frozen container
    captureRoot: (el) => {
      const m = mountRef.current;
      return m && !el.closest("[data-communicado-frozen-story]") && m.container.contains(el) ? m.container : activeRoot();
    },
    regionRoot: activeRoot,
    gate,
    onPick: (picked) => {
      const repinId = repinning.current;
      if (repinId) {
        repinning.current = null;
        if (picked.target.kind !== "pin") return;
        void data.repin(repinId, picked.target).then((ok) => ok && openThread(repinId));
        return;
      }
      setComposer(picked);
      setShowFirstRun(false);
      dismissFirstRunHint();
    },
    onDeadClick: () => showHint(docs ? "Click an element on the page to pin it" : "Click an element inside the story to pin it")
  });
  useEffect5(() => {
    const el = composer?.target.kind === "pin" ? composer.element : null;
    setComposerMeta(el ? inspectComponent(el) : null);
    if (!el) return;
    let alive = true;
    void componentOf(el).then((c) => alive && setComposerMeta(c));
    return () => {
      alive = false;
    };
  }, [composer]);
  useEffect5(() => {
    if (composer) return;
    draftBody.current = "";
    discardArmed.current = false;
  }, [composer]);
  const resolveAll = useCallback5(() => {
    const m = mountRef.current;
    const primary = m ? m.storyClone : liveRoot();
    const map = /* @__PURE__ */ new Map();
    for (const t of threads) {
      if (t.target.kind === "region") continue;
      let r = resolveAnchor(t.target, primary);
      if (r.status === "unanchored" && m) r = resolveAnchor(t.target, m.container);
      map.set(t.id, { el: r.element, status: r.status });
    }
    setAnchors(map);
  }, [threads, liveRoot]);
  const frozenView$ = useFrozenView(mountRef, {
    liveRoot,
    blocker: () => composerRef.current ? FINISH_COMPOSER : activeThreadRef.current ? CLOSE_CARD : null,
    disarm: () => pick.modeRef.current !== "idle" && pick.exit(),
    showHint,
    clearHint,
    resolveAll,
    onRecalled: (id) => {
      setVisible(true);
      setActiveThread(id);
    },
    onFallback: (id) => focusThread(id),
    freezeHint: pinKey === null ? "\u2744 frozen \u2014 the toolbar Pin button pins what you see \xB7 Esc to thaw" : `\u2744 frozen \u2014 ${pinKey} to pin what you see \xB7 Esc to thaw`,
    recallHint: (id) => `\u2744 recalling #${threads.find((t) => t.id === id)?.number ?? "?"} \u2014 read-only \xB7 Esc to return`
  });
  const { frozen, frozenRef, scrollRestored } = frozenView$;
  useEffect5(() => {
    if (apiOk === false) return;
    resolveAll();
    const timers = [setTimeout(resolveAll, 350), setTimeout(resolveAll, 1200)];
    const raf = requestAnimationFrame(rerender);
    return () => {
      timers.forEach(clearTimeout);
      cancelAnimationFrame(raf);
    };
  }, [apiOk, resolveAll, rerender]);
  useEffect5(() => {
    if (apiOk === false) return;
    let timer;
    const obs = new MutationObserver((records) => {
      if (records.every((r) => r.target.closest?.("[data-communicado-overlay]"))) return;
      gate.invalidate();
      clearTimeout(timer);
      timer = setTimeout(resolveAll, 350);
    });
    obs.observe(liveRoot(), { childList: true, subtree: true, characterData: true, attributes: true });
    let raf = 0;
    const onReflow = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(rerender);
    };
    window.addEventListener("scroll", onReflow, { passive: true, capture: true });
    window.addEventListener("resize", onReflow);
    return () => {
      obs.disconnect();
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onReflow, { capture: true });
      window.removeEventListener("resize", onReflow);
    };
  }, [apiOk, resolveAll, liveRoot, gate, rerender]);
  useEffect5(() => () => gate.invalidate(), [gate]);
  const openThread = useCallback5((id) => {
    setActiveThread(id);
    emit(THREAD_SELECTED, id);
  }, []);
  const focusThread = useCallback5(
    (id) => {
      setActiveThread(id);
      const el = anchors.get(id)?.el;
      if (!el) return;
      flash(el, true);
      emit(THREAD_FOCUSED, id);
    },
    [anchors]
  );
  useEffect5(() => {
    if (frozen?.kind !== "recall") return;
    const raf = requestAnimationFrame(() => {
      const el = anchors.get(frozen.threadId)?.el;
      if (el?.closest("[data-communicado-frozen]")) flash(el, !scrollRestored.current);
    });
    return () => cancelAnimationFrame(raf);
  }, [frozen, anchors, scrollRestored]);
  const armPick = useCallback5(
    (m, repinId) => {
      if (apiOk === false) return showHint(API_DOWN);
      if (frozenRef.current?.kind === "recall") return showHint(RECALL_READ_ONLY);
      if (composer) return showHint(FINISH_COMPOSER);
      setActiveThread(null);
      repinning.current = repinId ?? null;
      if (!repinId) setRepinNumber(null);
      if (repinId) {
        const n = allThreads.find((t) => t.id === repinId)?.number;
        setRepinNumber(n ?? null);
        pick.enter("pin");
      } else if (pick.mode === m) pick.exit();
      else pick.enter(m);
    },
    [apiOk, composer, pick, showHint, frozenRef, allThreads]
  );
  const toggleFreeze = useCallback5(() => {
    if (!frozenView) return showHint("Frozen views are disabled for this story (parameters.communicado.frozenView: false)");
    if (composer) return showHint(FINISH_COMPOSER);
    if (activeThread) return showHint(CLOSE_CARD);
    if (apiOk === false) return showHint(API_DOWN);
    frozenView$.toggleFreeze();
  }, [frozenView, composer, activeThread, apiOk, showHint, frozenView$]);
  const cancelComposer = useCallback5(() => {
    if (draftBody.current.trim() && !discardArmed.current) {
      discardArmed.current = true;
      return showHint("Press Esc again to discard the draft");
    }
    setComposer(null);
  }, [showHint]);
  const armGated = useCallback5(
    (m) => {
      if (pick.mode === m) return armPick(m);
      void ensureAuthor().then((ok) => ok && armPick(m));
    },
    [pick.mode, armPick, ensureAuthor]
  );
  const escape = useCallback5(() => {
    if (pick.mode !== "idle") {
      repinning.current = null;
      pick.exit();
    } else if (composer) cancelComposer();
    else if (activeThread) setActiveThread(null);
    else if (frozen) frozenView$.exit();
    else if (helpOpen) setHelpOpen(false);
  }, [pick, composer, cancelComposer, activeThread, frozen, frozenView$, helpOpen]);
  useEffect5(() => {
    const ch = channel();
    const onCommand = (cmd) => {
      switch (cmd?.command) {
        case "pin":
        case "region":
          return armPick(cmd.command);
        case "layer":
          return setVisible((v) => !v);
        case "help":
          return setHelpOpen((h) => !h);
        case "freeze":
          return toggleFreeze();
        case "repin":
          return armPick("pin", cmd.threadId);
        case "pins":
          return setPinsMode(cmd.mode);
      }
    };
    const onRecall = (id) => {
      if (typeof id === "string" && id) void frozenView$.recall(id);
    };
    ch.on(FOCUS_THREAD, focusThread);
    ch.on(UI_COMMAND, onCommand);
    ch.on(RECALL_THREAD, onRecall);
    return () => {
      ch.removeListener(FOCUS_THREAD, focusThread);
      ch.removeListener(UI_COMMAND, onCommand);
      ch.removeListener(RECALL_THREAD, onRecall);
    };
  }, [focusThread, armPick, toggleFreeze, frozenView$]);
  useEffect5(() => {
    const onKey = (e) => {
      if (isTypingTarget(e.target)) {
        if (e.key === "Escape") e.target.blur();
        return;
      }
      if (e.key === "Escape") return escape();
      if (hotkeys === false) return;
      if (hotkeyMatches(e, keys.help)) setHelpOpen((h) => !h);
      else if (altMatches(e, keys.pin)) armGated("pin");
      else if (altMatches(e, keys.region)) armGated("region");
      else if (altMatches(e, keys.layer)) setVisible((v) => !v);
      else if (altMatches(e, keys.drawer)) !e.repeat && emit(TOGGLE_THREADS_PANEL);
      else if (altMatches(e, keys.freeze)) toggleFreeze();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [escape, hotkeys, keys, armPick, toggleFreeze]);
  const anchorsResolved = anchors.size > 0 || threads.length === 0;
  const unanchoredIds = useMemo2(
    () => anchorsResolved ? threads.filter((t) => t.target.kind !== "region" && (anchors.get(t.id)?.status ?? "unanchored") === "unanchored").map((t) => t.id) : [],
    [anchorsResolved, threads, anchors]
  );
  useEffect5(() => {
    const state = {
      storyId,
      apiOk,
      visible,
      mode: pick.mode,
      unanchoredIds,
      frozen: !!frozen,
      hotkeys: hotkeys === false ? null : hk,
      frozenViewEnabled: frozenView
    };
    emit(UI_STATE, state);
  }, [storyId, apiOk, visible, pick.mode, unanchoredIds, frozen, hk, hotkeys, frozenView]);
  const inerted = useRef6([]);
  useEffect5(() => {
    const open = !!composer || !!activeThread;
    if (open && inerted.current.length === 0) {
      inerted.current = inertOutside(mountRef.current?.container ?? null);
      requestAnimationFrame(() => {
        const target = document.querySelector(".communicado-root .communicado-textarea, .communicado-root .communicado-input") ?? document.querySelector(".communicado-root button");
        target?.focus();
      });
    } else if (!open) {
      liftInert(inerted.current);
      inerted.current = [];
    }
  }, [composer, activeThread]);
  useEffect5(() => () => liftInert(inerted.current), []);
  const submitThread = useCallback5(
    async (body, attachments) => {
      if (!composer || !await ensureAuthor()) return;
      const m = mountRef.current;
      const frozenPin = !!m && frozenRef.current?.kind === "freeze";
      const el = composer.target.kind === "pin" ? composer.element : null;
      let input = null;
      try {
        const snap = frozenPin ? captureFrozenSnapshot(m, el) : captureSnapshot(liveRoot(), el);
        const component = !frozenPin && el ? await componentOf(el) : null;
        const story = await buildStoryRef(storyId, { title, name });
        if (draftId.current?.composer !== composer) draftId.current = { composer, id: uid("th") };
        const embedded = docs && el ? embeddedStoryId(el) : void 0;
        input = {
          id: draftId.current.id,
          storyId,
          story,
          component,
          target: composer.target,
          comments: [{ id: uid("c"), author: getAuthor(), body, createdAt: (/* @__PURE__ */ new Date()).toISOString(), ...attachments.length ? { attachments } : {} }],
          pinned: true,
          context: { ...currentContext(), ...embedded ? { embeddedStoryId: embedded } : {} },
          ...frozenPin ? { transient: true } : {}
        };
        const created = await data.create(input, snap);
        setComposer(null);
        if (created) emit(THREAD_SELECTED, created.id);
        else showHint("Offline \u2014 note saved as Unsent; it sends when the server is back");
      } catch (e) {
        data.setError(e instanceof Error ? e.message : String(e));
      }
    },
    [composer, storyId, title, name, docs, liveRoot, data, showHint, frozenRef, ensureAuthor]
  );
  const hintEl = hint && /* @__PURE__ */ React4.createElement("div", { className: "communicado-capture-hint", role: "status" }, hint);
  if (apiOk === false) return hintEl ? /* @__PURE__ */ React4.createElement("div", { className: "communicado-root" }, hintEl) : null;
  const shownThreads = pinsMode === "all" ? threads : pinsMode === "none" ? [] : threads.filter((t) => t.status !== "resolved" || t.id === activeThread);
  const views = computePinViews(shownThreads, anchors, activeRoot(), {
    soloId: frozen?.kind === "recall" ? frozen.threadId : null,
    onlyInView: docs
  });
  const activeT = threads.find((t) => t.id === activeThread) ?? null;
  const activeView = activeT && views.find((v) => v.thread.id === activeT.id);
  const { hoverBox, dragRect } = pick;
  return /* @__PURE__ */ React4.createElement(AuthorsContext.Provider, { value: authors }, /* @__PURE__ */ React4.createElement("div", { "data-communicado-overlay": "1", className: `communicado-root${theme === "dark" ? " is-dark" : ""}` }, visible && /* @__PURE__ */ React4.createElement(PinMarkers, { views, activeId: activeThread, onOpen: openThread }), hintEl, pick.mode !== "idle" && /* @__PURE__ */ React4.createElement("div", { className: "communicado-pick-bar", role: "status" }, /* @__PURE__ */ React4.createElement("span", null, repinning.current ? `Click the element to re-attach #${repinNumber ?? "?"}` : pick.mode === "region" ? "Drag a box around the area for your note" : "Click an element to pin your note", " ", "\xB7 Esc to cancel"), /* @__PURE__ */ React4.createElement("button", { className: "communicado-btn is-small", onClick: escape }, "Cancel")), hoverBox && /* @__PURE__ */ React4.createElement("div", { className: "communicado-hover-box", style: { left: hoverBox.x, top: hoverBox.y, width: hoverBox.w, height: hoverBox.h } }), dragRect && /* @__PURE__ */ React4.createElement("div", { className: "communicado-drag-rect", style: { left: dragRect.x, top: dragRect.y, width: dragRect.w, height: dragRect.h } }), data.error && !composer && /* @__PURE__ */ React4.createElement("div", { className: "communicado-toast is-error", role: "alert" }, data.error, /* @__PURE__ */ React4.createElement("button", { className: "communicado-btn is-small", onClick: () => data.setError(null) }, "\u2715")), composer && /* @__PURE__ */ React4.createElement(
    ComposerCard,
    {
      x: composer.x,
      y: composer.y,
      busy: data.busy,
      error: data.error,
      component: composerMeta,
      context: composer.target.context,
      frozenView: frozen?.kind === "freeze",
      onSubmit: submitThread,
      onCancel: () => setComposer(null),
      onDraftChange: (b) => {
        draftBody.current = b;
        if (b.trim()) discardArmed.current = false;
      }
    }
  ), activeT && !composer && /* @__PURE__ */ React4.createElement(
    ThreadCard,
    {
      thread: activeT,
      near: activeView?.at ?? null,
      busy: data.busy,
      error: data.error,
      onReply: gated(data.reply, false),
      onReject: gated(data.reject, false),
      onEdit: gated(data.editBody, false),
      onRepin: (t) => void ensureAuthor().then((ok) => ok && armPick("pin", t.id)),
      unanchored: activeView?.status === "unanchored",
      onSetStatus: gated(data.setStatus, void 0),
      onClose: () => setActiveThread(null)
    }
  ), helpOpen && /* @__PURE__ */ React4.createElement(HelpCard, { hotkeys: hk, frozenView, onClose: () => setHelpOpen(false) }), showFirstRun && apiOk && !composer && pick.mode === "idle" && /* @__PURE__ */ React4.createElement(
    FirstRunHint,
    {
      pinKey,
      onDismiss: () => {
        setShowFirstRun(false);
        dismissFirstRunHint();
      }
    }
  )));
}

// src/preview/index.ts
import { addons as addons3 } from "storybook/preview-api";
var decorators = [
  (StoryFn, context) => {
    if (context.viewMode === "docs") {
      trackDocsContext(context.globals);
      return React5.createElement(StoryFn);
    }
    const params = context.parameters?.communicado;
    if (params?.disabled) return React5.createElement(StoryFn);
    trackStoryContext(context);
    return React5.createElement(
      React5.Fragment,
      null,
      React5.createElement(StoryFn),
      React5.createElement(CommunicadoLayer, {
        storyId: context.id ?? "",
        title: context.title,
        name: context.name,
        hotkeys: params?.hotkeys,
        frozenView: params?.frozenView !== false
      })
    );
  }
];
var docsRoot = null;
var docsHost = null;
var docsEntry = "";
function unmountDocsLayer() {
  docsRoot?.unmount();
  docsHost?.remove();
  docsRoot = null;
  docsHost = null;
  docsEntry = "";
}
function mountDocsLayer(docsId) {
  if (docsRoot && docsEntry === docsId) return;
  unmountDocsLayer();
  docsEntry = docsId;
  trackDocsContext(void 0, docsId);
  docsHost = document.createElement("div");
  docsHost.setAttribute("data-communicado-docs-layer", "");
  document.body.appendChild(docsHost);
  docsRoot = createRoot(docsHost);
  docsRoot.render(React5.createElement(CommunicadoLayer, { storyId: docsId, docs: true, frozenView: false }));
}
void addons3.ready().then((ch) => {
  ch.on(THEME_STATE, (t) => t?.base && setThemeBase(t.base));
  ch.on(DOCS_RENDERED, (docsId) => mountDocsLayer(docsId));
  ch.on(CURRENT_STORY_WAS_SET, (sel) => {
    if (sel?.viewMode !== "docs") unmountDocsLayer();
  });
});
export {
  decorators
};
