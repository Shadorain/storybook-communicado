/**
 * `@name` mentions in note bodies. A single-word name is written `@Ana`; a
 * name with spaces is bracketed, `@[Ana Lima]`.
 */

const WORD = /^[\p{L}\p{N}._-]+$/u;
// the mention must start a word: not part of an email address
const MENTION = /(^|[^\p{L}\p{N}._@-])@(?:\[([^\]\n]{1,80})\]|([\p{L}\p{N}._-]{1,80}))/gu;

/** The written form of a mention for `name`. */
export function mentionToken(name: string): string {
  return WORD.test(name) ? `@${name}` : `@[${name}]`;
}

export interface MentionMatch {
  /** Offset of the `@`. */
  index: number;
  length: number;
  name: string;
}

/** Every mention in `text`, in order, outside inline and fenced code. */
export function findMentions(text: string): MentionMatch[] {
  const masked = text.replace(/```[\s\S]*?```|`[^`\n]*`/g, (m) => ' '.repeat(m.length));
  const out: MentionMatch[] = [];
  for (const m of masked.matchAll(MENTION)) {
    const name = (m[2] ?? m[3] ?? '').trim().replace(/[.\-_]+$/, '');
    if (!name) continue;
    const index = (m.index ?? 0) + m[1].length;
    const length = m[2] !== undefined ? m[2].length + 3 : name.length + 1;
    out.push({ index, length, name });
  }
  return out;
}

/** Distinct mentioned names, first occurrence order, compared case-insensitively. */
export function parseMentions(text: string): string[] {
  const seen = new Map<string, string>();
  for (const m of findMentions(text)) if (!seen.has(m.name.toLowerCase())) seen.set(m.name.toLowerCase(), m.name);
  return [...seen.values()];
}

export const mentionsName = (mentions: readonly string[] | undefined, name: string): boolean =>
  !!name.trim() && !!mentions?.some((m) => m.toLowerCase() === name.trim().toLowerCase());

/** People to suggest: `people` deduplicated case-insensitively and sorted, with `me` last (you rarely tag yourself, but may). */
export function knownAuthors(people: readonly string[], me = ''): string[] {
  const self = me.trim().toLowerCase();
  const byKey = new Map<string, string>();
  for (const n of people) {
    const name = n.trim();
    if (name && name.toLowerCase() !== self && !byKey.has(name.toLowerCase())) byKey.set(name.toLowerCase(), name);
  }
  const others = [...byKey.values()].sort((a, b) => a.localeCompare(b));
  return self ? [...others, me.trim()] : others;
}

export interface ActiveMention {
  /** Offset of the `@` being typed. */
  start: number;
  query: string;
}

/** The mention being typed at `caret`, for autocomplete. */
export function activeMention(text: string, caret: number): ActiveMention | null {
  const before = text.slice(0, caret);
  const m = /(^|[\s(])@(\[[^\]\n]*|[\p{L}\p{N}._-]*)$/u.exec(before);
  if (!m) return null;
  const raw = m[2];
  return { start: caret - raw.length - 1, query: raw.startsWith('[') ? raw.slice(1) : raw };
}

/** Text with the typed mention at `active` replaced by `name`'s token and a space; returns the new caret too. */
export function insertMention(text: string, caret: number, active: ActiveMention, name: string): { text: string; caret: number } {
  const token = `${mentionToken(name)} `;
  const next = text.slice(0, active.start) + token + text.slice(caret);
  return { text: next, caret: active.start + token.length };
}

/** Authors matching the typed query, prefix matches first. */
export function mentionCandidates(authors: readonly string[], query: string, limit = 6): string[] {
  const q = query.toLowerCase();
  const hits = authors.filter((a) => a.toLowerCase().includes(q));
  hits.sort((a, b) => Number(!a.toLowerCase().startsWith(q)) - Number(!b.toLowerCase().startsWith(q)));
  return hits.slice(0, limit);
}
