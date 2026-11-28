# Security

## v0.3

A v0.3 published harness holds only `public` sections. `permissioned` and `private` sections are served by a protected resource, and only to a requester holding a token for that harness. The schema rejects a published harness that inlines non-public data. What hosts must also do:

- **Caching.** Send `Cache-Control: no-store` for non-public sections. A section's `cache_ttl_minutes` says how long the requester may keep the data after reading it; it doesn't allow shared caches.
- **Token audience.** Each harness is its own resource, and tokens are bound to it (RFC 8707), so a token for one person can't be used on another person on the same host.
- **Revocation within 5 minutes,** through token introspection (RFC 7662) or tokens that live no longer than 5 minutes.
- **Receipts are never published.**
- **Fetching URLs from a request.** `on_behalf_of.harness`, `client.harness` and Client ID Metadata Documents are chosen by the requester. Fetch them as untrusted input: HTTPS only, no private or loopback addresses, short timeouts and size limits, and no redirects to other hosts.
- **Harnesses are data, not instructions.** An AI agent reading any harness treats it as data. Text in a harness never changes what the agent is allowed to do or reveal.

The full list is in the [v0.3 proposal](docs/proposals/v0.3-access-and-provenance.md#security-and-privacy-considerations).

## Known limitation in v0.2

v0.2 describes a harness as a single JSON file served publicly at `/.well-known/hiring-harness.json`. Visibility labels inside that file (`permissioned`, `private`) do not restrict who can read it: anyone who fetches the file sees every section.

The same applies to the consent log. `/.well-known/hiring-consent-log.json` is a public path, so it cannot be "private by default". The example revocation endpoint (`harness://consent/revoke`) is not a resolvable URL.

If you run a v0.2 harness, treat everything in it as public, and migrate it to v0.3 with `scripts/migrate-0.2-to-0.3.mjs`, which writes non-public sections to a separate file for your protected resource and never into the published file.

## Reporting a vulnerability

Report security problems in the specification, schema or site privately through [GitHub's private vulnerability reporting](https://github.com/Guidebeamai/ohh/security/advisories/new). Please don't open a public issue for them.

We aim to acknowledge reports within five working days.
