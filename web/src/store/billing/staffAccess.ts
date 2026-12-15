import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { hasStaffEntitlements } from '@linearbits/shared/permissions';
import { useAuthOptional } from '@/platform/session/authContext';

/**
 * The platform owner and every admin hold every Learn surface without buying a
 * plan — the API resolves them as Pro. The stored plan stays free; never label
 * the bypass as a purchased Pro membership. Legacy `support` / `editor` roles
 * reach the console but not the paywall, so they are not staff here.
 */
export function staffAccess(isAdmin: boolean | null | undefined): boolean {
  return isAdmin === true;
}

/** True if the session or billing/me already knows this is the owner or an admin. */
export function staffIdentity(
  profile:
    | {
        is_admin?: boolean | undefined;
        admin_role?: string | undefined;
      }
    | null
    | undefined,
): boolean {
  return hasStaffEntitlements(profile);
}

/** True if either the session or billing/me already knows this is an admin. */
export function useStaffAccess(): boolean {
  const auth = useAuthOptional();
  const entitlements = useOptionalEntitlements();
  return (
    staffAccess(auth?.profile?.is_admin) ||
    staffIdentity(auth?.profile) ||
    staffAccess(entitlements?.isAdmin) ||
    staffAccess(entitlements?.me?.is_admin) ||
    staffIdentity(entitlements?.me)
  );
}

// Every admin sees this, so not "Platform admin": that title is the owner's alone.
export const STAFF_ACCESS_NAME = 'Admin access';
export const STAFF_ACCESS_LEDE =
  'This account has full access. Runs, problems, rooms, and debug sessions are never counted.';
export const STAFF_INCLUDED_CTA = 'Included with this account';

/**
 * Staff viewing as a learner carry the learner's profile, so the staff checks
 * above read false. Their sessions are read-only, and the server refuses a
 * sale anyway; this says why instead of a generic checkout failure.
 */
export const STAFF_VIEW_UPGRADE_NOTICE =
  'Read-only staff view: plans can’t be changed while you view as this learner.';

/** Plan-card flags: never badge Pro as the admin's plan, and never sell it. */
export function staffPlanCardFlags(
  isStaff: boolean,
  signedIn: boolean,
  currentPlan: string,
  plan: { id: string; priceCents: number },
): { isCurrent: boolean; isPlanActive: boolean; accessIncluded: boolean } {
  if (isStaff) {
    return {
      isCurrent: false,
      isPlanActive: false,
      accessIncluded: plan.priceCents > 0,
    };
  }
  return {
    isCurrent: signedIn && plan.priceCents <= 0 && currentPlan === plan.id,
    isPlanActive: signedIn && plan.priceCents > 0 && currentPlan === plan.id,
    accessIncluded: false,
  };
}
