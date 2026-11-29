// Migrates a v0.2 harness to v0.3: a published harness that holds only public
// data, plus a protected sections file holding everything else. Non-public data
// is never written into the published output.

export const SCOPES = {
  identity: 'ohh:identity.read',
  'identity.contact': 'ohh:contact.read',
  offer: 'ohh:offer.read',
  'offer.rates': 'ohh:rates.read',
  'availability.summary': 'ohh:availability.summary.read',
  'availability.detail': 'ohh:availability.detail.read',
  proof: 'ohh:proof.read',
  'reputation.redacted': 'ohh:reputation.read',
  'reputation.full': 'ohh:reputation.full.read',
  career_fit: 'ohh:career_fit.read',
};

// The v0.2 scope each section used, which SCOPES replaces. Any other v0.2 scope
// has no ohh: equivalent and is dropped with a warning.
const V02_SCOPES = {
  identity: 'read:identity',
  'identity.contact': 'read:contact',
  offer: 'read:offer',
  'offer.rates': 'read:rates',
  'availability.summary': 'read:availability_summary',
  'availability.detail': 'read:availability_detail',
  proof: 'read:proof',
  'reputation.redacted': 'read:reputation_redacted',
  'reputation.full': 'read:reputation_full',
};

const SELF_DECLARED = Object.freeze({ source: 'self_declared' });
const selfDeclared = (items = []) => items.map((item) => ({ ...item, provenance: { ...SELF_DECLARED } }));

const METHOD_MAX = 240; // Provenance.method maxLength in the v0.3 schema.

function endorsement({ issuer, ...rest }, warnings) {
  const { verification, ...issuerRest } = issuer;
  let issuerName = (issuerRest.org || issuerRest.name || '').trim();
  if (issuerName.length < 2) {
    warnings.push(`Endorsement ${rest.id}: issuer name "${issuerName}" is too short for v0.3; recorded as "Unnamed issuer".`);
    issuerName = 'Unnamed issuer';
  }
  const provenance = { source: 'attested', issuer: { name: issuerName } };
  if (verification && verification.method && verification.method !== 'none') {
    const withProof = verification.proof ? `${verification.method}: ${verification.proof}` : verification.method;
    if (withProof.length <= METHOD_MAX) {
      provenance.method = withProof;
    } else {
      provenance.method = verification.method;
      warnings.push(`Endorsement ${rest.id}: the ${verification.method} proof is too long for provenance.method and was dropped; keep it with the host.`);
    }
  }
  if (rest.issued_at) provenance.observed_at = rest.issued_at.slice(0, 10);
  return { ...rest, issuer: issuerRest, provenance };
}

const reputationData = (warnings) => (data = {}) => ({
  ...data,
  endorsements: (data.endorsements ?? []).map((e) => endorsement(e, warnings)),
  claims: selfDeclared(data.claims),
});

export function migrate(v02, { baseUrl }) {
  const base = new URL(baseUrl);
  if (base.protocol !== 'https:') throw new Error(`baseUrl must use https: ${baseUrl}`);
  if (base.search || base.hash) throw new Error(`baseUrl must not have a query or fragment: ${baseUrl}`);
  const path = base.pathname.replace(/\/+$/, '');
  const resource = `${base.origin}${path}`;
  const warnings = [];
  const sections = {};
  let hasProtected = false;

  // Converts a v0.2 envelope: public stays inline, anything else becomes a reference.
  const envelope = (env, name, mapData = (d) => d) => {
    const { visibility, cache_ttl_minutes: ttl, data, scopes_required: oldScopes = [] } = env;
    for (const scope of oldScopes) {
      if (visibility !== 'public' && scope === V02_SCOPES[name]) continue;
      warnings.push(
        visibility === 'public'
          ? `Section ${name}: scope "${scope}" dropped, because public sections have no scopes in v0.3.`
          : `Section ${name}: scope "${scope}" has no ohh: equivalent and was dropped; only ${SCOPES[name]} is kept.`,
      );
    }
    const ttlField = ttl === undefined ? {} : { cache_ttl_minutes: ttl };
    if (visibility === 'public') return { visibility, ...ttlField, data: mapData(data) };
    hasProtected = true;
    const ref = { visibility, ...ttlField, href: `${resource}/sections/${name}`, scopes_required: [SCOPES[name]] };
    sections[ref.href] = { ...ref, data: mapData(data) };
    return ref;
  };

  const { contact, ...identityData } = v02.identity;
  const { rates, roles, skills, ...offerData } = v02.offer;

  const published = {
    version: '0.3.0',
    entity_type: 'individual',
    profile: { kind: 'independent' },
    identity: {
      visibility: 'public',
      data: { ...identityData, ...(contact ? { contact: envelope(contact, 'identity.contact') } : {}) },
    },
    offer: {
      visibility: 'public',
      data: {
        ...(roles ? { roles: roles.map((name) => ({ name })) } : {}),
        ...(skills ? { skills: selfDeclared(skills) } : {}),
        ...offerData,
        ...(rates ? { rates: envelope(rates, 'offer.rates') } : {}),
      },
    },
  };

  if (v02.availability) {
    published.availability = {};
    if (v02.availability.summary) published.availability.summary = envelope(v02.availability.summary, 'availability.summary');
    if (v02.availability.detail) published.availability.detail = envelope(v02.availability.detail, 'availability.detail');
  }
  if (v02.proof) {
    published.proof = envelope(v02.proof, 'proof', (data = {}) => ({ ...data, case_studies: selfDeclared(data.case_studies) }));
  }
  if (v02.reputation) {
    published.reputation = {};
    if (v02.reputation.redacted) published.reputation.redacted = envelope(v02.reputation.redacted, 'reputation.redacted', reputationData(warnings));
    if (v02.reputation.full) published.reputation.full = envelope(v02.reputation.full, 'reputation.full', reputationData(warnings));
  }
  if (hasProtected) {
    published.access = {
      resource,
      // RFC 9728 section 3.1: insert the well-known segment between the host and the path.
      resource_metadata: `${base.origin}/.well-known/oauth-protected-resource${path}`,
    };
  }

  const { receipt_format, log_location, revocation, ...consent } = v02.consent;
  published.privacy = v02.privacy;
  published.consent = consent;
  published.requester_policy = v02.requester_policy;

  if (log_location) warnings.push('consent.log_location removed: receipts are kept by the host and never published.');
  if (revocation) warnings.push('consent.revocation removed: revocation is a host requirement (RFC 7009 for clients).');
  if (v02.consent_receipts) warnings.push('consent_receipts removed: move any receipts into the host’s consent log.');

  return { published, protected: { version: '0.3.0', resource, sections }, warnings };
}
