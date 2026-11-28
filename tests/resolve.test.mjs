import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveHarness } from '../scripts/lib/resolve.mjs';

const H = 'https://host.example/h/x';
const ref = (section, visibility = 'permissioned', scope = 'ohh:proof.read') => ({
  visibility,
  href: `${H}/sections/${section}`,
  scopes_required: [scope],
});
const file = (sections) => ({ version: '0.3.0', resource: H, sections });

test('replaces a top-level reference', () => {
  const published = { proof: ref('proof') };
  const section = { ...ref('proof'), data: { credentials: ['A'] } };
  const resolved = resolveHarness(published, file({ [`${H}/sections/proof`]: section }));
  assert.deepEqual(resolved.proof, section);
});

test('resolves nested references inside a protected section', () => {
  const published = { identity: ref('identity', 'permissioned', 'ohh:identity.read') };
  const identity = {
    ...ref('identity', 'permissioned', 'ohh:identity.read'),
    data: { handle: 'x', contact: ref('identity.contact', 'private', 'ohh:contact.read') },
  };
  const contact = { ...ref('identity.contact', 'private', 'ohh:contact.read'), data: { public_email: 'x@x.example' } };
  const resolved = resolveHarness(
    published,
    file({ [`${H}/sections/identity`]: identity, [`${H}/sections/identity.contact`]: contact }),
  );
  assert.deepEqual(resolved.identity.data.contact, contact);
  assert.equal(resolved.identity.data.handle, 'x');
});

test('leaves public sections untouched', () => {
  const proof = { visibility: 'public', data: { credentials: ['A'] } };
  assert.deepEqual(resolveHarness({ proof }, file({})).proof, proof);
});

test('throws on a missing href', () => {
  const published = { offer: { visibility: 'public', data: { rates: ref('rates', 'permissioned', 'ohh:rates.read') } } };
  assert.throws(() => resolveHarness(published, file({})), /https:\/\/host\.example\/h\/x\/sections\/rates/);
});

test('throws on an orphan section', () => {
  const orphan = `${H}/sections/proof`;
  assert.throws(
    () => resolveHarness({}, file({ [orphan]: { ...ref('proof'), data: {} } })),
    new RegExp(orphan.replaceAll('.', '\\.')),
  );
});

test('throws when visibility differs', () => {
  const published = { proof: ref('proof', 'permissioned') };
  const section = { ...ref('proof', 'private'), data: {} };
  assert.throws(() => resolveHarness(published, file({ [`${H}/sections/proof`]: section })), /visibility/);
});

test('does not mutate inputs', () => {
  const published = { proof: ref('proof') };
  const protectedFile = file({ [`${H}/sections/proof`]: { ...ref('proof'), data: { credentials: ['A'] } } });
  const before = structuredClone({ published, protectedFile });
  const resolved = resolveHarness(published, protectedFile);
  resolved.proof.data.credentials.push('B');
  assert.deepEqual({ published, protectedFile }, before);
});

test('throws when a nested reference already carries data', () => {
  // A protected identity section that inlines the private contact data, while the
  // contact section also exists: the host would serve contact under identity's scope.
  const published = { identity: ref('identity', 'permissioned', 'ohh:identity.read') };
  const contact = { ...ref('identity.contact', 'private', 'ohh:contact.read'), data: { public_email: 'x@x.example' } };
  const identity = { ...ref('identity', 'permissioned', 'ohh:identity.read'), data: { handle: 'x', contact } };
  assert.throws(
    () => resolveHarness(published, file({ [`${H}/sections/identity`]: identity, [`${H}/sections/identity.contact`]: contact })),
    /identity\.contact.*carries data/,
  );
});
