/** Validation of client-supplied threads, comments and context, and the PATCH status rules. */

import { parseMentions } from '../shared/mentions';
import { randomBytes } from 'node:crypto';
import { nowIso } from './store';
import { gitInfo } from './git';
import { HttpError, plainObject } from './http';
import type { Caller } from './trust';
import { API_BASE, type ThreadsChangedPayload } from '../shared/events';
import { MAX_BODY_CHARS } from '../shared/types';
import type { AttachmentRef, Comment, Thread, ThreadContext, ThreadInput, ThreadStatus } from '../shared/types';

/** Turns comment attachment input (ids) into stored refs; throws 400 for unknown ids. */
export type AttachmentResolver = (raw: unknown) => AttachmentRef[] | undefined;

const MAX_CONTEXT_BYTES = 16 * 1024;

const CLIENT_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** A client-chosen id makes a retried POST idempotent; without one every comment is new. */
export function normalizeComment(c: Comment): Comment {
  if (typeof c.author !== 'string' || !c.author.trim()) c.author = 'anonymous';
  if (typeof c.createdAt !== 'string' || !c.createdAt) c.createdAt = nowIso();
  if (typeof c.id !== 'string' || !CLIENT_ID.test(c.id)) c.id = `c_${randomBytes(9).toString('base64url')}`;
  return withMentions(c);
}

/** Mentions are always derived from the body, never taken from the client. */
export function withMentions(c: Comment): Comment {
  const mentions = typeof c.body === 'string' ? parseMentions(c.body) : [];
  if (mentions.length) c.mentions = mentions;
  else delete c.mentions;
  return c;
}

/** A new comment from client input: validated body, server-resolved attachments, no client-set editedAt. */
export function commentFromInput(raw: unknown, attachments: AttachmentResolver): Comment {
  const c = plainObject(raw);
  if (!c) throw new HttpError(400, 'each comment must be an object (author, body, createdAt?, attachments?)');
  checkBody(c.body);
  if (c.author != null && typeof c.author !== 'string') throw new HttpError(400, 'comment author must be a string');
  const refs = attachments(c.attachments);
  return normalizeComment({
    id: typeof c.id === 'string' ? c.id : '',
    author: typeof c.author === 'string' ? c.author.trim() : '',
    body: c.body,
    createdAt: typeof c.createdAt === 'string' ? c.createdAt : '',
    ...(refs ? { attachments: refs } : {}),
  });
}

export function checkBody(body: unknown): asserts body is string {
  if (typeof body !== 'string' || !body.trim()) throw new HttpError(400, 'comment body is required (a non-empty string)');
  if (body.length > MAX_BODY_CHARS) throw new HttpError(413, `comment body too large (max ${MAX_BODY_CHARS} chars)`);
}

const TARGET_HINT = `target must be {kind: "pin"|"region", selector: {cssSelector?, textQuote?, fragment?}, context: {tag, ...}, bbox: {x,y,w,h}, captureViewportWidth} — see GET ${API_BASE}/schema`;

function validateTarget(target: unknown): void {
  if (!target || typeof target !== 'object' || Array.isArray(target)) throw new HttpError(400, `target is required — ${TARGET_HINT}`);
  const t = target as NonNullable<ThreadInput['target']>;
  if (t.kind !== 'pin' && t.kind !== 'region') throw new HttpError(400, `target.kind must be "pin" or "region" — ${TARGET_HINT}`);
  if (!t.selector || typeof t.selector !== 'object' || Array.isArray(t.selector)) throw new HttpError(400, `target.selector must be an object — ${TARGET_HINT}`);
  const b = t.bbox as unknown as Record<string, unknown> | undefined;
  if (!b || typeof b !== 'object' || !['x', 'y', 'w', 'h'].every((k) => typeof b[k] === 'number')) {
    throw new HttpError(400, `target.bbox must be {x,y,w,h} numbers — ${TARGET_HINT}`);
  }
  if (!t.context || typeof t.context !== 'object' || typeof t.context.tag !== 'string') throw new HttpError(400, `target.context needs a string tag — ${TARGET_HINT}`);
  if (t.captureViewportWidth != null && typeof t.captureViewportWidth !== 'number') throw new HttpError(400, 'target.captureViewportWidth must be a number');
}

