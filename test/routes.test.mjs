/** The API middleware on a plain node:http server against a temp config dir and git repo. */

import assert from 'node:assert/strict';
import { after, it } from 'node:test';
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

const { createMiddleware } = require('./.build/server.cjs');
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

after(() => {
  server.close();
  fs.rmSync(configDir, { recursive: true, force: true });
});

it('health exposes no paths', async () => {
  const r = await call('GET', '/health');
  assert.equal(r.status, 200);
  assert.equal(r.json.ok, true);
  assert.ok(!r.text.includes(configDir), 'config dir leaked');
  assert.ok(!r.text.includes(os.tmpdir()), 'tmp path leaked');
});

it('meta reports the checkout', async () => {
  const r = await call('GET', '/meta');
  assert.deepEqual(r.json, { version: '0.1.0', branch: 'feature/x', commit: HEAD });
});

it('agent creates a note; server fills branch/commit and ignores client values', async () => {
  const r = await call('POST', '/threads', {
    body: input('t1', { context: { theme: 'dark', viewport: { width: 390, height: 844 }, args: { size: 'lg' }, branch: 'evil', commit: 'deadbeef' } }),
  });
  assert.equal(r.status, 201, r.text);
  assert.equal(r.json.pinned, true);
  assert.deepEqual(r.json.context, { theme: 'dark', viewport: { width: 390, height: 844 }, args: { size: 'lg' }, branch: 'feature/x', commit: HEAD });
});

it('whole-story note persists pinned:false', async () => {
  const r = await call('POST', '/threads', { body: input('t2', { pinned: false }) });
  assert.equal(r.status, 201, r.text);
  const back = await call('GET', '/threads/t2');
  assert.equal(back.json.pinned, false);
});

it('agent lists and replies', async () => {
  const list = await call('GET', '/threads?status=open');
  assert.deepEqual(list.json.threads.map((t) => t.id).sort(), ['t1', 't2']);
  const r = await call('POST', '/threads/t1/comments', { body: { author: 'agent', body: 'fixed in abc' } });
  assert.equal(r.status, 201, r.text);
  assert.equal(r.json.comments.length, 2);
});

it('agent may set fixed, not resolved/rejected, and cannot delete', async () => {
  assert.equal((await call('PATCH', '/threads/t1', { body: { status: 'fixed' } })).status, 200);
  assert.equal((await call('PATCH', '/threads/t1', { body: { status: 'resolved' } })).status, 403);
  assert.equal((await call('PATCH', '/threads/t1', { body: { status: 'rejected' } })).status, 403);
  assert.equal((await call('DELETE', '/threads/t1')).status, 403);
});

it('browser (own Host origin, JSON) may resolve; agent may not reopen', async () => {
  const r = await call('PATCH', '/threads/t1', { body: { status: 'resolved' }, headers: browser() });
  assert.equal(r.status, 200, r.text);
  assert.ok(r.json.resolvedAt);
  assert.equal((await call('PATCH', '/threads/t1', { body: { status: 'open' } })).status, 403);
});

it('configured origin allowed (with CORS header); foreign origin 403', async () => {
  const ok = await call('GET', '/threads', { headers: { origin: ALLOWED } });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('access-control-allow-origin'), ALLOWED);
  const bad = await call('POST', '/threads', { body: input('t3'), headers: { origin: 'https://evil.test' } });
  assert.equal(bad.status, 403);
  assert.equal((await call('GET', '/threads', { headers: { origin: 'https://evil.test' } })).status, 403);
});

it('browser write with text/plain → 415', async () => {
  const r = await call('POST', '/threads', { raw: JSON.stringify(input('t4')), headers: browser({ 'content-type': 'text/plain' }) });
  assert.equal(r.status, 415);
});

it('cross-site write → 403', async () => {
  const r = await call('POST', '/threads/t2/comments', { body: { body: 'x' }, headers: browser({ 'sec-fetch-site': 'cross-site' }) });
  assert.equal(r.status, 403);
});

