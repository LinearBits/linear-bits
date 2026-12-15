import { useMemo } from 'react';
import { getProblemCompanyEvidence } from '@/content/companyInterviews';
import { cn } from '@/lib/utils/cn';
import { CompanyInterviewTags } from '@/surfaces/learning/learn/problems/company-tags';

export function PlanCompanyTags({
  id,
  itemIds,
  compact = false,
  flush = false,
  preferredCompanyId,
}: {
  id?: string;
  itemIds: readonly string[];
  compact?: boolean;
  /** Drop the block margin so the tags can share a row with trailing actions. */
  flush?: boolean;
  preferredCompanyId?: string | undefined;
}) {
  const companyIds = useMemo(() => {
    const counts = new Map<string, number>();
    for (const id of new Set(itemIds)) {
      for (const { company } of getProblemCompanyEvidence(id)) {
        counts.set(company.id, (counts.get(company.id) ?? 0) + 1);
      }
    }
    return [...counts]
      .sort((a, b) => {
        if (a[0] === preferredCompanyId) return -1;
        if (b[0] === preferredCompanyId) return 1;
        return b[1] - a[1] || a[0].localeCompare(b[0]);
      })
      .map(([id]) => id);
  }, [itemIds, preferredCompanyId]);

  if (companyIds.length === 0) return id ? <span id={id} /> : null;
  return (
    <span id={id} className={cn(flush ? 'min-w-0 max-w-full' : 'mt-2 block')}>
      <span className="sr-only">Companies reported for problems in this session: </span>
      <CompanyInterviewTags companyIds={companyIds} compact={compact} maxVisible={3} />
    </span>
  );
}
