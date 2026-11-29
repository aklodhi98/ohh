import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { detectKind, fetchText } from '../scripts/lib/validate-input.mjs';

const script = new URL('../scripts/ohh-validate.mjs', import.meta.url).pathname;
const example = (name) => new URL(`../examples/${name}`, import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'ohh-validate-'));
const cli = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });

test('detects each kind of document', () => {
  assert.equal(detectKind({ version: '0.2.0', identity: {} }), 'v0.2 harness');
  assert.equal(detectKind({ version: '0.3.0', entity_type: 'individual' }), 'published harness');
  assert.equal(detectKind({ purpose: 'x', requester_type: 'employer' }), 'purpose claim');
  assert.equal(detectKind({ version: '0.3.0', receipts: [] }), 'consent log');
  assert.equal(
    detectKind({ version: '0.3.0', identity: { visibility: 'permissioned', data: {} } }),
    'resolved harness',
  );
  assert.equal(detectKind([]), null);
});

test('a valid published harness passes, exit 0', () => {
  const { status, stdout } = cli(example('v0.3/independent.published.json'));
  assert.equal(status, 0, stdout);
  assert.match(stdout, /valid published harness/);
});

test('valid purpose claim and consent log pass', () => {
  assert.match(cli(example('v0.3/purpose-claim.json')).stdout, /valid purpose claim/);
  assert.match(cli(example('v0.3/consent-log.json')).stdout, /valid consent log/);
});

test('a valid v0.2 harness passes by its version', () => {
  assert.match(cli(example('harness.v0.2.example.json')).stdout, /valid v0\.2 harness/);
});

test('an invalid file lists the errors on stderr, exit 1', () => {
  const input = join(dir, 'bad.json');
  writeFileSync(input, JSON.stringify({ version: '0.3.0', entity_type: 'individual' }));
  const { status, stderr } = cli(input);
  assert.equal(status, 1);
  assert.match(stderr, /bad\.json is not a valid published harness/);
  assert.match(stderr, /required property/);
});

test('malformed JSON, missing file and unknown shape: one-line message, exit 1', () => {
  const broken = join(dir, 'broken.json');
  writeFileSync(broken, '{ "version": ');
  const unknown = join(dir, 'unknown.json');
  writeFileSync(unknown, '{"hello": 1}');
  for (const [input, pattern] of [
    [broken, /not valid JSON/],
    [join(dir, 'nowhere.json'), /not found/],
    [unknown, /can't tell what kind/],
  ]) {
    const { status, stderr } = cli(input);
    assert.equal(status, 1);
    assert.equal(stderr.trim().split('\n').length, 1, stderr);
    assert.match(stderr, pattern);
  }
});

test('an unreachable HTTPS URL fails cleanly, exit 1', () => {
  const { status, stderr } = cli('https://127.0.0.1:1/hiring-harness.json');
  assert.equal(status, 1);
  assert.equal(stderr.trim().split('\n').length, 1, stderr);
  assert.match(stderr, /can't fetch/);
  assert.doesNotMatch(stderr, /node:internal/);
});

test('plain HTTP URLs are refused', () => {
  const { status, stderr } = cli('http://example.com/hiring-harness.json');
  assert.equal(status, 1);
  assert.match(stderr, /HTTPS/);
});

test('no argument prints usage, exit 1', () => {
  const { status, stderr } = cli();
  assert.equal(status, 1);
  assert.match(stderr, /Usage/);
});

test('fetchText enforces the size limit and rejects bad responses', async () => {
  const big = async () => new Response('x'.repeat(100));
  await assert.rejects(fetchText('https://h.example/a.json', { fetchImpl: big, limit: 10 }), /larger than 10 bytes/);
  const ok = async () => new Response('{"a":1}');
  assert.equal(await fetchText('https://h.example/a.json', { fetchImpl: ok }), '{"a":1}');
  const missing = async () => new Response('', { status: 404 });
  await assert.rejects(fetchText('https://h.example/a.json', { fetchImpl: missing }), /HTTP 404/);
});
