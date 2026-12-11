/** Attachments, comment edits, reject reasons, re-pinning, the change feed, the webhook and `communicado watch`. */

import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';

const require = createRequire(import.meta.url);
const configDir = fs.mkdtempSync(path.join(os.tmpdir(), 'communicado-features-'));
delete process.env.COMMUNICADO_API_KEY;
delete process.env.COMMUNICADO_NOTIFY_WEBHOOK;

const hooks = [];
let hookWaiter = null;
const hookServer = http.createServer((req, res) => {
  let data = '';
  req.on('data', (c) => (data += c));
  req.on('end', () => {
    hooks.push(JSON.parse(data));
    hookWaiter?.();
    res.end('ok');
  });
});
await new Promise((r) => hookServer.listen(0, '127.0.0.1', r));
fs.writeFileSync(path.join(configDir, 'communicado.config.json'), JSON.stringify({ notify: { webhook: `http://127.0.0.1:${hookServer.address().port}/hook` } }));

const { createMiddleware } = require('./.build/server.cjs');
const mw = createMiddleware(configDir);
const server = http.createServer((req, res) => mw(req, res, () => res.end('next')));
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { port } = server.address();
const HOST = `127.0.0.1:${port}`;
const API = `http://${HOST}/communicado/api`;
const browser = { origin: `http://${HOST}` };

after(() => {
  server.close();
  hookServer.close();
  fs.rmSync(configDir, { recursive: true, force: true });
});

async function call(method, p, { body, headers = {} } = {}) {
  const res = await fetch(`${API}${p}`, { method, headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* html */
  }
  return { status: res.status, json, text, headers: res.headers };
}

const target = { kind: 'pin', selector: { cssSelector: 'button' }, context: { tag: 'button' }, bbox: { x: 0, y: 0, w: 10, h: 10 }, captureViewportWidth: 800 };
const create = (id, extra = {}) => call('POST', '/threads', { body: { id, storyId: 'demo--story', target, comments: [{ author: 'ana', body: 'padding is off' }], ...extra }, headers: browser });

// 3x2 PNG: signature + IHDR is all the server reads.
const png = Buffer.concat([Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), Buffer.from([0, 0, 0, 3, 0, 0, 0, 2]), Buffer.alloc(13)]);
const dataUrl = (mime, buf) => `data:${mime};base64,${buf.toString('base64')}`;

const nextHook = () => new Promise((resolve) => (hookWaiter = () => ((hookWaiter = null), resolve(hooks.at(-1)))));

describe('attachments', () => {
  let att;
  before(async () => {
    const r = await call('POST', '/attachments', { body: { name: 'shot.png', dataUrl: dataUrl('image/png', png) } });
    assert.equal(r.status, 201, r.text);
    att = r.json;
  });

  it('stores a png and reports its size', () => {
    assert.match(att.id, /^att_/);
    assert.deepEqual(att, { id: att.id, url: `/communicado/api/attachments/${att.id}`, mime: 'image/png', bytes: png.length, width: 3, height: 2 });
  });

  it('serves the bytes as an inert image', async () => {
    const r = await fetch(`http://${HOST}${att.url}`);
    assert.equal(r.headers.get('content-type'), 'image/png');
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.match(r.headers.get('content-security-policy'), /^default-src 'none'/);
    assert.deepEqual(Buffer.from(await r.arrayBuffer()), png);
  });

  it('refuses other types, mismatched content and oversized files', async () => {
    assert.equal((await call('POST', '/attachments', { body: { name: 'x.svg', dataUrl: dataUrl('image/svg+xml', Buffer.from('<svg/>')) } })).status, 415);
    assert.equal((await call('POST', '/attachments', { body: { name: 'x.png', dataUrl: dataUrl('image/png', Buffer.from('<html><script>alert(1)</script>')) } })).status, 415);
    assert.equal((await call('POST', '/attachments', { body: { name: 'x', dataUrl: 'https://e.test/x.png' } })).status, 400);
    const big = Buffer.concat([png, Buffer.alloc(4 * 1024 * 1024)]);
    assert.equal((await call('POST', '/attachments', { body: { name: 'big.png', dataUrl: dataUrl('image/png', big) } })).status, 413);
  });

  it('attaches to the first comment and to replies by id; unknown ids are refused', async () => {
    const r = await create('a1', { comments: [{ author: 'ana', body: 'see shot', attachments: [att.id] }] });
    assert.equal(r.status, 201, r.text);
    assert.deepEqual(r.json.comments[0].attachments, [{ id: att.id, url: att.url, mime: 'image/png', width: 3, height: 2 }]);
    const reply = await call('POST', '/threads/a1/comments', { body: { author: 'agent', body: 'after', attachments: [att.id] } });
    assert.equal(reply.status, 201, reply.text);
    assert.equal(reply.json.comments[1].attachments[0].id, att.id);
    assert.equal((await call('POST', '/threads/a1/comments', { body: { author: 'agent', body: 'x', attachments: ['att_nope'] } })).status, 400);
    const md = await call('GET', '/export?storyId=demo--story');
    assert.ok(md.text.includes(`http://${HOST}${att.url}`));
  });

  it('inbox shows thumbnails under img-src self', async () => {
    const res = await fetch(`http://${HOST}/communicado/`);
    assert.match(res.headers.get('content-security-policy'), /img-src 'self'/);
    assert.ok((await res.text()).includes(`<img src="${att.url}"`));
  });
});

