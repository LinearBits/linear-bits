import { useMemo } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import type { Item } from '@/content/types';
import { planDisplayName, type BillingPlan } from '@/platform';
import { useAuthOptional } from '@/platform/session/authContext';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { PremiumFeatureUpsell } from '@/surfaces/learning/learn/premium/PremiumFeatureUpsell';
import {
  PRINTABLE_PACKS,
  usePremiumFeature,
} from '@/surfaces/learning/learn/premium/premiumFeatures';
import type { PremiumActionIntent } from '@/store/billing/premiumActionIntent';

export interface PrintablePacksAccess {
  /** Printing can actually be performed right now. */
  allowed: boolean;
  viewerKey: string;
  loading: boolean;
  /** True once `allowed` is trustworthy enough to render an ask on. */
  resolved: boolean;
  /** False for anonymous visitors, whose ask is an account before any plan. */
  signedIn: boolean;
}

/**
 * Whether this viewer may print a study pack.
 *
 * The billing catalog decides. While the Free plan includes `printable_packs`
 * (migration 240) `usePremiumFeature` opens it to every viewer, guests too and
 * with no wait on auth or billing. Once an admin takes it off Free, a viewer
 * whose plan lacks it gets the plan ask instead — guests included, since the
 * authorize route refuses them then as well.
 */
export function usePrintablePacksAccess(): PrintablePacksAccess {
  const auth = useAuthOptional();
  const gate = usePremiumFeature(PRINTABLE_PACKS);
  const identityResolved = auth === null || !auth.loading;
  const signedIn = Boolean(auth?.profile && !auth.isAnonymous);
  return {
    signedIn,
    viewerKey: signedIn && auth?.profile ? `account:${auth.profile.id}` : 'guest',
    allowed: identityResolved && gate.allowed,
    loading: gate.loading || !identityResolved,
    resolved: identityResolved && gate.resolved,
  };
}

/**
 * Plan steps this viewer may not read. A plan keeps its locked steps, and the
 * pack is built from bundled briefs and plugins, so without this a Free or
 * guest print carried the statement, approach and complexity the page itself
 * withholds.
 */
export function usePrintWithheldIds(items: readonly Item[]): ReadonlySet<string> {
  const verdictFor = useCatalogItemVerdict();
  return useMemo(
    () => new Set(items.filter((item) => !verdictFor(item.id).read).map((item) => item.id)),
    [items, verdictFor],
  );
}

/**
 * The ask behind a withheld print button, for both plan hosts.
 *
 * Printing costs no tokens. This notice only shows when the viewer's plan does
 * not include printable packs; the upsell asks a guest for the free account
 * first and a member for the plan, naming the plan the catalog sells it on.
 */
export function PrintablePacksNotice({
  intent,
  className,
  compact = false,
}: {
  /** Telemetry label of the host, e.g. 'plan-print-actions'. */
  source: string;
  intent?: PremiumActionIntent;
  className?: string;
  compact?: boolean;
}) {
  const { minPlan } = usePremiumFeature(PRINTABLE_PACKS);
  const catalog = useOptionalEntitlements()?.catalog as BillingPlan[] | undefined;
  const planName = planDisplayName(minPlan, catalog);
  return (
    <PremiumFeatureUpsell
      compact={compact}
      feature={PRINTABLE_PACKS}
      title={`Printable study packs come with ${planName}`}
      lede="Print the study plan, problem set, and cheat sheet for offline drill — then review after you work the page."
      {...(intent ? { intent } : {})}
      {...(className != null ? { className } : {})}
    />
  );
}
