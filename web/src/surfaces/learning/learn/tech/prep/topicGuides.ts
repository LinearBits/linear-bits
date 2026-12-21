import guideSummaries from '@linearbits/encyclopedia/guides.json';
import {
  guideQuestionId,
  loadTechGuide,
  type TechGuide,
  type TechGuideSummary,
} from '@linearbits/encyclopedia/guides';
import {
  accountQuery,
  useAccountQuery,
  type AccountQuery,
} from '@/platform/api/query/accountQuery';

const SUMMARIES = guideSummaries as Readonly<Record<string, TechGuideSummary>>;

/** What a page needs to list a guide; the text itself loads with `useTopicGuide`. */
export function topicGuideSummary(skillId: string): TechGuideSummary | undefined {
  return Object.hasOwn(SUMMARIES, skillId) ? SUMMARIES[skillId] : undefined;
}

export function guideQuestionIds(skillId: string): string[] {
  return (topicGuideSummary(skillId)?.concepts ?? []).flatMap((concept) =>
    concept.checkIds.map((checkId) => guideQuestionId(skillId, checkId)),
  );
}

/** A guide's text, downloaded once per session. */
export function topicGuideQuery(skillId: string): AccountQuery<TechGuide | null> {
  return accountQuery(
    ['encyclopedia', 'guide', skillId],
    async () => (await loadTechGuide(skillId)) ?? null,
    { staleTime: Infinity },
  );
}

/** The topic's study guide, downloaded when its page opens. */
export function useTopicGuide(skillId: string): {
  status: 'none' | 'loading' | 'error' | 'ready';
  guide: TechGuide | null;
  retry: () => void;
} {
  const query = useAccountQuery(topicGuideSummary(skillId) ? topicGuideQuery(skillId) : null);
  const guide = query.data ?? null;
  const status = !topicGuideSummary(skillId)
    ? 'none'
    : guide
      ? 'ready'
      : query.isFetching || query.isPending
        ? 'loading'
        : 'error';
  return { status, guide, retry: () => void query.refetch() };
}
