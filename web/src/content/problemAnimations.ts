import type { Item } from '@/content';
import { problemContentIdForItem } from '@/content/catalog';
import { getProblemAnimations } from '@/core/registry';

export type ProblemAnimationMeta = {
  readonly id: string;
  readonly title: string;
  readonly variant?: string;
  /** Set on an alternate solution's replay: the code approach it walks. */
  readonly approachId?: string;
};

/**
 * An alternate solution's replay is `<problemId>--<approachId>` (see the anim
 * package's `prepAlternativeIds.ts`); anything else walks the reference.
 */
export function replayApproachId(problemId: string, animationId: string): string | undefined {
  const prefix = `${problemId}--`;
  return animationId.startsWith(prefix) && animationId.length > prefix.length
    ? animationId.slice(prefix.length)
    : undefined;
}

/** Ordered animation variants for a problem item (empty when none). */
export function listProblemAnimations(item: Pick<Item, 'id' | 'pluginId'>): ProblemAnimationMeta[] {
  const problemId = problemContentIdForItem(item);
  if (!problemId) return [];
  return getProblemAnimations(problemId).map((anim) => {
    const approachId = replayApproachId(problemId, anim.id);
    return {
      id: anim.id,
      title: anim.title,
      ...(anim.variant ? { variant: anim.variant } : {}),
      ...(approachId ? { approachId } : {}),
    };
  });
}
