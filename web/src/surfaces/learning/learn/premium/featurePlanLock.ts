import { useEffect, useRef } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import type { FeatureKey } from '@/platform/api/billingApi';
import type { PlanId } from '@linearbits/shared/api/types';
import { useAuthOptional } from '@/platform/session/authContext';
import {
  resolvePlanAllowance,
  type MeterKey,
} from '@/surfaces/commerce/billing/catalog/planAllowances';
import { useStaffAccess } from '@/store/billing/staffAccess';
import { usePremiumFeature } from './premiumFeatures';

/*
 * Boot-safe leaf: the app header reads plan locks for its nav entries, so this
 * module stays off the `@/platform` barrel and the upgrade-prompt graph.
 * Prompting lives in `featurePlanAccess.ts`.
 */

/**
 * Surfaces a plan can reach through a metered allowance as well as through the
 * flag. Scheduling is the case: migration 270 made the `scheduling` flag Pro,
 * and migration 300 gave Free one booking link, which needs the page to publish
 * it. The page therefore stays open while the Free plan grants booking links,
 * and walls only once the admin takes both the flag and the allowance off Free.
 */
const FREE_ALLOWANCE_OPENS: Partial<Record<FeatureKey, { meter: MeterKey }>> = {
  scheduling: { meter: 'booking_links' },
};

export interface FeaturePlanAccess {
  /** The viewer may use the surface, or the answer is not in yet. */
  open: boolean;
  /** Known to be withheld: the only state a wall or upsell may show in. */
  locked: boolean;
  /** Cheapest plan that includes the feature, for upsell copy. */
  minPlan: PlanId;
  /** The session lapsed: ask for sign-in, never sell the plan again. */
  sessionExpired: boolean;
}

/**
 * Whether the catalog puts a feature in reach of this viewer.
 *
 * Open when the Free plan includes the feature (usePremiumFeature answers that
 * for guests too), when the viewer's plan grants it, for staff, and — for the
 * features listed in {@link FREE_ALLOWANCE_OPENS} — while Free holds the
 * allowance the surface spends. Never `locked` before the plan has resolved,
 * so a subscriber's cold load does not flash a wall.
 */
export function useFeaturePlanAccess(feature: FeatureKey): FeaturePlanAccess {
  const gate = usePremiumFeature(feature);
  const staff = useStaffAccess();
  const auth = useAuthOptional();
  const shared = useOptionalEntitlements();
  const plans = shared?.fullCatalog?.plans;
  // A guest's catalog loads only when a surface that can wall asks for it
  // (members get it with /api/billing/me), so an admin moving a feature off
  // Free reaches guests without every guest page fetching the catalog.
  const wantsGuestCatalog = (auth?.isAnonymous ?? true) && !(auth?.loading ?? false);
  const ensureSharedCatalog = shared?.ensureCatalog;
  useEffect(() => {
    if (wantsGuestCatalog) ensureSharedCatalog?.();
  }, [wantsGuestCatalog, ensureSharedCatalog]);
  const viaAllowance = FREE_ALLOWANCE_OPENS[feature];
  const allowance = viaAllowance ? resolvePlanAllowance(plans, 'free', viaAllowance.meter) : null;
  const freeAllowanceOpen = !!allowance && allowance.limit !== 0;
  // `staff` is the owner and every admin, exactly who the API serves as Pro.
  // Legacy support/editor reach the console, not paid features.
  const decided = gate.allowed || staff || freeAllowanceOpen;
  // Unresolved is open only on the cold load (no flash for a subscriber). A
  // re-check of a session that was already decided keeps that decision, so a
  // walled surface is not mounted — and its side effects run — while
  // /api/auth/me answers.
  // Keyed by feature: a route gate stays mounted across routes that name another.
  const lastDecision = useRef<{ feature: FeatureKey; decided: boolean } | null>(null);
  if (gate.resolved) lastDecision.current = { feature, decided };
  const held = lastDecision.current?.feature === feature ? lastDecision.current.decided : null;
  const open = decided || (gate.resolved ? false : (held ?? true));
  return {
    open,
    locked: !open,
    minPlan: gate.minPlan,
    sessionExpired: gate.sessionExpired,
  };
}