it('proxied request without Origin → 403', async () => {
  assert.equal((await call('GET', '/threads', { headers: { 'x-forwarded-for': '10.0.0.9' } })).status, 403);
  assert.equal((await call('GET', '/threads', { headers: { forwarded: 'for=10.0.0.9' } })).status, 403);
});

it('same-origin browser read without Origin is allowed', async () => {
  const r = await call('GET', '/threads', { headers: { 'x-forwarded-for': '10.0.0.9', 'sec-fetch-site': 'same-origin' } });
  assert.equal(r.status, 200);
});

it('API key: bearer passes through a proxy, wrong key 401', async () => {
  process.env.COMMUNICADO_API_KEY = 's3cret';
  try {
    assert.equal((await call('GET', '/threads', { headers: { 'x-forwarded-for': '1.2.3.4', authorization: 'Bearer s3cret' } })).status, 200);
    assert.equal((await call('GET', '/threads', { headers: { 'x-forwarded-for': '1.2.3.4', authorization: 'Bearer nope' } })).status, 401);
  } finally {
    delete process.env.COMMUNICADO_API_KEY;
  }
});

it('snapshot html page carries the strict CSP', async () => {
  assert.equal((await call('PUT', '/threads/t2/snapshot', { body: { html: '<div>hi<script>alert(1)</script></div>', width: 100, height: 100 } })).status, 200);
  const r = await call('GET', '/threads/t2/snapshot?format=html');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-security-policy'), "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'");
});

it('browser delete works', async () => {
  assert.equal((await call('DELETE', '/threads/t2', { headers: browser() })).status, 200);
  assert.equal((await call('GET', '/threads/t2')).status, 404);
});

it('docs entries take notes and restore to the docs view', async () => {
  const body = input('docs1', { storyId: 'catalog-index--docs', pinned: false, story: { title: 'Catalog', name: 'Docs' } });
  delete body.target;
  const r = await call('POST', '/threads', { body });
  assert.equal(r.status, 201, r.text);
  assert.equal(r.json.storyId, 'catalog-index--docs');
  assert.deepEqual((await call('GET', '/threads?storyId=catalog-index--docs')).json.threads.map((t) => t.id), ['docs1']);
  const t = (await call('GET', '/export?format=json&storyId=catalog-index--docs')).json.stories[0].threads[0];
  assert.match(t.restoreUrl, /\/\?path=\/docs\/catalog-index--docs&communicado=docs1$/);
});

it('docs notes keep the embedded story id', async () => {
  const r = await call('POST', '/threads', { body: input('docs2', { storyId: 'catalog-index--docs', context: { embeddedStoryId: 'button--primary', theme: 'dark' } }) });
  assert.equal(r.status, 201, r.text);
  assert.equal(r.json.context.embeddedStoryId, 'button--primary');
});

it('whole-story notes need no target', async () => {
  const body = input('whole1', { pinned: false });
  delete body.target;
  const r = await call('POST', '/threads', { body });
  assert.equal(r.status, 201, r.text);
  assert.equal(r.json.pinned, false);
  assert.equal(r.json.target, undefined);
  const pinnedNoTarget = input('whole2');
  delete pinnedNoTarget.target;
  assert.equal((await call('POST', '/threads', { body: pinnedNoTarget })).status, 400);
  const md = await call('GET', '/export?storyId=demo--story');
  assert.match(md.text, /scope: whole story/);
});

