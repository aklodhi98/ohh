# Changelog

All notable changes to the Open Hiring Harness are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## Unreleased

- The v0.3 proposal is accepted (28 November 2026). The comment period drew no comments. The schema and other deliverables follow.
- Proposal for v0.3.1, students and guardian approval (`docs/proposals/v0.3.1-students.md`). Hosts decide how guardians are verified, and every receipt records the method.
- `GOVERNANCE.md`: while there are no independent implementers, the maintainer decides changes directly. Breaking changes are still written up as proposals and announced in an issue. A 14-day comment period applies once someone other than Guidebeam announces they are building a host or consumer.
- v0.3 proposal: protected access, claim provenance and profile kinds (`docs/proposals/v0.3-access-and-provenance.md`). Students deferred to v0.3.1. Open for comment from 30 October to 13 November 2026 in issue #1.
- The site is rewritten around the v0.3 direction: an interactive example of a harness read by anyone and by an approved recruiter, how access works, provenance, who it's for, a roadmap, questions, light and dark themes, and a mobile layout. It is now a Next.js static export in `site/`, built on the Mainline template (MIT + Commons Clause, see `site/LICENSE`), and the deploy builds it before publishing.
- `llms.txt` is rewritten to separate what v0.2 does from what v0.3 proposes, and no longer describes agent entity types as supported.
- The v0.3 proposal adds foundations for hiring between AI agents: organisation harnesses (`employer`, `recruiter`), requester declarations in the purpose claim (`requester_type`, `is_agent`, `on_behalf_of`, `client`) with confirmation through `access.authorized_requesters`, a delegate role with the scope `ohh:grants.manage` that can never release private sections or contact details, separate availability scopes, and a redefined consent receipt.
- Early draft proposal for two-way trust between agents (`docs/proposals/agent-mediated-trust.md`): staged disclosure in both directions, with conditions, exchanges and rules for agents. Targeted at v0.5.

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
