import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildContext, diffArgs, filterGlobals, noteCounts, sameCommit } from './.build/context.mjs';

describe('diffArgs', () => {
  it('returns changed keys, removed keys as undefined', () => {
    assert.deepEqual(diffArgs({ label: 'Hi', size: 'md', gone: 1 }, { label: 'Hi', size: 'lg', added: true }), { size: 'lg', gone: undefined, added: true });
  });
  it('compares objects by value', () => {
    assert.deepEqual(diffArgs({ o: { a: [1, 2] } }, { o: { a: [1, 2] } }), {});
    assert.deepEqual(diffArgs({ o: { a: [1, 2] } }, { o: { a: [1, 3] } }), { o: { a: [1, 3] } });
  });
  it('never counts functions', () => assert.deepEqual(diffArgs({ onClick: () => 1 }, { onClick: () => 2 }), {}));
  it('handles missing sides', () => {
    assert.deepEqual(diffArgs(undefined, { a: 1 }), { a: 1 });
    assert.deepEqual(diffArgs(undefined, undefined), {});
  });
});

describe('filterGlobals', () => {
  it('drops Storybook tooling globals', () => {
    assert.deepEqual(
      filterGlobals({ theme: 'dark', measureEnabled: false, outline: false, backgrounds: { value: '#000' }, grid: false, locale: 'en', density: 'compact' }),
      { theme: 'dark', density: 'compact' },
    );
  });
  it('keeps viewport only when set', () => {
    assert.deepEqual(filterGlobals({ viewport: { value: undefined, isRotated: false } }), {});
    assert.deepEqual(filterGlobals({ viewport: {} }), {});
    assert.deepEqual(filterGlobals({ viewport: '' }), {});
    assert.deepEqual(filterGlobals({ viewport: { value: 'mobile1', isRotated: false } }), { viewport: { value: 'mobile1', isRotated: false } });
  });
});

describe('buildContext', () => {
  it('collects theme, globals, rounded viewport and changed args', () => {
    assert.deepEqual(
      buildContext({ globals: { theme: 'dark', outline: true }, initialArgs: { a: 1 }, args: { a: 2 }, viewport: { width: 800.4, height: 600.6 } }),
      { theme: 'dark', globals: { theme: 'dark' }, viewport: { width: 800, height: 601 }, args: { a: 2 } },
    );
  });
  it('omits unchanged parts', () => {
    assert.deepEqual(buildContext({ globals: { outline: false }, initialArgs: { a: 1 }, args: { a: 1 }, viewport: { width: 1, height: 2 } }), { viewport: { width: 1, height: 2 } });
  });
});

describe('sameCommit', () => {
  it('compares abbreviated hashes by prefix and treats unknown as same', () => {
    assert.ok(sameCommit('abc1234', 'abc1234def567890'));
    assert.ok(!sameCommit('abc1234', 'def5678'));
    assert.ok(sameCommit(null, 'def5678'));
  });
});

describe('noteCounts', () => {
  it('counts open and rejected as to do, fixed as to check, per entry and per component', () => {
    const m = noteCounts([
      { storyId: 'button--primary', status: 'open' },
      { storyId: 'button--primary', status: 'rejected' },
      { storyId: 'button--danger', status: 'open' },
      { storyId: 'button--danger', status: 'fixed' },
      { storyId: 'card--basic', status: 'resolved' },
      { storyId: 'card--docs', status: 'open' },
    ]);
    assert.deepEqual(Object.fromEntries(m), {
      'button--primary': { todo: 2, check: 0 },
      button: { todo: 3, check: 1 },
      'button--danger': { todo: 1, check: 1 },
      'card--docs': { todo: 1, check: 0 },
      card: { todo: 1, check: 0 },
    });
  });
});
