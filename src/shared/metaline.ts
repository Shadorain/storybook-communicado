/**
 * Single-line form of a metadata value for the markdown digest. Titles, prop
 * values and ids are client-supplied; a newline or leading `#`/`-` in one would
 * mint fake digest headings or `- thread id:` lines.
 */
export function metaLine(value: string, cap = 300): string {
  const line = String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:(?:#+|[-*]+)\s*)+/, '');
  return line.length > cap ? line.slice(0, cap) + '…' : line;
}
