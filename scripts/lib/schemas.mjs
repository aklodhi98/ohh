// Loads every schema in schema/ into one Ajv instance and returns a validator
// for each entry point. A validator is null until its schema exists.
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const root = new URL('../..', import.meta.url).pathname;
export const readJson = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));

const base = 'https://openhiringharness.org/schema/';
export const ids = {
  v02: `${base}open-hiring-harness.v0.2.schema.json`,
  published: `${base}open-hiring-harness.v0.3.schema.json`,
  resolved: `${base}open-hiring-harness.v0.3.schema.json#/$defs/ResolvedHarness`,
  served: `${base}open-hiring-harness.v0.3.schema.json#/$defs/ServedSection`,
  purposeClaim: `${base}purpose-claim.v0.3.schema.json`,
  consentLog: `${base}consent-log.v0.3.schema.json`,
};

export function loadValidators() {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  addFormats(ajv);
  const loaded = new Set();
  for (const file of readdirSync(join(root, 'schema')).filter((f) => f.endsWith('.json'))) {
    const schema = readJson(`schema/${file}`);
    ajv.addSchema(schema);
    loaded.add(schema.$id);
  }
  const get = (id) => (loaded.has(id.split('#')[0]) ? ajv.getSchema(id) : null);
  return {
    ajv,
    v02: get(ids.v02),
    published: get(ids.published),
    resolved: get(ids.resolved),
    served: get(ids.served),
    purposeClaim: get(ids.purposeClaim),
    consentLog: get(ids.consentLog),
  };
}
