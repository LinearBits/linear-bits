import { useEffect, useState } from 'react';
import type { Item } from '@/content/types';
import { problemContentIdForItem } from '@/lib/content/itemAliases';
import { useAccountQuery } from '@/platform/api/query/accountQuery';
import { solutionViewQuery } from '@/platform/api/queries/solutionViewQueries';
import { useAuthOptional } from '@/platform/session/authContext';

export type SolutionViewGate = Readonly<{
  /** A signed-in learner who has not agreed to the view being recorded yet. */
  needsConsent: boolean;
  recording: boolean;
  failed: boolean;
  accept: () => void;
}>;

/**
 * A signed-in learner's reference reveal goes through the solutions endpoint,
 * which records the view: a pass verified after it is "assisted" and does not
 * count toward certifications. The learner agrees to that first.
 */
export function useSolutionViewGate(item: Pick<Item, 'id' | 'pluginId'>): SolutionViewGate {
  const auth = useAuthOptional();
  const signedIn = !!auth?.userId && !auth.isAnonymous;
  const [accepted, setAccepted] = useState(false);
  useEffect(() => setAccepted(false), [item.id]);
  const view = useAccountQuery(
    signedIn ? solutionViewQuery(problemContentIdForItem(item), item.id) : null,
    { enabled: accepted },
  );
  const recorded = view.data != null;
  return {
    needsConsent: signedIn && !recorded,
    recording: accepted && view.isFetching,
    failed: accepted && view.isError && !view.isFetching,
    accept: () => {
      if (accepted) void view.refetch();
      else setAccepted(true);
    },
  };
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
