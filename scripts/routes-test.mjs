#!/usr/bin/env node
/**
 * storybook-communicado — in-process API test: mounts the built middleware on
 * a plain node:http server (no Storybook) against a temp config dir and checks
 * the request trust model, agent/browser permissions and the contract fields.
 *
 * Run: node scripts/routes-test.mjs   (Node >= 22.5 for node:sqlite)
 */

import assert from 'node:assert';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const configDir = fs.mkdtempSync(path.join(os.tmpdir(), 'communicado-routes-'));
const ALLOWED = 'https://review.example.test';
fs.writeFileSync(path.join(configDir, 'communicado.config.json'), JSON.stringify({ allowedOrigins: [ALLOWED] }));
execFileSync('git', ['init', '-q', '-b', 'feature/x', configDir]);
execFileSync('git', ['-C', configDir, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init']);
const HEAD = execFileSync('git', ['-C', configDir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
delete process.env.COMMUNICADO_API_KEY;
delete process.env.COMMUNICADO_ALLOWED_ORIGINS;

const { createMiddleware } = require('../dist/server.cjs');
const mw = createMiddleware(configDir);
const server = http.createServer((req, res) => mw(req, res, () => {
  res.writeHead(404);
  res.end('next');
}));
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { port } = server.address();
const HOST = `127.0.0.1:${port}`;
const API = `http://${HOST}/communicado/api`;

async function call(method, p, { body, headers = {}, raw } = {}) {
  const res = await fetch(`${API}${p}`, {
    method,
    headers: { ...(body !== undefined && !raw ? { 'content-type': 'application/json' } : {}), ...headers },
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* non-JSON */
  }
  return { status: res.status, json, text, headers: res.headers };
}

const browser = (extra = {}) => ({ origin: `http://${HOST}`, ...extra });

const input = (id, extra = {}) => ({
  id,
  storyId: 'demo--story',
  story: { title: 'Demo', name: 'Story' },
  target: { kind: 'pin', selector: { cssSelector: 'button' }, context: { tag: 'button' }, bbox: { x: 0, y: 0, w: 10, h: 10 }, captureViewportWidth: 800 },
  comments: [{ author: 'ana', body: 'padding is off' }],
  ...extra,
});

let passed = 0;
let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ok ${name}`);
  } catch (e) {
    failed++;
    console.error(`  FAIL ${name}: ${e.message}`);
  }
}

await check('health exposes no paths', async () => {
  const r = await call('GET', '/health');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.json.ok, true);
  assert.ok(!r.text.includes(configDir), 'config dir leaked');
  assert.ok(!r.text.includes(os.tmpdir()), 'tmp path leaked');
});

await check('meta reports the checkout', async () => {
  const r = await call('GET', '/meta');
  assert.deepStrictEqual(r.json, { version: '0.1.0', branch: 'feature/x', commit: HEAD });
});

await check('agent creates a note; server fills branch/commit and ignores client values', async () => {
  const r = await call('POST', '/threads', {
    body: input('t1', { context: { theme: 'dark', viewport: { width: 390, height: 844 }, args: { size: 'lg' }, branch: 'evil', commit: 'deadbeef' } }),
  });
  assert.strictEqual(r.status, 201, r.text);
  assert.strictEqual(r.json.pinned, true);
  assert.deepStrictEqual(r.json.context, { theme: 'dark', viewport: { width: 390, height: 844 }, args: { size: 'lg' }, branch: 'feature/x', commit: HEAD });
});

await check('whole-story note persists pinned:false', async () => {
  const r = await call('POST', '/threads', { body: input('t2', { pinned: false }) });
  assert.strictEqual(r.status, 201, r.text);
  const back = await call('GET', '/threads/t2');
  assert.strictEqual(back.json.pinned, false);
});

await check('agent lists and replies', async () => {
  const list = await call('GET', '/threads?status=open');
  assert.deepStrictEqual(list.json.threads.map((t) => t.id).sort(), ['t1', 't2']);
  const r = await call('POST', '/threads/t1/comments', { body: { author: 'agent', body: 'fixed in abc' } });
  assert.strictEqual(r.status, 201, r.text);
  assert.strictEqual(r.json.comments.length, 2);
});

await check('agent may set fixed, not resolved/rejected, and cannot delete', async () => {
  assert.strictEqual((await call('PATCH', '/threads/t1', { body: { status: 'fixed' } })).status, 200);
  assert.strictEqual((await call('PATCH', '/threads/t1', { body: { status: 'resolved' } })).status, 403);
  assert.strictEqual((await call('PATCH', '/threads/t1', { body: { status: 'rejected' } })).status, 403);
  assert.strictEqual((await call('DELETE', '/threads/t1')).status, 403);
});

await check('browser (own Host origin, JSON) may resolve; agent may not reopen', async () => {
  const r = await call('PATCH', '/threads/t1', { body: { status: 'resolved' }, headers: browser() });
  assert.strictEqual(r.status, 200, r.text);
  assert.ok(r.json.resolvedAt);
  assert.strictEqual((await call('PATCH', '/threads/t1', { body: { status: 'open' } })).status, 403);
});

await check('configured origin allowed (with CORS header); foreign origin 403', async () => {
  const ok = await call('GET', '/threads', { headers: { origin: ALLOWED } });
  assert.strictEqual(ok.status, 200);
  assert.strictEqual(ok.headers.get('access-control-allow-origin'), ALLOWED);
  const bad = await call('POST', '/threads', { body: input('t3'), headers: { origin: 'https://evil.test' } });
  assert.strictEqual(bad.status, 403);
  assert.strictEqual((await call('GET', '/threads', { headers: { origin: 'https://evil.test' } })).status, 403);
});

await check('browser write with text/plain → 415', async () => {
  const r = await call('POST', '/threads', { raw: JSON.stringify(input('t4')), headers: browser({ 'content-type': 'text/plain' }) });
  assert.strictEqual(r.status, 415);
});

await check('cross-site write → 403', async () => {
  const r = await call('POST', '/threads/t2/comments', { body: { body: 'x' }, headers: browser({ 'sec-fetch-site': 'cross-site' }) });
  assert.strictEqual(r.status, 403);
});

await check('proxied request without Origin → 403', async () => {
  assert.strictEqual((await call('GET', '/threads', { headers: { 'x-forwarded-for': '10.0.0.9' } })).status, 403);
  assert.strictEqual((await call('GET', '/threads', { headers: { forwarded: 'for=10.0.0.9' } })).status, 403);
});

await check('same-origin browser read without Origin is allowed', async () => {
  const r = await call('GET', '/threads', { headers: { 'x-forwarded-for': '10.0.0.9', 'sec-fetch-site': 'same-origin' } });
  assert.strictEqual(r.status, 200);
});

await check('API key: bearer passes through a proxy, wrong key 401', async () => {
  process.env.COMMUNICADO_API_KEY = 's3cret';
  try {
    assert.strictEqual((await call('GET', '/threads', { headers: { 'x-forwarded-for': '1.2.3.4', authorization: 'Bearer s3cret' } })).status, 200);
    assert.strictEqual((await call('GET', '/threads', { headers: { 'x-forwarded-for': '1.2.3.4', authorization: 'Bearer nope' } })).status, 401);
  } finally {
    delete process.env.COMMUNICADO_API_KEY;
  }
});

await check('snapshot html page carries the strict CSP', async () => {
  assert.strictEqual((await call('PUT', '/threads/t2/snapshot', { body: { html: '<div>hi<script>alert(1)</script></div>', width: 100, height: 100 } })).status, 200);
  const r = await call('GET', '/threads/t2/snapshot?format=html');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.headers.get('content-security-policy'), "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'");
});

await check('browser delete works', async () => {
  assert.strictEqual((await call('DELETE', '/threads/t2', { headers: browser() })).status, 200);
  assert.strictEqual((await call('GET', '/threads/t2')).status, 404);
});

await check('removed routes are gone', async () => {
  assert.strictEqual((await call('GET', '/sync')).status, 404);
  assert.strictEqual((await call('POST', '/gh', { body: {} })).status, 404);
});

server.close();
fs.rmSync(configDir, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
