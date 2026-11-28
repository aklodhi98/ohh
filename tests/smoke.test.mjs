import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadValidators } from '../scripts/lib/schemas.mjs';

test('validators load', () => {
  assert.equal(typeof loadValidators().v02, 'function');
});
