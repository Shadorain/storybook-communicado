/** Hotkey parsing, matching and labels, shared by the preview layer and the manager bridge. */

export interface HotkeySpec {
  key: string;
  alt: boolean;
}

export interface Hotkeys {
  pin: string;
  region: string;
  layer: string;
  /** Toggles the threads panel; the name predates the panel and stays for config compatibility. */
  drawer: string;
  help: string;
  freeze: string;
}

// Storybook claims alt+F/D/R/S/T/A/V/O and alt+shift+E/I/L; these avoid all of them.
export const DEFAULT_HOTKEYS: Hotkeys = { pin: 'alt+c', region: 'alt+b', layer: 'alt+l', drawer: 'alt+p', help: '?', freeze: 'alt+i' };

// The '+' must be consumed by the prefix match itself; an `alt|alt\+` alternation lets bare `alt` win and leaves key '+c'.
const ALT_PREFIX = /^(?:alt|option|opt|⌥)\+?/;

function splitSpec(spec: string): { raw: string; alt: boolean; key: string } {
  const raw = spec.trim().toLowerCase().replace(/\s+/g, '');
  return { raw, alt: ALT_PREFIX.test(raw), key: raw.replace(ALT_PREFIX, '') };
}

function chordLabel(alt: boolean, key: string): string {
  const shown = key.length === 1 ? key.toUpperCase() : key;
  return alt ? `⌥${shown}` : shown;
}

const warnedLegacyKeys = new Set<string>();
function warnLegacyHotkey(userSpec: string | undefined, raw: string, withAlt: boolean): void {
  if (!userSpec || withAlt || raw === '?' || !raw) return;
  if (warnedLegacyKeys.has(raw)) return;
  warnedLegacyKeys.add(raw);
  console.info(
    `[storybook-communicado] hotkey "${userSpec}" is a plain-key spec: plain keys collide with story interactions, so it fires with ⌥/Alt held — "${raw}" now means ⌥${raw.toUpperCase()}. Set parameters.communicado.hotkeys to "alt+${raw}" to make the intent explicit (this fires on the physical key via e.code, so macOS Option composition is fine).`,
  );
}

const warnedDegenerateKeys = new Set<string>();
function noteDegenerateHotkey(userSpec: string | undefined, raw: string, fbKey: string, fbAlt: boolean): void {
  if (!userSpec || warnedDegenerateKeys.has(raw)) return;
  warnedDegenerateKeys.add(raw);
  console.info(
    `[storybook-communicado] hotkey "${userSpec}" is degenerate (no key after the alt prefix / nothing but whitespace) — it now binds the DEFAULT ${chordLabel(fbAlt, fbKey)}. Set parameters.communicado.hotkeys to a full spec like "${fbAlt ? 'alt+' : ''}${fbKey}" to make the binding explicit.`,
  );
}

/** Letters and digits always require Alt, so a plain `c` behaves as alt+c instead of stealing typing in stories. */
const isCollidable = (key: string): boolean => /^[a-z0-9]$/.test(key);

export function parseHotkey(spec: string | undefined, fallback: string): HotkeySpec {
  const { raw, alt, key } = splitSpec(spec || fallback);
  warnLegacyHotkey(spec, raw, alt);
  if (!key) {
    // 'alt+' or bare 'alt': bind the fallback's chord rather than an unmatchable key.
    const fb = splitSpec(fallback || '');
    if (fb.key) {
      const fbAlt = fb.alt || isCollidable(fb.key);
      noteDegenerateHotkey(spec, raw, fb.key, fbAlt);
      return { key: fb.key, alt: fbAlt };
    }
  }
  return { key: key || fallback, alt: alt || isCollidable(key) };
}

export function isLetterSpecKey(key: string): boolean {
  return key.length === 1 && key >= 'a' && key <= 'z';
}

/** Letters match on the physical key (e.code): macOS Option composes characters, so e.key is 'ç' for ⌥C. */
function physicalLetter(e: KeyboardEvent): string | null {
  return e.code.startsWith('Key') ? e.code.slice(3).toLowerCase() : null;
}

export function hotkeyMatches(e: KeyboardEvent, spec: HotkeySpec): boolean {
  const isLetterSpec = isLetterSpecKey(spec.key);
  const keyOk = isLetterSpec ? physicalLetter(e) === spec.key : e.key.toLowerCase() === spec.key;
  if (!keyOk || e.metaKey) return false;
  // AltGr reports as ctrl+alt on European layouts; any other Ctrl chord is an OS or browser shortcut.
  if (e.ctrlKey && e.getModifierState?.('AltGraph') !== true) return false;
  // alt+shift+letter belongs to Storybook (open in isolation, copy story link, open in editor).
  if (e.shiftKey && isLetterSpec) return false;
  return e.altKey === spec.alt;
}

/** Plain-key specs also respond to alt+same key. */
export function altMatches(e: KeyboardEvent, spec: HotkeySpec): boolean {
  if (hotkeyMatches(e, spec)) return true;
  if (e.shiftKey) return false;
  return !!e.altKey && !spec.alt && physicalLetter(e) === spec.key;
}

/** True for text-entry targets, where hotkeys must never fire. */
export function isTypingTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  return t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable;
}

/**
 * Display form: 'alt+i' → '⌥I'. Empty or degenerate specs show the fallback's
 * chord, because that is what parseHotkey binds; without a fallback they show ''.
 */
export function hotkeyLabel(spec: string | undefined | null, fallback?: string): string {
  const { raw, alt, key } = splitSpec(spec ?? '');
  if (raw && key) return chordLabel(alt, key);
  if (!fallback) return '';
  const fb = splitSpec(fallback);
  return fb.key ? chordLabel(fb.alt, fb.key) : '';
}
