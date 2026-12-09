/**
 * React component metadata for a pinned element (dev builds only): the
 * nearest component's name and small prop values, the component chain up to
 * the story root, and the JSX creation site (file:line:col).
 *
 * React 19 drops `findFiberByHostInstance` and `_debugSource`, so the fiber
 * comes from the `__reactFiber$<suffix>` key on the DOM node (as react-dom's
 * getClosestInstanceFromNode does) and the source from `fiber._debugStack`.
 * React 18 falls back to the DevTools hook and `_debugSource`.
 *
 * Production builds prune fibers and stacks; then this returns null and DOM
 * selectors plus story metadata still anchor the thread.
 */

import type { ComponentRef, ComponentSource } from '../shared/types';

interface FiberType {
  displayName?: unknown;
  name?: unknown;
  /** forwardRef's inner render function. */
  render?: unknown;
}

interface FiberLike {
  tag?: number;
  type?: FiberType | string | null;
  key?: string | null;
  return?: FiberLike | null;
  memoizedProps?: Record<string, unknown>;
  _debugStack?: { stack?: string };
  _debugSource?: { fileName?: string; lineNumber?: number; columnNumber?: number };
}

// Fiber tags we treat as "components" (HostText=6, HostComponent=5, Root=3 are skipped).
const COMPONENT_TAGS = new Set([0, 1, 11, 14, 15, 16, 22]);

/** Storybook/React internal wrapper names that pollute the chain. */
const INTERNAL_NAMES = new Set([
  'ErrorBoundary',
  'DecorateFn',
  'WithCallback',
  'unboundStoryFn',
  'hookified',
  'playFunction',
  'storyFn',
  'StoryRender',
]);

function isAppComponentName(name: string): boolean {
  if (INTERNAL_NAMES.has(name)) return false;
  // camelCase lowercase-first names are storybook internals, not app components.
  return /^[A-Z]/.test(name);
}

function componentName(fiber: FiberLike): string | null {
  const t = fiber.type;
  if (!t || typeof t === 'string') return null; // host component
  // forwardRef's type is a nameless wrapper; the inner render function carries the name
  const name = t.displayName || t.name || (typeof t.render === 'function' ? t.render.name : undefined);
  return typeof name === 'string' && name ? name : null;
}

function fiberKeyOf(el: Element): string | null {
  for (const key of Object.keys(el)) {
    if (key.startsWith('__reactFiber$')) return key;
  }
  return null;
}

/** Closest fiber for a DOM node — walks DOM ancestors when the node itself is text/plain. */
function closestFiber(el: HTMLElement): FiberLike | null {
  let node: Element | null = el;
  const key0 = fiberKeyOf(el);
  if (key0) return (el as unknown as Record<string, unknown>)[key0] as FiberLike;
  while (node && !fiberKeyOf(node)) node = node.parentElement;
  if (!node) return null;
  const key = fiberKeyOf(node);
  return key ? ((node as unknown as Record<string, unknown>)[key] as FiberLike) : null;
}

interface DevtoolsHook {
  renderers?: Map<unknown, { findFiberByHostInstance?: (el: Element) => FiberLike | null }>;
}

declare global {
  interface Window {
    __REACT_DEVTOOLS_GLOBAL_HOOK__?: DevtoolsHook;
  }
}

function react18Fallback(el: HTMLElement): FiberLike | null {
  try {
    const hook = window.__REACT_DEVTOOLS_GLOBAL_HOOK__;
    for (const renderer of hook?.renderers?.values() ?? []) {
      const found = renderer?.findFiberByHostInstance?.(el);
      if (found) return found;
    }
  } catch {
    /* a broken devtools hook must not fail the pin */
  }
  return null;
}

interface StackFrame {
  name?: string;
  file: string;
  line: number;
  column: number;
}

const STACK_FRAME_RE = /^\s*at\s+(?:(.+?)\s+\()?((?:https?|file):\/\/[^\s)]+):(\d+):(\d+)\)?\s*$/;

function parseStack(stack: string): StackFrame[] {
  const frames: StackFrame[] = [];
  for (const line of stack.split('\n')) {
    const m = STACK_FRAME_RE.exec(line);
    if (!m) continue;
    frames.push({ name: m[1]?.trim() || undefined, file: m[2], line: Number(m[3]), column: Number(m[4]) });
  }
  return frames;
}

