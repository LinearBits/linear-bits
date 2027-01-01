// Focused subpaths, not the `@linearbits/shared` barrel: this module is
// imported by the app's nav, so it is on the boot path, and the barrel drags the
// whole shared API surface (and whatever chunk rollup groups it with) into the
// first load. `scripts/check-boot-imports.mjs` enforces this.
import { isAdminTier, resolveAdminRole } from '@linearbits/shared/permissions';
import type { Profile } from '@linearbits/shared/api/types';

function envText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Optional sign-in prefill. API roles and module grants decide console access. */
export function configuredAdminIdentifier(): string {
  return envText(import.meta.env.VITE_ADMIN_EMAIL);
}

/** The app navigation follows the backend-granted role. */
export function canOpenAdminConsole(profile: Profile | null): boolean {
  return resolveAdminRole(profile) !== null;
}

/**
 * Admin article publishing and legacy channel-library import use the platform
 * admin role. Legacy `support` / `editor` roles do not reach those endpoints.
 */
export function canOpenYouTubeStudio(profile: Profile | null): boolean {
  return isAdminTier(profile);
}

/**
 * The YouTube channel transcripts (the admin script library and its legacy
 * import) are part of the admin preview for both admin roles.
 */
export function canOpenChannelTranscripts(profile: Profile | null): boolean {
  return isAdminTier(profile);
}

export function canOpenResumeStudio(profile: Profile | null): boolean {
  return isAdminTier(profile);
}

/**
 * Jobs opens for platform staff during its preview, and for every account once
 * the `jobs_customers` flag is on. Callers pass `null` for an impersonated
 * session: an admin viewing a member's account sees what that member sees.
 */
export function canOpenJobs(profile: Profile | null, customersEnabled: boolean): boolean {
  return customersEnabled || canOpenAdminConsole(profile);
}
