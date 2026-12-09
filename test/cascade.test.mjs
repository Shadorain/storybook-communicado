import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cascadeSlots } from './.build/cascade.mjs';

const VW = 980;
const VH = 237;
const maxX = VW - 26;
const maxY = VH - 26;
const inViewport = (s) => s.x >= 2 && s.x <= maxX && s.y >= 2 && s.y <= maxY;
const distinct = (slots) => new Set(slots.map((s) => `${s.x},${s.y}`)).size;

describe('cascadeSlots', () => {
  it('separates two pins far past the bottom-right corner and keeps them visible', () => {
    const [a, b] = cascadeSlots([{ x: 975, y: 255 }, { x: 970, y: 250 }], VW, VH);
    assert.ok(Math.abs(a.x - b.x) >= 10 && Math.abs(a.y - b.y) >= 10);
    assert.ok(inViewport(a) && inViewport(b));
  });

  it('separates two pins just past the corner', () => {
    const [a, b] = cascadeSlots([{ x: 959, y: 238 }, { x: 960, y: 239 }], VW, VH);
    assert.ok(Math.abs(a.x - b.x) >= 10 && Math.abs(a.y - b.y) >= 10);
  });

  it('ladders identical anchors down-right in 10px steps', () => {
    const slots = cascadeSlots(Array.from({ length: 5 }, () => ({ x: 400, y: 110 })), VW, VH);
    assert.equal(distinct(slots), 5);
    assert.equal(slots[1].x - slots[0].x, 10);
    assert.equal(slots[1].y - slots[0].y, 10);
  });

  it('cascades different anchors clamped to the same edge slot', () => {
    const [a, b] = cascadeSlots([{ x: 960, y: 80 }, { x: 975, y: 84 }], VW, VH);
    assert.ok(a.x !== b.x || Math.abs(b.y - a.y) >= 10);
  });

  it('places a lone pin at the plain clamp position', () => {
    assert.deepEqual(cascadeSlots([{ x: 500, y: 200 }], VW, VH), [{ x: 496, y: 174 }]);
  });

  it('does not cascade regions', () => {
    const [a, b] = cascadeSlots([{ x: 500, y: 200 }, { x: 502, y: 202, region: true }], VW, VH);
    assert.equal(a.x, 496);
    assert.equal(b.x, 498);
  });

  it('keeps a deep corner stack distinct and in the viewport', () => {
    const slots = cascadeSlots(Array.from({ length: 8 }, () => ({ x: 975, y: 255 })), VW, VH);
    assert.ok(slots.every(inViewport));
    assert.equal(distinct(slots), 8);
  });
});
