import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { importJsonResume } from '../scripts/lib/json-resume.mjs';
import { resolveHarness } from '../scripts/lib/resolve.mjs';
import { loadValidators } from '../scripts/lib/schemas.mjs';

const v = loadValidators();
const options = { baseUrl: 'https://host.example/h/sam-rowan', timeZone: 'Europe/London' };
const valid = (validator, data) => assert.ok(validator(data), v.ajv.errorsText(validator.errors));

const typical = () => ({
  $schema: 'https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json',
  basics: {
    name: 'Sam Rowan',
    label: 'Backend developer',
    image: 'https://sam.example/me.jpg',
    email: 'sam@sam.example',
    phone: '+44 7700 900123',
    url: 'https://sam.example',
    summary: 'Ten years of building APIs.',
    location: { address: '1 Example Street', postalCode: 'LS1 1AA', city: 'Leeds', region: 'West Yorkshire', countryCode: 'GB' },
    profiles: [
      { network: 'GitHub', username: 'samrowan', url: 'https://github.com/samrowan' },
      { network: 'LinkedIn', username: 'samrowan', url: 'https://linkedin.example/in/samrowan' },
      { network: 'Mastodon', username: 'sam', url: 'https://social.example/@sam' },
    ],
  },
  work: [
    { name: 'Acme Widgets', position: 'Senior developer', url: 'https://acme.example', startDate: '2020-01-01', summary: 'Led the API team.' },
    { name: 'Globex Ltd', position: 'Developer', startDate: '2016-01-01', endDate: '2019-12-31' },
  ],
  projects: [{ name: 'Open router', url: 'https://sam.example/router', keywords: ['Go', 'HTTP'], description: 'A small router.' }],
  skills: [
    { name: 'Backend', level: 'Master', keywords: ['Go', 'PostgreSQL'] },
    { name: 'Frontend', level: 'Beginner' },
  ],
  languages: [{ language: 'English', fluency: 'Native speaker' }],
  education: [{ institution: 'University of Example', studyType: 'BSc' }],
  meta: { version: 'v1.0.0' },
});

test('a typical resume imports and the output validates', () => {
  const { published, protected: protectedFile } = importJsonResume(typical(), options);
  valid(v.published, published);
  valid(v.resolved, resolveHarness(published, protectedFile));
});

test('basics map to identity', () => {
  const { published } = importJsonResume(typical(), options);
  const { data } = published.identity;
  assert.equal(published.entity_type, 'individual');
  assert.equal(data.handle, 'sam-rowan');
  assert.equal(data.display_name, 'Sam Rowan');
  assert.equal(data.tagline, 'Backend developer');
  assert.equal(data.time_zone, 'Europe/London');
  assert.deepEqual(data.locality, { city: 'Leeds', region: 'West Yorkshire', country: 'GB' });
  assert.deepEqual(data.languages, ['English']);
  assert.deepEqual(data.links, {
    website: 'https://sam.example',
    github: 'https://github.com/samrowan',
    linkedin: 'https://linkedin.example/in/samrowan',
  });
});

test('email never reaches the published file; it is a permissioned identity.contact section', () => {
  const { published, protected: protectedFile } = importJsonResume(typical(), options);
  const text = JSON.stringify(published);
  for (const secret of ['sam@sam.example', '+44 7700 900123']) assert.ok(!text.includes(secret), `published file contains ${secret}`);
  const { contact } = published.identity.data;
  assert.equal(contact.visibility, 'permissioned');
  assert.deepEqual(contact.scopes_required, ['ohh:contact.read']);
  assert.equal(contact.data, undefined);
  assert.deepEqual(protectedFile.sections[contact.href].data, { public_email: 'sam@sam.example' });
  assert.ok(published.access.resource_metadata.startsWith('https://host.example/.well-known/oauth-protected-resource'));
});

test('skills become self_declared and keywords become skills', () => {
  const { published, warnings } = importJsonResume(typical(), options);
  const skills = published.offer.data.skills;
  assert.deepEqual(skills.map((s) => [s.name, s.level]), [
    ['Backend', 'expert'],
    ['Go', 'expert'],
    ['PostgreSQL', 'expert'],
    ['Frontend', 'aware'],
  ]);
  for (const skill of skills) assert.deepEqual(skill.provenance, { source: 'self_declared' });
  assert.equal(warnings.filter((w) => /level/.test(w)).length, 0);
});

test('an unknown skill level becomes working, with a warning', () => {
  const resume = typical();
  resume.skills = [{ name: 'Rust', level: 'Ninja' }];
  const { published, warnings } = importJsonResume(resume, options);
  assert.equal(published.offer.data.skills[0].level, 'working');
  assert.ok(warnings.some((w) => /Rust/.test(w) && /Ninja/.test(w)));
});

