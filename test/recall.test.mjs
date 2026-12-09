import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applyRecallScroll } from './.build/recall.mjs';

const container = () => ({ scrollLeft: 0, scrollTop: 0 });

describe('applyRecallScroll', () => {
  it('applies a frozen snapshot scroll as is', () => {
    const c = container();
    assert.equal(applyRecallScroll({ surface: 'frozen', scroll: { x: 12, y: 340 } }, c, { x: 500, y: 900 }), true);
    assert.deepEqual(c, { scrollLeft: 12, scrollTop: 340 });
  });

  it('offsets a story-root snapshot by the live window scroll, clamped at 0', () => {
    const c = container();
    assert.equal(applyRecallScroll({ scroll: { x: 0, y: 500 } }, c, { x: 0, y: 180 }), true);
    assert.deepEqual(c, { scrollLeft: 0, scrollTop: 320 });
    const d = container();
    applyRecallScroll({ scroll: { x: 0, y: 90 } }, d, { x: 0, y: 400 });
    assert.deepEqual(d, { scrollLeft: 0, scrollTop: 0 });
  });

  it('leaves the container alone without a usable scroll', () => {
    const c = container();
    assert.equal(applyRecallScroll({}, c, { x: 0, y: 0 }), false);
    assert.equal(applyRecallScroll(null, c, { x: 0, y: 0 }), false);
    assert.equal(applyRecallScroll({ scroll: { x: 'nope', y: 2 } }, c, { x: 0, y: 0 }), false);
    assert.deepEqual(c, { scrollLeft: 0, scrollTop: 0 });
  });
});
