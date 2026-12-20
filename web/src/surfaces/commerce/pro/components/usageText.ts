import { countLabel } from '@/lib/utils/plural';
import type { ProUsageRow } from '../hooks/useProFeatureUsage';

export function usageText({ remaining, limit, unit }: ProUsageRow): string {
  if (limit < 0) return 'Unlimited';
  return remaining === null ? countLabel(limit, unit) : `${remaining} of ${limit} left`;
}
