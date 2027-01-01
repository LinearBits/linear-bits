import { CalendarRangeIcon, ListTreeIcon, SearchIcon, Table2Icon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import type { PlanProblemFilters, PlanProblemRow, PlanStatusFilter } from './planProblemFilters';

const STATUS_LABELS: Record<PlanStatusFilter, string> = {
  all: 'All',
  todo: 'To do',
  done: 'Done',
};

interface PlanProblemsFiltersBarProps {
  filters: PlanProblemFilters;
  counts: Record<PlanStatusFilter, number>;
  difficulties: NonNullable<PlanProblemRow['difficulty']>[];
  hasMultiWeek: boolean;
  groupMode: 'flat' | 'topic' | 'week';
  showGroupMode: boolean;
  onStatusChange: (status: PlanStatusFilter) => void;
  onToggleDifficulty: (difficulty: NonNullable<PlanProblemRow['difficulty']>) => void;
  onGroupModeChange: (mode: 'flat' | 'topic' | 'week') => void;
  onQueryChange: (query: string) => void;
}

export function PlanProblemsFiltersBar({
  filters,
  counts,
  difficulties,
  hasMultiWeek,
  groupMode,
  showGroupMode,
  onStatusChange,
  onToggleDifficulty,
  onGroupModeChange,
  onQueryChange,
}: PlanProblemsFiltersBarProps) {
  return (
    <div className="plan-problems-filters mb-2 flex flex-wrap items-center gap-1.5">
      <div
        role="group"
        aria-label="Filter by status"
        className="plan-problems-filters__status inline-flex rounded-lg border border-edge bg-panel p-0.5"
      >
        {(['all', 'todo', 'done'] as const).map((status) => (
          <button
            tabIndex={0}
            key={status}
            type="button"
            aria-pressed={filters.status === status}
            onClick={() => onStatusChange(status)}
            className={cn(
              'inline-flex items-center gap-1 rounded-md px-2 py-0.5 transition-colors',
              chromeText.xs,
              filters.status === status
                ? 'bg-panel2 font-semibold text-ink shadow-theme-sm'
                : 'text-ink3 hover:text-ink',
            )}
          >
            {STATUS_LABELS[status]}
            <span className="tabular-nums text-ink3">{counts[status]}</span>
          </button>
        ))}
      </div>
      {difficulties.length > 1 ? (
        <div role="group" aria-label="Filter by difficulty" className="inline-flex gap-1">
          {difficulties.map((difficulty) => {
            const on = filters.difficulties.has(difficulty);
            return (
              <button
                tabIndex={0}
                key={difficulty}
                type="button"
                aria-pressed={on}
                onClick={() => onToggleDifficulty(difficulty)}
                className={cn(
                  'rounded-full border px-2 py-0.5 transition-colors',
                  chromeText.xs,
                  on
                    ? 'border-accent/60 bg-accent/10 font-semibold text-accent'
                    : 'border-edge text-ink3 hover:border-ink3/50 hover:text-ink',
                )}
              >
                {difficulty}
              </button>
            );
          })}
        </div>
      ) : null}
      {showGroupMode ? (
        <div
          role="group"
          aria-label="Group problems"
          className="inline-flex rounded-lg border border-edge bg-panel p-0.5"
        >
          {[
            { id: 'flat' as const, label: 'Sequence', icon: Table2Icon },
            { id: 'topic' as const, label: 'By topic', icon: ListTreeIcon },
            ...(hasMultiWeek
              ? [{ id: 'week' as const, label: 'By week', icon: CalendarRangeIcon }]
              : []),
          ].map(({ id: modeId, label, icon: Icon }) => (
            <button
              tabIndex={0}
              key={modeId}
              type="button"
              aria-pressed={groupMode === modeId}
              data-testid={`plan-group-mode-${modeId}`}
              onClick={() => onGroupModeChange(modeId)}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-0.5 transition-colors',
                chromeText.xs,
                groupMode === modeId
                  ? 'bg-panel2 font-semibold text-ink shadow-theme-sm'
                  : 'text-ink3 hover:text-ink',
              )}
            >
              <Icon className="h-3 w-3" aria-hidden />
              <span>{label}</span>
            </button>
          ))}
        </div>
      ) : null}
      <label className="plan-problems-filters__search relative ml-auto flex min-w-[9rem] flex-1 sm:max-w-[15rem]">
        <span className="sr-only">Search this plan</span>
        <SearchIcon
          aria-hidden
          className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-ink3"
        />
        <input
          id="plan-problems-search"
          name="plan-problems-search"
          type="search"
          value={filters.query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search title or #"
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || !filters.query) return;
            event.stopPropagation();
            onQueryChange('');
          }}
          className={cn(
            'w-full rounded-lg border border-edge bg-panel py-1 pl-6 pr-2 text-ink placeholder:text-ink3 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20',
            chromeText.xs,
          )}
        />
      </label>
    </div>
  );
}
