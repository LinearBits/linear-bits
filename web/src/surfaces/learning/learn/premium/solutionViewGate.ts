import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Item } from '@/content/types';
import { solutionCodeVariants, type CodeVariant } from '@/domain/learn/codeVariants';
import { problemContentIdForItem } from '@/lib/content/itemAliases';
import { filterRunnerVerifiedVariants } from '@/lib/run/verifiedLanguages';
import type { ProblemSolutionsView } from '@/platform/api/contentApi';
import { useAccountQuery } from '@/platform/api/query/accountQuery';
import { solutionViewQuery } from '@/platform/api/queries/solutionViewQueries';
import { useAuthOptional } from '@/platform/session/authContext';

/**
 * Filter solutions returned by the recorded `/solutions` endpoint using the
 * runner support shard when settled, matching `useProblemCodeVariants`.
 */
export function recordedSolutionVariants(
  view: ProblemSolutionsView | null,
  runnerProblemId: string,
  runnerSupportSettled: boolean,
): CodeVariant[] {
  if (!view || view.locked) return [];
  const live = solutionCodeVariants(view.solutions);
  const verified = filterRunnerVerifiedVariants(runnerProblemId, live);
  if (verified.length > 0 || !runnerSupportSettled) return verified;
  return live;
}

export type SolutionViewGate = Readonly<{
  /** Whether the current viewer is a signed-in learner whose solution view must be recorded. */
  signedIn: boolean;
  /** A signed-in learner who has not agreed to the view being recorded yet. */
  needsConsent: boolean;
  recording: boolean;
  failed: boolean;
  /** Recorded solution payload once the signed-in learner consents and the server answers. */
  data: ProblemSolutionsView | null;
  accept: () => void;
}>;

/**
 * A signed-in learner's reference reveal goes through the solutions endpoint,
 * which records the view: a pass verified after it is "assisted" and does not
 * count toward certifications. The learner agrees to that first.
 */
export function useSolutionViewGate(
  item: Pick<Item, 'id' | 'pluginId'> | null,
): SolutionViewGate {
  const auth = useAuthOptional();
  const signedIn = !!item && !!auth?.userId && !auth.isAnonymous;
  const [accepted, setAccepted] = useState(false);
  useEffect(() => setAccepted(false), [item?.id]);
  const view = useAccountQuery(
    signedIn ? solutionViewQuery(problemContentIdForItem(item), item.id) : null,
    { enabled: accepted },
  );
  const recorded = view.data != null;
  const recording = accepted && view.isFetching;
  const failed = accepted && view.isError && !view.isFetching;
  const viewData = view.data ?? null;
  const refetch = view.refetch;
  const accept = useCallback(() => {
    if (accepted) void refetch();
    else setAccepted(true);
  }, [accepted, refetch]);
  return useMemo(
    () => ({
      signedIn,
      needsConsent: signedIn && !recorded,
      recording,
      failed,
      data: viewData,
      accept,
    }),
    [accept, failed, recorded, recording, signedIn, viewData],
  );
}

/**
 * What Run Studio may show while a reveal waits on that consent: no inline
 * ghost, no type-along, and no diff (nor the editor lines it highlights).
 * `asking` is when the consent prompt stands in for a requested reveal.
 */
export function gatedReveals<Diff, Decorations>(
  pending: boolean,
  shown: { ghost: boolean; typeAlong: boolean; diff: Diff | null; decorations?: Decorations },
): {
  ghost: boolean;
  typeAlong: boolean;
  diff: Diff | null;
  decorations?: Decorations;
  asking: boolean;
} {
  if (!pending) return { ...shown, asking: false };
  const decorations = shown.diff ? undefined : shown.decorations;
  return {
    ghost: false,
    typeAlong: false,
    diff: null,
    ...(decorations ? { decorations } : {}),
    asking: shown.ghost || shown.typeAlong,
  };
}