/** react-dom / vite / storybook internals are never the answer. */
function isInternalFrame(frame: StackFrame): boolean {
  return frame.file.includes('node_modules') || frame.file.includes('/sb-vite/');
}

/**
 * First app frame of a fiber's `_debugStack`. A host fiber's stack (React 19)
 * names the component whose render created the element, `at <Component>
 * (…/src/Component.tsx:12:25)`: the definition site the reviewer wants, so
 * `preferNamed` picks that frame. A component fiber's stack points at the JSX
 * instantiation site, usually the story file.
 */
function sourceFromStack(fiber: FiberLike, preferNamed: boolean): ComponentSource | undefined {
  const frames = parseStack(fiber._debugStack?.stack ?? '').filter((f) => !isInternalFrame(f));
  const chosen = (preferNamed ? frames.find((f) => f.name) : undefined) ?? frames[0];
  return chosen && { file: toRelativePath(chosen.file), line: chosen.line, column: chosen.column };
}

/** http://localhost:6006/.storybook/../src/X.tsx?t=1 → src/X.tsx */
function toRelativePath(file: string): string {
  try {
    return decodeURIComponent(new URL(file).pathname.replace(/^\//, ''));
  } catch {
    return file.split('?')[0] ?? file;
  }
}

/* ------------------------- sourcemap line correction -------------------------
 * _debugStack positions refer to Vite's transformed module, not the source.
 * Map them back through the module's inline sourcemap; on failure keep the raw value.
 * --------------------------------------------------------------------------- */

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function decodeVLQ(str: string): number[] {
  const out: number[] = [];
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

interface SourceMapSeg { genCol: number; srcIdx: number; srcLine: number; srcCol: number }
type SourceMapLines = Map<number, SourceMapSeg[]>; // key: 0-based generated line

function decodeMappings(mappings: string): SourceMapLines {
  const lines: SourceMapLines = new Map();
  let srcIdx = 0;
  let srcLine = 0;
  let srcCol = 0;
  const rows = mappings.split(';');
  for (let genLine = 0; genLine < rows.length; genLine++) {
    let genCol = 0;
    const segs: SourceMapSeg[] = [];
    const row = rows[genLine] ?? '';
    if (row) {
      for (const seg of row.split(',')) {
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

function mapPosition(lines: SourceMapLines, genLine: number, genCol: number): { line: number; column: number } | null {
  const segs = lines.get(genLine);
  if (!segs) return null;
  let best: SourceMapSeg | null = null;
  for (const s of segs) {
    if (s.genCol <= genCol) best = s;
    else break;
  }
  return best ? { line: best.srcLine + 1, column: best.srcCol + 1 } : null;
}

/** module path → Promise<decoded mappings|null> (deduped, failure-tolerant). */
const smCache = new Map<string, Promise<SourceMapLines | null>>();

function loadSourceMap(modulePath: string): Promise<SourceMapLines | null> {
  let p = smCache.get(modulePath);
  if (!p) {
    const attempt = (async () => {
      try {
        const url = typeof location !== 'undefined' ? `${location.origin}/${modulePath}` : modulePath;
        const text = await (await fetch(url)).text();
        const m = /\/\/# sourceMappingURL=data:application\/json;base64,([A-Za-z0-9+/=]+)/.exec(text);
        if (!m?.[1]) return null;
        const map = JSON.parse(atob(m[1])) as { mappings?: string };
        return map.mappings ? decodeMappings(map.mappings) : null;
      } catch {
        return null;
      }
    })();
    // cache successes only, so a transient fetch failure retries on the next pin
    p = attempt.then(
      (v) => {
        if (v === null) smCache.delete(modulePath);
        return v;
      },
      () => {
        smCache.delete(modulePath);
        return null;
      },
    );
    smCache.set(modulePath, p);
  }
  return p;
}

/** True for files the sourcemap correction should attempt (app sources only). */
function isLikelyAppSource(file: string): boolean {
  return !file.startsWith('node_modules/') && !file.includes('/sb-vite/') && /\.(tsx?|jsx|mjs)$/.test(file);
}

/**
 * Correct a ComponentSource captured from a transformed-module stack:
 * maps (line, column) through the module's inline sourcemap to the ORIGINAL
 * TSX position. Always resolves — on any failure it returns the input
 * unchanged (the raw transformed position, still better than nothing).
 */
export async function correctSource(source: ComponentSource): Promise<ComponentSource> {
  if (!isLikelyAppSource(source.file)) return source;
  if (source.line == null || source.column == null) return source;
  try {
    const lines = await loadSourceMap(source.file);
    if (!lines) return source;
    // V8 columns are 1-based, sourcemap columns 0-based
    const orig = mapPosition(lines, source.line - 1, source.column - 1);
    return orig ? { ...source, line: orig.line, column: orig.column } : source;
  } catch {
    return source;
  }
}

function summarizeProps(props: Record<string, unknown> | undefined): Record<string, string> | undefined {
  if (!props) return undefined;
  const out: Record<string, string> = {};
  let count = 0;
  let visited = 0;
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('_')) continue; // react internals
    if (count >= 8) break;
    // cap visited keys too: huge props objects would stall the pin
    if (++visited > 200) break;
    const s = propValueToString(value);
    if (s === null) continue;
    out[key] = s;
    count++;
  }
  return Object.keys(out).length ? out : undefined;
}

function propValueToString(value: unknown): string | null {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'string':
      return value.length <= 80 ? `"${value}"` : null;
    case 'number':
    case 'boolean':
      return String(value);
    default:
      return null; // functions / elements / objects — too verbose for the lean store
  }
}

/**
 * Inspect a DOM element's React component identity.
 * Returns null when React metadata is unavailable (prod build, non-React tree).
 */
export function inspectComponent(el: HTMLElement): ComponentRef | null {
  // a throwing displayName/props getter must not take the story down with it
  try {
    return inspectComponentRaw(el);
  } catch {
    return null;
  }
}

function inspectComponentRaw(el: HTMLElement): ComponentRef | null {
  // frozen clones have no fiber; the ancestor walk would report an unrelated one
  if (el.closest?.('[data-communicado-frozen]')) return null;
  let fiber = closestFiber(el);
  if (!fiber) fiber = react18Fallback(el);
  if (!fiber) return null;

  // Walk fiber.return collecting components (innermost first).
  const chain: string[] = [];
  let nearest: FiberLike | null = null;
  let cursor: FiberLike | null = fiber;
  let hops = 0;
  while (cursor && hops < 24) {
    if (COMPONENT_TAGS.has(cursor.tag ?? -1)) {
      const name = componentName(cursor);
      if (name) {
        if (!nearest) nearest = cursor;
        if (isAppComponentName(name)) {
          if (chain.length === 0 || chain[chain.length - 1] !== name) chain.push(name);
          if (chain.length >= 6) break;
        }
      }
    }
    cursor = cursor.return ?? null;
    hops++;
  }
  if (!nearest) return null;

  let name = componentName(nearest);
  // DOM authored by the story itself (e.g. layout padding) has a Storybook
  // render wrapper as its nearest component: name it plainly instead of
  // "unboundStoryFn", and drop its props (componentId, kind, viewMode…).
  let storyOwned = false;
  if (name && !isAppComponentName(name)) {
    name = 'story render (Storybook wrapper)';
    storyOwned = true;
  }
  const source = sourceFromStack(fiber, true) ?? sourceFromStack(nearest, false) ?? fromDebugSourceObject(nearest);

  const ref: ComponentRef = {
    name: name ?? undefined,
    chain: chain.slice().reverse(), // root-first, target last
    source,
    props: storyOwned ? undefined : summarizeProps(nearest.memoizedProps),
    // React list key of the nearest component — the exact .map() item identity
    key: typeof nearest.key === 'string' && nearest.key ? nearest.key : undefined,
  };
  if (!ref.name && !ref.chain.length && !ref.source) return null;
  return ref;
}

function fromDebugSourceObject(fiber: FiberLike): ComponentSource | undefined {
  const ds = fiber._debugSource;
  if (!ds?.fileName) return undefined;
  return {
    file: toRelativePath(ds.fileName),
    line: ds.lineNumber,
    column: ds.columnNumber,
  };
}
