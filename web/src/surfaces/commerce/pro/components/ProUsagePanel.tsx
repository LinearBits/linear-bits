import { Meter } from '@linearbits/design';
import { formatResetDate } from '@/surfaces/commerce/billing/usage/resetLabel';
import { usageText } from './usageText';
import type { ProUsageRow } from '../hooks/useProFeatureUsage';

export function ProUsagePanel({ rows }: { rows: readonly ProUsageRow[] }) {
  return (
    <ul className="space-y-3">
      {rows.map((row) => {
        const counted = row.remaining !== null && row.limit > 0;
        const reset = formatResetDate(row.resetsAt);
        return (
          <li key={row.key}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[0.8125rem]">
              <span className="text-ink2">{row.label}</span>
              <span className="font-medium tabular-nums text-ink">{usageText(row)}</span>
            </div>
            {counted ? (
              <Meter
                value={row.remaining ?? 0}
                max={row.limit}
                tone={row.low ? 'warn' : 'accent'}
                label={`${row.label} left`}
                className="mt-1.5"
              />
            ) : null}
            {reset ? <p className="mt-1 text-xs text-ink3">{reset}</p> : null}
          </li>
        );
      })}
    </ul>
  );
}
