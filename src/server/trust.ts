/** Who may call the API: browsers from allowed origins, agents from loopback or with the API key. */

import type { IncomingMessage, ServerResponse } from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { HttpError, header, plainObject } from './http';

const CONFIG_FILE = 'communicado.config.json';

export interface CommunicadoConfig {
  /** Extra browser origins allowed to call the API (e.g. a proxy's public URL). */
  allowedOrigins: string[];
  /** Opt-in: POSTed best-effort on note events. */
  notifyWebhook?: string;
  /** Names offered for @mentions before they have written anything. */
  people: string[];
}

export function readConfig(configDir: string, warnings: string[]): CommunicadoConfig {
  const file = path.resolve(configDir, CONFIG_FILE);
  let raw: Record<string, unknown> = {};
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      warnings.push(`${CONFIG_FILE} is unreadable or not valid JSON (${err instanceof Error ? err.message : String(err)}); defaults apply`);
    }
  }
  const fromConfig = Array.isArray(raw.allowedOrigins) ? raw.allowedOrigins.filter((o): o is string => typeof o === 'string') : [];
  const fromEnv = (process.env.COMMUNICADO_ALLOWED_ORIGINS ?? '').split(',');
  const allowedOrigins: string[] = [];
  for (const o of [...fromConfig, ...fromEnv]) {
    const trimmed = o.trim();
    if (!trimmed) continue;
    try {
      allowedOrigins.push(new URL(trimmed).origin);
    } catch {
      warnings.push(`allowed origin ${JSON.stringify(trimmed)} is not a URL; ignored`);
    }
  }
  const notify = plainObject(raw.notify);
  const hook = process.env.COMMUNICADO_NOTIFY_WEBHOOK ?? (typeof notify?.webhook === 'string' ? notify.webhook : undefined);
  let notifyWebhook: string | undefined;
  if (hook) {
    try {
      const u = new URL(hook);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('not http(s)');
      notifyWebhook = u.href;
    } catch {
      warnings.push(`notify.webhook ${JSON.stringify(hook)} is not an http(s) URL; notifications are off`);
    }
  }
  const people = Array.isArray(raw.people) ? raw.people.filter((p): p is string => typeof p === 'string') : [];
  return { allowedOrigins, people, ...(notifyWebhook ? { notifyWebhook } : {}) };
}

export type Caller = 'browser' | 'agent';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH']);

function isLoopbackPeer(req: IncomingMessage): boolean {
  const ra = req.socket.remoteAddress ?? '';
  return ra === '::1' || ra === '127.0.0.1' || ra.startsWith('::ffff:127.') || ra.startsWith('127.');
}

function bearerMatches(req: IncomingMessage, key: string): boolean {
  const m = /^Bearer\s+(.+)$/i.exec(header(req, 'authorization') ?? '');
  if (!m) return false;
  const a = createHash('sha256').update(m[1].trim()).digest();
  const b = createHash('sha256').update(key).digest();
  return timingSafeEqual(a, b);
}

/**
 * Classify a request or throw a 401/403/415.
 * - With Origin: a browser. Allowed only for configured origins or the dev
 *   server's own Host; writes must be application/json.
 * - Browsers omit Origin on same-origin GETs; `Sec-Fetch-Site: same-origin`
 *   (unsettable by page scripts) marks those reads as browser reads.
 * - Otherwise an agent: allowed from loopback with no proxy headers, or with
 *   `Authorization: Bearer $COMMUNICADO_API_KEY`.
 */
export function authorize(req: IncomingMessage, config: CommunicadoConfig): Caller {
  const method = req.method ?? 'GET';
  const write = WRITE_METHODS.has(method);
  if (write && header(req, 'sec-fetch-site') === 'cross-site') {
    throw new HttpError(403, 'cross-site writes are refused');
  }
  const origin = header(req, 'origin');
  if (origin !== undefined) {
    if (!originAllowed(origin, req, config)) {
      throw new HttpError(403, `origin ${JSON.stringify(origin)} is not allowed — add it to allowedOrigins in ${CONFIG_FILE} or COMMUNICADO_ALLOWED_ORIGINS`);
    }
    requireJson(req, method);
    return 'browser';
  }
  const site = header(req, 'sec-fetch-site');
  // same-origin fetches, and top-level navigations the user typed or bookmarked (`none`)
  if (!write && (site === 'same-origin' || (site === 'none' && header(req, 'sec-fetch-mode') === 'navigate'))) return 'browser';
  const key = process.env.COMMUNICADO_API_KEY;
  if (key && bearerMatches(req, key)) return 'agent';
  const proxied = req.headers['x-forwarded-for'] !== undefined || req.headers.forwarded !== undefined;
  if (isLoopbackPeer(req) && !proxied) return 'agent';
  if (key && header(req, 'authorization') !== undefined) throw new HttpError(401, 'invalid API key');
  throw new HttpError(
    403,
    key
      ? 'agents must call from loopback (no proxy) or send Authorization: Bearer <COMMUNICADO_API_KEY>'
      : 'agents must call from loopback without a proxy (set COMMUNICADO_API_KEY to allow keyed remote access)',
  );
}

function originAllowed(origin: string, req: IncomingMessage, config: CommunicadoConfig): boolean {
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (config.allowedOrigins.includes(parsed.origin)) return true;
  const host = header(req, 'host');
  return host !== undefined && parsed.host === host.toLowerCase();
}

function requireJson(req: IncomingMessage, method: string): void {
  if (!BODY_METHODS.has(method)) return;
  const type = (header(req, 'content-type') ?? '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') throw new HttpError(415, 'writes must be Content-Type: application/json');
}

export function applyCors(req: IncomingMessage, res: ServerResponse, config: CommunicadoConfig): void {
  res.setHeader('Vary', 'Origin');
  const origin = header(req, 'origin');
  if (!origin || !originAllowed(origin, req, config)) return;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'content-type');
  res.setHeader('Access-Control-Expose-Headers', 'X-Communicado-Replayed');
}
