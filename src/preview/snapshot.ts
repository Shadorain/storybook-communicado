/**
 * DOM snapshot capture. A serialized DOM is zero-dep text any model can read,
 * unlike a pixel screenshot; the pinned element is marked with
 * data-communicado-snap="1" so agents can locate it in the tree.
 */

import type { DomSnapshot } from '../shared/types';

const CAP = 32_768;
const MARK = 'data-communicado-snap';

/** Measures are queryable via performance.getEntriesByName('communicado:<name>');
 *  environments without a perf timeline are tolerated. */
function perfMark(name: string, fn: () => void): void {
  const start = `${name}:start`;
  const end = `${name}:end`;
  try {
    performance.mark(start);
  } catch {
    /* no perf timeline */
  }
  fn();
  try {
    performance.mark(end);
    performance.measure(name, start, end);
  } catch {
    /* no perf timeline */
  }
}

/** React renders defaultValue as a real `value` attribute, so secrets would
 *  otherwise serialize in cleartext. */
function stripSecretValueAttrs(el: Element | DocumentFragment): void {
  el.querySelectorAll('input[type=password], input[type=hidden]').forEach((n) => n.removeAttribute('value'));
}

/** Serialize the story root with the pinned element marked. The marker is set
 *  and removed synchronously around the clone so React never observes it. */
export function captureSnapshot(root: HTMLElement, pinned: HTMLElement | null): DomSnapshot {
  const rect = root.getBoundingClientRect();
  if (pinned) {
    try {
      pinned.setAttribute(MARK, '1');
    } catch {
      /* foreign node — skip the marker */
    }
  }
  const temp = root.cloneNode(true) as HTMLElement;
  if (pinned) {
    try {
      pinned.removeAttribute(MARK);
    } catch {
      /* ignore */
    }
  }
  stripSecretValueAttrs(temp);

  let html = temp.outerHTML;
  let clipped = false;
  if (html.length > CAP) {
    // style attributes are the usual CSS-in-JS bloat — drop them first
    html = html.replace(/\sstyle="[^"]*"/g, '');
  }
  if (html.length > CAP) {
    html = html.slice(0, CAP);
    clipped = true;
  }

  return {
    format: 'dom',
    html,
    clipped,
    capturedAt: new Date().toISOString(),
    width: Math.max(1, Math.round(rect.width)),
    height: Math.max(1, Math.round(rect.height)),
    // The SB preview document is the scroller, not the story root, so record window scroll.
    scroll: { x: Math.max(0, Math.round(window.scrollX || 0)), y: Math.max(0, Math.round(window.scrollY || 0)) },
  };
}

/* ------------------------------- frozen view ------------------------------- */

/** A body-level container holding the story clone at its captured rect plus
 *  body-portal clones. z-index sits below .communicado-root and outside
 *  [data-communicado-overlay] so overlay guards treat it as story content. */
export interface FrozenMount {
  container: HTMLElement;
  /** The cloned #storybook-root — has the live root's exact box/structure. */
  storyClone: HTMLElement;
  /** Cloned body-level portals (context menus, tooltips, toasts). */
  portalClones: HTMLElement[];
  teardown(): void;
}

/** Server caps html at 96 KiB in UTF-8 bytes; leave headroom for the JSON envelope. */
const FROZEN_BUDGET = 90_000;
const byteLen = (() => {
  const enc = new TextEncoder();
  return (s: string): number => enc.encode(s).length;
})();
const PORTAL_SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'TITLE', 'NOSCRIPT']);

function opaqueBg(el: HTMLElement): string | null {
  const bg = getComputedStyle(el).backgroundColor;
  // computed transparent serializes exactly as "rgba(0, 0, 0, 0)"
  return bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)' ? bg : null;
}

/** A transparent container would let the live story ghost through the clone. */
function frozenBackground(liveRoot: HTMLElement): string {
  return opaqueBg(liveRoot) ?? opaqueBg(document.body) ?? opaqueBg(document.documentElement) ?? '#ffffff';
}

