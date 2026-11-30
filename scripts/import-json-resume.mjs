#!/usr/bin/env node
// Starts a v0.3 harness from a JSON Resume.
//
//   node scripts/import-json-resume.mjs <resume.json> --base-url <url> --time-zone <zone> --out-dir <dir>
//     [--handle <handle>] [--country <XX>]
//
// Writes <dir>/hiring-harness.json (the published harness, public data only) and
// <dir>/protected-sections.json (contact details and proof, for the protected resource).
// --base-url is the harness's protected resource URL, e.g. https://host.example/h/handle.
// JSON Resume has no time zone, so --time-zone is required. --handle and --country
// fill in what the resume doesn't say.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { importJsonResume } from './lib/json-resume.mjs';
import { resolveHarness } from './lib/resolve.mjs';
import { loadValidators } from './lib/schemas.mjs';

const usage =
  'Usage: node scripts/import-json-resume.mjs <resume.json> --base-url <https-url> --time-zone <zone> --out-dir <dir> [--handle <handle>] [--country <XX>]';
const die = (message) => {
  console.error(message);
  process.exit(1);
};

let args;
try {
  args = parseArgs({
    allowPositionals: true,
    options: {
      'base-url': { type: 'string' },
      'time-zone': { type: 'string' },
      'out-dir': { type: 'string' },
      handle: { type: 'string' },
      country: { type: 'string' },
    },
  });
} catch (error) {
  die(`${error.message}\n${usage}`);
}
const [input] = args.positionals;
const { 'base-url': baseUrl, 'time-zone': timeZone, 'out-dir': outDir, handle, country } = args.values;
if (!input || !baseUrl || !timeZone || !outDir || args.positionals.length !== 1) die(usage);

let text;
try {
  text = readFileSync(input, 'utf8');
} catch (error) {
  die(error.code === 'ENOENT' ? `${input}: file not found` : `${input}: can't read the file (${error.code ?? error.message})`);
}
let resume;
try {
  resume = JSON.parse(text);
} catch (error) {
  die(`${input} is not valid JSON: ${error.message.split('\n')[0]}`);
}
if (resume === null || typeof resume !== 'object' || Array.isArray(resume)) die(`${input} is not a JSON Resume: expected a JSON object.`);

let result;
try {
  result = importJsonResume(resume, { baseUrl, timeZone, handle, country });
} catch (error) {
  die(error.message);
}
const { published, protected: protectedFile, warnings } = result;
const v = loadValidators();
if (!v.published(published)) die(`The import produced an invalid published harness:\n  ${v.ajv.errorsText(v.published.errors, { separator: '\n  ' })}`);
if (!v.resolved(resolveHarness(published, protectedFile))) {
  die(`The import produced an invalid resolved harness:\n  ${v.ajv.errorsText(v.resolved.errors, { separator: '\n  ' })}`);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'hiring-harness.json'), `${JSON.stringify(published, null, 2)}\n`);
writeFileSync(join(outDir, 'protected-sections.json'), `${JSON.stringify(protectedFile, null, 2)}\n`);
for (const warning of warnings) console.error(`warning: ${warning}`);
console.log(`Wrote ${join(outDir, 'hiring-harness.json')} and ${join(outDir, 'protected-sections.json')}`);
