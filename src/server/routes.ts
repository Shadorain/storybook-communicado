/** Dev-server middleware: the /communicado REST API, its trust model and the change broadcast. */

import type { IncomingMessage, ServerResponse } from 'node:http';
import { version as VERSION } from '../../package.json';
import { closeStore, getStore, nowIso, type Store } from './store';
import { commitMismatch, renderDigest } from './digest';
import { renderInbox, INBOX_CSP } from './inbox';
import { gitInfo, setGitRoot } from './git';
import { HttpError, MAX_SNAPSHOT_BYTES, ROOT, header, plainObject, readBody, sendJson } from './http';
import { applyCors, authorize, readConfig, type Caller, type CommunicadoConfig } from './trust';
import { checkBody, normalizeComment, parseStatus, patchThread, sanitizeContext, STATUSES, transitionReason, validateThreadInput } from './threads';
import { schemaDoc } from './schema';
import { restoreSearch } from '../shared/restore';
import { API_BASE, THREADS_CHANGED, type ThreadsChangedPayload } from '../shared/events';
import type { DomSnapshot, ExportBundle, ExportedStory, ExportedThread, HealthInfo, MetaInfo, Thread } from '../shared/types';

const BOOTED_AT = new Date().toISOString();
const LOG = '[storybook-communicado]';
const SNAPSHOT_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";

type EmitFn = (event: string, payload: unknown) => void;
let emitToChannel: EmitFn | null = null;

function broadcast(payload: ThreadsChangedPayload): void {
  try {
    emitToChannel?.(THREADS_CHANGED, payload);
  } catch {
    /* a dead channel must never fail a write */
  }
}

interface Runtime {
  store: Store;
  config: CommunicadoConfig;
  warnings: string[];
}

let runtime: Runtime | null = null;

function bootstrap(configDir: string): Runtime {
  if (runtime) return runtime;
  const warnings: string[] = [];
  const config = readConfig(configDir, warnings);
  setGitRoot(configDir);
  const store = getStore(configDir);
  // Storybook exposes no shutdown hook to presets; close the DB without
  // pre-empting Storybook's own signal handling.
  process.once('exit', closeStore);
  for (const w of warnings) console.warn(`${LOG} ${w}`);
  runtime = { store, config, warnings };
  return runtime;
}

const THREAD_404 = `thread not found — GET ${API_BASE}/threads lists thread ids`;

function statusParam(url: URL): string | undefined {
  const raw = url.searchParams.get('status');
  return raw ? parseStatus(raw) : undefined;
}

function decodeId(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    throw new HttpError(400, 'thread id is not valid percent-encoding');
  }
}

function groupByStory(threads: Thread[], origin: string, currentCommit: string | undefined): ExportedStory[] {
  const map = new Map<string, ExportedStory>();
  for (const t of threads) {
    let entry = map.get(t.storyId);
    if (!entry) {
      const url = `${origin}/${restoreSearch({ storyId: t.storyId })}`;
      entry = { story: { ...t.story, storyId: t.storyId, url: t.story?.url ?? url }, counts: { open: 0, fixed: 0, rejected: 0, resolved: 0 }, threads: [] };
      map.set(t.storyId, entry);
    }
    const exported: ExportedThread = { ...t, restoreUrl: `${origin}/${restoreSearch(t, { threadId: t.id })}`, commitMismatch: commitMismatch(t, currentCommit) };
    entry.threads.push(exported);
    entry.counts[STATUSES.has(t.status) ? t.status : 'open']++;
  }
  return [...map.values()];
}


