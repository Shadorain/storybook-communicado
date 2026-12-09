import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fingerprintOwnTextOk, iou, textQuoteGate } from './.build/anchor.mjs';

describe('textQuoteGate', () => {
  const then = { x: 10, y: 20, w: 100, h: 40 };
  const samePlace = { x: 12, y: 22, w: 96, h: 38 };
  const elsewhere = { x: 500, y: 400, w: 100, h: 40 };

  it('requires box overlap at the capture viewport width', () => {
    assert.equal(textQuoteGate(samePlace, then, 1280, 1280), true);
    assert.equal(textQuoteGate(elsewhere, then, 1280, 1280), false);
    assert.equal(textQuoteGate(elsewhere, then, 1280, 1281), false);
  });

  it('trusts the text alone after a relayout', () => {
    assert.equal(textQuoteGate(elsewhere, then, 1280, 720), true);
    assert.equal(textQuoteGate(elsewhere, then, 720, 1280), true);
  });

  it('computes IoU', () => {
    assert.ok(iou(samePlace, then) >= 0.3);
    assert.equal(iou(elsewhere, then), 0);
  });
});

describe('fingerprintOwnTextOk', () => {
  const recorded = 'row a — monthly summary';
  it('rejects a neighbouring row with different text', () => assert.equal(fingerprintOwnTextOk('Row B — quarterly figures', recorded), false));
  it('accepts the same text after normalization', () => {
    assert.equal(fingerprintOwnTextOk('Row A — monthly summary', recorded), true);
    assert.equal(fingerprintOwnTextOk('  Row  A   —\n monthly SUMMARY ', recorded), true);
  });
  it('accepts anchors without recorded text', () => assert.equal(fingerprintOwnTextOk('anything at all', undefined), true));
  it('accepts textless elements', () => assert.equal(fingerprintOwnTextOk('', ''), true));
  it('rejects changed dynamic text', () => assert.equal(fingerprintOwnTextOk('5 notifications', '3 notifications'), false));
});
