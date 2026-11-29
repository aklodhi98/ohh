import { test } from 'node:test';
import { readdirSync } from 'node:fs';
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

test('migrates a private proof section', () => {
  const input = structuredClone(v02);
  input.proof.visibility = 'private';
  const { published, protected: protectedFile } = run(input);
  valid(v.published, published);
  assert.deepEqual(published.proof, {
    visibility: 'private',
    ...(v02.proof.cache_ttl_minutes === undefined ? {} : { cache_ttl_minutes: v02.proof.cache_ttl_minutes }),
    href: `${baseUrl}/sections/proof`,
    scopes_required: ['ohh:proof.read'],
  });
  const resolved = resolveHarness(published, protectedFile);
  valid(v.resolved, resolved);
  assert.equal(resolved.proof.data.case_studies.length, v02.proof.data.case_studies.length);
  for (const study of resolved.proof.data.case_studies) assert.deepEqual(study.provenance, { source: 'self_declared' });
});

// Every valid v0.2 harness in the repository, plus versions with every envelope
// made permissioned or private. Nothing from a non-public envelope's data may
// reach the published file, unless the same value is also public in the input.
const ENVELOPES = [
  ['identity', 'contact'],
  ['offer', 'rates'],
  ['availability', 'summary'],
  ['availability', 'detail'],
  ['proof'],
  ['reputation', 'redacted'],
  ['reputation', 'full'],
];
const getPath = (obj, path) => path.reduce((node, key) => node?.[key], obj);
const leaves = (node, out = new Set()) => {
  if (Array.isArray(node)) node.forEach((item) => leaves(item, out));
  else if (node !== null && typeof node === 'object') Object.values(node).forEach((item) => leaves(item, out));
  else if (typeof node === 'number' || (typeof node === 'string' && node.length >= 3)) out.add(JSON.stringify(node));
  return out;
};
const leakCheck = (input) => {
  const secrets = new Set();
  const publicPart = structuredClone(input);
  for (const path of ENVELOPES) {
    const env = getPath(input, path);
    if (!env || env.visibility === 'public') continue;
    leaves(env.data, secrets);
    delete getPath(publicPart, path).data;
  }
  const alsoPublic = leaves(publicPart);
  const published = run(input).published;
  const publishedLeaves = leaves(published);
  const publishedText = JSON.stringify(published);
  // Every value is compared with the published file's values. Strings of 12 or
  // more characters are also searched for inside its text, so data folded into
  // a longer string is caught; shorter ones, such as a rate unit "day", are
  // ordinary words that public text may use too.
  const found = (value) =>
    publishedLeaves.has(value) || (value.startsWith('"') && value.length - 2 >= 12 && publishedText.includes(value.slice(1, -1)));
  return [...secrets].filter((value) => !alsoPublic.has(value) && found(value)).map((value) => JSON.parse(value));
};
const v02Harnesses = ['examples', 'tests/v0.2/valid']
  .flatMap((dir) => {
    try {
      return readdirSync(new URL(`../${dir}`, import.meta.url)).map((f) => `${dir}/${f}`);
    } catch {
      return [];
    }
  })
  .filter((f) => f.endsWith('.json'))
  .filter((f) => v.v02(readJson(f)));

test('finds the v0.2 harnesses to leak-check', () => {
  assert.ok(v02Harnesses.includes('examples/harness.v0.2.example.json'), v02Harnesses.join(', '));
});

for (const file of v02Harnesses) {
  for (const visibility of [null, 'permissioned', 'private']) {
    test(`no non-public value leaks: ${file}${visibility ? `, every envelope ${visibility}` : ''}`, () => {
      const input = readJson(file);
      if (visibility) for (const path of ENVELOPES) if (getPath(input, path)) getPath(input, path).visibility = visibility;
      assert.ok(v.v02(input), v.ajv.errorsText(v.v02.errors));
      assert.deepEqual(leakCheck(input), []);
    });
  }
}
