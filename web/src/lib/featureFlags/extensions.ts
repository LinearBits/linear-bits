import type { ModuleFeatureFlag } from '@linearbits/sdk';
import { PACK_FEATURE_FLAGS } from '@/lib/_generated/catalogBoot';
import type { SiteConfig } from '@linearbits/shared/api/usersApi';

const flags = new Map<string, ModuleFeatureFlag>();
for (const flag of PACK_FEATURE_FLAGS) {
  if (flags.has(flag.key)) throw new Error(`Duplicate extension feature flag "${flag.key}"`);
  flags.set(flag.key, flag);
}

export function getExtendedFeatureFlags(): readonly ModuleFeatureFlag[] {
  return [...flags.values()];
}

/** Reads a feature flag declared by a platform module; any other key reads as off. */
export function isPackFeatureFlagEnabled(
  config: Pick<SiteConfig, 'featureFlags'>,
  key: string,
): boolean {
  const flag = flags.get(key);
  if (!flag) return false;
  const stored = (config.featureFlags as Record<string, boolean | undefined> | undefined)?.[key];
  return typeof stored === 'boolean' ? stored : flag.defaultOn;
}
