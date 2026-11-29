// Pairs a published example with its protected sections file for the resolved check.
import { resolveHarness } from './resolve.mjs';

// protectedFile is null when the example has no <name>.protected.json.
export function resolveExample(published, protectedFile, protectedName) {
  if (protectedFile) return { resolved: resolveHarness(published, protectedFile) };
  try {
    return { resolved: resolveHarness(published, null), note: 'every section is public, nothing to merge' };
  } catch (error) {
    throw new Error(`has non-public sections but no ${protectedName} (${error.message})`);
  }
}
