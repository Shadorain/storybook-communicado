/** GET /communicado/ — a read-only HTML inbox of unresolved notes (open, rejected, fixed), grouped by story. */

import { createHash } from 'node:crypto';
import type { Thread } from '../shared/types';
import { restoreSearch, unrestorable } from '../shared/restore';
import { commitMismatch } from './digest';
import { repoRelPath } from './git';
import { API_BASE } from '../shared/events';
import { markdownToHtml } from '../shared/markdown';

/** Rework first, then new work, then what waits on a person. */
const ORDER: Record<Thread['status'], number> = { rejected: 0, open: 1, fixed: 2, resolved: 3 };

const STYLE = `
:root{color-scheme:light dark;font:14px/1.45 system-ui,sans-serif}
body{margin:0 auto;max-width:960px;padding:24px}
h1{font-size:20px;margin:0 0 4px}
h2{font-size:16px;margin:28px 0 8px;border-bottom:1px solid #8884;padding-bottom:4px}
.sub{color:#888;margin:0 0 16px}
ul.notes{list-style:none;margin:0;padding:0}
ul.notes>li{padding:10px 12px;border:1px solid #8883;border-radius:6px;margin:0 0 8px}
a{color:inherit}
a.note{display:block;text-decoration:none}
a.note:hover{text-decoration:underline}
.body{overflow-wrap:anywhere;margin-top:4px}
.body p,.body ul,.body ol,.body pre{margin:4px 0}
.body ul,.body ol{padding-left:20px}
.body pre{padding:6px 8px;border-radius:4px;background:#8882;overflow:auto}
.body code{font:12px ui-monospace,monospace;background:#8882;padding:1px 4px;border-radius:3px}
.body pre code{background:none;padding:0}
.thumbs{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
.thumbs img{max-width:160px;max-height:100px;border:1px solid #8884;border-radius:4px}
.meta{color:#888;font-size:12px;margin-top:4px;overflow-wrap:anywhere}
.st{display:inline-block;font-size:11px;font-weight:700;padding:1px 6px;border-radius:4px;margin-right:6px}
.st.open{background:#2563eb22;color:#2563eb}
.st.fixed{background:#16a34a22;color:#16a34a}
.st.rejected{background:#dc262622;color:#dc2626}
.warn{color:#d97706;font-weight:600}
.empty{color:#888}
`;

export const INBOX_CSP = `default-src 'none'; img-src 'self'; style-src 'sha256-${createHash('sha256').update(STYLE).digest('base64')}'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'`;

function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function age(iso: string, now: number): string {
  const ms = now - Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const m = Math.max(0, Math.round(ms / 60_000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

function contextLine(t: Thread): string {
  const c = t.context;
  const bits: string[] = [];
  if (t.pinned === false) bits.push('Whole story');
  else if (!t.target) bits.push('unpinned');
  if (t.component?.name) {
    const src = t.component.source;
    bits.push(src?.file ? `${t.component.name} · ${repoRelPath(src.file) ?? src.file}:${src.line ?? '?'}` : t.component.name);
  }
  if (c?.theme) bits.push(`theme ${c.theme}`);
  if (c?.viewport) bits.push(`${c.viewport.width}×${c.viewport.height}`);
  const args = c?.args ? Object.entries(c.args) : [];
  if (args.length) bits.push(`args ${args.map(([k, v]) => `${k}=${typeof v === 'string' ? v : JSON.stringify(v)}`).join(' ')}`);
  const at = [c?.branch, c?.commit?.slice(0, 8)].filter(Boolean).join('@');
  if (at) bits.push(at);
  return bits.map(esc).join(' · ');
}

function item(t: Thread, currentCommit: string | undefined, now: number): string {
  const first = t.comments[0];
  const href = `/${restoreSearch(t, { threadId: t.id })}`;
  const last = t.comments[t.comments.length - 1];
  const replies = t.comments.length - 1;
  const lost = unrestorable(t.context);
  const warn = [
    commitMismatch(t, currentCommit) ? `left on another commit (${esc(t.context?.commit?.slice(0, 8))})` : '',
    lost.length ? `not restorable: ${esc(lost.join(', '))}` : '',
  ].filter(Boolean);
  const shots = t.comments.flatMap((c) => c.attachments ?? []);
  // The body may hold links, so only the header line is the restore link (anchors cannot nest).
  return `<li><a class="note" href="${esc(href)}"><span class="st ${esc(t.status)}">${esc(t.status.toUpperCase())}</span>#${t.number} · ${esc(first?.author ?? t.author)} · ${esc(age(t.createdAt, now))}${replies > 0 ? ` · ${replies} repl${replies === 1 ? 'y' : 'ies'}, last by ${esc(last.author)} ${esc(age(last.createdAt, now))}` : ''}</a>
<div class="body">${first ? markdownToHtml(first.body) : '(no text)'}</div>${shots.length ? `\n<div class="thumbs">${shots.map((a) => `<a href="${esc(a.url)}"><img src="${esc(a.url)}" alt="attachment" loading="lazy"></a>`).join('')}</div>` : ''}
<div class="meta">${contextLine(t)}</div>${warn.length ? `\n<div class="meta warn">${warn.join(' · ')}</div>` : ''}
</li>`;
}

export function renderInbox(threads: Thread[], opts: { version: string; currentCommit?: string; now: number }): string {
  const byStory = new Map<string, Thread[]>();
  for (const t of threads) {
    const list = byStory.get(t.storyId) ?? [];
    list.push(t);
    byStory.set(t.storyId, list);
  }
  const count = (s: Thread['status']): number => threads.filter((t) => t.status === s).length;
  const open = count('open');
  const sections = [...byStory.entries()].map(([storyId, list]) => {
    list.sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.number - b.number);
    const s = list.find((t) => t.story?.title)?.story;
    const title = [s?.title ?? storyId, s?.name].filter(Boolean).join(' / ');
    return `<section><h2><a href="${esc('/' + restoreSearch({ storyId }))}">${esc(title)}</a></h2>
<ul class="notes">
${list.map((t) => item(t, opts.currentCommit, opts.now)).join('\n')}
</ul></section>`;
  });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Communicado inbox (${open} open)</title><style>${STYLE}</style></head><body>
<h1>Communicado inbox</h1>
<p class="sub">${open} open · ${count('rejected')} rejected, rework · ${count('fixed')} fixed, awaiting review · running ${esc(opts.currentCommit?.slice(0, 8) ?? 'unknown commit')} · storybook-communicado ${esc(opts.version)} · <a href="${API_BASE}/export">markdown digest</a></p>
${sections.length ? sections.join('\n') : '<p class="empty">No unresolved notes.</p>'}
</body></html>`;
}
