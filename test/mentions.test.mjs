/** @mentions: parsing, autocomplete helpers, server-stored mentions, the webhook and `list --mention`. */

import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { activeMention, findMentions, insertMention, knownAuthors, mentionCandidates, mentionToken, mentionsName, parseMentions } from './.build/mentions.mjs';
import { parseMarkdown } from './.build/markdown.mjs';

describe('parseMentions', () => {
  it('reads single-word and bracketed names, deduplicated case-insensitively', () => {
    assert.deepEqual(parseMentions('@Ana can you and @[Joe Park] check? cc @ana'), ['Ana', 'Joe Park']);
  });
  it('ignores emails, code and trailing punctuation', () => {
    assert.deepEqual(parseMentions('mail ana@example.com, see `@notme` and\n```\n@nor-me\n```\nthanks @Joe.'), ['Joe']);
  });
  it('reports offsets for highlighting', () => {
    assert.deepEqual(findMentions('hi @[Ana Lima]!'), [{ index: 3, length: 11, name: 'Ana Lima' }]);
  });
  it('matches a name regardless of case', () => {
    assert.equal(mentionsName(['Joe Park'], ' joe park '), true);
    assert.equal(mentionsName(['Joe'], ''), false);
  });
});

describe('mention autocomplete', () => {
  it('brackets names with spaces', () => {
    assert.equal(mentionToken('Joe'), '@Joe');
    assert.equal(mentionToken('Joe Park'), '@[Joe Park]');
  });
  it('finds the mention being typed and replaces it', () => {
    const text = 'thanks @jo';
    const a = activeMention(text, text.length);
    assert.deepEqual(a, { start: 7, query: 'jo' });
    assert.deepEqual(insertMention(text, text.length, a, 'Joe Park'), { text: 'thanks @[Joe Park] ', caret: 19 });
    assert.equal(activeMention('mail ana@ex', 11), null);
  });
  it('lists known people deduplicated, you last, prefix matches first', () => {
    assert.deepEqual(knownAuthors(['Joe', 'Ana Lima', 'agent', 'ana lima', 'joe'], 'Joe'), ['agent', 'Ana Lima', 'Joe']);
    assert.deepEqual(mentionCandidates(['Diana', 'Ana Lima', 'Joe'], 'an'), ['Ana Lima', 'Diana']);
  });
  it('renders mentions as their own markdown node', () => {
    assert.deepEqual(parseMarkdown('ping @[Ana Lima] now')[0], {
      type: 'paragraph',
      children: [{ type: 'text', text: 'ping ' }, { type: 'mention', name: 'Ana Lima' }, { type: 'text', text: ' now' }],
    });
  });
});

describe('mentions on the server and CLI', async () => {
  const require = createRequire(import.meta.url);
  const configDir = fs.mkdtempSync(path.join(os.tmpdir(), 'communicado-mentions-'));
  delete process.env.COMMUNICADO_API_KEY;
  delete process.env.COMMUNICADO_NOTIFY_WEBHOOK;
  const hooks = [];
  const hookServer = http.createServer((req, res) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => {
      hooks.push(JSON.parse(data));
      res.end('ok');
    });
  });
  await new Promise((r) => hookServer.listen(0, '127.0.0.1', r));
  fs.writeFileSync(path.join(configDir, 'communicado.config.json'), JSON.stringify({ people: ['Wolffe'], notify: { webhook: `http://127.0.0.1:${hookServer.address().port}/hook` } }));
  const { createMiddleware } = require('./.build/server.cjs');
  const mw = createMiddleware(configDir);
  const server = http.createServer((req, res) => mw(req, res, () => res.end('next')));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const origin = `http://127.0.0.1:${port}`;
  after(() => {
    server.close();
    hookServer.close();
    fs.rmSync(configDir, { recursive: true, force: true });
  });
  const send = async (method, p, body) => {
    const res = await fetch(`${origin}/communicado/api${p}`, { method, headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body) });
    return res.json();
  };
  const cli = (...args) =>
    new Promise((resolve) =>
      execFile(process.execPath, [path.resolve(import.meta.dirname, '../bin/communicado.mjs'), '--port', String(port), ...args], (err, stdout) => resolve({ code: err?.code ?? 0, stdout })),
    );

  it('stores mentions parsed from the body, ignoring client-sent ones', async () => {
    const t = await send('POST', '/threads', { id: 'th_m1', storyId: 'demo--a', pinned: false, comments: [{ author: 'ana', body: 'hey @[Joe Park]', mentions: ['Mallory'] }] });
    assert.deepEqual(t.comments[0].mentions, ['Joe Park']);
    const r = await send('POST', '/threads/th_m1/comments', { author: 'joe', body: 'on it @ana' });
    assert.deepEqual(r.comments.at(-1).mentions, ['ana']);
    await send('POST', '/threads', { id: 'th_m2', storyId: 'demo--b', pinned: false, comments: [{ author: 'ana', body: 'no mention here' }] });
  });

  it('sends mentions in the webhook payload', async () => {
    for (let i = 0; i < 40 && hooks.length < 2; i++) await new Promise((r) => setTimeout(r, 50));
    assert.deepEqual(hooks.find((h) => h.event === 'created')?.mentions, ['Joe Park']);
    assert.deepEqual(hooks.find((h) => h.event === 'replied')?.mentions, ['ana']);
  });

  it('keeps a roster: config people, registered names and note authors', async () => {
    const reg = await send('POST', '/authors', { name: '  Dana  ' });
    assert.deepEqual(reg.authors, ['ana', 'Dana', 'joe', 'Wolffe']);
    const res = await fetch(`${origin}/communicado/api/authors`);
    assert.deepEqual((await res.json()).authors, ['ana', 'Dana', 'joe', 'Wolffe']);
    const bad = await fetch(`${origin}/communicado/api/authors`, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify({ name: 'a\nb' }) });
    assert.equal(bad.status, 400);
  });

  it('filters `list --mention`', async () => {
    const joe = await cli('list', '--status', 'all', '--json', '--mention', '@[joe park]');
    assert.equal(joe.code, 0);
    assert.deepEqual(JSON.parse(joe.stdout).map((t) => t.id), ['th_m1']);
    const nobody = await cli('list', '--status', 'all', '--json', '--mention', 'zed');
    assert.deepEqual(JSON.parse(nobody.stdout), []);
  });
});
