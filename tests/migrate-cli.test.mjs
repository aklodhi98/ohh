import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const script = new URL('../scripts/migrate-0.2-to-0.3.mjs', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'ohh-migrate-'));
const cli = (input) =>
  spawnSync(process.execPath, [script, input, '--base-url', 'https://h.example/h/x', '--out-dir', join(dir, 'out')], {
    encoding: 'utf8',
  });

test('malformed JSON: one-line message naming the file, exit 1', () => {
  const input = join(dir, 'broken.json');
  writeFileSync(input, '{ "version": "0.2.0", ');
  const { status, stderr } = cli(input);
  assert.equal(status, 1);
  assert.equal(stderr.trim().split('\n').length, 1, stderr);
  assert.match(stderr, /broken\.json/);
  assert.match(stderr, /not valid JSON/);
  assert.doesNotMatch(stderr, /at JSON\.parse|node:internal/);
});

test('missing input file: one-line message naming the file, exit 1', () => {
  const input = join(dir, 'nowhere.json');
  const { status, stderr } = cli(input);
  assert.equal(status, 1);
  assert.equal(stderr.trim().split('\n').length, 1, stderr);
  assert.match(stderr, /nowhere\.json/);
  assert.match(stderr, /not found/);
});

test('a valid v0.2 file still migrates', () => {
  const input = new URL('../examples/harness.v0.2.example.json', import.meta.url).pathname;
  const { status, stdout } = cli(input);
  assert.equal(status, 0);
  assert.match(stdout, /Wrote/);
});
