// Checks that every schema compiles in strict mode, every example is valid,
// and every fixture in an *invalid* folder is rejected by its schema.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { checkConsentLog } from './lib/consent-log.mjs';
import { resolveExample } from './lib/examples.mjs';
import { loadValidators, readJson, root } from './lib/schemas.mjs';

const validators = loadValidators();
const { ajv } = validators;

let failures = 0;
const fail = (message) => {
  failures += 1;
  console.error(`FAIL ${message}`);
};
const jsonFiles = (dir) =>
  existsSync(join(root, dir))
    ? readdirSync(join(root, dir)).filter((f) => f.endsWith('.json')).sort().map((f) => `${dir}/${f}`)
    : [];
const errors = (validate) => ajv.errorsText(validate.errors, { separator: '\n  ' });

// Each check names a validator, the files it must accept, and the files it must reject.
const checks = [
  {
    label: 'v0.2',
    validator: validators.v02,
    valid: ['examples/harness.v0.2.example.json'],
    invalid: jsonFiles('tests/v0.2/invalid'),
  },
  {
    label: 'v0.3 published',
    validator: validators.published,
    valid: jsonFiles('examples/v0.3').filter((f) => f.endsWith('.published.json')),
    invalid: [...jsonFiles('tests/v0.3/published-invalid'), 'examples/harness.v0.2.example.json'],
  },
  {
    label: 'v0.3 resolved',
    validator: validators.resolved,
    // Each <name>.published.json is merged with its <name>.protected.json, then validated.
    // A published example with non-public sections and no protected file fails.
    valid: jsonFiles('examples/v0.3').filter((f) => f.endsWith('.published.json')),
    prepare: (published, file) => {
      const protectedPath = file.replace('.published.json', '.protected.json');
      const protectedFile = existsSync(join(root, protectedPath)) ? readJson(protectedPath) : null;
      const { resolved, note } = resolveExample(published, protectedFile, protectedPath);
      if (note) console.log(`note ${file}: ${note}`);
      return resolved;
    },
    invalid: jsonFiles('tests/v0.3/resolved-invalid'),
  },
  {
    // Each section in a protected file, as the protected resource serves it: nested sections stay references.
    label: 'v0.3 served section',
    validator: validators.served,
    valid: [],
    invalid: jsonFiles('tests/v0.3/served-invalid'),
  },
  {
    label: 'v0.3 purpose claim',
    validator: validators.purposeClaim,
    valid: ['examples/v0.3/purpose-claim.json'],
    invalid: jsonFiles('tests/v0.3/purpose-claim-invalid'),
  },
  {
    label: 'v0.3 consent log',
    validator: validators.consentLog,
    valid: ['examples/v0.3/consent-log.json'],
    invalid: jsonFiles('tests/v0.3/consent-log-invalid'),
  },
];

for (const { label, validator, valid = [], invalid = [], prepare = (d) => d } of checks) {
  if (!validator) {
    console.log(`skip ${label} (no schema yet)`);
    continue;
  }
  for (const file of valid) {
    let data;
    try {
      data = prepare(readJson(file), file);
    } catch (error) {
      fail(`${file} (${label}): ${error.message}`);
      continue;
    }
    if (validator(data)) console.log(`ok   ${file} (${label})`);
    else fail(`${file} should be valid (${label}):\n  ${errors(validator)}`);
  }
  for (const file of invalid) {
    if (validator(readJson(file))) fail(`${file} should be rejected (${label})`);
    else console.log(`ok   ${file} rejected (${label})`);
  }
}

if (validators.served) {
  for (const file of jsonFiles('examples/v0.3').filter((f) => f.endsWith('.protected.json'))) {
    for (const [href, section] of Object.entries(readJson(file).sections)) {
      if (validators.served(section)) console.log(`ok   ${file} ${href.split('/').pop()} (v0.3 served section)`);
      else fail(`${file} ${href} should be a valid served section:\n  ${errors(validators.served)}`);
    }
  }
}

// Consent log checks that compare fields with each other. Each file in
// consent-log-checks-invalid must pass the schema and fail the rule its name gives.
if (validators.consentLog) {
  for (const file of ['examples/v0.3/consent-log.json']) {
    const problems = checkConsentLog(readJson(file));
    if (problems.length === 0) console.log(`ok   ${file} (v0.3 consent log checks)`);
    else fail(`${file} should pass the consent log checks:\n  ${problems.map((p) => p.message).join('\n  ')}`);
  }
  for (const file of jsonFiles('tests/v0.3/consent-log-checks-invalid')) {
    const log = readJson(file);
    const rule = file.split('/').pop().replace('.json', '');
    if (!validators.consentLog(log)) {
      fail(`${file} must pass the consent log schema, so only the ${rule} check rejects it:\n  ${errors(validators.consentLog)}`);
      continue;
    }
    const rules = checkConsentLog(log).map((p) => p.rule);
    if (rules.length === 1 && rules[0] === rule) console.log(`ok   ${file} rejected by ${rule} (v0.3 consent log checks)`);
    else fail(`${file} should be rejected by ${rule} alone, got: ${rules.join(', ') || 'no problems'}`);
  }
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log('\nAll checks passed');
