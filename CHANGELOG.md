# Changelog

All notable changes to the Open Hiring Harness are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## Unreleased

- `scripts/import-json-resume.mjs` starts a v0.3 harness from a JSON Resume. Basics become `identity`, `skills` become self-declared skills, and `work` and `projects` with a url become case studies in a `permissioned` `proof` section. The email goes in a `permissioned` `identity.contact` section. It prints a warning for every field it can't map.
- The v0.3.1 students proposal (`docs/proposals/v0.3.1-students.md`) is withdrawn. Harnesses are for people aged 18 or over, and OHH isn't designed for school students' records.
- The project moved back to its author's GitHub account and is no longer stewarded by Guidebeam. It is maintained by Adnan Lodhi. Repository links now point to `github.com/aklodhi98/ohh`.
- The v0.3 proposal no longer names a company in its provenance example or links to an internal tracker.
- Repository tooling is stricter. The resolver checks each protected section's `href` and `scopes_required` against its reference, and the protected file's `resource` and `version` against the harness. The validator fails when a published example with non-public sections has no protected file, and it checks consent log fields against each other (requester domain, and each revocation against its grant). The migration command warns for every v0.2 scope it drops, and reports a missing or malformed input file in one line.
- The README's delegate and quote-request passages now match v0.3: delegates are host-specific and quote requests are a reserved scope.
- The access walkthrough's recruiter is renamed Kestrel Search, so it isn't confused with the Northwind employer example.
- `llms.txt` and `spec.json` corrections: `access` listed once, provenance on every claim type, and individual and organisation harnesses marked experimental.
- Early draft proposal for two-way trust between agents (`docs/proposals/agent-mediated-trust.md`): staged disclosure in both directions, with conditions, exchanges and rules for agents. Targeted at v0.5.

## 0.3.0 — 2026-11-28

Breaking. v0.2 harnesses need migrating; `scripts/migrate-0.2-to-0.3.mjs` does it. The v0.2 schema and examples stay published unchanged. The normative text is the accepted proposal, `docs/proposals/v0.3-access-and-provenance.md` (accepted 28 November 2026 after a comment period that drew no comments).

### Added

- `schema/open-hiring-harness.v0.3.schema.json`, with two entry points. The root validates a published harness, and `#/$defs/ResolvedHarness` validates a harness merged with its protected sections, where the requirements for each profile kind are checked.
- **Published and protected surfaces.** A `permissioned` or `private` section in the published file has no `data`, only `href` and `scopes_required`. The schema rejects non-public data inline, at any depth.
- **`access` block** naming the protected resource and its RFC 9728 metadata, required whenever any section is non-public. Organisations can list `authorized_requesters`.
- **`entity_type`** (`individual`, `organization`) and **`profile.kind`** (`independent`, `job_seeker`, `employee`, `employer`, `recruiter`). Organisations have their own identity fields (`legal_name`, `domain`, `accountable_contact`, `registrations`) and can use `identity`, `proof` and `reputation`.
- **`provenance`** on every skill, case study, reputation claim, endorsement, registration and career-fit item: `self_declared`, `assessed`, `first_party`, `attested` or `inferred`.
- **`codes`** on skills, roles and target occupations (O*NET-SOC, ESCO, ANZSCO, OSCA, ISCO-08 or `x-`).
- **`career_fit`** section: RIASEC interests, work values and target occupations.
- **The `ohh:` scope vocabulary**, one read scope per section. `ohh:grants.manage` is for delegates only. Action scopes are reserved.
- `schema/purpose-claim.v0.3.schema.json` for the claim a requester pushes with the UMA grant, and `schema/consent-log.v0.3.schema.json` for receipts.
- Examples in `examples/v0.3/`: a published harness and protected sections for each of `independent`, `job_seeker`, `employee` (with a protected identity) and `employer`, plus a purpose claim and a consent log.
- `scripts/migrate-0.2-to-0.3.mjs`, which never writes non-public data into the published output.
- `docs/access-walkthrough.md`: one request, end to end.
- Failing fixtures for every new rule in `tests/v0.3/`, and `node:test` suites for the resolver and the migration, all run by `npm test`.

### Changed

- `identity` and `offer` are now envelopes. `offer.roles` items are objects (`{ "name", "codes" }`).
- `offer` and `availability` are optional, except where a profile kind requires them. `availability` and `reputation` each need at least one of their two envelopes.
- Scopes such as `read:rates` become `ohh:rates.read`.
- Endorsements record who vouched for them in `provenance` (`attested` + `issuer`), replacing `issuer.verification`.
- Consent receipts are redefined: `outcome`, `grant_id`, requester domain and verification, the purpose claim fields, `on_behalf_of_confirmed`, `sections` and `decided_by`.
- `docs/consent-log.md` and `docs/mcp-interface.md` are rewritten for v0.3. MCP is an optional surface for the owner's own apps.
- Discovery: a harness is identified by its URL, so one host can serve many people.
- v0.2 fixtures moved to `tests/v0.2/invalid/`.

### Removed

- `consent.log_location`, `consent.receipt_format`, `consent.revocation`, the top-level `consent_receipts` array, the public consent log path and the `harness://` scheme.

### Project

- `GOVERNANCE.md`: while there are no independent implementers, the maintainer decides changes directly. Breaking changes are still written up as proposals and announced in an issue. A 14-day comment period applies once someone other than Guidebeam announces they are building a host or consumer.
- The site is rebuilt as a Next.js static export in `site/`, on the Mainline template (MIT + Commons Clause, see `site/LICENSE`). It has an interactive example of a harness read by anyone and by an approved recruiter, how access works, provenance, who it's for, a roadmap, questions, light and dark themes, and a mobile layout. The deploy builds it before publishing.
- `llms.txt` and `spec.json` describe v0.3.0 as the current release.

## 2026-10-29 — repository clean-up

No change to the harness format: v0.2.0 harnesses that were valid before are still valid.

### Added

- Warning in the README, the site, `llms.txt` and `spec.json` that v0.2 publishes every section, including those marked `permissioned` or `private`.
- `SECURITY.md`, `CONTRIBUTING.md` and `GOVERNANCE.md`.
- `npm test` and a CI workflow: the schema must compile in Ajv strict mode, the example harness must validate, and every file in `tests/invalid/` must be rejected. A second job checks links between repository files.

### Changed

- The project moved to the Guidebeamai GitHub organisation, and the site to [openhiringharness.org](https://openhiringharness.org).
- The schema `$id` is now `https://openhiringharness.org/schema/open-hiring-harness.v0.2.schema.json`, and the schema and examples are served from the site.
- Envelope refinements in the schema declare `type: "object"`, so the schema compiles in strict mode.
- `readme.md` renamed to `README.md`. The agent entities proposal moved to `docs/proposals/agent-entities.md`.
- `llms.txt` now says `entity_type` is proposed for v0.3 rather than listing it as a v0.2 field.

### Removed

- `sample.md`, an unrelated draft article.

## 0.2.0 — 2026-02-08

- First public release: schema, example harness, consent log example, MCP interface draft and agent entities proposal.
