import assert from 'node:assert/strict';
import { it } from 'node:test';
import { authorColor, authorInitials } from './.build/author.mjs';

it('authorColor is stable per name', () => {
  assert.equal(authorColor('ana'), authorColor('ana'));
  assert.notEqual(authorColor('ana'), authorColor('bo'));
});

it('authorInitials', () => {
  assert.equal(authorInitials('Ana Lima'), 'AL');
  assert.equal(authorInitials('ana'), 'A');
  assert.equal(authorInitials('  '), '?');
});
