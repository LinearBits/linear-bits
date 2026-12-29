import type { PlatformModule } from '@linearbits/sdk';
import { PACK_ACTIVATION } from '@/lib/_generated/packActivation';
import { hasOwn } from '@/lib/runtime/hasOwn';
import { CORE_HOST_MODULES } from './coreModules';
import { inTreePlatformModules } from './inTreeModules';

export { inTreePlatformModules, inTreePlatformModuleEntries } from './inTreeModules';

const platformModulesById = new Map<string, PlatformModule>(
  inTreePlatformModules.map((mod) => [mod.id, mod]),
);
const hostModuleFlags = new Map(CORE_HOST_MODULES.map(({ id, flag }) => [id, flag]));

/** The in-tree platform module manifest for `id`, if one is installed. */
export function installedPlatformModule(id: string): PlatformModule | undefined {
  return platformModulesById.get(id);
}

/**
 * True when a core host module, installed npm course pack, or in-tree
 * `@linearbits/sdk` platform module is active (its own feature flag and
 * every transitive `requires` dependency are on). Every shell asks this, so a
 * course pack answers from its generated flags, not from `installedPackContent`.
 */
export function isInstalledPackActive(
  id: string,
  isFlagEnabled: (key: string) => boolean,
  visiting: Set<string> = new Set(),
): boolean {
  const mod = platformModulesById.get(id);
  if (!mod) {
    const hostFlag = hostModuleFlags.get(id);
    if (hostFlag !== undefined) return isFlagEnabled(hostFlag);
    const flags = hasOwn(PACK_ACTIVATION, id) ? PACK_ACTIVATION[id] : null;
    return !!flags && flags.every(isFlagEnabled);
  }
  if (visiting.has(id)) return false;
  if (mod.featureFlag && !isFlagEnabled(mod.featureFlag)) return false;
  visiting.add(id);
  try {
    for (const req of mod.requires ?? []) {
      if (!isInstalledPackActive(req, isFlagEnabled, visiting)) return false;
    }
    return true;
  } finally {
    visiting.delete(id);
  }
}
