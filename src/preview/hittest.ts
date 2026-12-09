/**
 * Pin-mode hit-testing. `pointer-events: none` subtrees are excluded from
 * elementsFromPoint, so a rect-walk finds greyed elements inside the hit target.
 * Refinement is descendant-only; overlay chrome (pe:none by design) is excluded.
 */

/** Marks our own chrome, which hit tests, anchors and snapshots skip. */
export const OVERLAY_ATTR = 'data-communicado-overlay';

export interface HitTestDeps {
  /** Injectable for jsdom (no layout there). Defaults to the real one. */
  elementsFromPoint?: (x: number, y: number) => Element[];
  getRect?: (el: HTMLElement) => { x: number; y: number; w: number; h: number };
  getPointerEvents?: (el: HTMLElement) => string;
  isVisible?: (el: HTMLElement) => boolean;
}

function defaultGetRect(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}

export function inOverlay(el: Element | null): boolean {
  return !!el && el.closest(`[${OVERLAY_ATTR}]`) != null;
}

/**
 * Caches whether a scope has any non-overlay pe:none descendant, so the walk
 * is skipped for most stories. Invalidated by the layer's MutationObserver.
 */
export class GreyedGate {
  private has = new WeakMap<HTMLElement, boolean>();
  private deps: HitTestDeps;

  constructor(deps: HitTestDeps = {}) {
    this.deps = deps;
  }

  invalidate(): void {
    this.has = new WeakMap();
  }

  /** True when scopeEl contains at least one non-overlay pe:none element
   *  (and is worth walking). */
  check(scopeEl: HTMLElement): boolean {
    const cached = this.has.get(scopeEl);
    if (cached !== undefined) return cached;
    let found = false;
    const pe = this.deps.getPointerEvents ?? ((el: HTMLElement) => getComputedStyle(el).pointerEvents);
    // Gate scan: once per scope per mutation generation, not per mousemove.
    for (const el of Array.from(scopeEl.querySelectorAll<HTMLElement>('*'))) {
      // No instanceof filter: injectable-deps fakes aren't HTMLElements.
      if (inOverlay(el)) continue;
      if (pe(el) === 'none') {
        found = true;
        break;
      }
    }
    this.has.set(scopeEl, found);
    return found;
  }
}

/**
 * Deepest visible pe:none descendant of stack[0] at (x, y); ties → smallest area.
 * Restricted to stack[0] so a pe:none veil above the target can't win.
 */
export function deepestGreyedAt(
  x: number,
  y: number,
  scopeEl: HTMLElement,
  stack: Element[],
  deps: HitTestDeps = {},
): HTMLElement | null {
  const getRect = deps.getRect ?? defaultGetRect;
  const pe = deps.getPointerEvents ?? ((el: HTMLElement) => getComputedStyle(el).pointerEvents);
  const visible =
    deps.isVisible ??
    ((el: HTMLElement) => {
      const cs = getComputedStyle(el);
      return cs.display !== 'none' && cs.visibility !== 'hidden';
    });
  const stackSet = new Set(stack);
  const top = stack[0] ?? null; // today's elementFromPoint answer (overlay-filtered)
  if (!top) return null;
  let best: HTMLElement | null = null;
  let bestDepth = -1;
  let bestArea = Number.POSITIVE_INFINITY;

  const depthOf = (el: Element): number => {
    let d = 0;
    let cur: Element | null = el;
    while (cur && cur !== scopeEl) {
      d++;
      cur = cur.parentElement;
    }
    return d;
  };

  for (const el of Array.from(scopeEl.querySelectorAll<HTMLElement>('*'))) {
    // no instanceof filter — see gate scan
    if (inOverlay(el)) continue; // our chrome is pe:none by design — never a candidate
    if (stackSet.has(el)) continue; // defense: pe:none elements can't be in the stack anyway
    if (!top.contains(el)) continue; // refinement is descendant-of-the-hit-target only
    const r = getRect(el);
    if (r.w < 1 || r.h < 1) continue;
    if (x < r.x || x >= r.x + r.w || y < r.y || y >= r.y + r.h) continue; // half-open
    if (pe(el) !== 'none') continue;
    if (!visible(el)) continue;
    const depth = depthOf(el);
    const area = r.w * r.h;
    if (depth > bestDepth || (depth === bestDepth && area < bestArea)) {
      best = el;
      bestDepth = depth;
      bestArea = area;
    }
  }
  return best;
}

/**
 * Pin target must be a strict descendant of the scope: elementsFromPoint can
 * return `<body>` or the frozen container itself at exposed padding.
 */
export function isPinnableTarget(target: Element | null, scopeEl: Element): boolean {
  return !!target && target !== scopeEl && scopeEl.contains(target);
}

/**
 * The pin-mode hit at (x, y): today's elementsFromPoint answer, refined to
 * the deepest greyed (pe:none) descendant when one exists at the point.
 * Overlay chrome is skipped at every level.
 */
export function hitTest(
  x: number,
  y: number,
  scopeEl: HTMLElement,
  gate: GreyedGate,
  deps: HitTestDeps = {},
): HTMLElement | null {
  const efp =
    deps.elementsFromPoint ??
    ((px: number, py: number) => document.elementsFromPoint(px, py) as Element[]);
  const stack = efp(x, y).filter((el) => !inOverlay(el));
  const top = (stack[0] as HTMLElement | undefined) ?? null;
  if (!gate.check(scopeEl)) return top;
  const greyed = deepestGreyedAt(x, y, scopeEl, stack, deps);
  return greyed ?? top;
}