/** cloneNode copies inline handlers, which would execute on click in HTML-string stories. */
function stripDangerousAttrs(el: Element): void {
  const jsUrl = /^\s*javascript:/i;
  for (const attr of Array.from(el.attributes)) {
    if (/^on/i.test(attr.name)) el.removeAttribute(attr.name);
    else if ((attr.name === 'href' || attr.name === 'src') && jsUrl.test(attr.value)) el.setAttribute(attr.name, '#');
  }
}

function cleanCloneTree(root: HTMLElement): void {
  root.querySelectorAll('[data-communicado-overlay]').forEach((n) => n.remove());
  root.querySelectorAll('[inert]').forEach((n) => n.removeAttribute('inert'));
  if (root.hasAttribute('inert')) root.removeAttribute('inert');
  root.querySelectorAll('*').forEach(stripDangerousAttrs);
  stripDangerousAttrs(root);
}

/** The container's own classic scrollbar re-subtracts width the live document
 *  scrollbar already took; widen by the observed deficit so the clone fits. */
function unsqueezeContainer(container: HTMLElement, mustFit: HTMLElement): void {
  const deficit = mustFit.offsetWidth - container.clientWidth;
  if (deficit <= 0) return;
  const ownScrollbar = Math.max(0, container.offsetWidth - container.clientWidth);
  // explicit width wins over right:0 in an over-constrained ltr box
  container.style.width = `${mustFit.offsetWidth + ownScrollbar}px`;
}

function buildFrozenContainer(liveRoot: HTMLElement): HTMLElement {
  const container = document.createElement('div');
  container.setAttribute('data-communicado-frozen', '1');
  container.style.cssText = `position:fixed;inset:0;z-index:2147482000;pointer-events:auto;overflow:auto;background:${frozenBackground(liveRoot)};`;
  // Static display: cancel default actions so the clone never drifts. No
  // stopPropagation — document-capture pin listeners must still run.
  const stopDefault = (e: Event): void => {
    e.preventDefault();
  };
  container.addEventListener('pointerdown', stopDefault, true);
  container.addEventListener('mousedown', stopDefault, true);
  container.addEventListener('click', stopDefault, true);
  container.addEventListener(
    'focusin',
    (e) => {
      const t = e.target;
      if (t instanceof HTMLElement) t.blur();
    },
    true,
  );
  return container;
}

/** Freeze the current view. The live DOM is never written, so focus-driven UI
 *  survives exactly as-is. */
export function captureFrozenView(liveRoot: HTMLElement): FrozenMount {
  let mount: FrozenMount;
  perfMark('communicado:freeze', () => {
    mount = captureFrozenViewInner(liveRoot);
  });
  return mount!;
}

function captureFrozenViewInner(liveRoot: HTMLElement): FrozenMount {
  const rect = liveRoot.getBoundingClientRect();

  const storyClone = liveRoot.cloneNode(true) as HTMLElement;
  cleanCloneTree(storyClone);
  storyClone.setAttribute('data-communicado-frozen-story', '1');
  storyClone.style.position = 'absolute';
  storyClone.style.left = `${rect.left}px`;
  storyClone.style.top = `${rect.top}px`;
  // clientWidth excludes the root's own scrollbar strip, which is dead width on a non-scrolling clone.
  storyClone.style.width = `${Math.max(1, liveRoot.clientWidth || Math.round(rect.width))}px`;
  storyClone.style.height = `${Math.max(1, rect.height)}px`;
  storyClone.style.margin = '0';

  // Body-level portals (context menus, tooltips, toasts), skipping SB chrome,
  // our own surfaces and zero-area children.
  const portalClones: HTMLElement[] = [];
  const portalPairs: Array<[HTMLElement, HTMLElement]> = []; // [live, clone]
  for (const child of Array.from(document.body.children)) {
    if (!(child instanceof HTMLElement)) continue;
    if (child === liveRoot) continue;
    if (PORTAL_SKIP_TAGS.has(child.tagName)) continue;
    if (child.closest('[data-communicado-overlay]')) continue;
    if (child.closest('[data-communicado-frozen]')) continue;
    if (child.hasAttribute('aria-live') || child.hasAttribute('data-sb-error')) continue;
    if (child.id === 'storybook-docs' || child.id === 'storybook-highlights-root') continue;
    if ([...child.classList].some((c) => c.startsWith('sb-'))) continue;
    const cr = child.getBoundingClientRect();
    if (cr.width < 1 || cr.height < 1) continue;
    const pc = child.cloneNode(true) as HTMLElement;
    cleanCloneTree(pc);
    portalClones.push(pc);
    portalPairs.push([child, pc]);
  }

  const container = buildFrozenContainer(liveRoot);
  container.appendChild(storyClone);
  for (const pc of portalClones) container.appendChild(pc);
  document.body.appendChild(container);
  unsqueezeContainer(container, storyClone);

  copyDynamicState(liveRoot, storyClone);
  for (const [livePortal, pc] of portalPairs) copyDynamicState(livePortal, pc);

  // scroll assignments before layout clamp to 0
  requestAnimationFrame(() => copyScroll(liveRoot, storyClone));

  return { container, storyClone, portalClones, teardown: () => container.remove() };
}

