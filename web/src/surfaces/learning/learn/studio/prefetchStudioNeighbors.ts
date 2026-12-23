import { useMemo, useRef } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useStaffAccess } from '@/store/billing/staffAccess';
import { PREMIUM_CONTENT } from '@/surfaces/learning/learn/premium/premiumFeatures';
import {
  prefetchCurriculumBodyNeighbors,
  prefetchProblemNeighbors as prefetchProblemBodyNeighbors,
} from '@/store/learn/prefetchStudioBodies';

interface NeighborPrefetch {
  /** After a lesson/checkpoint paints, warm the next curriculum neighbor (body + surface). */
  curriculum(itemId: string): void;
  /** After a problem paints, warm the next problem API body. */
  problem(itemId: string): void;
}

/**
 * Neighbour warmers that know whether this viewer holds Pro content, so a Pro
 * learner's next Pro lesson is warmed instead of skipped as paywalled. Stable
 * for the life of the component: the entitlement is read through a ref, so an
 * effect that calls these does not re-run (and refetch its body) when billing
 * answers.
 */
export function useNeighborPrefetch(): NeighborPrefetch {
  const runtime = useAppRuntime();
  const entitlements = useOptionalEntitlements();
  const staff = useStaffAccess();
  const can = entitlements?.can;
  const entitled = staff || (!!can && can(PREMIUM_CONTENT));
  const entitledRef = useRef(entitled);
  entitledRef.current = entitled;
  return useMemo(
    () => ({
      curriculum: (itemId) => prefetchCurriculumBodyNeighbors(itemId, entitledRef.current, runtime),
      problem: (itemId) => prefetchProblemBodyNeighbors(itemId, entitledRef.current, runtime),
    }),
    [runtime],
  );
}
