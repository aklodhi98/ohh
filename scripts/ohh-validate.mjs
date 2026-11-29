#!/usr/bin/env node
// Validates an OHH document, from a file path or an HTTPS URL.
//
//   ohh-validate <file-or-https-url>
//
// Works out whether the input is a v0.2 or v0.3 published harness, a resolved harness,
// a purpose claim or a consent log. Prints the errors and exits 1 if it is not valid.
import { readFileSync } from 'node:fs';
import { detectKind, fetchText, validatorKey } from './lib/validate-input.mjs';
import { loadValidators } from './lib/schemas.mjs';

const usage = 'Usage: ohh-validate <file-or-https-url>';
const die = (message) => {
  console.error(message);
  process.exit(1);
};

const [input, ...rest] = process.argv.slice(2);
if (!input || rest.length > 0) die(usage);

let text;
if (/^[a-z][a-z0-9+.-]*:\/\//i.test(input)) {
  try {
    text = await fetchText(input);
  } catch (error) {
    die(error.message);
  }
} else {
  try {
    text = readFileSync(input, 'utf8');
  } catch (error) {
    die(error.code === 'ENOENT' ? `${input}: file not found` : `${input}: can't read the file (${error.code ?? error.message})`);
  }
}

let doc;
try {
  doc = JSON.parse(text);
} catch (error) {
  die(`${input} is not valid JSON: ${error.message.split('\n')[0]}`);
}

const kind = detectKind(doc);
if (!kind) die(`${input}: can't tell what kind of OHH document this is (expected a harness, purpose claim or consent log)`);

const v = loadValidators();
const validate = v[validatorKey[kind]];
if (!validate(doc)) die(`${input} is not a valid ${kind}:\n  ${v.ajv.errorsText(validate.errors, { separator: '\n  ' })}`);
console.log(`${input} is a valid ${kind}`);