/** Client-reported context, sanitized; branch/commit always come from git. */
export async function sanitizeContext(raw: unknown): Promise<ThreadContext> {
  const ctx: ThreadContext = {};
  const src = plainObject(raw);
  if (src) {
    if (typeof src.theme === 'string') ctx.theme = src.theme.slice(0, 100);
    if (typeof src.embeddedStoryId === 'string' && src.embeddedStoryId) ctx.embeddedStoryId = src.embeddedStoryId.slice(0, 200);
    const vp = plainObject(src.viewport);
    if (vp && Number.isFinite(vp.width) && Number.isFinite(vp.height)) {
      ctx.viewport = { width: Math.round(Number(vp.width)), height: Math.round(Number(vp.height)) };
    }
    const globals = plainObject(src.globals);
    if (globals) ctx.globals = globals;
    const args = plainObject(src.args);
    if (args) ctx.args = args;
    if (Buffer.byteLength(JSON.stringify(ctx)) > MAX_CONTEXT_BYTES) throw new HttpError(413, `context too large (max ${MAX_CONTEXT_BYTES} bytes)`);
  }
  const git = await gitInfo();
  if (git.branch) ctx.branch = git.branch;
  if (git.commit) ctx.commit = git.commit;
  return ctx;
}

export function validateThreadInput(body: Record<string, unknown>, attachments: AttachmentResolver): { input: ThreadInput; comments: Comment[] } {
  if (typeof body.storyId !== 'string' || !body.storyId) throw new HttpError(400, 'storyId is required');
  if (body.pinned !== false || body.target !== undefined) validateTarget(body.target);
  if (body.id !== undefined && typeof body.id !== 'string') throw new HttpError(400, 'thread id must be a string');
  if (body.pinned !== undefined && typeof body.pinned !== 'boolean') throw new HttpError(400, 'pinned must be a boolean');
  const raw = Array.isArray(body.comments) ? body.comments : [];
  if (!raw.length) throw new HttpError(400, 'at least one comment is required');
  const comments = raw.map((c) => commentFromInput(c, attachments));
  // Shape checked field by field above; the remaining optional fields are copied as sent.
  const input = body as unknown as ThreadInput;
  return { input, comments };
}

const STATUS_RANK: Record<ThreadStatus, number> = { open: 0, fixed: 1, rejected: 2, resolved: 3 };
const PATCH_FIELDS = ['status', 'story', 'component', 'target', 'author', 'comments', 'pinned'] as const;

export function parseStatus(v: unknown): ThreadStatus {
  const s = String(v).toLowerCase() as ThreadStatus;
  if (!Object.hasOwn(STATUS_RANK, s)) throw new HttpError(400, `status must be one of open, fixed, rejected, resolved (got ${JSON.stringify(v)})`);
  return s;
}

export function transitionReason(from: ThreadStatus, to: ThreadStatus): ThreadsChangedPayload['reason'] {
  if (from === to) return 'updated';
  if (to === 'resolved') return 'resolved';
  if (to === 'fixed') return 'fixed';
  if (to === 'rejected') return 'rejected';
  return from === 'resolved' ? 'reopened' : 'updated';
}

