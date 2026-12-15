/**
 * Mirror of the `referrals` release flag for the sign-up claim.
 *
 * `claimPendingReferral` runs from `AuthProvider`, which sits above
 * SiteConfigProvider and so cannot read a flag hook; the provider publishes
 * the resolved value here instead (see `shell/config/flagMirrors.ts`).
 */
import { DEFAULT_FEATURE_FLAGS } from '@/lib/siteConfig';

let referralsEnabled = DEFAULT_FEATURE_FLAGS.referrals;

export function setReferralsEnabled(enabled: boolean): void {
  referralsEnabled = enabled;
}

export function isReferralsEnabled(): boolean {
  return referralsEnabled;
}