it('export carries restore links and flags commit mismatch', async () => {
  const body = input('ctx1', { context: { theme: 'dark', args: { label: 'Hi', obj: { a: 1 } } } });
  assert.equal((await call('POST', '/threads', { body })).status, 201);
  const json = (await call('GET', '/export?format=json', { headers: { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'sb.example.test' } })).json;
  assert.equal(json.commit, HEAD);
  const t = json.stories.flatMap((s) => s.threads).find((x) => x.id === 'ctx1');
  assert.equal(t.restoreUrl, 'https://sb.example.test/?path=/story/demo--story&globals=theme:dark&args=label:Hi&communicado=ctx1');
  assert.equal(t.commitMismatch, false);
  execFileSync('git', ['-C', configDir, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'next']);
  require('./.build/server.cjs').setGitRoot(configDir); // drops the 30 s git cache
  const again = (await call('GET', '/export?format=json')).json.stories.flatMap((s) => s.threads).find((x) => x.id === 'ctx1');
  assert.equal(again.commitMismatch, true);
  const md = await call('GET', '/export?storyId=demo--story');
  assert.match(md.text, /restore: http:\/\/127\.0\.0\.1:\d+\/\?path=\/story\/demo--story&globals=theme:dark&args=label:Hi&communicado=ctx1/);
  assert.match(md.text, /not restorable from the URL: args\.obj/);
  assert.match(md.text, /commit mismatch: left on [0-9a-f]{12}, running [0-9a-f]{12}/);
  assert.match(md.text, /context: at feature\/x@[0-9a-f]{12} · theme dark/);
});

it('inbox is escaped HTML under a strict CSP', async () => {
  const body = input('xss1', { comments: [{ author: '<b>eve</b>', body: '<script>alert(1)</script>' }], story: { title: '<i>T</i>', name: 'S' } });
  assert.equal((await call('POST', '/threads', { body })).status, 201);
  const res = await fetch(`http://${HOST}/communicado/`);
  const html = await res.text();
  assert.equal(res.status, 200);
  const csp = res.headers.get('content-security-policy');
  assert.match(csp, /^default-src 'none'; img-src 'self'; style-src 'sha256-[A-Za-z0-9+/=]+'/);
  assert.doesNotMatch(csp, /unsafe-inline|script-src/);
  assert.ok(!html.includes('<script'), 'no script tag');
  assert.ok(html.includes('&#60;script&#62;alert(1)&#60;/script&#62;'));
  assert.ok(html.includes('&#60;b&#62;eve&#60;/b&#62;'));
  assert.ok(html.includes('href="/?path=/story/demo--story&#38;communicado=xss1"'));
  assert.match(html, /Whole story/);
  const proxied = await fetch(`http://${HOST}/communicado/`, { headers: { 'x-forwarded-for': '1.2.3.4' } });
  assert.equal(proxied.status, 403, 'proxied reads without browser markers are refused');
  // raw http: fetch() overwrites Sec-Fetch-Mode
  const navStatus = await new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: '/communicado/', headers: { 'x-forwarded-for': '1.2.3.4', 'sec-fetch-site': 'none', 'sec-fetch-mode': 'navigate' } }, (res) => {
      res.resume();
      resolve(res.statusCode);
    }).on('error', reject);
  });
  assert.equal(navStatus, 200, 'a typed-in navigation through the proxy reads the inbox');
});

