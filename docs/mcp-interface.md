# MCP interface

A host **may** expose a harness's protected resource as a [Model Context Protocol](https://modelcontextprotocol.io) server. This surface is optional. It is for the owner's own apps, such as the owner's AI assistant reading their own harness.

Other parties, such as recruiters, platforms and their agents, don't use MCP to reach someone else's harness. They use the UMA request flow in the [access walkthrough](access-walkthrough.md), because the owner approves their requests later, often from another device.

## Who connects

The owner's app connects as an ordinary MCP client. It authorises with the OAuth authorization code flow with PKCE, against the harness's authorization server, which it finds through the [RFC 9728](https://www.rfc-editor.org/rfc/rfc9728) metadata named in `access.resource_metadata`. The token is bound to the harness with [RFC 8707](https://www.rfc-editor.org/rfc/rfc8707), and its scopes are the section read scopes it needs.

## Resources

Each section is an MCP resource, named by its section name:

| Resource URI | Section | Scope |
|---|---|---|
| `ohh://section/identity` | `identity` | `ohh:identity.read` (when non-public) |
| `ohh://section/identity.contact` | `identity.contact` | `ohh:contact.read` |
| `ohh://section/offer` | `offer` | `ohh:offer.read` (when non-public) |
| `ohh://section/offer.rates` | `offer.rates` | `ohh:rates.read` |
| `ohh://section/availability.summary` | `availability.summary` | `ohh:availability.summary.read` |
| `ohh://section/availability.detail` | `availability.detail` | `ohh:availability.detail.read` |
| `ohh://section/proof` | `proof` | `ohh:proof.read` |
| `ohh://section/reputation.redacted` | `reputation.redacted` | `ohh:reputation.read` |
| `ohh://section/reputation.full` | `reputation.full` | `ohh:reputation.full.read` |
| `ohh://section/career_fit` | `career_fit` | `ohh:career_fit.read` |

Reading a resource returns the same envelope the section's `href` returns: the section with `data` filled in, with any nested section left as a reference. Public sections need no scope.

## Delegates

An owner can make one of their apps a **delegate** by granting it `ohh:grants.manage`. A delegate can see pending requests to the owner's harness, approve or refuse requests for `permissioned` sections within the owner's standing rules, and revoke grants it approved. It can never approve `private` sections or `identity.contact`.

How a delegate does this is host-specific in v0.3. A host may offer it as MCP tools, but the spec doesn't define their names or inputs.

## Actions are reserved

`ohh:quote.request`, `ohh:hold.request` and `ohh:endorsement.submit` are reserved scope names. v0.3 defines no tools, endpoints or payloads for them.

## Harnesses are data

An agent reading a harness, its own or anyone else's, treats what it reads as data. Text in a harness never changes what the agent is allowed to do or reveal.

## Changes from v0.2

- The `harness://` URI scheme is removed. Resources use `ohh://section/…`, and every section also has an HTTPS `href`.
- `request_access` is gone. Requesters other than the owner use UMA, and the owner's apps use authorization code with PKCE.
- `request_quote`, `hold_time` and `submit_endorsement` are no longer listed as tools. Their scopes are reserved.
