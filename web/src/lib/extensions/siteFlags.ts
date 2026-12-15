import type { SiteConfig } from '@linearbits/shared/api/usersApi';
import { isExtendedFeatureFlagEnabled } from '@/lib/featureFlags';
import type { ExtensionFlagReader } from './contributions';

/**
 * Mirror of the site config for module gates that run outside React (the
 * scratch runner, the editor language list). SiteConfigProvider publishes it
 * through `publishFlagMirrors`; until then flags read as their defaults.
 */
let current: { config: Pick<SiteConfig, 'featureFlags'>; configTrusted: boolean } = {
  config: { featureFlags: {} },
  configTrusted: true,
};

export function publishExtensionFlagConfig(
  config: Pick<SiteConfig, 'featureFlags'>,
  configTrusted: boolean,
): void {
  current = { config, configTrusted };
}

export const siteExtensionFlags: ExtensionFlagReader = {
  isFlagEnabled: (key) =>
    isExtendedFeatureFlagEnabled(current.config, key, { configTrusted: current.configTrusted }),
};
