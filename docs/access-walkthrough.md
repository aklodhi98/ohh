# Access walkthrough: one request, end to end

This walkthrough follows one request through v0.3 access, from a requester with no access to a section it can read. Every step uses an existing standard: OAuth with the [UMA 2.0 grant](https://docs.kantarainitiative.org/uma/wg/rec-oauth-uma-grant-2.0.html), [RFC 9728](https://www.rfc-editor.org/rfc/rfc9728) Protected Resource Metadata, [RFC 8707](https://www.rfc-editor.org/rfc/rfc8707) resource indicators and [RFC 7009](https://www.rfc-editor.org/rfc/rfc7009) revocation. The rules themselves are in the [v0.3 proposal](proposals/v0.3-access-and-provenance.md), section 2.

**The parties**

- **The owner:** Adnan, whose harness is [`examples/v0.3/independent.published.json`](../examples/v0.3/independent.published.json). His host serves the protected resource at `https://harness.example.com/h/adnanlodhi` and runs the authorization server at `https://as.harness.example.com`.
- **The requester:** an AI agent run by `agents.example` for Northwind Talent, a recruiter, which is recruiting for ClientCo. Its `client_id` is `https://agents.example/clients/northwind-recruiting`, a [Client ID Metadata Document](https://datatracker.ietf.org/doc/draft-ietf-oauth-client-id-metadata-document/), so the owner sees `agents.example` as a verified domain.
- **What it wants:** the day rate, `offer.rates`, which the harness marks `permissioned`.

HTTP exchanges below are trimmed to the parts that matter.

## 1. Read the published harness

The published file is public, so the agent reads it like anyone else. `offer.data.rates` holds no data, only where to ask and which scope to ask for:

```json
"rates": {
  "visibility": "permissioned",
  "cache_ttl_minutes": 60,
  "href": "https://harness.example.com/h/adnanlodhi/sections/offer.rates",
  "scopes_required": ["ohh:rates.read"]
}
```

The `access` block names the protected resource and its metadata:

```json
"access": {
  "resource": "https://harness.example.com/h/adnanlodhi",
  "resource_metadata": "https://harness.example.com/.well-known/oauth-protected-resource/h/adnanlodhi"
}
```

## 2. Ask for the section without a token

```http
GET /h/adnanlodhi/sections/offer.rates HTTP/1.1
Host: harness.example.com
```

The protected resource registers the request with its authorization server (UMA Federated Authorization) and answers with a permission ticket:

```http
HTTP/1.1 401 Unauthorized
WWW-Authenticate: UMA realm="harness.example.com",
  as_uri="https://as.harness.example.com",
  ticket="016f84e8-f9b9-11e0-bd6f-0021cc6004de"
```

## 3. Find the authorization server

The agent may skip this if it trusts `as_uri`. Otherwise it reads the RFC 9728 metadata from step 1:

```http
GET /.well-known/oauth-protected-resource/h/adnanlodhi HTTP/1.1
Host: harness.example.com
```

```json
{
  "resource": "https://harness.example.com/h/adnanlodhi",
  "authorization_servers": ["https://as.harness.example.com"],
  "scopes_supported": ["ohh:contact.read", "ohh:rates.read", "ohh:availability.detail.read",
                       "ohh:reputation.read", "ohh:reputation.full.read", "ohh:career_fit.read"],
  "bearer_methods_supported": ["header"]
}
```

The authorization server's own metadata, at `https://as.harness.example.com/.well-known/uma2-configuration`, gives its `token_endpoint` and `revocation_endpoint`.

## 4. Push the purpose claim with the ticket

The agent sends the ticket to the token endpoint with the UMA grant. It pushes its purpose as a claim: the JSON in [`examples/v0.3/purpose-claim.json`](../examples/v0.3/purpose-claim.json), base64url-encoded, validated by [`schema/purpose-claim.v0.3.schema.json`](../schema/purpose-claim.v0.3.schema.json). It authenticates as its `client_id`, here with a signed client assertion. The `resource` parameter (RFC 8707) binds the token to this one harness.

```http
POST /token HTTP/1.1
Host: as.harness.example.com
Content-Type: application/x-www-form-urlencoded

grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Auma-ticket
&ticket=016f84e8-f9b9-11e0-bd6f-0021cc6004de
&claim_token_format=https%3A%2F%2Fopenhiringharness.org%2Fclaims%2Fpurpose
&claim_token=eyJwdXJwb3NlIjoiRXZhbHVhdGUgZml0IGZvciBhIDMtbW9udGggZGF0YSBwaXBlbGluZSBidWlsZCBmb3IgQ2xpZW50Q28iLCJyZXF1ZXN0ZXJfdHlwZSI6InJlY3J1aXRlciIsImlzX2FnZW50Ijp0cnVlLCJvbl9iZWhhbGZfb2YiOnsibmFtZSI6Ik5vcnRod2luZCBUYWxlbnQiLCJoYXJuZXNzIjoiaHR0cHM6Ly9ub3J0aHdpbmQtdGFsZW50LmV4YW1wbGUvLndlbGwta25vd24vaGlyaW5nLWhhcm5lc3MuanNvbiJ9LCJjbGllbnQiOnsibmFtZSI6IkNsaWVudENvIiwiaGFybmVzcyI6Imh0dHBzOi8vY2xpZW50Y28uZXhhbXBsZS8ud2VsbC1rbm93bi9oaXJpbmctaGFybmVzcy5qc29uIn19
&resource=https%3A%2F%2Fharness.example.com%2Fh%2Fadnanlodhi
&client_id=https%3A%2F%2Fagents.example%2Fclients%2Fnorthwind-recruiting
&client_assertion_type=urn%3Aietf%3Aparams%3Aoauth%3Aclient-assertion-type%3Ajwt-bearer
&client_assertion=eyJhbGciOiJFUzI1NiIs...
```

The authorization server refuses the request if the claim is missing and the harness sets `requester_policy.require_purpose`.

## 5. Wait for the owner

No standing rule covers this request, so the authorization server asks the owner and tells the agent to wait:

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{ "error": "request_submitted", "ticket": "a1b2c3d4-0000-4000-8000-000000000001", "interval": 5 }
```

The owner's host shows Adnan:

- the verified domain, `agents.example`;
- that the requester is an agent;
- the purpose;
- Northwind Talent and ClientCo, with the public parts of their harnesses.

Northwind Talent's harness lists the agent's `client_id` in `access.authorized_requesters`, so "on behalf of Northwind Talent" is shown as **confirmed**. Had it not, it would show as **claimed**.

The host fetches those harness URLs as untrusted input. It uses HTTPS only, refuses private and loopback addresses, sets short timeouts and size limits, and never follows a redirect to another host.

Until Adnan decides, the agent polls the token endpoint with the newest ticket, no faster than `interval` seconds.

## 6. Get the token

Adnan approves a one-week grant. The next poll returns an access token, a UMA RPT, for `ohh:rates.read` on this harness only:

```http
HTTP/1.1 200 OK
Content-Type: application/json

{ "access_token": "sbjsbhs(/SSJHBSUSSJHVhjsgvhsgvshgsv", "token_type": "Bearer", "expires_in": 300 }
```

The token lives for 5 minutes, which is one of the two ways the protected resource can meet the 5-minute revocation rule. The other is checking each token with [RFC 7662](https://www.rfc-editor.org/rfc/rfc7662) introspection. The grant runs for the week. When the token expires, the agent goes back to step 2 for a new ticket, and the authorization server issues a new token without asking Adnan again.

## 7. Read the section

```http
GET /h/adnanlodhi/sections/offer.rates HTTP/1.1
Host: harness.example.com
Authorization: Bearer sbjsbhs(/SSJHBSUSSJHVhjsgvhsgvshgsv
```

```http
HTTP/1.1 200 OK
Content-Type: application/json
Cache-Control: no-store

{
  "visibility": "permissioned",
  "cache_ttl_minutes": 60,
  "href": "https://harness.example.com/h/adnanlodhi/sections/offer.rates",
  "scopes_required": ["ohh:rates.read"],
  "data": { "currency": "AUD", "units": [{ "unit": "day", "amount": 1200 }] }
}
```

The response is the section envelope with `data` filled in. Validate a response with `#/$defs/ServedSection` in [`schema/open-hiring-harness.v0.3.schema.json`](../schema/open-hiring-harness.v0.3.schema.json).

- `Cache-Control: no-store` keeps it out of shared caches.
- `cache_ttl_minutes` tells the agent it may keep the data for up to an hour after reading it.

**Nested sections stay as references.** Two sections contain another section: `identity` contains `identity.contact`, and `offer` contains `offer.rates`. A response for the outer section returns the inner one as a reference, with `href` and `scopes_required` but no `data`, however it is marked. The requester reads it with its own request and its own scope. `ServedSection` enforces this: an `identity` or `offer` response whose inner section carries `data` is rejected, because it would release contact details or rates under the wrong scope. (The `Resolved*` definitions describe a section after its inner references are resolved too, as in a resolved harness.)

## 8. The receipt

The authorization server writes a receipt for the grant. Receipts are never published, and Adnan reads them through his host. This one matches the first receipt in [`examples/v0.3/consent-log.json`](../examples/v0.3/consent-log.json), except that Adnan approved it himself, so `decided_by` is `owner`. See [consent-log.md](consent-log.md).

## 9. Revocation

Adnan can revoke the grant through his host at any time. It takes effect within 5 minutes, because the token in step 6 expires by then and no new one is issued. The host writes a `revoked` receipt with the same `grant_id`.

The agent can also give up its own token when it's done, at the authorization server's `revocation_endpoint` (RFC 7009):

```http
POST /revoke HTTP/1.1
Host: as.harness.example.com
Content-Type: application/x-www-form-urlencoded

token=sbjsbhs(/SSJHBSUSSJHVhjsgvhsgvshgsv&token_type_hint=access_token
&client_id=https%3A%2F%2Fagents.example%2Fclients%2Fnorthwind-recruiting
&client_assertion_type=urn%3Aietf%3Aparams%3Aoauth%3Aclient-assertion-type%3Ajwt-bearer
&client_assertion=eyJhbGciOiJFUzI1NiIs...
```

That receipt records `decided_by: "requester"`.

## The owner's own apps

Adnan's own assistant reading his own harness doesn't use UMA. It uses the ordinary authorization code flow with PKCE, as MCP clients do. See [mcp-interface.md](mcp-interface.md). If Adnan makes it a **delegate** with the scope `ohh:grants.manage`, it can approve requests like this one for him within his standing rules. It can never approve `private` sections or `identity.contact`.
