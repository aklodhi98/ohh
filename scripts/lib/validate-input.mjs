// Works out what kind of OHH document a value is, and fetches documents over HTTPS.

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

// True if a non-public section carries inline data anywhere in the document.
// A published harness must not; a resolved harness does.
const hasInlineData = (node) => {
  if (Array.isArray(node)) return node.some(hasInlineData);
  if (!isObject(node)) return false;
  if (node.visibility !== undefined && node.visibility !== 'public' && node.data !== undefined) return true;
  return Object.values(node).some(hasInlineData);
};

// Returns 'v0.2 harness', 'published harness', 'resolved harness', 'purpose claim',
// 'consent log', or null when the shape matches none of them.
export function detectKind(doc) {
  if (!isObject(doc)) return null;
  if (Array.isArray(doc.receipts)) return 'consent log';
  if (doc.purpose !== undefined && doc.requester_type !== undefined) return 'purpose claim';
  if (typeof doc.version === 'string' && doc.version.startsWith('0.2.')) return 'v0.2 harness';
  if (typeof doc.version === 'string' && doc.version.startsWith('0.3.')) {
    return hasInlineData(doc) ? 'resolved harness' : 'published harness';
  }
  return null;
}

export const validatorKey = {
  'v0.2 harness': 'v02',
  'published harness': 'published',
  'resolved harness': 'resolved',
  'purpose claim': 'purposeClaim',
  'consent log': 'consentLog',
};

export const maxBytes = 1024 * 1024;
export const timeoutMs = 10_000;

// Fetches a document over HTTPS only, with a timeout and a size limit. Throws an Error
// whose message is one line.
export async function fetchText(url, { fetchImpl = fetch, limit = maxBytes, timeout = timeoutMs } = {}) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`${url} is not a valid URL`);
  }
  if (parsed.protocol !== 'https:') throw new Error(`${url}: only HTTPS URLs are accepted`);
  try {
    const response = await fetchImpl(parsed, { signal: AbortSignal.timeout(timeout), redirect: 'error' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const declared = Number(response.headers.get('content-length'));
    if (declared > limit) throw new Error(`the response is larger than ${limit} bytes`);
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > limit) {
        await response.body.cancel?.();
        throw new Error(`the response is larger than ${limit} bytes`);
      }
      chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString('utf8');
  } catch (error) {
    const reason = error.name === 'TimeoutError' ? `no answer within ${timeout / 1000} seconds` : (error.cause?.code ?? error.message);
    throw new Error(`${url}: can't fetch it (${reason})`);
  }
}
