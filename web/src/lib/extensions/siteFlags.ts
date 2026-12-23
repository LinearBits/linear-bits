import type { SiteConfig } from '@linearbits/shared/api/usersApi';
import { isExtendedFeatureFlagEnabled } from '@/lib/featureFlags';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { ExtensionFlagReader } from './contributions';

/**
 * Mirror of the site config for module gates that run outside React (the
 * scratch runner, the editor language list). SiteConfigProvider publishes it
 * onto `AppRuntime` through `publishFlagMirrors`; until then flags read as
 * their defaults.
 */
interface ExtensionFlagState {
  config: Pick<SiteConfig, 'featureFlags'>;
  configTrusted: boolean;
}

const DEFAULT_STATE: ExtensionFlagState = {
  config: { featureFlags: {} },
  configTrusted: true,
};

const EXTENSION_FLAGS_TOKEN = createRuntimeToken<ExtensionFlagState>('lib/extensions/siteFlags');

function flagState(runtime: AppRuntime): ExtensionFlagState {
  return runtime.get(EXTENSION_FLAGS_TOKEN, () => ({ ...DEFAULT_STATE }));
}

export function publishExtensionFlagConfig(
  config: Pick<SiteConfig, 'featureFlags'>,
  configTrusted: boolean,
  runtime?: AppRuntime,
): void {
  if (!runtime) return;
  const state = flagState(runtime);
  state.config = config;
  state.configTrusted = configTrusted;
}

export function createSiteExtensionFlags(runtime?: AppRuntime): ExtensionFlagReader {
  return {
    isFlagEnabled: (key) => {
      const state = runtime ? flagState(runtime) : DEFAULT_STATE;
      return isExtendedFeatureFlagEnabled(state.config, key, {
        configTrusted: state.configTrusted,
      });
    },
  };
}

export const siteExtensionFlags: ExtensionFlagReader = createSiteExtensionFlags();
