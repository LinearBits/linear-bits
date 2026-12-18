import { useMemo } from 'react';
import type { Item } from '@/content/types';
import { cn } from '@/lib/utils/cn';
import { CompanyInterviewTags } from '@/surfaces/learning/learn/problems/company-tags';
import { ProblemGameDojoChip } from '@/surfaces/learning/learn/problems/ProblemRecallDojo';
import {
  ProblemRecallDojoContext,
  useListRowGameDojoApi,
} from '@/surfaces/learning/learn/problems/ProblemRecallDojoContext';

export function PlanProblemPracticeRail({
  itemId,
  item,
  title,
  completedLevels,
  compact = false,
}: {
  itemId: string;
  item: Item | undefined;
  title: string;
  completedLevels: number;
  compact?: boolean;
}) {
  const pluginId = item?.pluginId ?? itemId;
  const dojoItem = useMemo(
    () => ({
      id: itemId,
      pluginId,
      title,
      ...(item?.difficulty ? { difficulty: item.difficulty } : {}),
    }),
    [item?.difficulty, itemId, pluginId, title],
  );
  const dojoApi = useListRowGameDojoApi(dojoItem, completedLevels);

  return (
    <ProblemRecallDojoContext.Provider value={dojoApi}>
      <div
        className={cn(
          'plan-problems-table__practice flex items-center gap-1.5',
          compact ? 'flex-wrap' : 'w-max whitespace-nowrap [&_.company-interview-tags]:flex-nowrap',
        )}
      >
        <CompanyInterviewTags
          problem={item ?? itemId}
          compact
          interactive
          className={cn(!compact && 'shrink-0')}
        />
        <ProblemGameDojoChip iconOnly className="shrink-0" />
      </div>
    </ProblemRecallDojoContext.Provider>
  );
}
