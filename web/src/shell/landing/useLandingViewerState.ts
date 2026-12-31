import { useMemo } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useAuthOptional } from '@/platform/session/authContext';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { useFeatureFlagReader } from '@/platform/config/useSiteConfigFeatures';
import { useJobsAccess } from '@/hooks/useJobsAccess';
import { useStaffAccess } from '@/store/billing/staffAccess';
import { readLastItemId } from '@/store/workspace';
import { PLUGIN_META_SUMMARY } from '@/plugins/_generated/pluginMetaSummary';
import { canOpenAdminConsole } from '@/lib/adminAccess';
import { legacyItemIdsFor } from '@/lib/content/itemAliases';
import { isExperimentsEnabled } from '@/lib/featureFlags/experimentsAccess';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { pagePath } from '@/lib/navigation/appRoute';
import { ROUTE_FLAG_GATES, type GatedRoute } from '@/lib/navigation/routeDefs';
import { hasOwn } from '@/lib/runtime/hasOwn';
import type { FeatureFlagKey } from '@/lib/siteConfig';

interface LandingContinueItem {
  readonly id: string;
  readonly title: string;
}

export interface LandingViewerState {
  /** True while session state is resolving; callers must avoid flashing guest CTAs. */
  readonly loading: boolean;
  /** Verified non-anonymous signed-in account. */
  readonly signedIn: boolean;
  /** Paid plan or admin/owner staff access — hides marketing pricing pitches. */
  readonly isPaidOrStaff: boolean;
  /** True specifically for staff/admin full access. */
  readonly isStaff: boolean;
  /** Normalized current plan id (`free`, `pro`, etc.). */
  readonly currentPlan: string;
  /** Signed-in learner's most recently visited problem, if available. */
  readonly continueItem: LandingContinueItem | null;
  readonly canOpenLearn: boolean;
  readonly canOpenJobs: boolean;
  readonly canOpenErp: boolean;
  readonly canOpenExperiments: boolean;
  readonly canOpenMemoryLanguage: boolean;
  readonly canOpenMemoryRooms: boolean;
  readonly canOpenDojo: boolean;
  readonly canOpenTech: boolean;
  readonly canOpenPlans: boolean;
  readonly canOpenInterviews: boolean;
  readonly canOpenMaps: boolean;
  readonly canOpenCerts: boolean;
  readonly canOpenMobile: boolean;
  readonly canOpenScratch: boolean;
  readonly canOpenAnalytics: boolean;
  readonly canOpenCoach: boolean;
  readonly canOpenAnimationHub: boolean;
  /** Admin animation authoring studio when authorized, otherwise the live Studio animation visualizer. */
  readonly animationHref: string;
  readonly billingEnabled: boolean;
}

function isRouteOpen(flagOn: (key: FeatureFlagKey) => boolean, route: GatedRoute): boolean {
  const keys: readonly FeatureFlagKey[] = ROUTE_FLAG_GATES[route].keys;
  return keys.every((key) => flagOn(key));
}

/**
 * Single source of truth for landing-page session, plan, and feature-flag state.
 * Consumed across Level 1 (/, /company), Level 2 (/jobs/overview, /erp/site), and
 * Level 3 public pages so signed-in & Pro rules behave identically everywhere.
 */
export function useLandingViewerState(): LandingViewerState {
  const runtime = useAppRuntime();
  const auth = useAuthOptional();
  const entitlements = useOptionalEntitlements();
  const isStaff = useStaffAccess();
  const { settled = true } = useSiteConfig();
  const readFlag = useFeatureFlagReader();
  const jobsAccess = useJobsAccess();

  const loading = Boolean(auth?.loading);
  const signedIn = Boolean(
    auth && !auth.loading && !auth.isAnonymous && (auth.profile || auth.userId),
  );
  const isAdminOperator = Boolean(
    signedIn &&
    !auth?.authUnavailable &&
    !auth?.impersonating &&
    canOpenAdminConsole(auth?.profile ?? null),
  );
  const rawPlan = entitlements?.effectivePlanId ?? entitlements?.planId ?? 'free';
  const currentPlan = signedIn ? String(rawPlan || 'free').toLowerCase() : 'free';
  const isPaidOrStaff = signedIn && (isStaff || currentPlan !== 'free');

  const continueItem = useMemo<LandingContinueItem | null>(() => {
    if (!signedIn) return null;
    const itemId = readLastItemId();
    if (!itemId) return null;
    const entry = [itemId, ...legacyItemIdsFor(itemId)]
      .map((id) => (hasOwn(PLUGIN_META_SUMMARY, id) ? PLUGIN_META_SUMMARY[id] : undefined))
      .find((found) => found !== undefined);
    return entry ? { id: itemId, title: entry.t } : null;
  }, [signedIn]);

  return useMemo<LandingViewerState>(() => {
    const canOpenLearn = isRouteOpen(readFlag, 'workspace');
    const canOpenJobs = isRouteOpen(readFlag, 'jobs') && jobsAccess;
    const canOpenAnimationHub =
      isAdminOperator && settled && isRouteOpen(readFlag, 'animation-hub');
    const animationHref = canOpenAnimationHub
      ? pagePath('animation-hub')
      : `${pagePath('workspace')}?item=prep-arrays-two-sum&mode=visualize&focus=problem`;
    return {
      loading,
      signedIn,
      isPaidOrStaff,
      isStaff,
      currentPlan,
      continueItem,
      canOpenLearn,
      canOpenJobs,
      canOpenErp: true,
      canOpenExperiments: isExperimentsEnabled(runtime),
      canOpenMemoryLanguage: isRouteOpen(readFlag, 'learn-memory'),
      canOpenMemoryRooms: isRouteOpen(readFlag, 'learn-memory') && readFlag('memory_rooms'),
      canOpenDojo: isRouteOpen(readFlag, 'dojo'),
      canOpenTech: isRouteOpen(readFlag, 'tech'),
      canOpenPlans: isRouteOpen(readFlag, 'plans'),
      canOpenInterviews: isRouteOpen(readFlag, 'interviews'),
      canOpenMaps: isRouteOpen(readFlag, 'learn-memory') && readFlag('mind_maps'),
      canOpenCerts: isRouteOpen(readFlag, 'certifications'),
      canOpenMobile: isRouteOpen(readFlag, 'mobile'),
      canOpenScratch: isRouteOpen(readFlag, 'scratch'),
      canOpenAnalytics: isRouteOpen(readFlag, 'analytics'),
      canOpenCoach: canOpenLearn && readFlag('ai_coach'),
      canOpenAnimationHub,
      animationHref,
      billingEnabled: settled && isRouteOpen(readFlag, 'pricing'),
    };
  }, [
    loading,
    signedIn,
    isAdminOperator,
    isPaidOrStaff,
    isStaff,
    currentPlan,
    continueItem,
    settled,
    readFlag,
    jobsAccess,
    runtime,
  ]);
}
