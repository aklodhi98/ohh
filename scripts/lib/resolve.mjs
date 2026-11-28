// Merges a published harness with its protected sections file, producing the
// resolved harness. Every non-public envelope with an href is replaced by the
// section the file holds for that href; nested references are resolved too.
//
// Protected sections file (repository tooling format, not part of the spec):
//   { "version": "0.3.0", "resource": "<access.resource>", "sections": { "<href>": <envelope with data> } }

const isReference = (node) =>
  node !== null &&
  typeof node === 'object' &&
  !Array.isArray(node) &&
  typeof node.href === 'string' &&
  node.visibility !== undefined &&
  node.visibility !== 'public';

export function resolveHarness(published, protectedFile) {
  const sections = protectedFile?.sections ?? {};
  const used = new Set();

  const walk = (node) => {
    if (Array.isArray(node)) return node.map(walk);
    if (node === null || typeof node !== 'object') return node;
    if (isReference(node)) {
      if (node.data !== undefined) {
        throw new Error(`Reference to ${node.href} carries data: a ${node.visibility} section must only be served from its own href`);
      }
      const section = sections[node.href];
      if (!section) throw new Error(`No protected section for ${node.href}`);
      if (section.visibility !== node.visibility) {
        throw new Error(
          `Protected section ${node.href} has visibility "${section.visibility}" but the reference says "${node.visibility}"`,
        );
      }
      if (used.has(node.href)) throw new Error(`Protected section ${node.href} is referenced more than once`);
      used.add(node.href);
      return walkChildren(structuredClone(section));
    }
    return walkChildren(node);
  };

  const walkChildren = (node) => Object.fromEntries(Object.entries(node).map(([key, value]) => [key, walk(value)]));

  const resolved = walk(published);
  const orphans = Object.keys(sections).filter((href) => !used.has(href));
  if (orphans.length > 0) throw new Error(`Protected sections not referenced by the harness: ${orphans.join(', ')}`);
  return resolved;
}
