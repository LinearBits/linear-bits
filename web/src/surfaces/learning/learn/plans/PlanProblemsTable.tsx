import { useMemo, useState } from 'react';
import {
  BookMarkedIcon,
  CalendarRangeIcon,
  CheckCircle2Icon,
  CircleIcon,
  ExternalLinkIcon,
  ListTreeIcon,
  PlayIcon,
  SearchIcon,
  Table2Icon,
  XIcon,
} from 'lucide-react';
import { browseBreadcrumbForItem } from '@/content/browse';
import { useCatalog } from '@/content/catalogLive';
import type { Item } from '@/content/types';
import { readStoredMultiWeekParams } from '@/domain/learn/multiWeekParams';
import { PlanGroupedSections } from './PlanGroupedSections';
import { DifficultyChip, Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useIsMobile } from '@/lib/utils/useMediaQuery';
import {
  catalogLockPresentation,
  ContentLockChip,
  useLockHold,
} from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { chromeText } from '@/shell/chromeUi';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { useLibraryGameProgress } from '@/hooks/useLibraryGameProgress';
import { useWorkspaceNavigation } from '@/store/workspace';
import { usePlan } from './PlanContext';
import { PlanProblemPracticeRail } from './PlanProblemPracticeRail';
import { planItemFallbackTitle } from './planItemLabel';
import { requestPlanProblemAccess } from './planProblemAccessRequest';
import {
  EMPTY_PLAN_PROBLEM_FILTERS,
  filterPlanProblemRows,
  planDifficulties,
  planFilterSummary,
  planFiltersActive,
  planStatusCounts,
  type PlanProblemFilters,
  type PlanProblemRow,
  type PlanStatusFilter,
} from './planProblemFilters';
import { refreshPracticePagerScope } from './practicePagerScope';

const STATUS_LABELS: Record<PlanStatusFilter, string> = {
  all: 'All',
  todo: 'To do',
  done: 'Done',
};

type TableRow = PlanProblemRow & { item: Item | undefined };

