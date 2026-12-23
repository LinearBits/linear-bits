import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useGuestMigrationRefresh } from '@/hooks';
import type { PlansRepository } from './data/planRepository';
import { isPrepPlanArchived, type PrepPlanSummary } from './data/prepPlansApi';
import { subscribePlansChanged } from './data/plansChanged';

type PushToast = (message: string, tone?: 'good' | 'bad') => void;

export interface UsePlansListOptions {
  repo: PlansRepository;
  audience: string;
  loading: boolean;
  showingDetail: boolean;
  push: PushToast;
}

export function usePlansList({
  repo,
  audience,
  loading,
  showingDetail,
  push,
}: UsePlansListOptions) {
  const [plans, setPlans] = useState<PrepPlanSummary[]>([]);
  const [plansAudience, setPlansAudience] = useState<string | null>(null);
  const visiblePlans = !loading && plansAudience === audience ? plans : [];
  // Pickers that start practice never offer an archived plan; the hub still
  // lists it under Archived and a direct link still opens it.
  const activeSource = !loading && plansAudience === audience ? plans : null;
  const activePlans = useMemo(
    () => (activeSource ?? []).filter((summary) => !isPrepPlanArchived(summary)),
    [activeSource],
  );
  const [plansFailureAudience, setPlansFailureAudience] = useState<string | null>(null);
  const [fetching, setFetching] = useState(false);
  // The repo whose summaries have landed at least once. The study tools wait
  // only for that first load — a refresh (every completion save notifies one)
  // must not unmount them and re-run their own plan fetch.
  const [settledAudience, setSettledAudience] = useState<string | null>(null);
  // Latest summaries for click-time lookups, in a ref so the callbacks that read
  // them stay stable — they arm the plan-open subscription, which must not
  // re-subscribe on every list refresh.
  const plansRef = useRef<PrepPlanSummary[]>([]);
  plansRef.current = visiblePlans;
  const fetchGeneration = useRef(0);

  const fetchPlans = useCallback(async () => {
    if (loading) return;
    const generation = ++fetchGeneration.current;
    setFetching(true);
    try {
      const next = await repo.summaries();
      if (generation !== fetchGeneration.current) return;
      setPlans(next);
      setPlansAudience(audience);
      setPlansFailureAudience(null);
    } catch {
      if (generation !== fetchGeneration.current) return;
      setPlansFailureAudience(audience);
      push("Couldn't load your plans. Try again.", 'bad');
    } finally {
      if (generation === fetchGeneration.current) {
        setFetching(false);
        setSettledAudience(audience);
      }
    }
  }, [repo, push, audience, loading]);

  useEffect(() => {
    if (!loading) void fetchPlans();
    return () => {
      // Invalidate in-flight summaries when repo/identity swaps mid-flight.
      fetchGeneration.current += 1;
    };
  }, [loading, fetchPlans]);

  // Session Start-now / Save-as-plan (and deletes from other chrome) mutate via
  // the repo — refresh the hub list without waiting for a remount. Completion
  // saves notify too, and the detail view never shows the list: those only mark
  // it stale, and the hub fetches once on the way back.
  const showingDetailRef = useRef(showingDetail);
  showingDetailRef.current = showingDetail;
  const plansStale = useRef(false);
  useEffect(
    () =>
      subscribePlansChanged(() => {
        if (showingDetailRef.current) {
          plansStale.current = true;
          return;
        }
        void fetchPlans();
      }),
    [fetchPlans],
  );
  useEffect(() => {
    if (showingDetail || loading || !plansStale.current) return;
    plansStale.current = false;
    void fetchPlans();
  }, [showingDetail, fetchPlans, loading]);

  useGuestMigrationRefresh(useCallback(() => void fetchPlans(), [fetchPlans]));

  const markPlansStale = useCallback(() => {
    plansStale.current = true;
  }, []);

  /**
   * Starting a plan's practice again brings it back to the working queue.
   * A failed restore does not block the start — the plan still opens by id.
   */
  const restoreIfArchived = useCallback(
    async (summaries: readonly PrepPlanSummary[], planId: string) => {
      const summary = summaries.find((entry) => entry.id === planId);
      if (!summary || !isPrepPlanArchived(summary)) return;
      try {
        await repo.setArchived(planId, false);
      } catch {
        // Archive state is cosmetic for the run; keep going.
      }
    },
    [repo],
  );

  /**
   * Summaries straight from the repo rather than from `plans`: a start request
   * arriving from another surface is consumed on mount, before the hub's own
   * fetch has landed, and a duplicate-check against an empty list would mint
   * the second copy it exists to prevent.
   */
  const currentSummaries = useCallback(async (): Promise<PrepPlanSummary[]> => {
    try {
      return await repo.summaries();
    } catch {
      return plansRef.current;
    }
  }, [repo]);

  return {
    setPlans,
    visiblePlans,
    activePlans,
    plansFailureAudience,
    fetching,
    settledAudience,
    fetchPlans,
    markPlansStale,
    restoreIfArchived,
    currentSummaries,
  };
}