describe('comment edits', () => {
  it('only the author, only from the browser', async () => {
    await create('e1');
    const cid = (await call('GET', '/threads/e1')).json.comments[0].id;
    const p = `/threads/e1/comments/${cid}`;
    assert.equal((await call('PATCH', p, { body: { author: 'ana', body: 'new' } })).status, 403);
    assert.equal((await call('PATCH', p, { body: { author: 'bo', body: 'new' }, headers: browser })).status, 403);
    assert.equal((await call('PATCH', p, { body: { author: 'ana', body: '' }, headers: browser })).status, 400);
    const r = await call('PATCH', p, { body: { author: 'ana', body: '**new** text' }, headers: browser });
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.comments[0].body, '**new** text');
    assert.ok(r.json.comments[0].editedAt);
  });

  it('a full-document PATCH cannot rewrite bodies', async () => {
    const t = (await call('GET', '/threads/e1')).json;
    t.comments[0].body = 'sneaky';
    const r = await call('PATCH', '/threads/e1', { body: t, headers: browser });
    assert.equal(r.json.comments[0].body, '**new** text');
  });
});

describe('reject needs a reason', () => {
  it('refuses a bare reject and stores the reason with the status', async () => {
    await create('r1');
    await call('PATCH', '/threads/r1', { body: { status: 'fixed' } });
    assert.equal((await call('PATCH', '/threads/r1', { body: { status: 'rejected' }, headers: browser })).status, 400);
    const r = await call('PATCH', '/threads/r1', { body: { status: 'rejected', comment: { author: 'ana', body: 'still 2px off' } }, headers: browser });
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.status, 'rejected');
    assert.deepEqual(r.json.comments.slice(-1).map((c) => [c.author, c.body]), [['ana', 'still 2px off']]);
  });
});

describe('re-pin', () => {
  it('accepts a partial {target, pinned:true} and validates it', async () => {
    const body = { id: 'p1', storyId: 'demo--story', pinned: false, comments: [{ author: 'ana', body: 'whole story' }] };
    assert.equal((await call('POST', '/threads', { body })).status, 201);
    const moved = { ...target, selector: { cssSelector: '.card' } };
    const r = await call('PATCH', '/threads/p1', { body: { target: moved, pinned: true }, headers: browser });
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.pinned, true);
    assert.equal(r.json.target.selector.cssSelector, '.card');
    assert.equal((await call('PATCH', '/threads/p1', { body: { target: { kind: 'pin' }, pinned: true }, headers: browser })).status, 400);
  });
});

describe('change feed', () => {
  it('without since returns the cursor and nothing else', async () => {
    const r = await call('GET', '/changes');
    assert.equal(typeof r.json.cursor, 'number');
    assert.deepEqual(r.json.threads, []);
  });

  it('long-polls until a write and returns only threads changed since the cursor', async () => {
    const { cursor } = (await call('GET', '/changes')).json;
    const pending = call('GET', `/changes?since=${cursor}&wait=10`);
    await new Promise((r) => setTimeout(r, 50));
    await call('POST', '/threads/e1/comments', { body: { author: 'agent', body: 'on it' } });
    const r = await pending;
    assert.deepEqual(r.json.threads.map((t) => t.id), ['e1']);
    assert.ok(r.json.cursor > cursor);
    assert.deepEqual((await call('GET', `/changes?since=${r.json.cursor}&wait=0`)).json.threads, []);
  });

  it('validates since', async () => {
    assert.equal((await call('GET', '/changes?since=abc')).status, 400);
  });
});

describe('webhook', () => {
  it('posts created, replied and status events', async () => {
    let next = nextHook();
    await create('w1');
    const created = await next;
    assert.deepEqual(created, {
      event: 'created',
      thread: { id: 'w1', number: created.thread.number, storyId: 'demo--story', status: 'open', restoreUrl: `http://${HOST}/?path=/story/demo--story&communicado=w1` },
      by: 'ana',
      mentions: [],
    });
    next = nextHook();
    await call('POST', '/threads/w1/comments', { body: { author: 'agent', body: 'looking' } });
    const replied = await next;
    assert.deepEqual([replied.event, replied.by], ['replied', 'agent']);
    next = nextHook();
    await call('PATCH', '/threads/w1', { body: { status: 'fixed', statusAuthor: 'agent' } });
    const status = await next;
    assert.deepEqual([status.event, status.thread.status, status.by], ['status', 'fixed', 'agent']);
  });
});

it('communicado watch --once prints the next matching change', async () => {
  const bin = path.resolve(import.meta.dirname, '../bin/communicado.mjs');
  const done = new Promise((resolve) => execFile(process.execPath, [bin, '--port', String(port), 'watch', '--once', '--json', '--status', 'all'], (err, stdout) => resolve({ code: err?.code ?? 0, stdout })));
  await new Promise((r) => setTimeout(r, 400));
  await call('POST', '/threads/w1/comments', { body: { author: 'agent', body: 'watch me' } });
  const { code, stdout } = await done;
  assert.equal(code, 0);
  assert.equal(JSON.parse(stdout).id, 'w1');
});
