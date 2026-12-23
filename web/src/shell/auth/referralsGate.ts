/**
 * Mirror of the `referrals` release flag for the sign-up claim.
 *
 * `claimPendingReferral` runs from `AuthProvider`, which sits above
 * SiteConfigProvider and so cannot read a flag hook; the provider publishes
 * the resolved value onto `AppRuntime` instead (see `shell/config/flagMirrors.ts`).
 */
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { DEFAULT_FEATURE_FLAGS } from '@/lib/siteConfig';

interface ReferralsGateState {
  referralsEnabled: boolean;
}

const REFERRALS_GATE_TOKEN = createRuntimeToken<ReferralsGateState>('shell/referralsGate');

function referralsState(runtime: AppRuntime): ReferralsGateState {
  return runtime.get(REFERRALS_GATE_TOKEN, () => ({
    referralsEnabled: DEFAULT_FEATURE_FLAGS.referrals,
  }));
}

export function setReferralsEnabled(
  enabled: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  referralsState(runtime).referralsEnabled = enabled;
}

export function isReferralsEnabled(runtime: AppRuntime = currentAppRuntime()): boolean {
  return referralsState(runtime).referralsEnabled;
}
