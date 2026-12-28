import type { Profile } from '@linearbits/shared/api/types';
import type { SiteConfig } from '@linearbits/shared/api/usersApi';
import { platformFetchResult, type PlatformResult } from '@/platform/api/platformClient';

/** Where an acceptance was collected; mirrors the CHECK in migration 288. */
export type TermsSurface = 'profile' | 'onboarding';

export interface TermsAcceptance {
  version: string;
  accepted_at: string;
  surface: string;
}

/** The version a new acceptance would record, or '' when the site has not stamped one. */
export function currentTermsVersion(config: SiteConfig | null | undefined): string {
  return config?.legalTerms?.version?.trim() ?? '';
}

/**
 * Whether a signed-in member must (re-)accept before continuing: the site
 * carries a counsel-reviewed version and the profile's accepted version is
 * not it. Guests and sites without a stamp never re-prompt — sign-up collects
 * the first acceptance, and a missing stamp means nothing to compare against.
 */
export function needsTermsAcceptance(
  profile: Pick<Profile, 'is_anonymous' | 'terms_version'> | null | undefined,
  config: SiteConfig | null | undefined,
): boolean {
  if (!profile || profile.is_anonymous) return false;
  const current = currentTermsVersion(config);
  if (!current) return false;
  return (profile.terms_version ?? '').trim() !== current;
}

/** POST /api/profile/terms-acceptance — records the current version for the session's member. */
export function acceptTerms(surface: TermsSurface): Promise<PlatformResult<TermsAcceptance>> {
  return platformFetchResult<TermsAcceptance>('/api/profile/terms-acceptance', {
    method: 'POST',
    body: JSON.stringify({ surface, accept: true }),
  });
}
