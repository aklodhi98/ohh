import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveExample } from '../scripts/lib/examples.mjs';

const H = 'https://host.example/h/x';
const publicOnly = { version: '0.3.0', proof: { visibility: 'public', data: { credentials: ['A'] } } };
const withReference = {
  version: '0.3.0',
  access: { resource: H },
  proof: { visibility: 'permissioned', href: `${H}/sections/proof`, scopes_required: ['ohh:proof.read'] },
};

test('fails when a published example with non-public sections has no protected file', () => {
  assert.throws(() => resolveExample(withReference, null, 'x.protected.json'), /x\.protected\.json/);
});

test('says there is nothing to merge when every section is public', () => {
  const { resolved, note } = resolveExample(publicOnly, null, 'x.protected.json');
  assert.deepEqual(resolved, publicOnly);
  assert.match(note, /nothing to merge/);
});

test('merges when the protected file exists', () => {
  const section = { ...withReference.proof, data: { credentials: ['A'] } };
  const protectedFile = { version: '0.3.0', resource: H, sections: { [section.href]: section } };
  const { resolved, note } = resolveExample(withReference, protectedFile, 'x.protected.json');
  assert.deepEqual(resolved.proof, section);
  assert.equal(note, undefined);
});
