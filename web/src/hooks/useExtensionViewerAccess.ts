import { useMemo } from 'react';
import { isPlatformOwner } from '@linearbits/shared/permissions';
import { canOpenAdminConsole, canOpenJobs, canOpenYouTubeStudio } from '@/lib/adminAccess';
import type { ExtensionAccessState, ExtensionViewerAccess } from '@/lib/extensions/access';
import { isExtendedFeatureFlagEnabled } from '@/lib/featureFlags';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { useAuthOptional } from '@/platform/session/authContext';

interface LiveExtensionViewer extends ExtensionViewerAccess {
  readonly displayName: string | null;
}

interface LiveExtensionAccessState extends ExtensionAccessState {
  readonly viewer: LiveExtensionViewer;
}

/**
 * Unified viewer access and feature-flag state shared across extension hubs,
 * launchers, settings tabs, notifications, shortcuts, and page routes.
 */
export function useExtensionViewerAccess(): LiveExtensionAccessState {
  const auth = useAuthOptional();
  const { config, configTrusted } = useSiteConfig();
  const profile = auth?.profile ?? null;
  const effectiveProfile = auth?.impersonating ? null : profile;
  const signedIn = Boolean(auth?.userId) && !auth?.isAnonymous;
  const displayName = signedIn ? profile?.display_name?.trim() || null : null;
  const staff = signedIn && canOpenAdminConsole(effectiveProfile);
  const owner = signedIn && isPlatformOwner(effectiveProfile);
  const adminTier = signedIn && canOpenYouTubeStudio(effectiveProfile);
  const jobs =
    isExtendedFeatureFlagEnabled(config, 'jobs', { configTrusted }) &&
    canOpenJobs(
      effectiveProfile,
      isExtendedFeatureFlagEnabled(config, 'jobs_customers', { configTrusted }),
    );

  return useMemo<LiveExtensionAccessState>(
    () => ({
      viewer: { signedIn, displayName, staff, owner, adminTier, jobs },
      isFlagEnabled: (key: string) => isExtendedFeatureFlagEnabled(config, key, { configTrusted }),
    }),
    [adminTier, config, configTrusted, displayName, jobs, owner, signedIn, staff],
  );
}
