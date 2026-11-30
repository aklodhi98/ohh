// Turns a JSON Resume (https://jsonresume.org/schema) into a v0.3 published
// harness plus a protected sections file. Non-public data is never written into
// the published output. Every field that can't be mapped produces a warning.
import { SCOPES } from './migrate.mjs';

const SELF_DECLARED = Object.freeze({ source: 'self_declared' });

// JSON Resume's skill level is free text; the harness has four levels.
const LEVELS = {
  aware: 'aware', novice: 'aware', beginner: 'aware', basic: 'aware',
  working: 'working', intermediate: 'working',
  strong: 'strong', advanced: 'strong', proficient: 'strong',
  expert: 'expert', master: 'expert',
};

const BASICS_MAPPED = ['name', 'label', 'email', 'phone', 'url', 'location', 'profiles'];
const BASICS_UNMAPPED = ['image', 'summary'];
const LOCATION_MAPPED = ['city', 'region', 'countryCode'];
const TOP_LEVEL_HANDLED = ['$schema', 'meta', 'basics', 'work', 'projects', 'skills', 'languages'];

const present = (value) => value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && value.length === 0);
const count = (n) => `${n} ${n === 1 ? 'entry' : 'entries'}`;

export function importJsonResume(resume, { baseUrl, timeZone, handle, country } = {}) {
  const base = new URL(baseUrl);
  if (base.protocol !== 'https:') throw new Error(`baseUrl must use https: ${baseUrl}`);
  if (base.search || base.hash) throw new Error(`baseUrl must not have a query or fragment: ${baseUrl}`);
  const path = base.pathname.replace(/\/+$/, '');
  const resource = `${base.origin}${path}`;
  const warnings = [];
  const sections = {};

  const basics = resume?.basics ?? {};
  const name = typeof basics.name === 'string' ? basics.name.trim() : '';
  if (name.length < 2) throw new Error('The resume needs basics.name of at least 2 characters.');
  let zoneOk = typeof timeZone === 'string' && timeZone.length >= 3 && timeZone.length <= 64;
  try {
    new Intl.DateTimeFormat('en', { timeZone });
  } catch {
    zoneOk = false;
  }
  if (!zoneOk) {
    throw new Error(`A valid IANA time zone is required, for example Europe/London (got ${JSON.stringify(timeZone)}). JSON Resume has no time zone field.`);
  }
  const countryCode = (basics.location?.countryCode ?? country ?? '').toString().toUpperCase();
  if (!/^[A-Z]{2}$/.test(countryCode)) {
    throw new Error('A two-letter country code is required: set basics.location.countryCode in the resume or pass the country option.');
  }
  const slug = handle ?? name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (!/^[a-zA-Z0-9_\-.]{3,64}$/.test(slug)) throw new Error(`Can't make a handle from "${name}"; pass the handle option (3 to 64 letters, digits, ".", "_" or "-").`);

  // A non-public section is served from the protected resource, never inline.
  const reference = (sectionName, visibility, data) => {
    const href = `${resource}/sections/${sectionName}`;
    const ref = { visibility, href, scopes_required: [SCOPES[sectionName]] };
    sections[href] = { ...ref, data };
    return ref;
  };

  // identity
  const locality = { country: countryCode };
  if (basics.location?.city) locality.city = basics.location.city;
  if (basics.location?.region) locality.region = basics.location.region;
  const identity = { handle: slug, display_name: name, time_zone: timeZone, locality };

  if (typeof basics.label === 'string' && basics.label) {
    if (basics.label.length <= 160) identity.tagline = basics.label;
    else warnings.push(`basics.label is ${basics.label.length} characters and the tagline limit is 160; it was dropped.`);
  }

  const languages = (resume.languages ?? []).map((l) => l?.language).filter((l) => typeof l === 'string' && l.length >= 2 && l.length <= 32);
  if (languages.length) identity.languages = languages;
  if ((resume.languages ?? []).some((l) => present(l?.fluency))) warnings.push('languages[].fluency is not mapped; only the language names were kept.');

  const links = {};
  if (basics.url) links.website = basics.url;
  for (const profile of basics.profiles ?? []) {
    const network = String(profile?.network ?? '').toLowerCase();
    if ((network === 'github' || network === 'linkedin') && profile.url) {
      links[network] = profile.url;
    } else {
      warnings.push(`basics.profiles: the ${profile?.network ?? 'unnamed'} profile can't be mapped (only GitHub and LinkedIn profiles with a url are).`);
    }
  }
  if (Object.keys(links).length) identity.links = links;

  const contactData = {};
  if (basics.email) contactData.public_email = basics.email;
  if (basics.phone) warnings.push('basics.phone is not mapped: the v0.3 contact section has no phone field. It was left out of both files.');
  if (Object.keys(contactData).length) identity.contact = reference('identity.contact', 'permissioned', contactData);

  for (const key of BASICS_UNMAPPED) if (present(basics[key])) warnings.push(`basics.${key} is not mapped.`);
  for (const key of Object.keys(basics)) {
    if (![...BASICS_MAPPED, ...BASICS_UNMAPPED].includes(key) && present(basics[key])) warnings.push(`basics.${key} is not mapped.`);
  }
  for (const key of Object.keys(basics.location ?? {})) {
    if (!LOCATION_MAPPED.includes(key) && present(basics.location[key])) warnings.push(`basics.location.${key} is not mapped.`);
  }

  const published = {
    version: '0.3.0',
    entity_type: 'individual',
    profile: { kind: 'employee' },
    identity: { visibility: 'public', data: identity },
  };

  // offer.skills
  const skills = [];
  const seen = new Set();
  const addSkill = (skillName, level, source) => {
    const trimmed = typeof skillName === 'string' ? skillName.trim() : '';
    if (trimmed.length < 2 || trimmed.length > 80) {
      warnings.push(`skills: "${source}" has a name or keyword that is not 2 to 80 characters (${JSON.stringify(skillName)}); it was skipped.`);
      return;
    }
    if (seen.has(trimmed.toLowerCase())) return;
    seen.add(trimmed.toLowerCase());
    skills.push({ name: trimmed, level, provenance: { ...SELF_DECLARED } });
  };
  for (const skill of resume.skills ?? []) {
    let level = 'working';
    if (present(skill?.level)) {
      level = LEVELS[String(skill.level).trim().toLowerCase()];
      if (!level) {
        level = 'working';
        warnings.push(`skills: the level "${skill.level}" on ${skill.name} has no harness equivalent; "working" was used.`);
      }
    } else {
      warnings.push(`skills: ${skill?.name} has no level; "working" was used.`);
    }
    addSkill(skill?.name, level, skill?.name);
    for (const keyword of skill?.keywords ?? []) addSkill(keyword, level, skill?.name);
  }
  if (skills.length) published.offer = { visibility: 'public', data: { skills } };

  // proof: work and projects that have a url
  const studies = [];
  const study = (kind, label, title, url, tags) => {
    if (!url) {
      warnings.push(`${kind}: "${label}" has no url, and a case study needs one; it was skipped.`);
      return;
    }
    studies.push({ title, url, ...(tags?.length ? { tags } : {}), provenance: { ...SELF_DECLARED } });
  };
  for (const job of resume.work ?? []) {
    const label = job?.name ?? job?.position ?? 'unnamed';
    study('work', label, [job?.position, job?.name].filter(Boolean).join(', ') || label, job?.url);
  }
  for (const project of resume.projects ?? []) {
    const label = project?.name ?? 'unnamed';
    study('projects', label, label, project?.url, project?.keywords);
  }
  if (studies.length) published.proof = reference('proof', 'permissioned', { case_studies: studies });

  for (const key of Object.keys(resume)) {
    if (!TOP_LEVEL_HANDLED.includes(key) && present(resume[key])) {
      warnings.push(`${key} is not mapped${Array.isArray(resume[key]) ? ` (${count(resume[key].length)})` : ''}.`);
    }
  }
  for (const section of ['work', 'projects']) {
    for (const key of ['summary', 'description', 'highlights', 'startDate', 'endDate']) {
      if ((resume[section] ?? []).some((item) => present(item?.[key]))) warnings.push(`${section}[].${key} is not mapped; only titles, urls and keywords are kept.`);
    }
  }

  const hasProtected = Object.keys(sections).length > 0;
  if (hasProtected) {
    published.access = {
      resource,
      // RFC 9728 section 3.1: insert the well-known segment between the host and the path.
      resource_metadata: `${base.origin}/.well-known/oauth-protected-resource${path}`,
    };
  }

  // Conservative defaults for a new harness. The person can loosen them later.
  published.privacy = {
    default_visibility: 'permissioned',
    indexing: { allow: false, robots_policy: 'disallow', allow_search_engines: false },
    caching: { public_ttl_minutes: 60, permissioned_ttl_minutes: 0, private_ttl_minutes: 0 },
    rate_limits: { anonymous_per_minute: 10, identified_per_minute: 120 },
    contact_protection: { expose_email: 'never', expose_calendar_link: 'never', preferred_lead_routing: 'email' },
  };
  published.consent = { required_for: ['permissioned', 'private'], grant_modes: ['one_time', 'timeboxed'], max_standing_grant_days: 30 };
  published.requester_policy = { require_requester_identity: true, require_purpose: true, require_scopes: true, deny_if_missing: true };

  return { published, protected: { version: '0.3.0', resource, sections }, warnings };
}
