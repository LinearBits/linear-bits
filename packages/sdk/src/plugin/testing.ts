import { buildPluginRegistry } from './registry.js';
import type { LinearPadPluginPack } from './types.js';
import { validatePluginPack } from './validators.js';

/**
 * Runs every structural, namespace, and registry-collision check on a `LinearPadPluginPack`,
 * throwing a detailed error if anything violates the Linear Pad extension contract.
 */
export function assertValidPluginPack(
  pack: LinearPadPluginPack,
  options: { reservedLanguages?: readonly string[] } = {},
): LinearPadPluginPack {
  const validation = validatePluginPack(pack);
  if (!validation.ok) {
    throw new Error(
      `Invalid plugin pack "${pack?.id ?? 'unknown'}": ${validation.errors.join('; ')}`,
    );
  }
  const registry = buildPluginRegistry(
    [{ source: `${pack.id}/index.ts`, pack }],
    options.reservedLanguages ?? ['javascript', 'typescript', 'python', 'go', 'java'],
  );
  return registry.packs[0]!;
}
