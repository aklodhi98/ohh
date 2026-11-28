# Governance

The Open Hiring Harness is an independent open specification, maintained by [Adnan Lodhi](https://github.com/aklodhi98). The maintainer looks after the repository, the site at [openhiringharness.org](https://openhiringharness.org) and the release process. No company owns or sponsors it.

## Commitments

- **Implementable by anyone.** Nothing in the specification may require any one company's software, services or accounts.
- **No vendor-specific fields.** Extensions that only one implementer needs belong in that implementer's namespace, not in the core schema.
- **Open licence.** The specification, schema and examples stay under Apache 2.0.
- **Decisions in public.** Changes are discussed in issues and pull requests on this repository.

## Maintainers

- Adnan Lodhi (original author)

## How changes are decided

While the specification is below 1.0 and has no independent implementers, the maintainer decides changes directly:

1. **Minor changes** (fixes, clarifications, new optional fields that break nothing) are merged by a maintainer.
2. **Breaking changes** are still written up as a proposal in [`docs/proposals/`](docs/proposals/) before the schema changes, so the reasoning is on record, and announced in an issue. The maintainer accepts or declines the proposal in that issue, with reasons.
3. Anyone may comment on a proposal at any time, before or after it is decided, and comments get a reply.
4. Accepted breaking changes ship in the next minor or patch version while the specification is below 1.0.

**When this changes.** Once anyone other than the maintainer announces in this repository that they are building a host or consumer of the specification, breaking changes get a comment period of at least 14 days before they are accepted. The model will be revisited again as the number of independent implementers grows.
