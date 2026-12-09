/** Minimal DOM stand-in: just the surface hittest and the snapshot sanitizer touch. Node has no layout engine. */

const fakeDoc = { createElement: (tag) => new FakeElement({ tagName: tag.toUpperCase() }) };

/** The selector subset the sanitizer uses: comma lists of tag[attr][attr=value], plus '*'. */
const selPartMatches = (el, part) => {
  if (part === '*') return true;
  const m = /^([a-zA-Z][a-zA-Z0-9-]*)?((?:\[[^\]]+\])*)$/.exec(part);
  if (!m) return false;
  if (m[1] && el.tagName.toLowerCase() !== m[1].toLowerCase()) return false;
  const attrRe = /\[([a-zA-Z-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]+)))?\]/g;
  let am;
  while ((am = attrRe.exec(m[2]))) {
    const want = am[2] ?? am[3] ?? am[4];
    if (want === undefined) {
      if (!(am[1] in el.attrs)) return false;
    } else if (el.attrs[am[1]] !== want) return false;
  }
  return true;
};
const selMatches = (el, rawSel) =>
  rawSel.split(',').map((s) => s.trim()).filter(Boolean).some((part) => selPartMatches(el, part));

export class FakeElement {
  constructor(opts = {}) {
    this.tagName = opts.tagName ?? 'DIV';
    this.attrs = { ...(opts.attrs ?? {}) };
    this.children = opts.children ?? [];
    this.parent = null;
    this.pe = opts.pe ?? 'auto'; // computed pointer-events
    this.visible = opts.visible ?? true;
    this.rect = opts.rect ?? { x: 0, y: 0, w: 100, h: 50 };
    for (const c of this.children) c.parent = this;
  }
  get id() { return this.attrs.id ?? ''; }
  get parentElement() { return this.parent; }
  get ownerDocument() { return fakeDoc; }
  get parentNode() { return this.parent; }
  get firstChild() { return this.children[0] ?? null; }
  appendChild(node) {
    node.remove?.();
    this.children.push(node);
    node.parent = this;
    return node;
  }
  get attributes() { return Object.entries(this.attrs).map(([name, value]) => ({ name, value })); }
  hasAttribute(name) { return name in this.attrs; }
  getAttribute(name) { return this.attrs[name] ?? null; }
  setAttribute(name, value) { this.attrs[name] = String(value); }
  removeAttribute(name) { delete this.attrs[name]; }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this);
    this.parent = null;
  }
  replaceChild(newNode, oldNode) {
    this.children = this.children.map((c) => (c === oldNode ? newNode : c));
    newNode.parent = this;
    oldNode.parent = null;
  }
  closest(sel) {
    const attr = sel.match(/\[(.+)\]/)?.[1] ?? null;
    let cur = this;
    while (cur) {
      if (attr && cur.attrs[attr] != null) return cur;
      cur = cur.parent;
    }
    return null;
  }
  contains(el) {
    let cur = el;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parent;
    }
    return false;
  }
  /** Descendants in document order. */
  querySelectorAll(selector = '*') {
    const out = [];
    const walk = (n) => {
      for (const c of n.children) {
        if (selMatches(c, selector)) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
}

export const withRoot = (children) => new FakeElement({ children, tagName: 'ROOT' });
