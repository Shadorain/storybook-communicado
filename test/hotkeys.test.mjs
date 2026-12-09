import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_HOTKEYS, altMatches, hotkeyLabel, hotkeyMatches, isTypingTarget, parseHotkey } from './.build/hotkeys.mjs';

const kev = (over = {}) => ({ key: 'x', code: 'KeyX', altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, ...over });

function captureInfo(fn) {
  const notes = [];
  const orig = console.info;
  console.info = (...a) => notes.push(a.join(' '));
  try {
    fn();
  } finally {
    console.info = orig;
  }
  return notes;
}

describe('parseHotkey', () => {
  it('defaults avoid Storybook alt shortcuts', () => {
    assert.deepEqual(DEFAULT_HOTKEYS, { pin: 'alt+c', region: 'alt+b', layer: 'alt+l', drawer: 'alt+p', help: '?', freeze: 'alt+i' });
  });

  it('parses alt chords case-insensitively and makes plain letters require alt', () => {
    assert.deepEqual(parseHotkey('alt+c', 'alt+c'), { key: 'c', alt: true });
    assert.deepEqual(parseHotkey(undefined, 'alt+i'), { key: 'i', alt: true });
    assert.deepEqual(parseHotkey('ALT+I', 'alt+c'), { key: 'i', alt: true });
    assert.deepEqual(parseHotkey('c', 'alt+c'), { key: 'c', alt: true });
    assert.deepEqual(parseHotkey('?', '?'), { key: '?', alt: false });
  });

  it('ignores whitespace inside a spec', () => {
    assert.deepEqual(parseHotkey('alt + c', 'alt+c'), { key: 'c', alt: true });
    assert.deepEqual(parseHotkey('ALT + C', 'alt+c'), { key: 'c', alt: true });
    assert.deepEqual(parseHotkey('⌥ I', 'alt+i'), { key: 'i', alt: true });
  });

  it('binds the fallback chord for a spec with no key', () => {
    assert.deepEqual(parseHotkey('alt+', 'alt+c'), { key: 'c', alt: true });
    assert.deepEqual(parseHotkey('alt', 'alt+i'), { key: 'i', alt: true });
    assert.deepEqual(parseHotkey('alt+', 'alt+'), { key: 'alt+', alt: true });
  });

  it('announces the fallback substitution once per spec, without the plain-key warning', () => {
    const notes = captureInfo(() => {
      assert.deepEqual(parseHotkey('   ', 'alt+c'), { key: 'c', alt: true });
      assert.deepEqual(parseHotkey('alt+', 'alt+c'), { key: 'c', alt: true });
    });
    const degenerate = notes.filter((n) => n.includes('is degenerate'));
    assert.ok(degenerate.length >= 1);
    assert.ok(degenerate.every((n) => n.includes('binds the DEFAULT') && n.includes('alt+c')));
    assert.equal(notes.filter((n) => n.includes('plain-key spec')).length, 0);
    const again = captureInfo(() => parseHotkey('alt+', 'alt+c'));
    assert.equal(again.filter((n) => n.includes('is degenerate')).length, 0);
  });
});

describe('hotkeyMatches', () => {
  it('matches the physical key and refuses ctrl or meta', () => {
    const spec = { key: 'i', alt: true };
    assert.ok(hotkeyMatches(kev({ code: 'KeyI', altKey: true }), spec));
    assert.ok(!hotkeyMatches(kev({ code: 'KeyI', altKey: true, ctrlKey: true }), spec));
    assert.ok(!hotkeyMatches(kev({ code: 'KeyI', altKey: true, metaKey: true }), spec));
    assert.ok(!hotkeyMatches(kev({ code: 'KeyI' }), spec));
  });

  it('leaves alt+shift+letter to Storybook but still matches shifted "?"', () => {
    assert.ok(!hotkeyMatches(kev({ code: 'KeyI', altKey: true, shiftKey: true }), { key: 'i', alt: true }));
    assert.ok(!hotkeyMatches(kev({ code: 'KeyL', altKey: true, shiftKey: true }), { key: 'l', alt: true }));
    assert.ok(hotkeyMatches(kev({ key: '?', code: 'Slash', shiftKey: true }), { key: '?', alt: false }));
  });

  it('accepts AltGr (ctrl+alt with the AltGraph modifier) and nothing else with ctrl', () => {
    const spec = { key: 'c', alt: true };
    const altGr = (over = {}) => kev({ code: 'KeyC', altKey: true, ctrlKey: true, getModifierState: (m) => m === 'AltGraph', ...over });
    assert.ok(hotkeyMatches(altGr(), spec));
    assert.ok(!hotkeyMatches(kev({ code: 'KeyC', altKey: true, ctrlKey: true }), spec));
    assert.ok(!hotkeyMatches(altGr({ shiftKey: true }), spec));
    assert.ok(!hotkeyMatches(altGr({ metaKey: true }), spec));
    assert.ok(!hotkeyMatches(altGr({ code: 'KeyX' }), spec));
    assert.ok(altMatches(altGr(), spec));
  });
});

describe('altMatches', () => {
  it('lets plain-key configs fire with alt held', () => {
    const legacy = parseHotkey('c', 'alt+c');
    assert.ok(altMatches(kev({ code: 'KeyC', altKey: true }), legacy));
    assert.ok(!altMatches(kev({ code: 'KeyC' }), legacy));
    assert.ok(!altMatches(kev({ code: 'KeyC', altKey: true, shiftKey: true }), legacy));
  });
});

describe('hotkeyLabel', () => {
  it('renders chords', () => {
    assert.equal(hotkeyLabel('alt+i'), '⌥I');
    assert.equal(hotkeyLabel('alt + c'), '⌥C');
    assert.equal(hotkeyLabel('?'), '?');
  });

  it('shows the fallback chord for empty or key-less specs, else nothing', () => {
    assert.equal(hotkeyLabel('alt +'), '');
    assert.equal(hotkeyLabel('alt+', 'alt+c'), '⌥C');
    assert.equal(hotkeyLabel('alt', 'alt+i'), '⌥I');
    assert.equal(hotkeyLabel('  ', 'alt+b'), '⌥B');
    assert.equal(hotkeyLabel(undefined), '');
  });
});

describe('isTypingTarget', () => {
  it('is true for form fields and contentEditable only', () => {
    globalThis.HTMLElement ??= class {};
    const el = (tagName, extra = {}) => Object.assign(Object.create(globalThis.HTMLElement.prototype), { tagName, ...extra });
    assert.ok(isTypingTarget(el('INPUT')));
    assert.ok(isTypingTarget(el('TEXTAREA')));
    assert.ok(isTypingTarget(el('SELECT')));
    assert.ok(isTypingTarget(el('DIV', { isContentEditable: true })));
    assert.ok(!isTypingTarget(el('BUTTON')));
    assert.ok(!isTypingTarget(null));
    assert.ok(!isTypingTarget({ tagName: 'INPUT' }));
  });
});