export function PlanProblemsTable() {
  const { activePlan, itemIds, completed, toggleComplete } = usePlan();
  const { openProblem, activeItemId } = useWorkspaceNavigation();
  const { catalog } = useCatalog();
  const gameProgress = useLibraryGameProgress();
  const lockVerdictFor = useCatalogItemVerdict();
  const lockHold = useLockHold();
  // Phones cannot fit four columns: the difficulty chip moves under the title
  // so the Done toggle stays on screen instead of behind a sideways scroll.
  const isMobile = useIsMobile();
  const [visibleCount, setVisibleCount] = useState(80);
  const [filters, setFilters] = useState<PlanProblemFilters>(EMPTY_PLAN_PROBLEM_FILTERS);
  const multiWeekParams = useMemo(
    () => readStoredMultiWeekParams(activePlan?.generationParams),
    [activePlan?.generationParams],
  );
  const [groupMode, setGroupMode] = useState<'flat' | 'topic' | 'week'>(() =>
    multiWeekParams ? 'week' : 'flat',
  );
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(() => new Set());
  // The detail view stays mounted when the sidebar opens another plan, so the
  // table would carry the last plan's search, chips and "show more" over to a
  // plan they were never set on (and hide the chips under four items).
  const planId = activePlan?.id ?? null;
  const [filtersPlanId, setFiltersPlanId] = useState(planId);
  if (filtersPlanId !== planId) {
    setFiltersPlanId(planId);
    setFilters(EMPTY_PLAN_PROBLEM_FILTERS);
    setVisibleCount(80);
    setGroupMode(multiWeekParams ? 'week' : 'flat');
    setCollapsedGroups(new Set());
  }
  const rows = useMemo<TableRow[]>(
    () =>
      itemIds.map((id, position) => {
        const item = catalog.getItem(id);
        return {
          id,
          position,
          item,
          title: item?.title ?? planItemFallbackTitle(id),
          difficulty: item?.difficulty,
          done: completed.has(id),
        };
      }),
    [catalog, completed, itemIds],
  );
  const filtering = planFiltersActive(filters);
  const visibleRows = useMemo(() => filterPlanProblemRows(rows, filters), [filters, rows]);
  const counts = useMemo(() => planStatusCounts(rows, filters), [filters, rows]);
  const difficulties = useMemo(() => planDifficulties(rows), [rows]);
  const canOpenRow = (row: TableRow) => {
    if (!row.item) return false;
    const verdict = lockVerdictFor(row.id);
    return !verdict.locked && verdict.reason === undefined;
  };
  const firstOpenable = visibleRows.find(canOpenRow);

  // The list on screen is the list ←/→ walk: the whole plan, or exactly the
  // rows the filters left — the same contract the Library keeps.
  const recordScope = () => {
    if (!activePlan) return;
    const summary = planFilterSummary(filters);
    refreshPracticePagerScope({
      planId: activePlan.id,
      title: filtering && summary ? `${activePlan.title} · ${summary}` : activePlan.title,
      itemIds: filtering ? visibleRows.map((row) => row.id) : itemIds,
      // A "Done" list has nothing left to skip to; carried over, "Skip done"
      // would pin the pager to the one open problem.
      ...(filters.status === 'done' ? { todoOnly: false } : {}),
    });
  };

  const setStatus = (status: PlanStatusFilter) => setFilters((prev) => ({ ...prev, status }));
  const toggleDifficulty = (difficulty: NonNullable<PlanProblemRow['difficulty']>) =>
    setFilters((prev) => {
      const next = new Set(prev.difficulties);
      if (next.has(difficulty)) next.delete(difficulty);
      else next.add(difficulty);
      return { ...prev, difficulties: next };
    });

  const groupedSections = useMemo(() => {
    if (groupMode === 'flat') return [];
    if (groupMode === 'week' && multiWeekParams) {
      const rowById = new Map(visibleRows.map((row) => [row.id, row]));
      return multiWeekParams.weekBuckets
        .map((bucket) => {
          const rowsInWeek = bucket.itemIds
            .map((id) => rowById.get(id))
            .filter((r): r is TableRow => Boolean(r));
          const doneCount = rowsInWeek.filter((r) => r.done).length;
          return {
            key: `week-${bucket.week}`,
            label: bucket.label,
            meta:
              bucket.totalMinutes > 0
                ? `~${Math.round((bucket.totalMinutes / 60) * 10) / 10}h`
                : undefined,
            rows: rowsInWeek,
            done: doneCount,
          };
        })
        .filter((s) => s.rows.length > 0);
    }
    const map = new Map<string, { key: string; label: string; rows: TableRow[]; done: number }>();
    for (const row of visibleRows) {
      const crumb = browseBreadcrumbForItem(row.id, catalog);
      const key = crumb.category?.id ?? 'other';
      const label = crumb.category?.title ?? 'Other';
      let bucket = map.get(key);
      if (!bucket) {
        bucket = { key, label, rows: [], done: 0 };
        map.set(key, bucket);
      }
      bucket.rows.push(row);
      if (row.done) bucket.done += 1;
    }
    return [...map.values()];
  }, [catalog, groupMode, multiWeekParams, visibleRows]);

  if (itemIds.length === 0) {
    return (
      <div className="plan-problems-table__empty flex flex-col items-center gap-2 py-6 text-center">
        <div className="grid h-10 w-10 place-items-center rounded-xl border border-edge bg-panel2 text-ink3">
          <BookMarkedIcon className="h-5 w-5" />
        </div>
        <p className={cn('text-ink2', chromeText.base)}>No problems in this session</p>
        <p className={cn('text-ink3', chromeText.sm)}>
          Add problems from the library, or start a curated set from Practice.
        </p>
      </div>
    );
  }

  const showFilters = itemIds.length > 3;

  const toggleGroupCollapsed = (key: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <div className="plan-problems-table w-full overflow-x-auto">
      {showFilters ? (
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
                onClick={() => setStatus(status)}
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
                    onClick={() => toggleDifficulty(difficulty)}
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
          {itemIds.length > 3 ? (
            <div
              role="group"
              aria-label="Group problems"
              className="inline-flex rounded-lg border border-edge bg-panel p-0.5"
            >
              {[
                { id: 'flat' as const, label: 'Sequence', icon: Table2Icon },
                { id: 'topic' as const, label: 'By topic', icon: ListTreeIcon },
                ...(multiWeekParams
                  ? [{ id: 'week' as const, label: 'By week', icon: CalendarRangeIcon }]
                  : []),
              ].map(({ id: modeId, label, icon: Icon }) => (
                <button
                  tabIndex={0}
                  key={modeId}
                  type="button"
                  aria-pressed={groupMode === modeId}
                  data-testid={`plan-group-mode-${modeId}`}
                  onClick={() => setGroupMode(modeId)}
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
              type="search"
              value={filters.query}
              onChange={(event) => {
                const query = event.target.value;
                setFilters((prev) => ({ ...prev, query }));
              }}
              placeholder="Search problems"
              className={cn(
                'w-full rounded-lg border border-edge bg-panel py-1 pl-6 pr-2 text-ink placeholder:text-ink3 focus:border-accent focus:outline-none',
                chromeText.xs,
              )}
            />
          </label>
        </div>
      ) : null}
      {filtering ? (
        <div className="plan-problems-filters__result mb-2 flex flex-wrap items-center gap-2">
          <span className={cn('tabular-nums text-ink3', chromeText.xs)} aria-live="polite">
            {visibleRows.length} of {itemIds.length} problems
          </span>
          {firstOpenable ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                recordScope();
                openProblem(firstOpenable.id);
              }}
              className={cn(
                'inline-flex items-center gap-1 rounded-lg border border-accent/50 px-2 py-0.5 font-semibold text-accent transition-colors hover:bg-accent/10',
                chromeText.xs,
              )}
            >
              <PlayIcon className="h-3 w-3" aria-hidden />
              Practice {visibleRows.length === 1 ? 'this one' : `these ${visibleRows.length}`}
            </button>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            onClick={() => setFilters(EMPTY_PLAN_PROBLEM_FILTERS)}
            className={cn(
              'ml-auto inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-ink3 transition-colors hover:text-ink',
              chromeText.xs,
            )}
          >
            <XIcon className="h-3 w-3" aria-hidden />
            Clear filters
          </button>
        </div>
      ) : null}
      {visibleRows.length === 0 ? (
        <p className={cn('py-4 text-center text-ink3', chromeText.sm)}>
          No problems match these filters.
        </p>
      ) : groupMode !== 'flat' && groupedSections.length > 0 ? (
        <PlanGroupedSections
          sections={groupedSections}
          {...(activePlan
            ? { activePlanId: activePlan.id, activePlanTitle: activePlan.title }
            : {})}
          collapsedGroups={collapsedGroups}
          isMobile={isMobile}
          lockHold={lockHold}
          lockVerdictFor={lockVerdictFor}
          canOpenRow={canOpenRow}
          onToggleGroup={toggleGroupCollapsed}
          onToggleComplete={toggleComplete}
          onOpenProblem={openProblem}
          onRecordScope={recordScope}
          renderPracticeRail={(row) => (
            <PlanProblemPracticeRail
              itemId={row.id}
              item={row.item}
              title={row.title}
              completedLevels={row.item ? (gameProgress(row.item)?.completed ?? 0) : 0}
            />
          )}
        />
      ) : (
        <table className="w-full border-collapse text-left" aria-label="Session problems">
          <thead>
            <tr className="border-b border-edge">
              <th
                scope="col"
                className={cn(
                  'plan-problems-table__th w-8 py-1.5 pr-2 text-right font-medium text-ink3',
                  chromeText.xs,
                )}
              >
                #
              </th>
              <th
                scope="col"
                className={cn(
                  'plan-problems-table__th py-1.5 pr-2 font-medium text-ink3',
                  chromeText.xs,
                )}
              >
                Problem
              </th>
              {isMobile ? null : (
                <th
                  scope="col"
                  className={cn(
                    'plan-problems-table__th py-1.5 pr-2 font-medium text-ink3',
                    chromeText.xs,
                  )}
                >
                  <span className="sr-only">Practice</span>
                </th>
              )}
              {isMobile ? null : (
                <th
                  scope="col"
                  className={cn(
                    'plan-problems-table__th py-1.5 pr-2 font-medium text-ink3',
                    chromeText.xs,
                  )}
                >
                  Difficulty
                </th>
              )}
              <th
                scope="col"
                className={cn(
                  'plan-problems-table__th w-16 py-1.5 pr-2 text-center font-medium text-ink3',
                  chromeText.xs,
                )}
              >
                Done
              </th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.slice(0, visibleCount).map((row) => {
              const { id, item, position: index } = row;
              const isDone = row.done;
              const verdict = !item
                ? ({ locked: true, reason: 'plan' } as const)
                : lockVerdictFor(id);
              const lock = catalogLockPresentation(
                { ...(item ?? {}), kind: item?.kind ?? 'problem' },
                verdict,
                lockHold,
              );
              const title = row.title;
              // The open item carries the catalog id; a plan may hold an alias.
              const lastOpened = (item?.id ?? id) === activeItemId;

              return (
                <tr
                  key={id}
                  className={cn(
                    'plan-problems-table__row group border-b border-edge/50 transition-colors last:border-0',
                    'hover:bg-panel2/60',
                    isDone && 'opacity-60',
                  )}
                >
                  {/* Position */}
                  <td
                    className={cn(
                      'plan-problems-table__cell py-1.5 pr-2 text-right tabular-nums text-ink3',
                      chromeText.xs,
                    )}
                  >
                    {index + 1}
                  </td>

                  {/* Title + open button. `max-w-0` + `w-full` is the table idiom that
                    lets the title truncate instead of widening the table past the card. */}
                  <td className="plan-problems-table__cell w-full max-w-0 py-1.5 pr-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      {lock.locked ? (
                        <ContentLockChip
                          data-testid="plan-problems-lock"
                          unlock={lock.unlock}
                          itemKind={item?.kind ?? 'problem'}
                          className="shrink-0"
                        />
                      ) : null}
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => {
                          recordScope();
                          if (lock.locked) {
                            requestPlanProblemAccess(id, verdict.reason ?? 'plan');
                            return;
                          }
                          openProblem(id);
                        }}
                        className={cn(
                          'group/title flex min-w-0 items-center gap-1.5 text-left text-ink transition-colors hover:text-accent',
                          chromeText.sm,
                          isDone && 'line-through text-ink3',
                        )}
                        aria-label={`Open ${title}${lock.ariaSuffix}`}
                      >
                        <span className="truncate">{title}</span>
                        {lastOpened ? (
                          <span
                            className={cn(
                              'plan-problems-table__last shrink-0 rounded-full bg-accent/10 px-1.5 py-px font-semibold text-accent inline-block',
                              chromeText.xs,
                            )}
                          >
                            Last opened
                          </span>
                        ) : null}
                        {!lock.locked ? (
                          <ExternalLinkIcon className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover/title:opacity-60" />
                        ) : null}
                      </button>
                    </div>
                    {isMobile ? (
                      <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        {item?.difficulty ? <DifficultyChip difficulty={item.difficulty} /> : null}
                        <PlanProblemPracticeRail
                          itemId={id}
                          item={item}
                          title={title}
                          completedLevels={item ? (gameProgress(item)?.completed ?? 0) : 0}
                          compact
                        />
                      </div>
                    ) : null}
                  </td>

                  {/* Practice rail: company tags, Game Dojo, Recall */}
                  {isMobile ? null : (
                    <td className="plan-problems-table__cell py-1.5 pr-2">
                      <PlanProblemPracticeRail
                        itemId={id}
                        item={item}
                        title={title}
                        completedLevels={item ? (gameProgress(item)?.completed ?? 0) : 0}
                      />
                    </td>
                  )}

                  {/* Difficulty */}
                  {isMobile ? null : (
                    <td className="plan-problems-table__cell py-1.5 pr-2">
                      {item?.difficulty ? (
                        <DifficultyChip difficulty={item.difficulty} />
                      ) : (
                        <span className={cn('text-ink3', chromeText.xs)}>—</span>
                      )}
                    </td>
                  )}

                  {/* Done toggle */}
                  <td className="plan-problems-table__cell py-1.5 pr-2 text-center">
                    <Tooltip
                      label={
                        lock.locked
                          ? `Unlock ${title} to track completion`
                          : isDone
                            ? `Mark ${title} incomplete`
                            : `Mark ${title} complete`
                      }
                    >
                      <button
                        tabIndex={lock.locked ? -1 : 0}
                        type="button"
                        onClick={() => toggleComplete(id)}
                        disabled={lock.locked}
                        className="rounded-full text-ink3 transition-colors hover:text-good disabled:cursor-not-allowed disabled:opacity-40"
                        aria-pressed={isDone}
                        aria-label={
                          lock.locked
                            ? `Unlock ${title} to mark it complete`
                            : isDone
                              ? `Mark ${title} incomplete`
                              : `Mark ${title} complete`
                        }
                      >
                        {isDone ? (
                          <CheckCircle2Icon className="h-4 w-4 text-good" />
                        ) : (
                          <CircleIcon className="h-4 w-4" />
                        )}
                      </button>
                    </Tooltip>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {groupMode === 'flat' && visibleRows.length > visibleCount ? (
        <button
          tabIndex={0}
          type="button"
          className={cn(
            'plan-problems-table__more mt-2 w-full rounded-lg border border-edge py-2 text-ink2 hover:bg-panel2',
            chromeText.sm,
          )}
          onClick={() => setVisibleCount((n) => n + 80)}
        >
          Show more ({visibleRows.length - visibleCount} remaining)
        </button>
      ) : null}
    </div>
  );
}