it('concurrent writes from two clients lose nothing', async () => {
  assert.equal((await call('POST', '/threads', { body: input('race1') })).status, 201);
  const N = 40;
  const reqs = [];
  for (let i = 0; i < N; i++) {
    reqs.push(call('POST', '/threads/race1/comments', { body: { author: 'agent', body: `agent reply ${i}` } }));
    reqs.push(call('POST', '/threads/race1/comments', { body: { author: 'ana', body: `ana reply ${i}` }, headers: browser() }));
    reqs.push(call('POST', '/threads', { body: input(`race-new-${i}`) }));
  }
  // a stale full-document PATCH from the browser (comments from before the burst) must not drop replies
  const stale = (await call('GET', '/threads/race1')).json;
  reqs.push(call('PATCH', '/threads/race1', { body: { ...stale, status: 'fixed' }, headers: browser() }));
  const results = await Promise.all(reqs);
  for (const r of results) assert.ok(r.status === 200 || r.status === 201, `${r.status} ${r.text}`);
  const t = (await call('GET', '/threads/race1')).json;
  const bodies = new Set(t.comments.map((c) => c.body));
  for (let i = 0; i < N; i++) {
    assert.ok(bodies.has(`agent reply ${i}`), `agent reply ${i} lost`);
    assert.ok(bodies.has(`ana reply ${i}`), `ana reply ${i} lost`);
  }
  assert.equal(t.status, 'fixed');
  const { threads } = (await call('GET', '/threads?storyId=demo--story')).json;
  const numbers = threads.map((x) => x.number);
  assert.equal(new Set(numbers).size, numbers.length, 'thread numbers stay unique');
  for (let i = 0; i < N; i++) assert.ok(threads.some((x) => x.id === `race-new-${i}`), `race-new-${i} lost`);
  // interleaved status flips: the last write wins and every reply survives
  const flips = await Promise.all([
    call('PATCH', '/threads/race1', { body: { status: 'open' } }),
    call('POST', '/threads/race1/comments', { body: { author: 'agent', body: 'during flip' } }),
    call('PATCH', '/threads/race1', { body: { status: 'fixed' } }),
  ]);
  for (const r of flips) assert.ok(r.status < 300, r.text);
  const final = (await call('GET', '/threads/race1')).json;
  assert.ok(final.status === 'open' || final.status === 'fixed');
  assert.ok(final.comments.some((c) => c.body === 'during flip'));
  assert.equal(final.comments.length, 2 * N + 2);
});

it('comments dedupe on a client id only', async () => {
  assert.equal((await call('POST', '/threads', { body: input('dup1') })).status, 201);
  const same = { author: 'agent', body: 'done', createdAt: '2026-01-01T00:00:00.000Z' };
  assert.equal((await call('POST', '/threads/dup1/comments', { body: same })).status, 201);
  assert.equal((await call('POST', '/threads/dup1/comments', { body: same })).status, 201, 'identical replies without an id are both kept');
  const first = await call('POST', '/threads/dup1/comments', { body: { ...same, id: 'op-retry1' } });
  assert.equal(first.status, 201);
  const retry = await call('POST', '/threads/dup1/comments', { body: { ...same, id: 'op-retry1' } });
  assert.equal(retry.status, 200);
  assert.equal(retry.json.replayed, true);
  assert.equal((await call('GET', '/threads/dup1')).json.comments.length, 4);
});

it('commit mismatch tolerates abbreviated hashes', () => {
  const { commitMismatch } = require('./.build/digest.cjs');
  const t = { context: { commit: HEAD } };
  assert.equal(commitMismatch(t, HEAD.slice(0, 7)), false);
  assert.equal(commitMismatch(t, 'ffffff0'), true);
  assert.equal(commitMismatch({ context: {} }, HEAD), false);
});

it('inbox lists rejected notes as rework', async () => {
  assert.equal((await call('POST', '/threads', { body: input('rej1', { comments: [{ author: 'ana', body: 'rework me' }] }) })).status, 201);
  assert.equal((await call('PATCH', '/threads/rej1', { body: { status: 'fixed' } })).status, 200);
  assert.equal((await call('PATCH', '/threads/rej1', { body: { status: 'rejected', comment: { author: 'ana', body: 'still off by 2px' } }, headers: browser() })).status, 200);
  const html = await (await fetch(`http://${HOST}/communicado/`)).text();
  assert.match(html, /<span class="st rejected">REJECTED<\/span>#\d+ · ana[^]*rework me/);
  assert.match(html, /\d+ rejected, rework/);
});

it('CLI resolves a bare number like #n', async () => {
  const { execFile } = await import('node:child_process');
  const bin = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'bin', 'communicado.mjs');
  const run = (args) =>
    new Promise((resolve) => execFile(process.execPath, [bin, '--port', String(port), ...args], (err, stdout) => resolve({ code: err?.code ?? 0, stdout })));
  const bare = await run(['show', '1', '--story', 'demo--story', '--json']);
  const hashed = await run(['show', '#1', '--story', 'demo--story', '--json']);
  assert.equal(bare.code, 0);
  assert.equal(JSON.parse(bare.stdout).id, JSON.parse(hashed.stdout).id);
});
