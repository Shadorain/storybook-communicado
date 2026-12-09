/**
 * storybook-communicado — shared metadata-line hardening (DD-10, S9).
 *
 * Every metadata value rendered into the agent-facing md digest is
 * ATTACKER-INFLUENCED: a story title, a component name, a captured prop,
 * a css selector, a thread id adopted verbatim from a create door.
 * Newlines in them would inject fake `### Thread N` headings and fake
 * `- thread id:` stamps into the digest.
 *
 * The hardening, in order:
 *   1. single-line + collapse ALL whitespace runs (`\s+` → ` `) — a
 *      newline is the injection primitive;
 *   2. neutralize REPEATED leading heading/bullet markers (`###`, `-`,
 *      `*`, any mix) — a value must never mint a markdown heading or a
 *      digest line that other tooling parses;
 *   3. cap with an honest ellipsis (default 300; element/selector use 400
 *      — the server digest's budgets, kept identical).
 */

export function metaLine(value: string, cap = 300): string {
  let line = String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  // repeated leading markers — `## - ### text` strips to `text`, not `- ### text`
  line = line.replace(/^(?:(?:#+|[-*]+)\s*)+/, '');
  return line.length > cap ? line.slice(0, cap) + '…' : line;
}
