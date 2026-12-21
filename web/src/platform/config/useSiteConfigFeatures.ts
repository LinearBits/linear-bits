import { useCallback, useMemo } from 'react';
import { appOrigin } from '@/lib/env';
import { SITE_AUTHOR, SITE_CONTACT_EMAIL, siteOperator } from '@/lib/seo/site';
import {
  isFeatureEnabled,
  normalizeSiteAnnouncement,
  type FeatureFlagKey,
  type SiteAnnouncement,
} from '@/lib/siteConfig';
import { useSiteConfig } from './siteConfigContext';

export type { FeatureFlagKey };

/**
 * Read one flag as the learner experiences it.
 *
 * `configTrusted` is threaded through so a session that settled without ever
 * reaching the server sees fail-closed surfaces off, exactly as the API would
 * report them. Pass `''` only when the key is optional at the call site (e.g.
 * ungated routes).
 */
export function useFeatureFlag(key: FeatureFlagKey | ''): boolean {
  const { config, configTrusted } = useSiteConfig();
  if (!key) return true;
  return isFeatureEnabled(config, key, { configTrusted });
}

/**
 * `useFeatureFlag` for keys only known at run time — a content table gated by
 * the route each row opens. Same fail-open evaluation, one stable reader per
 * config, so a page can ask about any number of keys without one hook each.
 */
export function useFeatureFlagReader(): (key: FeatureFlagKey) => boolean {
  const { config, configTrusted } = useSiteConfig();
  return useCallback(
    (key) => isFeatureEnabled(config, key, { configTrusted }),
    [config, configTrusted],
  );
}

/**
 * Gate a surface on a set of flags.
 *
 * A non-empty gate stays closed until the config settles: flags fail open, so a
 * nav row gated with a bare `useFeatureFlag` read painted for one frame and then
 * vanished. `RouteGuard` has always waited the same way.
 */
export function useFeatureGate(): (flags: readonly FeatureFlagKey[]) => boolean {
  const { config, settled, configTrusted } = useSiteConfig();
  // Stable across renders that changed nothing here: callers memoize filtered
  // lists on this callback, and a fresh identity every render turned every one
  // of those `useMemo`s into a recompute that only looked memoized.
  return useCallback(
    (flags) => {
      // An EMPTY gate has nothing to wait for. Returning `settled && …` here made
      // `gate([])` false on every first render and for the whole of any config
      // outage, so a list filtered by this hook came back empty — which crashed
      // the profile page outright (`sections[0]!` was undefined). `RouteGuard`
      // has always short-circuited the same way: no `requiredFlags` is
      // 'available' immediately, without consulting `settled`.
      if (flags.length === 0) return true;
      return settled && flags.every((key) => isFeatureEnabled(config, key, { configTrusted }));
    },
    [config, settled, configTrusted],
  );
}

export function useMaintenanceMode(): { enabled: boolean; message: string } {
  const { config } = useSiteConfig();
  return {
    enabled: Boolean(config.maintenance?.enabled),
    message: config.maintenance?.message?.trim() || 'LinearBits is temporarily unavailable.',
  };
}

/** The operator announcement, every field present (see `normalizeSiteAnnouncement`). */
export function useSiteAnnouncement(): Required<SiteAnnouncement> {
  const { config } = useSiteConfig();
  return useMemo(() => normalizeSiteAnnouncement(config.announcement), [config.announcement]);
}

/**
 * Live public contact email from site_config.brand, falling back to the
 * build/env operator configuration and finally SITE_CONTACT_EMAIL.
 */
export function useSiteContactEmail(): string {
  const { config } = useSiteConfig();
  return useMemo(() => {
    const live = config.brand?.contactEmail?.trim();
    if (live) return live;
    return (
      siteOperator(appOrigin(), import.meta.env.VITE_PUBLIC_OPERATOR).contactEmail ??
      SITE_CONTACT_EMAIL
    );
  }, [config.brand?.contactEmail]);
}

/**
 * Live public author/founder name from site_config.brand, falling back to the
 * build/env operator configuration and finally SITE_AUTHOR.
 */
export function useSiteAuthorName(): string {
  const { config } = useSiteConfig();
  return useMemo(() => {
    const live = config.brand?.authorName?.trim();
    if (live) return live;
    return (
      siteOperator(appOrigin(), import.meta.env.VITE_PUBLIC_OPERATOR).authorName ?? SITE_AUTHOR
    );
  }, [config.brand?.authorName]);
}
