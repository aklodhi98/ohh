import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkConsentLog } from '../scripts/lib/consent-log.mjs';
import { readJson } from '../scripts/lib/schemas.mjs';

const example = readJson('examples/v0.3/consent-log.json');
const edit = (fn) => {
  const log = structuredClone(example);
  fn(log.receipts);
  return log;
};
const rules = (log) => checkConsentLog(log).map((problem) => problem.rule);

test('the example consent log passes', () => {
  assert.deepEqual(checkConsentLog(example), []);
});

test('requester_domain must be the host of requester_client_id', () => {
  const log = edit((r) => {
    r[0].requester_domain = 'kestrel-search.example';
  });
  assert.deepEqual(rules(log), ['requester-domain']);
});

test('a revocation needs an earlier grant with the same grant_id', () => {
  const log = edit((r) => {
    r[2].grant_id = 'gr_00000000';
  });
  assert.deepEqual(rules(log), ['revoked-without-grant']);
});

test('a revocation must come from the same requester as the grant', () => {
  const log = edit((r) => {
    r[2].requester_client_id = 'https://other.example/clients/x';
    r[2].requester_domain = 'other.example';
  });
  assert.deepEqual(rules(log), ['revoked-without-grant']);
});

test('a grant listed after its revocation does not count', () => {
  const log = edit((r) => {
    r.unshift(r.pop());
  });
  assert.deepEqual(rules(log), ['revoked-without-grant']);
});

test('a revocation must be decided after the grant', () => {
  const log = edit((r) => {
    r[2].decided_at = '2026-12-01T09:00:00Z';
    r[2].revoked_at = '2026-12-01T09:00:00Z';
  });
  assert.deepEqual(rules(log), ['revoked-before-grant']);
});
