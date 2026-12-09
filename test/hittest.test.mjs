import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FakeElement, withRoot } from './helpers/fake-dom.mjs';
import { GreyedGate, deepestGreyedAt, hitTest, inOverlay, isPinnableTarget } from './.build/hittest.mjs';

const depsFor = (stack) => ({
  elementsFromPoint: () => stack,
  getRect: (el) => el.rect,
  getPointerEvents: (el) => el.pe,
  isVisible: (el) => el.visible,
});
const gate = () => new GreyedGate({ getPointerEvents: (el) => el.pe });

describe('hitTest', () => {
  it('never picks our own pointer-events:none overlay chrome', () => {
    const hoverBox = new FakeElement({ pe: 'none', rect: { x: 10, y: 10, w: 20, h: 10 } });
    const overlay = new FakeElement({ pe: 'none', attrs: { 'data-communicado-overlay': '1' }, children: [hoverBox] });
    const card = new FakeElement({ rect: { x: 0, y: 0, w: 200, h: 100 } });
    const root = withRoot([card, overlay]);
    const g = gate();
    assert.equal(g.check(root), false);
    assert.equal(hitTest(20, 15, root, g, depsFor([card, root])), card);
  });

  it('returns the stack top when nothing is greyed out', () => {
    const root = withRoot([new FakeElement(), new FakeElement()]);
    const g = gate();
    assert.equal(g.check(root), false);
    const top = root.children[0];
    assert.equal(hitTest(5, 5, root, g, depsFor([top, root])), top);
  });

  it('refines to the deepest greyed-out descendant of the stack top', () => {
    const lockedButton = new FakeElement({ tagName: 'BUTTON', pe: 'none', rect: { x: 20, y: 20, w: 40, h: 16 } });
    const row = new FakeElement({ pe: 'none', rect: { x: 10, y: 15, w: 120, h: 26 }, children: [lockedButton] });
    const section = new FakeElement({ pe: 'none', rect: { x: 0, y: 0, w: 160, h: 60 }, children: [row] });
    const card = new FakeElement({ rect: { x: 0, y: 0, w: 200, h: 100 }, children: [section] });
    const root = withRoot([card]);
    assert.equal(hitTest(40, 28, root, gate(), depsFor([card, root])), lockedButton);
  });

  it('ignores a greyed-out veil that is not inside the stack top', () => {
    const button = new FakeElement({ tagName: 'BUTTON', rect: { x: 0, y: 0, w: 80, h: 30 } });
    const veil = new FakeElement({ pe: 'none', rect: { x: 0, y: 0, w: 400, h: 300 } });
    const root = withRoot([veil, button]);
    assert.equal(hitTest(40, 15, root, gate(), depsFor([button, root])), button);
  });

  it('skips hidden candidates and treats the right edge as outside', () => {
    const hiddenBtn = new FakeElement({ tagName: 'BUTTON', pe: 'none', visible: false, rect: { x: 10, y: 10, w: 30, h: 12 } });
    const edgeBtn = new FakeElement({ tagName: 'BUTTON', pe: 'none', rect: { x: 40, y: 10, w: 30, h: 12 } });
    const card = new FakeElement({ rect: { x: 0, y: 0, w: 200, h: 100 }, children: [hiddenBtn, edgeBtn] });
    const root = withRoot([card]);
    const deps = depsFor([card, root]);
    assert.equal(hitTest(25, 16, root, gate(), deps), card);
    assert.equal(hitTest(70, 16, root, gate(), deps), card);
    assert.equal(hitTest(69.9, 16, root, gate(), deps), edgeBtn);
  });

  it('returns null for an empty stack', () => {
    assert.equal(hitTest(5, 5, withRoot([new FakeElement()]), gate(), depsFor([])), null);
  });
});

describe('deepestGreyedAt', () => {
  it('prefers DOM depth over a smaller shallower candidate', () => {
    const shallow = new FakeElement({ pe: 'none', rect: { x: 0, y: 0, w: 40, h: 40 } });
    const deep = new FakeElement({ pe: 'none', rect: { x: 0, y: 0, w: 90, h: 90 } });
    const host = new FakeElement({ rect: { x: 0, y: 0, w: 600, h: 600 }, children: [shallow, new FakeElement({ children: [new FakeElement({ children: [deep] })] })] });
    const root = withRoot([host]);
    assert.equal(deepestGreyedAt(20, 20, root, [host, root], depsFor([host, root])), deep);
  });

  it('prefers the smaller box at equal depth', () => {
    const big = new FakeElement({ pe: 'none', rect: { x: 0, y: 0, w: 500, h: 500 } });
    const small = new FakeElement({ pe: 'none', rect: { x: 5, y: 5, w: 60, h: 60 } });
    const host = new FakeElement({ rect: { x: 0, y: 0, w: 600, h: 600 }, children: [new FakeElement({ children: [big, small] })] });
    const root = withRoot([host]);
    assert.equal(deepestGreyedAt(30, 30, root, [host, root], depsFor([host, root])), small);
  });
});

describe('inOverlay', () => {
  it('detects elements inside our overlay', () => {
    const inner = new FakeElement();
    const overlay = new FakeElement({ attrs: { 'data-communicado-overlay': '1' }, children: [inner] });
    assert.ok(inOverlay(overlay));
    assert.ok(inOverlay(inner));
    assert.ok(!inOverlay(new FakeElement()));
  });
});

describe('isPinnableTarget', () => {
  it('accepts strict descendants of the scope only', () => {
    const btn = new FakeElement({ tagName: 'BUTTON' });
    const wrap = new FakeElement({ children: [btn] });
    const root = withRoot([wrap]);
    const body = new FakeElement({ tagName: 'BODY' });
    new FakeElement({ tagName: 'HTML', children: [body, root] });
    assert.equal(isPinnableTarget(btn, root), true);
    assert.equal(isPinnableTarget(wrap, root), true);
    assert.equal(isPinnableTarget(body, root), false);
    assert.equal(isPinnableTarget(root, root), false);
    assert.equal(isPinnableTarget(null, root), false);
  });
});