test('work and projects with a url become self_declared case studies in a permissioned proof section', () => {
  const { published, protected: protectedFile, warnings } = importJsonResume(typical(), options);
  assert.equal(published.proof.visibility, 'permissioned');
  assert.equal(published.proof.data, undefined);
  const { case_studies: studies } = protectedFile.sections[published.proof.href].data;
  assert.deepEqual(studies.map((s) => [s.title, s.url]), [
    ['Senior developer, Acme Widgets', 'https://acme.example'],
    ['Open router', 'https://sam.example/router'],
  ]);
  assert.deepEqual(studies[1].tags, ['Go', 'HTTP']);
  for (const study of studies) assert.deepEqual(study.provenance, { source: 'self_declared' });
  assert.ok(warnings.some((w) => /Globex Ltd/.test(w) && /url/.test(w)));
});

test('every field it cannot map produces a warning', () => {
  const { warnings } = importJsonResume(typical(), options);
  for (const field of ['basics.phone', 'basics.summary', 'basics.image', 'basics.location.address', 'basics.location.postalCode', 'education', 'Mastodon', 'languages[].fluency']) {
    assert.ok(warnings.some((w) => w.includes(field)), `no warning for ${field}\n${warnings.join('\n')}`);
  }
  assert.ok(!warnings.some((w) => /\$schema|meta/.test(w)));
});

test('a resume with missing fields still imports', () => {
  const { published, protected: protectedFile, warnings } = importJsonResume(
    { basics: { name: 'Alex Moss', location: { countryCode: 'GB' } } },
    options,
  );
  valid(v.published, published);
  valid(v.resolved, resolveHarness(published, protectedFile));
  assert.equal(published.access, undefined);
  assert.deepEqual(protectedFile.sections, {});
  assert.equal(published.offer, undefined);
  assert.equal(published.proof, undefined);
  assert.deepEqual(warnings, []);
});

test('a phone number without an email produces no contact section', () => {
  const { published, warnings } = importJsonResume({ basics: { name: 'Alex Moss', phone: '01234', location: { countryCode: 'GB' } } }, options);
  assert.equal(published.identity.data.contact, undefined);
  assert.ok(warnings.some((w) => w.includes('basics.phone')));
});

test('a missing name, country or time zone is an error', () => {
  assert.throws(() => importJsonResume({ basics: { location: { countryCode: 'GB' } } }, options), /basics\.name/);
  assert.throws(() => importJsonResume({ basics: { name: 'Alex Moss' } }, options), /country/);
  assert.throws(() => importJsonResume({ basics: { name: 'Alex Moss', location: { countryCode: 'GB' } } }, { baseUrl: options.baseUrl }), /time zone/);
  assert.throws(() => importJsonResume({ basics: { name: 'Alex Moss', location: { countryCode: 'GB' } } }, { ...options, timeZone: 'Mars/Base' }), /time zone/);
});

test('the country and handle options fill gaps', () => {
  const { published } = importJsonResume({ basics: { name: 'Alex Moss' } }, { ...options, country: 'GB', handle: 'alex.moss' });
  assert.equal(published.identity.data.handle, 'alex.moss');
  assert.equal(published.identity.data.locality.country, 'GB');
});

test('baseUrl must be https', () => {
  assert.throws(() => importJsonResume(typical(), { ...options, baseUrl: 'http://host.example/h/x' }), /https/);
});

const script = new URL('../scripts/import-json-resume.mjs', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'ohh-json-resume-'));
const cli = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });

test('cli writes both files and prints warnings to stderr', () => {
  const input = join(dir, 'resume.json');
  writeFileSync(input, JSON.stringify(typical()));
  const out = join(dir, 'out');
  const { status, stdout, stderr } = cli(input, '--base-url', options.baseUrl, '--time-zone', 'Europe/London', '--out-dir', out);
  assert.equal(status, 0, stderr);
  assert.match(stdout, /Wrote/);
  assert.match(stderr, /warning: .*basics\.phone/);
  const published = JSON.parse(readFileSync(join(out, 'hiring-harness.json'), 'utf8'));
  const protectedFile = JSON.parse(readFileSync(join(out, 'protected-sections.json'), 'utf8'));
  valid(v.published, published);
  valid(v.resolved, resolveHarness(published, protectedFile));
});

test('cli: missing file, malformed JSON and missing options exit 1 with one line', () => {
  const broken = join(dir, 'broken.json');
  writeFileSync(broken, '{ "basics": ');
  const flags = ['--base-url', options.baseUrl, '--time-zone', 'Europe/London', '--out-dir', join(dir, 'out2')];
  for (const [args, pattern] of [
    [[join(dir, 'nowhere.json'), ...flags], /not found/],
    [[broken, ...flags], /not valid JSON/],
    [[broken], /Usage/],
  ]) {
    const { status, stderr } = cli(...args);
    assert.equal(status, 1);
    assert.match(stderr, pattern);
    assert.doesNotMatch(stderr, /node:internal/);
  }
  assert.ok(!existsSync(join(dir, 'out2')));
});
