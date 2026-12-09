import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applyOutbox, discard, isTempId, settle } from './.build/outbox.mjs';

const input = { id: 'th_1', storyId: 's--a', comments: [{ id: 'c1', author: 'ann', body: 'hi', createdAt: 't0' }], pinned: false };
const create = { id: 'op1', kind: 'create', threadId: 'tmp-1', input, at: 't1' };
const reply = { id: 'op2', kind: 'comment', threadId: 'tmp-1', body: 'more', author: 'ann', at: 't2' };
const status = { id: 'op3', kind: 'status', threadId: 'tmp-1', status: 'resolved', author: 'ann', at: 't3' };
const other = { id: 'op4', kind: 'comment', threadId: 'real-9', body: 'x', author: 'bo', at: 't4' };
const q = Object.freeze([create, reply, status, other]);

describe('settle', () => {
  it('re-targets queued ops at the id the server assigned', () => {
    assert.deepEqual(settle(q, 'op1', 'th_server').map((o) => [o.id, o.threadId]), [['op2', 'th_server'], ['op3', 'th_server'], ['op4', 'real-9']]);
    assert.equal(q[1].threadId, 'tmp-1');
  });
  it('is a plain removal when the id is unchanged or the op is not a create', () => {
    assert.deepEqual(settle(q, 'op1', 'tmp-1').map((o) => o.threadId), ['tmp-1', 'tmp-1', 'real-9']);
    assert.deepEqual(settle(q, 'op2').map((o) => o.id), ['op1', 'op3', 'op4']);
  });
});

describe('discard', () => {
  it('drops a rejected create with every op on its thread', () => assert.deepEqual(discard(q, 'op1').map((o) => o.id), ['op4']));
  it('drops only a rejected reply', () => assert.deepEqual(discard(q, 'op2').map((o) => o.id), ['op1', 'op3', 'op4']));
});

describe('applyOutbox', () => {
  const real = { id: 'real-9', number: 3, storyId: 's--b', status: 'open', createdAt: 't', updatedAt: 't', author: 'bo', story: { storyId: 's--b' }, comments: [], pinned: true };

  it('shows unsent creates with their replies and last status', () => {
    const { threads, unsent } = applyOutbox([real], q);
    assert.deepEqual(threads.map((t) => t.id), ['tmp-1', 'real-9']);
    assert.equal(threads[0].status, 'resolved');
    assert.deepEqual(threads[0].comments.map((c) => c.body), ['hi', 'more']);
    assert.equal(threads[0].pinned, false);
    assert.deepEqual(threads[1].comments.map((c) => c.body), ['x']);
    assert.deepEqual([...unsent].sort(), ['real-9', 'tmp-1']);
  });

  it('filters unsent creates by story', () => assert.deepEqual(applyOutbox([], q, 's--other').threads, []));
});

it('isTempId', () => assert.ok(isTempId('tmp-abc') && !isTempId('th_abc')));
