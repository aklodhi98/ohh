#!/usr/bin/env node
// Migrates a v0.2 harness to v0.3.
//
//   node scripts/migrate-0.2-to-0.3.mjs <v0.2-file> --base-url <url> --out-dir <dir>
//
// Writes <dir>/hiring-harness.json (the published harness, public data only) and
// <dir>/protected-sections.json (everything else, for the protected resource).
// --base-url is the harness's protected resource URL, e.g. https://host.example/h/handle.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { migrate } from './lib/migrate.mjs';
import { resolveHarness } from './lib/resolve.mjs';
import { loadValidators } from './lib/schemas.mjs';

const usage = 'Usage: node scripts/migrate-0.2-to-0.3.mjs <v0.2-file> --base-url <https-url> --out-dir <dir>';
const die = (message) => {
  console.error(message);
  process.exit(1);
};

let args;
try {
  args = parseArgs({ allowPositionals: true, options: { 'base-url': { type: 'string' }, 'out-dir': { type: 'string' } } });
} catch (error) {
  die(`${error.message}\n${usage}`);
}
const [input] = args.positionals;
const { 'base-url': baseUrl, 'out-dir': outDir } = args.values;
if (!input || !baseUrl || !outDir || args.positionals.length !== 1) die(usage);

const v = loadValidators();
let text;
try {
  text = readFileSync(input, 'utf8');
} catch (error) {
  die(error.code === 'ENOENT' ? `${input}: file not found` : `${input}: can't read the file (${error.code ?? error.message})`);
}
let v02;
try {
  v02 = JSON.parse(text);
} catch (error) {
  die(`${input} is not valid JSON: ${error.message.split('\n')[0]}`);
}
if (!v.v02(v02)) die(`${input} is not a valid v0.2 harness:\n  ${v.ajv.errorsText(v.v02.errors, { separator: '\n  ' })}`);

let result;
try {
  result = migrate(v02, { baseUrl });
} catch (error) {
  die(error.message);
}
const { published, protected: protectedFile, warnings } = result;
if (!v.published(published)) die(`Migration produced an invalid published harness:\n  ${v.ajv.errorsText(v.published.errors)}`);
if (!v.resolved(resolveHarness(published, protectedFile))) {
  die(`Migration produced an invalid resolved harness:\n  ${v.ajv.errorsText(v.resolved.errors)}`);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'hiring-harness.json'), `${JSON.stringify(published, null, 2)}\n`);
writeFileSync(join(outDir, 'protected-sections.json'), `${JSON.stringify(protectedFile, null, 2)}\n`);
for (const warning of warnings) console.error(`warning: ${warning}`);
console.log(`Wrote ${join(outDir, 'hiring-harness.json')} and ${join(outDir, 'protected-sections.json')}`);