/** Apply a partial or full-document PATCH, enforcing status rules and who may set what. */
export function patchThread(prev: Thread, body: Record<string, unknown>, caller: Caller, attachments: AttachmentResolver): Thread {
  const full = 'storyId' in body && 'comments' in body && 'target' in body;
  const next: Thread = full ? ({ ...(body as unknown as Thread) } as Thread) : { ...prev };
  if (!full) {
    for (const key of PATCH_FIELDS) if (key in body) (next as unknown as Record<string, unknown>)[key] = body[key];
  }
  // server-owned fields
  next.id = prev.id;
  next.storyId = prev.storyId;
  next.number = prev.number;
  next.createdAt = prev.createdAt;
  next.context = prev.context;
  next.reopenedAt = prev.reopenedAt;
  next.resolvedAt = prev.resolvedAt;
  next.transient = prev.transient;

  if (!Array.isArray(next.comments)) throw new HttpError(400, 'comments must be an array');
  if (typeof next.author !== 'string') throw new HttpError(400, 'author must be a string');
  if (typeof next.pinned !== 'boolean') throw new HttpError(400, 'pinned must be a boolean');
  if (next.story !== null && !plainObject(next.story)) throw new HttpError(400, 'story must be an object');
  if (next.component != null && !plainObject(next.component)) throw new HttpError(400, 'component must be an object or null');
  if ('target' in body) validateTarget(next.target);

  // comments: union by id; new or edited ones are validated
  const prevById = new Map(prev.comments.map((c) => [c.id, c]));
  for (const c of next.comments) {
    if (!plainObject(c)) throw new HttpError(400, 'comments entries must be objects');
    const old = prevById.get(c.id);
    if (!old) {
      Object.assign(c, commentFromInput(c, attachments));
    } else if (old.body !== c.body || old.attachments !== c.attachments) {
      // Bodies change only through the edit route, which checks authorship.
      c.body = old.body;
      c.attachments = old.attachments;
      c.editedAt = old.editedAt;
      c.mentions = old.mentions;
    }
  }
  const ids = new Set(next.comments.map((c) => c.id));
  for (const c of prev.comments) if (!ids.has(c.id)) next.comments.push(c);

  next.status = next.status === undefined ? prev.status : parseStatus(next.status);
  if (next.status !== prev.status) {
    if (caller === 'agent' && (next.status === 'resolved' || next.status === 'rejected' || prev.status === 'resolved')) {
      throw new HttpError(403, 'agents may set status "open" or "fixed" only; people resolve, reject and reopen notes');
    }
    if (prev.status === 'resolved' && (next.status === 'fixed' || next.status === 'rejected')) {
      throw new HttpError(400, 'thread is resolved — reopen it to "open" first');
    }
    if (next.status === 'rejected' && prev.status !== 'fixed') throw new HttpError(400, 'only a "fixed" thread can be rejected');
    if (next.status === 'rejected' && !plainObject(body.comment)) {
      throw new HttpError(400, 'rejecting needs a reason: send {"status":"rejected","comment":{"author","body"}}');
    }
  }
  if (next.status === 'resolved') {
    next.resolvedAt ??= nowIso();
    delete next.reopenedAt;
  } else {
    delete next.resolvedAt;
    if (STATUS_RANK[prev.status] > STATUS_RANK[next.status]) next.reopenedAt = nowIso();
  }

  const verdictAuthor = typeof body.statusAuthor === 'string' && body.statusAuthor.trim() ? body.statusAuthor.trim() : 'reviewer';
  delete (next as Thread & { statusAuthor?: unknown }).statusAuthor;
  // A reply sent with the status change is stored in the same write.
  if (body.comment !== undefined) next.comments.push(commentFromInput(body.comment, attachments));
  else if (prev.status === 'rejected' && next.status === 'open') {
    next.comments.push(normalizeComment({ id: '', author: verdictAuthor, body: 'verdict cleared — back to open.', createdAt: nowIso() }));
  }
  delete (next as Thread & { comment?: unknown }).comment;
  return next;
}

/** Edit a comment's body. Browser only, and only by the comment's author. */
export function editComment(thread: Thread, commentId: string, body: Record<string, unknown>, caller: Caller): Thread {
  if (caller !== 'browser') throw new HttpError(403, 'only people can edit comments (browser requests)');
  const c = thread.comments.find((x) => x.id === commentId);
  if (!c) throw new HttpError(404, 'comment not found on this thread');
  if (typeof body.author !== 'string' || body.author.trim() !== c.author) throw new HttpError(403, 'only the comment author can edit it');
  const text = body.body;
  checkBody(text);
  if (text === c.body) return thread;
  return { ...thread, comments: thread.comments.map((x) => (x === c ? withMentions({ ...x, body: text, editedAt: nowIso() }) : x)) };
}
