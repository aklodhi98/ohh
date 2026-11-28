# Consent log

In v0.3, OAuth is what enforces access. The consent log is the record of it: a receipt for every grant, refusal and revocation, written by the owner's authorization server or host.

- **Schema:** [`schema/consent-log.v0.3.schema.json`](../schema/consent-log.v0.3.schema.json)
- **Example:** [`examples/v0.3/consent-log.json`](../examples/v0.3/consent-log.json)
- **Where it comes from:** [v0.3 proposal](proposals/v0.3-access-and-provenance.md), section 3

## Receipts are never published

The consent log is not a file on the owner's domain, and the harness does not point to one. The owner reads their receipts through their host, and the host may let them export the log in this format. v0.2's `consent.log_location`, the `/.well-known/hiring-consent-log.json` path and the top-level `consent_receipts` array are all removed.

## The log

```json
{
  "version": "0.3.0",
  "harness": "https://harness.example.com/h/adnanlodhi",
  "receipts": [ ... ]
}
```

`harness` is the harness's `access.resource`.

## Every receipt

| Field | Meaning |
|---|---|
| `receipt_id` | This receipt, `cr_` + 6–32 lowercase letters or digits |
| `grant_id` | The grant, `gr_` + 6–32. A grant and its later revocation share it. |
| `outcome` | `granted`, `refused` or `revoked` |
| `decided_at` | When the decision was made |
| `requester_client_id` | The requester's OAuth `client_id` |
| `requester_domain` | The host of the `client_id`. This is what the owner was shown. |
| `requester_domain_verified` | `true` only for clients identified by a Client ID Metadata Document |
| `purpose`, `requester_type`, `is_agent`, `on_behalf_of`, `client` | Copied from the [purpose claim](../schema/purpose-claim.v0.3.schema.json) the requester pushed |
| `on_behalf_of_confirmed` | `true` when the requester's verified domain hosts the `on_behalf_of` harness, or that harness lists the requester's `client_id` in `access.authorized_requesters` |
| `sections` | The sections requested, by name, for example `offer.rates` |
| `decided_by` | Who decided (below) |
| `delegate_client_id` | The delegate's `client_id`. Required when `decided_by` is `delegate`, and not allowed otherwise. |

## What each outcome adds

| `outcome` | Requires | Not allowed | `decided_by` may be |
|---|---|---|---|
| `granted` | `scopes`, `expires_at` | `revoked_at` | `owner`, `standing_rule`, `delegate` |
| `refused` | — | `scopes`, `expires_at`, `revoked_at` | `owner`, `standing_rule`, `delegate` |
| `revoked` | `revoked_at` | `expires_at` | `owner`, `delegate`, `requester` |

`decided_by` values:

- `owner`: the owner decided.
- `standing_rule`: one of the owner's standing rules in the authorization server decided. This never applies to `private` sections or `identity.contact`.
- `delegate`: an app holding `ohh:grants.manage` decided, within the owner's standing rules. A delegate can never approve `private` sections or `identity.contact`.
- `requester`: the requester revoked its own token ([RFC 7009](https://www.rfc-editor.org/rfc/rfc7009)). Only used for revocations.

The schema rejects a `granted` receipt for `identity.contact` decided by a delegate or a standing rule. It can't check the `private` rule, because receipts name sections, not their visibility.

## Migrating from v0.2

| v0.2 | v0.3 |
|---|---|
| `granted_to` | Replaced by `requester_client_id`, `requester_domain`, `requester_domain_verified` and the purpose claim fields |
| `granted_to.type: "platform"` | `requester_type: "platform"` |
| `granted_to.type: "client"` | `requester_type: "employer"` |
| `granted_to.type: "agent"` | `is_agent: true`, with `requester_type` for the party it acts for |
| `granted_to.type: "individual"` | `requester_type: "individual"` |
| `receipt_version`, `revocable`, `revoked` | Removed. Revocation is its own receipt with `outcome: "revoked"`. |
| `cache_ttl_minutes` | Removed from the receipt. It is set on each section. |
