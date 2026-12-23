import { cn } from '@/lib/utils/cn';
import { FILTERS, type BoardFilter, type Filter } from './InterviewSessionTypes';

export function InterviewStatusFilters({
  boardFilter,
  filter,
  counts,
  onChange,
}: {
  boardFilter: BoardFilter;
  filter: Filter;
  counts: Record<Filter, number>;
  onChange: (filter: Filter) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Status"
      className="inline-flex gap-0.5 rounded-theme bg-panel2 p-0.5"
    >
      {FILTERS.filter((item) => item.id === 'all' || counts[item.id] > 0 || filter === item.id).map(
        (item) => {
          const active = filter === item.id;
          return (
            <button
              tabIndex={0}
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              aria-pressed={active}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-[calc(var(--radius)-2px)] px-2.5 py-1 text-xs font-medium transition',
                active ? 'bg-panel text-ink shadow-theme-sm' : 'text-ink3 hover:text-ink',
              )}
            >
              {boardFilter === 'study' && item.id === 'ended' ? 'Closed' : item.label}
              <span className="tabular-nums text-ink3">{counts[item.id]}</span>
            </button>
          );
        },
      )}
    </div>
  );
}