function copyScroll(liveRoot: HTMLElement, cloneRoot: HTMLElement): void {
  try {
    const filter = {
      acceptNode: (n: Node) => ((n as Element).closest?.('[data-communicado-overlay]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    } as NodeFilter;
    const liveWalker = document.createTreeWalker(liveRoot, NodeFilter.SHOW_ELEMENT, filter);
    const cloneWalker = document.createTreeWalker(cloneRoot, NodeFilter.SHOW_ELEMENT);
    let a = liveWalker.nextNode() as HTMLElement | null;
    let b = cloneWalker.nextNode() as HTMLElement | null;
    while (a && b) {
      if (a.scrollTop > 0 || a.scrollLeft > 0) {
        try {
          b.scrollTop = a.scrollTop;
          b.scrollLeft = a.scrollLeft;
        } catch {
          /* non-scrollable / detached — best-effort fidelity */
        }
      }
      a = liveWalker.nextNode() as HTMLElement | null;
      b = cloneWalker.nextNode() as HTMLElement | null;
    }
  } catch {
    /* TreeWalker filters vary across environments — best-effort fidelity */
  }
}

/* ------------------------- dynamic-state fidelity ------------------------- */

/** cloneNode drops form properties. Attributes are mirrored too so serialized
 *  snapshots carry the state — except secrets, which copy the property only. */
function copyFormState(live: Element, clone: Element): void {
  try {
    if (live instanceof HTMLTextAreaElement && clone instanceof HTMLTextAreaElement) {
      clone.value = live.value;
      clone.textContent = live.value;
      return;
    }
    if (live instanceof HTMLSelectElement && clone instanceof HTMLSelectElement) {
      for (let i = 0; i < live.options.length && i < clone.options.length; i++) {
        const lo = live.options[i];
        const co = clone.options[i];
        co.selected = lo.selected;
        if (lo.selected) co.setAttribute('selected', '');
        else co.removeAttribute('selected');
      }
      // selectedIndex would wipe all but one selection on <select multiple>
      if (!clone.multiple) clone.selectedIndex = live.selectedIndex;
      return;
    }
    if (live instanceof HTMLInputElement && clone instanceof HTMLInputElement) {
      if (live.type === 'checkbox' || live.type === 'radio') {
        clone.checked = live.checked;
        if (live.checked) clone.setAttribute('checked', '');
        else clone.removeAttribute('checked');
        return;
      }
      if (live.type === 'file' || live.type === 'image') return;
      clone.value = live.value;
      if (live.type === 'password' || live.type === 'hidden') {
        // also strip the inherited defaultValue attribute
        clone.removeAttribute('value');
        return;
      }
      clone.setAttribute('value', live.value);
    }
  } catch {
    /* foreign/odd controls — best-effort fidelity */
  }
}

/** Repaint the clone canvas; serialization only records the size, since a
 *  base64 bitmap would eat the text budget. */
function copyCanvasBitmap(live: Element, clone: Element): void {
  if (!(live instanceof HTMLCanvasElement && clone instanceof HTMLCanvasElement)) return;
  clone.setAttribute('data-communicado-canvas', `${live.width}x${live.height}`);
  try {
    const ctx = clone.getContext('2d');
    if (ctx) ctx.drawImage(live, 0, 0);
  } catch {
    /* tainted / webgl without a readable buffer — best-effort */
  }
}

/** cloneNode skips shadow roots. Mounted view only: outerHTML cannot
 *  serialize shadow trees, so stored snapshots keep the host bare. */
function copyShadowRoot(live: Element, clone: Element): void {
  if (!(live instanceof HTMLElement && clone instanceof HTMLElement)) return;
  const liveShadow = live.shadowRoot;
  if (!liveShadow || clone.shadowRoot) return;
  try {
    const cs = clone.attachShadow({ mode: 'open' });
    for (const child of Array.from(liveShadow.childNodes)) {
      cs.appendChild(child.cloneNode(true));
    }
    cs.querySelectorAll('*').forEach(stripDangerousAttrs);
  } catch {
    /* closed/odd hosts — best-effort */
  }
}

/** Parallel walk; the live side skips overlay subtrees since the clone had them removed. */
function copyDynamicState(liveRoot: HTMLElement, cloneRoot: HTMLElement): void {
  const walk = (liveParent: ParentNode, cloneParent: ParentNode): void => {
    const liveKids = Array.from(liveParent.childNodes).filter(
      (n) => !(n instanceof Element && n.closest('[data-communicado-overlay]')),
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
      // mismatched counts would index-pair children against the wrong clone elements
      if (a.shadowRoot && b.shadowRoot && a.shadowRoot.childNodes.length === b.shadowRoot.childNodes.length) {
        walk(a.shadowRoot, b.shadowRoot);
      }
    }
  };
  try {
    walk(liveRoot, cloneRoot);
  } catch {
    /* best-effort fidelity — never break the freeze */
  }
}

/** Serialize the mounted frozen view. The ladder runs on a temp clone:
 *  drop story-descendant styles → drop unpinned portals from the tail → clip. */
export function captureFrozenSnapshot(mount: FrozenMount, pinned: HTMLElement | null): DomSnapshot {
  let snap: DomSnapshot;
  perfMark('communicado:frozen-snapshot', () => {
    snap = captureFrozenSnapshotInner(mount, pinned);
  });
  return snap!;
}

function captureFrozenSnapshotInner(mount: FrozenMount, pinned: HTMLElement | null): DomSnapshot {
  const rect = mount.storyClone.getBoundingClientRect();
  let marked = false;
  if (pinned) {
    try {
      pinned.setAttribute(MARK, '1');
      marked = true;
    } catch {
      /* foreign node — skip the marker */
    }
  }
  const temp = mount.container.cloneNode(true) as HTMLElement;
  if (marked) {
    try {
      pinned?.removeAttribute(MARK);
    } catch {
      /* ignore */
    }
  }

  let html = temp.outerHTML;
  if (byteLen(html) > FROZEN_BUDGET) {
    // descendants only — the clone root keeps its positioning styles
    temp.querySelectorAll('[data-communicado-frozen-story] *').forEach((n) => {
      if (n instanceof HTMLElement) n.removeAttribute('style');
    });
    html = temp.outerHTML;
  }
  if (byteLen(html) > FROZEN_BUDGET) {
    while (byteLen(html) > FROZEN_BUDGET && temp.children.length > 1) {
      // never drop a portal that is or contains the pinned element; scan back past it
      let drop = temp.lastElementChild;
      while (drop && (drop.matches(`[${MARK}]`) || drop.querySelector(`[${MARK}]`))) drop = drop.previousElementSibling;
      // the story clone is never dropped — clip instead
      if (!drop || drop === temp.firstElementChild) break;
      drop.remove();
      html = temp.outerHTML;
    }
  }
  let clipped = false;
  if (byteLen(html) > FROZEN_BUDGET) {
    // cut whole chars to fit the byte budget, never splitting a surrogate pair
    let cut = Math.floor(html.length * (FROZEN_BUDGET / byteLen(html)));
    while (cut > 0 && byteLen(html.slice(0, cut)) > FROZEN_BUDGET) cut -= 64;
    if (cut > 0 && cut < html.length) {
      const before = html.charCodeAt(cut - 1);
      if (before >= 0xd800 && before <= 0xdbff) cut -= 1;
    }
    html = cut > 0 ? html.slice(0, cut) : '';
    clipped = true;
  }

  return {
    format: 'dom',
    html,
    clipped,
    capturedAt: new Date().toISOString(),
    width: Math.max(1, Math.round(rect.width)),
    height: Math.max(1, Math.round(rect.height)),
    surface: 'frozen',
    // container scroll only — freeze-time window scroll is already in the clone's inline top
    scroll: { x: Math.max(0, Math.round(mount.container.scrollLeft || 0)), y: Math.max(0, Math.round(mount.container.scrollTop || 0)) },
  };
}

/* Recall sanitizer. Stored snapshots are untrusted (any API caller can PUT
 * one), so a recalled view keeps only allowlisted elements and attributes.
 * Elements in DROP go with their subtree; any other unknown element (custom
 * elements included, which would otherwise upgrade and run story code)
 * becomes a plain <div> keeping its children. */
const DROP_TAGS = new Set([
  'script', 'style', 'link', 'base', 'meta', 'title', 'noscript', 'template', 'iframe', 'frame', 'frameset',
  'object', 'embed', 'applet', 'portal', 'audio', 'video', 'source', 'track', 'math', 'foreignobject', 'animate',
  'animatemotion', 'animatetransform', 'set', 'image', 'feimage',
]);
const ALLOWED_TAGS = new Set([
  'a', 'abbr', 'address', 'article', 'aside', 'b', 'bdi', 'bdo', 'blockquote', 'br', 'button', 'canvas', 'caption',
  'cite', 'code', 'col', 'colgroup', 'data', 'dd', 'del', 'details', 'dfn', 'dialog', 'div', 'dl', 'dt', 'em',
  'fieldset', 'figcaption', 'figure', 'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hgroup', 'hr', 'i',
  'img', 'input', 'ins', 'kbd', 'label', 'legend', 'li', 'main', 'mark', 'menu', 'meter', 'nav', 'ol', 'optgroup',
  'option', 'output', 'p', 'pre', 'progress', 'q', 'rp', 'rt', 'ruby', 's', 'samp', 'section', 'select', 'small',
  'span', 'strong', 'sub', 'summary', 'sup', 'table', 'tbody', 'td', 'textarea', 'tfoot', 'th', 'thead', 'time',
  'tr', 'u', 'ul', 'var', 'wbr',
  'svg', 'g', 'path', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'rect', 'text', 'tspan', 'defs',
  'lineargradient', 'radialgradient', 'stop', 'clippath', 'mask', 'pattern', 'symbol', 'use', 'desc',
]);
const ALLOWED_ATTRS = new Set([
  'class', 'id', 'style', 'title', 'role', 'dir', 'lang', 'hidden', 'alt', 'width', 'height', 'type', 'value',
  'placeholder', 'checked', 'disabled', 'selected', 'readonly', 'multiple', 'min', 'max', 'step', 'rows', 'cols',
  'name', 'for', 'open', 'colspan', 'rowspan', 'span', 'scope', 'headers', 'datetime', 'label', 'start', 'reversed',
  'high', 'low', 'optimum',
  'viewbox', 'xmlns', 'd', 'fill', 'fill-rule', 'fill-opacity', 'clip-rule', 'clip-path', 'mask', 'stroke',
  'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-opacity',
  'stroke-miterlimit', 'opacity', 'transform', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2',
  'points', 'offset', 'stop-color', 'stop-opacity', 'gradientunits', 'gradienttransform', 'patternunits',
  'preserveaspectratio', 'text-anchor', 'dominant-baseline', 'font-size', 'font-family', 'font-weight',
  'vector-effect', 'shape-rendering',
]);
const UNSAFE_STYLE = /url\s*\(\s*(?!['"]?\s*(?:data:image\/|#))|expression\s*\(|@import|-moz-binding|behavior\s*:/i;
/** SVG paint/clip references may point at in-document ids only. */
const URL_VALUED = /url\s*\(\s*(?!['"]?\s*#)/i;

function sameOriginImage(value: string): boolean {
  if (/^\s*data:image\//i.test(value)) return true;
  if (typeof location === 'undefined') return false;
  try {
    return new URL(value, location.href).origin === location.origin;
  } catch {
    return false;
  }
}

function attrAllowed(tag: string, name: string, value: string): boolean {
  if (name.startsWith('aria-') || (name.startsWith('data-') && name !== 'data-communicado-overlay')) return true;
  if (name === 'src') return tag === 'img' && sameOriginImage(value);
  if (name === 'href' || name === 'xlink:href') return tag === 'use' && value.trim().startsWith('#');
  if (!ALLOWED_ATTRS.has(name)) return false;
  if (name === 'style') return !UNSAFE_STYLE.test(value);
  if (name === 'fill' || name === 'stroke' || name === 'clip-path' || name === 'mask') return !URL_VALUED.test(value);
  return true;
}

/** Allowlist-sanitize a parsed (inert) snapshot tree in place. */
export function sanitizeRecalledTree(root: DocumentFragment | Element): void {
  for (const el of Array.from(root.querySelectorAll('*'))) {
    if (!root.contains(el)) continue; // inside a subtree already dropped
    const tag = el.tagName.toLowerCase();
    if (DROP_TAGS.has(tag) || el.hasAttribute('data-communicado-overlay')) {
      el.remove();
      continue;
    }
    let node: Element = el;
    if (!ALLOWED_TAGS.has(tag)) {
      node = el.ownerDocument.createElement('div');
      while (el.firstChild) node.appendChild(el.firstChild);
      for (const attr of Array.from(el.attributes)) node.setAttribute(attr.name, attr.value);
      el.parentNode?.replaceChild(node, el);
    }
    const nodeTag = node.tagName.toLowerCase();
    for (const attr of Array.from(node.attributes)) {
      if (!attrAllowed(nodeTag, attr.name.toLowerCase(), attr.value)) node.removeAttribute(attr.name);
    }
  }
  stripSecretValueAttrs(root);
}

/** Parse snapshot HTML inertly (template content: no scripts, no loads). */
function parseRecalled(html: string): DocumentFragment {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  sanitizeRecalledTree(tpl.content);
  return tpl.content;
}

/** Mount a stored snapshot as the frozen surface. 'frozen' snapshots carry
 *  their own positioning; legacy story-root snapshots are placed at the live
 *  root's rect as the best proxy for the original box. */
export function mountRecalledView(snap: DomSnapshot, liveRoot: HTMLElement): FrozenMount {
  let mount: FrozenMount;
  perfMark('communicado:recall', () => {
    mount = mountRecalledViewInner(snap, liveRoot);
  });
  return mount!;
}

function mountRecalledViewInner(snap: DomSnapshot, liveRoot: HTMLElement): FrozenMount {
  const rect = liveRoot.getBoundingClientRect();
  const container = buildFrozenContainer(liveRoot);
  const content = parseRecalled(snap.html);
  if (snap.surface === 'frozen') {
    container.appendChild(content);
  } else {
    const holder = document.createElement('div');
    holder.style.cssText = `position:absolute;left:${rect.left}px;top:${rect.top}px;width:${Math.max(1, Math.round(snap.width || rect.width))}px;`;
    holder.appendChild(content);
    container.appendChild(holder);
  }
  document.body.appendChild(container);

  const storyClone =
    container.querySelector<HTMLElement>('[data-communicado-frozen-story]') ??
    container.querySelector<HTMLElement>('#storybook-root') ??
    (container.firstElementChild as HTMLElement | null) ??
    container;
  // Older snapshots serialized the container itself; that nested frozen div is not a portal.
  const portalClones = Array.from(container.children).filter(
    (c): c is HTMLElement =>
      c instanceof HTMLElement && c !== storyClone && !c.hasAttribute('data-communicado-frozen'),
  );
  unsqueezeContainer(container, storyClone);
  return { container, storyClone, portalClones, teardown: () => container.remove() };
}
