import { test } from 'node:test';
import assert from 'node:assert/strict';
import { migrate } from '../scripts/lib/migrate.mjs';
import { resolveHarness } from '../scripts/lib/resolve.mjs';
import { loadValidators, readJson } from '../scripts/lib/schemas.mjs';

const baseUrl = 'https://harness.example.com/h/adnanlodhi';
const v02 = readJson('examples/harness.v0.2.example.json');
const v = loadValidators();
const run = (input = v02) => migrate(structuredClone(input), { baseUrl });
const valid = (validator, data) => assert.ok(validator(data), v.ajv.errorsText(validator.errors));

test('published output validates', () => {
  valid(v.published, run().published);
});

test('resolved output validates', () => {
  const { published, protected: protectedFile } = run();
  valid(v.resolved, resolveHarness(published, protectedFile));
});

test('no non-public value reaches the published file', () => {
  const text = JSON.stringify(run().published);
  for (const secret of ['1200', 'Family travel', 'rapidly clarified the service model', 'https://aklodhi.com/contact']) {
    assert.ok(!text.includes(secret), `published file contains ${secret}`);
  }
});

test('non-public data survives intact', () => {
  const { published, protected: protectedFile } = run();
  assert.deepEqual(resolveHarness(published, protectedFile).offer.data.rates.data, v02.offer.rates.data);
});

test('scopes are renamed', () => {
  assert.deepEqual(run().published.offer.data.rates.scopes_required, ['ohh:rates.read']);
});

test('endorsements become attested', () => {
  const { published, protected: protectedFile } = run();
  const [endorsement] = resolveHarness(published, protectedFile).reputation.redacted.data.endorsements;
  assert.deepEqual(endorsement.provenance, {
    source: 'attested',
    issuer: { name: 'Gov Agency (redacted)' },
    method: 'email_domain: redacted.gov.au',
    observed_at: '2025-11-02',
  });
  assert.equal(endorsement.issuer.verification, undefined);
});

test('skills and claims become self_declared', () => {
  const { published, protected: protectedFile } = run();
  const resolved = resolveHarness(published, protectedFile);
  for (const skill of resolved.offer.data.skills) assert.deepEqual(skill.provenance, { source: 'self_declared' });
  for (const claim of resolved.reputation.redacted.data.claims) assert.deepEqual(claim.provenance, { source: 'self_declared' });
});

test('roles become objects', () => {
  assert.deepEqual(run().published.offer.data.roles, [
    { name: 'UX Designer' },
    { name: 'Service Designer' },
    { name: 'UX Design Assurance' },
  ]);
});

test('v0.2-only fields are dropped', () => {
  const input = structuredClone(v02);
  input.consent_receipts = [];
  const { published, warnings } = run(input);
  for (const key of ['log_location', 'revocation', 'receipt_format']) assert.equal(published.consent[key], undefined);
  assert.equal(published.consent_receipts, undefined);
  assert.ok(warnings.some((w) => w.includes('consent_receipts')));
});

test('handles a sparse v0.2 harness', () => {
  const input = structuredClone(v02);
  delete input.proof;
  delete input.reputation;
  const { published, protected: protectedFile } = run(input);
  valid(v.published, published);
  valid(v.resolved, resolveHarness(published, protectedFile));
});

test('keeps a public rates section inline', () => {
  const input = structuredClone(v02);
  input.offer.rates.visibility = 'public';
  const { rates } = run(input).published.offer.data;
  assert.deepEqual(rates.data, v02.offer.rates.data);
  assert.equal(rates.href, undefined);
});

test('rejects a non-https base URL', () => {
  assert.throws(() => migrate(structuredClone(v02), { baseUrl: 'http://harness.example.com/h/x' }), /https/);
});

const withEndorsementIssuer = (issuer) => {
  const input = structuredClone(v02);
  input.reputation.redacted.data.endorsements[0].issuer = issuer;
  return input;
};

test('migrates an endorsement whose issuer is fully redacted', () => {
  const { published, protected: protectedFile, warnings } = run(withEndorsementIssuer({ name: '', org: '' }));
  const resolved = resolveHarness(published, protectedFile);
  valid(v.resolved, resolved);
  assert.equal(resolved.reputation.redacted.data.endorsements[0].provenance.issuer.name, 'Unnamed issuer');
  assert.ok(warnings.some((w) => w.includes('end_2f1a9c3d')));
});

test('migrates an endorsement with a one-character issuer name', () => {
  const { published, protected: protectedFile } = run(withEndorsementIssuer({ name: 'J', org: '' }));
  valid(v.resolved, resolveHarness(published, protectedFile));
});

test('migrates a long signature proof without exceeding the method limit', () => {
  const proof = 'x'.repeat(300);
  const input = withEndorsementIssuer({ name: 'Jane D.', org: 'Acme', verification: { method: 'signature', proof } });
  const { published, protected: protectedFile, warnings } = run(input);
  const resolved = resolveHarness(published, protectedFile);
  valid(v.resolved, resolved);
  assert.equal(resolved.reputation.redacted.data.endorsements[0].provenance.method, 'signature');
  assert.ok(warnings.some((w) => w.includes('end_2f1a9c3d') && w.includes('proof')));
});

test('a root base URL gets metadata with no trailing slash', () => {
  for (const root of ['https://harness.example.com', 'https://harness.example.com/']) {
    const { access } = migrate(structuredClone(v02), { baseUrl: root }).published;
    assert.equal(access.resource, 'https://harness.example.com');
    assert.equal(access.resource_metadata, 'https://harness.example.com/.well-known/oauth-protected-resource');
  }
});

test('rejects a base URL with a query or fragment', () => {
  for (const bad of ['https://h.example/x?a=1', 'https://h.example/x#top']) {
    assert.throws(() => migrate(structuredClone(v02), { baseUrl: bad }), /query or fragment/);
  }
});

test('warns when a custom v0.2 scope is dropped', () => {
  const input = structuredClone(v02);
  input.offer.rates.scopes_required = ['read:rates', 'x-acme:rates.negotiate'];
  const { published, warnings } = run(input);
  assert.deepEqual(published.offer.data.rates.scopes_required, ['ohh:rates.read']);
  const dropped = warnings.filter((w) => w.includes('x-acme:rates.negotiate'));
  assert.equal(dropped.length, 1);
  assert.match(dropped[0], /offer\.rates/);
  assert.ok(!warnings.some((w) => w.includes('"read:rates"')), 'the standard scope has an ohh: equivalent');
});

test('warns when a public v0.2 section lists scopes', () => {
  const input = structuredClone(v02);
  input.proof.scopes_required = ['read:portfolio'];
  const { warnings } = run(input);
  assert.ok(warnings.some((w) => w.includes('read:portfolio') && w.includes('proof')));
});

test('the stock v0.2 example drops no scopes', () => {
  assert.ok(!run().warnings.some((w) => w.includes('scope')));
});
