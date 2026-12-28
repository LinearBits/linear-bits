import type { Profile } from '@linearbits/shared/api/types';

/**
 * What the account may do, as one comparable string: plan, subscription, admin
 * role and modules, and impersonation. AuthProvider refetches the query layer
 * when it changes; a cache outside that layer whose answer depends on it keys
 * on it next to `identityEpoch`.
 */
export function accountStandingKey(
  profile: (Profile & { impersonating?: boolean; impersonator_email?: string }) | null,
): string {
  if (!profile) return 'none';
  return JSON.stringify([
    profile.plan_id ?? null,
    profile.subscription_status ?? null,
    profile.is_admin === true,
    profile.admin_role ?? null,
    profile.admin_modules ?? null,
    profile.impersonating === true,
    profile.impersonator_email ?? null,
  ]);
}
