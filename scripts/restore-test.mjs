#!/usr/bin/env node
/** storybook-communicado — restoreSearch / unrestorable unit tests (against dist/restore.mjs). */
import assert from 'node:assert';
import { restoreSearch, unrestorable } from '../dist/restore.mjs';

let passed = 0;
let failed = 0;
function check(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (err) {
    failed++;
    console.log(`  FAIL ${name}\n       ${err.message}`);
  }
}

check('bare story', () => {
  assert.strictEqual(restoreSearch({ storyId: 'demo--story' }), '?path=/story/demo--story');
});

check('theme, globals, args and thread id', () => {
  const s = restoreSearch(
    { storyId: 'demo--story', context: { theme: 'dark', globals: { locale: 'en' }, args: { label: 'Hi there', size: 3, on: false, none: null } } },
    { threadId: 't 1' },
  );
  assert.strictEqual(s, '?path=/story/demo--story&globals=locale:en;theme:dark&args=label:Hi+there;size:3;on:false;none:!null&communicado=t%201');
});

check('theme overrides globals.theme', () => {
  assert.strictEqual(restoreSearch({ storyId: 'a--b', context: { theme: 'light', globals: { theme: 'dark' } } }), '?path=/story/a--b&globals=theme:light');
});

check('unsafe values are skipped and reported', () => {
  const context = { args: { obj: { a: 1 }, list: [1], url: 'a&b=c', bad: 'x;y:z', ok: 'fine', 'we:ird': 1, inf: Infinity } };
  assert.strictEqual(restoreSearch({ storyId: 'a--b', context }), '?path=/story/a--b&args=ok:fine');
  assert.deepStrictEqual(unrestorable(context), ['args.obj', 'args.list', 'args.url', 'args.bad', 'args.we:ird', 'args.inf']);
  assert.deepStrictEqual(unrestorable({ globals: { backgrounds: { value: '#fff' } } }), ['globals.backgrounds']);
  assert.deepStrictEqual(unrestorable(undefined), []);
});

check('story id is url-encoded', () => {
  assert.strictEqual(restoreSearch({ storyId: 'a&b' }), '?path=/story/a%26b');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
