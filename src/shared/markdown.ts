/**
 * The markdown subset note bodies support, parsed to a small AST so the React
 * surfaces never touch HTML strings. Links are kept only for http(s) and
 * same-origin relative URLs; anything else stays plain text.
 */

export type MdInline =
  | { type: 'text'; text: string }
  | { type: 'code'; text: string }
  | { type: 'strong'; children: MdInline[] }
  | { type: 'em'; children: MdInline[] }
  | { type: 'link'; href: string; children: MdInline[] }
  | { type: 'mention'; name: string }
  | { type: 'br' };

export type MdBlock =
  | { type: 'paragraph'; children: MdInline[] }
  | { type: 'list'; ordered: boolean; items: MdInline[][] }
  | { type: 'code'; lang?: string; text: string };

/** http(s) absolute, or a same-origin path (`/x`, `?x`, `#x`); never `//host` or other schemes. */
export function safeHref(raw: string): string | null {
  const href = raw.trim();
  if (/^https?:\/\/[^\s]+$/i.test(href)) return href;
  if (/^[/?#]/.test(href) && !href.startsWith('//') && !/\s/.test(href)) return href;
  return null;
}

/** `@Name` or `@[Name with spaces]`; see shared/mentions.ts. */
const MENTION = /@(?:\[([^\]\n]{1,80})\]|([\p{L}\p{N}._-]{1,80}))/uy;

const BARE_URL = /https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"\]]/y;

function parseInline(src: string): MdInline[] {
  const out: MdInline[] = [];
  let text = '';
  const flush = (): void => {
    if (text) out.push({ type: 'text', text });
    text = '';
  };
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\n') {
      flush();
      out.push({ type: 'br' });
      i++;
      continue;
    }
    if (ch === '\\' && i + 1 < src.length && /[\\`*_[\]()]/.test(src[i + 1])) {
      text += src[i + 1];
      i += 2;
      continue;
    }
    if (ch === '`') {
      const end = src.indexOf('`', i + 1);
      if (end > i + 1) {
        flush();
        out.push({ type: 'code', text: src.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    if ((ch === '*' || ch === '_') && src[i + 1] === ch) {
      const end = src.indexOf(ch + ch, i + 2);
      if (end > i + 2) {
        flush();
        out.push({ type: 'strong', children: parseInline(src.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }
    if ((ch === '*' || ch === '_') && src[i + 1] !== ch && src[i + 1] !== ' ') {
      const end = src.indexOf(ch, i + 1);
      // `_` inside words (snake_case) is not emphasis.
      const wordy = ch === '_' && (/\w/.test(src[i - 1] ?? '') || /\w/.test(src[end + 1] ?? ''));
      if (end > i + 1 && src[end - 1] !== ' ' && !wordy) {
        flush();
        out.push({ type: 'em', children: parseInline(src.slice(i + 1, end)) });
        i = end + 1;
        continue;
      }
    }
    if (ch === '[') {
      const m = /^\[([^\]\n]+)\]\(([^)\s]+)\)/.exec(src.slice(i));
      if (m) {
        flush();
        const href = safeHref(m[2]);
        if (href) out.push({ type: 'link', href, children: parseInline(m[1]) });
        else out.push({ type: 'text', text: m[0] });
        i += m[0].length;
        continue;
      }
    }
    if (ch === '@' && !/[\p{L}\p{N}._@-]/u.test(src[i - 1] ?? '')) {
      MENTION.lastIndex = i;
      const m = MENTION.exec(src);
      const name = (m?.[1] ?? m?.[2])?.trim().replace(/[.\-_]+$/, '');
      if (m && name) {
        flush();
        out.push({ type: 'mention', name });
        i += m[1] !== undefined ? m[0].length : name.length + 1;
        continue;
      }
    }
    if (ch === 'h' && !/\w/.test(src[i - 1] ?? '')) {
      BARE_URL.lastIndex = i;
      const m = BARE_URL.exec(src);
      if (m) {
        flush();
        out.push({ type: 'link', href: m[0], children: [{ type: 'text', text: m[0] }] });
        i += m[0].length;
        continue;
      }
    }
    text += ch;
    i++;
  }
  flush();
  return out;
}

const LIST_ITEM = /^\s{0,3}(?:([-*+])|(\d{1,9})[.)])\s+(.*)$/;

export function parseMarkdown(input: string): MdBlock[] {
  const lines = String(input ?? '').replace(/\r\n?/g, '\n').split('\n');
  const blocks: MdBlock[] = [];
  let para: string[] = [];
  const endPara = (): void => {
    if (para.length) blocks.push({ type: 'paragraph', children: parseInline(para.join('\n')) });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = /^\s{0,3}(```|~~~)\s*([\w+-]*)\s*$/.exec(line);
    if (fence) {
      endPara();
      const body: string[] = [];
      for (i++; i < lines.length && !lines[i].trimStart().startsWith(fence[1]); i++) body.push(lines[i]);
      blocks.push({ type: 'code', ...(fence[2] ? { lang: fence[2] } : {}), text: body.join('\n') });
      continue;
    }
    const item = LIST_ITEM.exec(line);
    if (item) {
      endPara();
      const ordered = !item[1];
      const items: MdInline[][] = [];
      let cur = item[3];
      for (i++; i < lines.length; i++) {
        const next = LIST_ITEM.exec(lines[i]);
        if (next && !next[1] === ordered) {
          items.push(parseInline(cur));
          cur = next[3];
        } else if (lines[i].trim() && /^\s+/.test(lines[i])) {
          cur += '\n' + lines[i].trim();
        } else break;
      }
      items.push(parseInline(cur));
      i--;
      blocks.push({ type: 'list', ordered, items });
      continue;
    }
    if (!line.trim()) endPara();
    else para.push(line);
  }
  endPara();
  return blocks;
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function inlineHtml(nodes: MdInline[]): string {
  return nodes
    .map((n) => {
      switch (n.type) {
        case 'text':
          return esc(n.text);
        case 'code':
          return `<code>${esc(n.text)}</code>`;
        case 'strong':
          return `<strong>${inlineHtml(n.children)}</strong>`;
        case 'em':
          return `<em>${inlineHtml(n.children)}</em>`;
        case 'link':
          return `<a href="${esc(n.href)}" rel="noopener noreferrer">${inlineHtml(n.children)}</a>`;
        case 'mention':
          return `<span class="mention">@${esc(n.name)}</span>`;
        case 'br':
          return '<br>';
      }
    })
    .join('');
}

/** Escaped HTML for the server-rendered inbox. */
export function markdownToHtml(text: string): string {
  return parseMarkdown(text)
    .map((b) => {
      if (b.type === 'paragraph') return `<p>${inlineHtml(b.children)}</p>`;
      if (b.type === 'code') return `<pre><code>${esc(b.text)}</code></pre>`;
      const tag = b.ordered ? 'ol' : 'ul';
      return `<${tag}>${b.items.map((it) => `<li>${inlineHtml(it)}</li>`).join('')}</${tag}>`;
    })
    .join('');
}

/** Plain text of a body, for one-line previews and search. */
export function markdownToText(text: string): string {
  const flat = (nodes: MdInline[]): string => nodes.map((n) => ('children' in n ? flat(n.children) : n.type === 'br' ? ' ' : n.type === 'mention' ? `@${n.name}` : n.text)).join('');
  return parseMarkdown(text)
    .map((b) => (b.type === 'paragraph' ? flat(b.children) : b.type === 'code' ? b.text : b.items.map(flat).join(' ')))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}
