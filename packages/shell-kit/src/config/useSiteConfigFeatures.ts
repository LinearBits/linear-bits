import { useCallback, useMemo } from 'react';
import type { SiteAnnouncement, SiteConfig } from '@linearbits/shared/api/usersApi';
import { normalizeShellSiteAnnouncement, useSiteConfig } from './siteConfigContext';

export function isSiteFeatureFlagEnabled(
  config: Pick<SiteConfig, 'featureFlags'>,
  key: string,
  defaultOn = true,
  configTrusted = true,
): boolean {
  const stored = config.featureFlags?.[key];
  if (typeof stored === 'boolean') return stored;
  return configTrusted ? defaultOn : false;
}

export function useFeatureFlag(key: string, defaultOn = true): boolean {
  const { config, configTrusted } = useSiteConfig();
  if (!key) return true;
  return isSiteFeatureFlagEnabled(config, key, defaultOn, configTrusted);
}

export function useFeatureGate(defaultOn = true): (flags: readonly string[]) => boolean {
  const { config, settled, configTrusted } = useSiteConfig();
  return useCallback(
    (flags) => {
      if (flags.length === 0) return true;
      return (
        settled &&
        flags.every((key) => isSiteFeatureFlagEnabled(config, key, defaultOn, configTrusted))
      );
    },
    [config, settled, configTrusted, defaultOn],
  );
}

export function useMaintenanceMode(defaultMessage = 'LinearBits is temporarily unavailable.'): {
  enabled: boolean;
  message: string;
} {
  const { config } = useSiteConfig();
  return {
    enabled: Boolean(config.maintenance?.enabled),
    message: config.maintenance?.message?.trim() || defaultMessage,
  };
}

export function useSiteAnnouncement(): Required<SiteAnnouncement> {
  const { config } = useSiteConfig();
  return useMemo(() => normalizeShellSiteAnnouncement(config.announcement), [config.announcement]);
}
