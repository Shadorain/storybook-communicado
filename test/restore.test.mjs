import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { restoreSearch, unrestorable } from './.build/restore.mjs';

describe('restoreSearch', () => {
  it('links a bare story', () => {
    assert.equal(restoreSearch({ storyId: 'demo--story' }), '?path=/story/demo--story');
  });

  it('links docs entries to the docs view', () => {
    assert.equal(restoreSearch({ storyId: 'catalog-index--docs' }, { threadId: 't1' }), '?path=/docs/catalog-index--docs&communicado=t1');
  });

  it('encodes theme, globals, args and the thread id', () => {
    const s = restoreSearch(
      { storyId: 'demo--story', context: { theme: 'dark', globals: { locale: 'en' }, args: { label: 'Hi there', size: 3, on: false, none: null } } },
      { threadId: 't 1' },
    );
    assert.equal(s, '?path=/story/demo--story&globals=locale:en;theme:dark&args=label:Hi+there;size:3;on:false;none:!null&communicado=t%201');
  });

  it('lets theme override globals.theme', () => {
    assert.equal(restoreSearch({ storyId: 'a--b', context: { theme: 'light', globals: { theme: 'dark' } } }), '?path=/story/a--b&globals=theme:light');
  });

  it('url-encodes the story id', () => {
    assert.equal(restoreSearch({ storyId: 'a&b' }), '?path=/story/a%26b');
  });
});

describe('unrestorable', () => {
  it('reports values the URL cannot carry', () => {
    const context = { args: { obj: { a: 1 }, list: [1], url: 'a&b=c', bad: 'x;y:z', ok: 'fine', 'we:ird': 1, inf: Infinity } };
    assert.equal(restoreSearch({ storyId: 'a--b', context }), '?path=/story/a--b&args=ok:fine');
    assert.deepEqual(unrestorable(context), ['args.obj', 'args.list', 'args.url', 'args.bad', 'args.we:ird', 'args.inf']);
    assert.deepEqual(unrestorable({ globals: { backgrounds: { value: '#fff' } } }), ['globals.backgrounds']);
    assert.deepEqual(unrestorable(undefined), []);
  });
});