async function handleApi(req: IncomingMessage, res: ServerResponse, url: URL, rt: Runtime, caller: Caller, origin: string): Promise<boolean> {
  const { store } = rt;
  const p = url.pathname;
  const method = req.method ?? 'GET';
  const read = method === 'GET' || method === 'HEAD';

  if (p === `${API_BASE}/health` && read) {
    const info: HealthInfo = { ok: true, version: VERSION, bootedAt: BOOTED_AT, threads: store.countThreads(), ...(rt.warnings.length ? { warnings: rt.warnings } : {}) };
    sendJson(res, 200, info);
    return true;
  }
  if (p === `${API_BASE}/meta` && read) {
    const git = await gitInfo();
    const meta: MetaInfo = { version: VERSION, branch: git.branch ?? null, commit: git.commit ?? null };
    sendJson(res, 200, meta);
    return true;
  }
  if (p === `${API_BASE}/schema` && read) {
    sendJson(res, 200, schemaDoc(VERSION));
    return true;
  }

  if (p === `${API_BASE}/threads`) {
    if (read) {
      const threads = store.listThreads({ storyId: url.searchParams.get('storyId') || undefined, status: statusParam(url) });
      const sort = url.searchParams.get('sort') || null;
      if (sort !== null && sort !== 'recent') throw new HttpError(400, 'sort must be "recent" or omitted');
      if (sort === 'recent') threads.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      sendJson(res, 200, { threads, snapshots: [...store.listSnapshotIds()] });
      return true;
    }
    if (method === 'POST') {
      const body = await readBody(req);
      const input = validateThreadInput(body);
      const { thread, replayed } = store.createThread(input, { pinned: input.pinned !== false, context: await sanitizeContext(body.context) });
      if (replayed) {
        res.setHeader('X-Communicado-Replayed', '1');
        sendJson(res, 200, { ...thread, replayed: true });
        return true;
      }
      broadcast({ storyId: thread.storyId, threadId: thread.id, reason: 'created' });
      sendJson(res, 201, thread);
      return true;
    }
    return false;
  }

  const snapMatch = p.match(new RegExp(`^${API_BASE}/threads/([^/]+)/snapshot$`));
  if (snapMatch) {
    const id = decodeId(snapMatch[1]);
    if (method === 'PUT' || method === 'POST') {
      const thread = store.getThread(id);
      if (!thread) throw new HttpError(404, THREAD_404);
      const body = await readBody(req);
      const html = typeof body.html === 'string' ? body.html : '';
      if (!html.trim()) throw new HttpError(400, 'snapshot html is required');
      const bytes = Buffer.byteLength(html, 'utf8');
      if (bytes > MAX_SNAPSHOT_BYTES) throw new HttpError(413, `snapshot too large (max ${MAX_SNAPSHOT_BYTES} bytes)`);
      const sc = plainObject(body.scroll);
      const scX = Number(sc?.x);
      const scY = Number(sc?.y);
      const clampDim = (v: unknown, d: number): number => Math.max(0, Math.min(20000, Math.round(Number(v)) || d));
      const snap: DomSnapshot = {
        format: 'dom',
        html,
        clipped: body.clipped === true,
        capturedAt: typeof body.capturedAt === 'string' ? body.capturedAt : nowIso(),
        width: clampDim(body.width, 800),
        height: clampDim(body.height, 600),
        surface: body.surface === 'frozen' ? 'frozen' : undefined,
        scroll: Number.isFinite(scX) && Number.isFinite(scY) ? { x: Math.max(0, Math.round(scX)), y: Math.max(0, Math.round(scY)) } : undefined,
      };
      store.putSnapshot(id, snap);
      broadcast({ storyId: thread.storyId, threadId: id, reason: 'snapshot' });
      sendJson(res, 200, { ok: true, threadId: id, bytes, clipped: snap.clipped });
      return true;
    }
    if (read) {
      const snap = store.getSnapshot(id);
      if (!snap) throw new HttpError(404, 'this thread has no snapshot');
      const fmt = url.searchParams.get('format');
      if (fmt !== null && fmt !== 'html' && fmt !== 'json') throw new HttpError(400, 'format must be "html", "json" or omitted');
      if (fmt === 'html') {
        const page = `<!doctype html><html><head><meta charset="utf-8"><title>communicado snapshot</title><style>html,body{margin:0}body{position:relative;width:${snap.width}px;min-height:${snap.height}px;background:#fff;overflow:hidden}[data-communicado-snap]{outline:3px solid #d97706 !important;outline-offset:2px !important}</style></head><body>${snap.html}</body></html>`;
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'Content-Security-Policy': SNAPSHOT_CSP,
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(method === 'HEAD' ? undefined : page);
        return true;
      }
      sendJson(res, 200, { threadId: id, ...snap });
      return true;
    }
    return false;
  }

  const threadMatch = p.match(new RegExp(`^${API_BASE}/threads/([^/]+)(/comments)?$`));
  if (threadMatch) {
    const id = decodeId(threadMatch[1]);
    if (threadMatch[2]) {
      if (method !== 'POST') return false;
      const body = await readBody(req);
      const thread = store.getThread(id);
      if (!thread) throw new HttpError(404, THREAD_404);
      checkBody(body.body);
      const comment = normalizeComment({
        id: '',
        author: typeof body.author === 'string' ? body.author.trim() : '',
        body: body.body,
        createdAt: typeof body.createdAt === 'string' ? body.createdAt : nowIso(),
      });
      if (thread.comments.some((c) => c.id === comment.id)) {
        res.setHeader('X-Communicado-Replayed', '1');
        sendJson(res, 200, { ...thread, replayed: true });
        return true;
      }
      thread.comments.push(comment);
      const updated = store.updateThread(thread);
      if (!updated) throw new HttpError(404, THREAD_404);
      broadcast({ storyId: updated.storyId, threadId: updated.id, reason: 'commented' });
      sendJson(res, 201, updated);
      return true;
    }
    if (read) {
      const thread = store.getThread(id);
      if (!thread) throw new HttpError(404, THREAD_404);
      sendJson(res, 200, thread);
      return true;
    }
    if (method === 'DELETE') {
      if (caller !== 'browser') throw new HttpError(403, 'only people can delete notes (browser requests)');
      const prev = store.getThread(id);
      if (!prev || !store.deleteThread(id)) throw new HttpError(404, THREAD_404);
      broadcast({ storyId: prev.storyId, reason: 'deleted' });
      sendJson(res, 200, { ok: true });
      return true;
    }
    if (method === 'PATCH') {
      const body = await readBody(req);
      if (body.id !== undefined && body.id !== id) throw new HttpError(400, 'id mismatch between URL and body');
      const prev = store.getThread(id);
      if (!prev) throw new HttpError(404, THREAD_404);
      const next = patchThread(prev, body, caller);
      const updated = store.updateThread(next);
      if (!updated) throw new HttpError(404, THREAD_404);
      broadcast({ storyId: updated.storyId, threadId: updated.id, reason: transitionReason(prev.status, updated.status) });
      sendJson(res, 200, updated);
      return true;
    }
    return false;
  }

  if (p === `${API_BASE}/export` && read) {
    const threads = store.listThreads({ storyId: url.searchParams.get('storyId') || undefined, status: statusParam(url) });
    const { commit } = await gitInfo();
    const stories = groupByStory(threads, origin, commit);
    const format = (url.searchParams.get('format') ?? 'md').toLowerCase();
    if (format === 'json') {
      const bundle: ExportBundle = { generatedAt: nowIso(), exportUrl: `${origin}${API_BASE}/export`, commit: commit ?? null, stories };
      sendJson(res, 200, bundle);
      return true;
    }
    if (format !== 'md') throw new HttpError(400, 'format must be "md" or "json"');
    const mode = url.searchParams.get('mode');
    if (mode !== null && mode !== 'lean' && mode !== 'full') throw new HttpError(400, 'mode must be "lean" or "full"');
    res.writeHead(200, { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(renderDigest(stories, { origin, snapshotIds: store.listSnapshotIds(), fullText: mode === 'full', currentCommit: commit }));
    return true;
  }

  return false;
}

/** The origin the client used: a reverse proxy's forwarded host/proto when present, else Host. */
function requestOrigin(req: IncomingMessage): string {
  const first = (v: string | undefined): string | undefined => v?.split(',')[0].trim() || undefined;
  const proto = first(header(req, 'x-forwarded-proto'));
  const host = first(header(req, 'x-forwarded-host')) ?? header(req, 'host') ?? 'localhost';
  return `${proto === 'https' ? 'https' : 'http'}://${host}`;
}

interface ServerAppLike {
  use(...handlers: unknown[]): unknown;
}

export function createMiddleware(configDir: string): (req: IncomingMessage, res: ServerResponse, next?: (err?: unknown) => void) => void {
  return (req, res, next) => {
    const raw = req.url ?? '';
    if (raw !== ROOT && !raw.startsWith(`${ROOT}/`) && !raw.startsWith(`${ROOT}?`)) {
      next?.();
      return;
    }
    const origin = requestOrigin(req);
    let url: URL;
    try {
      url = new URL(raw, origin);
    } catch {
      sendJson(res, 400, { error: 'bad url' });
      return;
    }
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, '');
    void (async () => {
      const rt = bootstrap(configDir);
      applyCors(req, res, rt.config);
      if (req.method === 'OPTIONS') {
        const allowed = header(req, 'origin') !== undefined && res.hasHeader('Access-Control-Allow-Origin');
        res.writeHead(allowed ? 204 : 403);
        res.end();
        return;
      }
      const caller = authorize(req, rt.config);
      if (url.pathname === ROOT) {
        if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'the inbox is read-only');
        const { commit } = await gitInfo();
        const threads = rt.store.listThreads({}).filter((t) => t.status === 'open' || t.status === 'fixed');
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'Content-Security-Policy': INBOX_CSP,
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'no-referrer',
        });
        res.end(req.method === 'HEAD' ? undefined : renderInbox(threads, { version: VERSION, currentCommit: commit, now: Date.now() }));
        return;
      }
      if (!url.pathname.startsWith(`${API_BASE}/`) || !(await handleApi(req, res, url, rt, caller, origin))) {
        sendJson(res, 404, { error: `not found — GET ${API_BASE}/schema documents every endpoint` });
      }
    })().catch((err: unknown) => {
      const status = err instanceof HttpError ? err.status : 500;
      if (status === 500) console.error(`${LOG} ${req.method} ${url.pathname} failed:`, err);
      if (!res.headersSent) sendJson(res, status, { error: err instanceof Error ? err.message : String(err), ...(err instanceof HttpError ? err.extra : {}) });
      else res.end();
    });
  };
}

export function serverChannelHook(channel: { emit: EmitFn }): void {
  emitToChannel = (event, payload) => channel.emit(event, payload);
}

export function devServerHook(app: ServerAppLike, options?: { configDir?: string }): void {
  const configDir = options?.configDir ?? process.env.STORYBOOK_CONFIG_DIR ?? '.storybook';
  bootstrap(configDir);
  app.use(createMiddleware(configDir));
}

export { renderDigest } from './digest';
export { setGitRoot } from './git';
