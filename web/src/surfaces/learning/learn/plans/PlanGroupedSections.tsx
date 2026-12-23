import { CheckCircle2Icon, ChevronDownIcon, CircleIcon, PlayIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { DifficultyChip } from '@linearbits/design/components';
import type { CatalogAccessVerdict } from '@/content/catalogLock';
import type { Item } from '@/content/types';
import { cn } from '@/lib/utils/cn';
import {
  catalogLockPresentation,
  ContentLockChip,
  type LockHold,
} from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { requestPlanProblemAccess } from './planProblemAccessRequest';
import type { PlanProblemRow } from './planProblemFilters';
import { refreshPracticePagerScope } from './practicePagerScope';

export type GroupedTableRow = PlanProblemRow & { item: Item | undefined };

export interface PlanGroupedSection {
  readonly key: string;
  readonly label: string;
  readonly meta?: string | undefined;
  readonly rows: readonly GroupedTableRow[];
  readonly done: number;
}

export function PlanGroupedSections({
  sections,
  activePlanId,
  activePlanTitle,
  collapsedGroups,
  isMobile,
  lockHold,
  lockVerdictFor,
  canOpenRow,
  onToggleGroup,
  onToggleComplete,
  onOpenProblem,
  onRecordScope,
  renderPracticeRail,
}: {
  sections: readonly PlanGroupedSection[];
  activePlanId?: string;
  activePlanTitle?: string;
  collapsedGroups: ReadonlySet<string>;
  isMobile: boolean;
  lockHold: LockHold;
  lockVerdictFor: (itemId: string) => CatalogAccessVerdict;
  canOpenRow: (row: GroupedTableRow) => boolean;
  onToggleGroup: (key: string) => void;
  onToggleComplete: (id: string) => void;
  onOpenProblem: (id: string) => void;
  onRecordScope: () => void;
  renderPracticeRail: (row: GroupedTableRow) => ReactNode;
}) {
  const runtime = useAppRuntime();
  return (
    <div data-testid="plan-grouped-sections" className="space-y-2.5">
      {sections.map((section) => {
        const collapsed = collapsedGroups.has(section.key);
        const pct =
          section.rows.length > 0 ? Math.round((section.done / section.rows.length) * 100) : 0;
        const sectionFirstOpen =
          section.rows.find((r) => !r.done && canOpenRow(r)) ?? section.rows.find(canOpenRow);
        return (
          <section
            key={section.key}
            className="overflow-hidden rounded-xl border border-edge bg-panel"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 bg-panel2/60 px-3 py-2">
              <button
                tabIndex={0}
                type="button"
                aria-expanded={!collapsed}
                onClick={() => onToggleGroup(section.key)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <ChevronDownIcon
                  className={cn(
                    'h-3.5 w-3.5 shrink-0 text-ink3 transition-transform',
                    collapsed && '-rotate-90',
                  )}
                  aria-hidden="true"
                />
                <span className="truncate text-xs font-semibold text-ink">{section.label}</span>
                <span className="font-mono text-[11px] tabular-nums text-ink2">
                  {section.done}/{section.rows.length}
                </span>
                {section.meta ? (
                  <span className="font-mono text-[10px] text-ink3">{section.meta}</span>
                ) : null}
              </button>
              <div className="flex shrink-0 items-center gap-2">
                <div
                  className="h-1.5 w-16 overflow-hidden rounded-full bg-studio"
                  aria-hidden="true"
                >
                  <div
                    className={cn(
                      'h-full rounded-full transition-all',
                      pct === 100 ? 'bg-good' : 'bg-accent',
                    )}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                {sectionFirstOpen ? (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => {
                      if (activePlanId && activePlanTitle) {
                        refreshPracticePagerScope({
                          planId: activePlanId,
                          title: `${activePlanTitle} · ${section.label}`,
                          itemIds: section.rows.map((r) => r.id),
                        });
                      }
                      onOpenProblem(sectionFirstOpen.item?.id ?? sectionFirstOpen.id);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-edge bg-panel px-2 py-0.5 text-[11px] font-medium text-ink2 transition hover:border-accent/50 hover:text-ink"
                  >
                    <PlayIcon className="h-2.5 w-2.5" aria-hidden="true" />
                    Start
                  </button>
                ) : null}
              </div>
            </div>
            {!collapsed ? (
              <ul className="divide-y divide-edge/60">
                {section.rows.map((row) => {
                  const { id, item, done: isDone } = row;
                  const verdict = !item
                    ? ({ locked: true, reason: 'plan' } as const)
                    : lockVerdictFor(id);
                  const lock = catalogLockPresentation(
                    { ...(item ?? {}), kind: item?.kind ?? 'problem' },
                    verdict,
                    lockHold,
                  );
                  return (
                    <li
                      key={id}
                      className="flex items-center gap-2.5 px-3 py-2 text-xs hover:bg-panel2/40"
                    >
                      <button
                        tabIndex={lock.locked ? -1 : 0}
                        type="button"
                        onClick={() => onToggleComplete(id)}
                        disabled={lock.locked}
                        aria-pressed={isDone}
                        aria-label={
                          isDone ? `Mark ${row.title} incomplete` : `Mark ${row.title} complete`
                        }
                        className="shrink-0 text-ink3 transition hover:text-good disabled:opacity-40"
                      >
                        {isDone ? (
                          <CheckCircle2Icon className="h-4 w-4 text-good" />
                        ) : (
                          <CircleIcon className="h-4 w-4" />
                        )}
                      </button>
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => {
                          if (lock.locked || !item) {
                            requestPlanProblemAccess(id, verdict.reason ?? 'plan', runtime);
                            return;
                          }
                          onRecordScope();
                          onOpenProblem(item.id);
                        }}
                        className="flex min-w-0 flex-1 items-center gap-1.5 text-left font-medium text-ink hover:text-accent"
                      >
                        {lock.locked ? (
                          <ContentLockChip
                            unlock={lock.unlock}
                            itemKind={item?.kind ?? 'problem'}
                            hold={lockHold}
                            iconOnly
                            className="shrink-0"
                          />
                        ) : null}
                        <span className={cn('truncate', isDone && 'line-through opacity-70')}>
                          {row.title}
                        </span>
                      </button>
                      {!isMobile ? renderPracticeRail(row) : null}
                      {item?.difficulty ? <DifficultyChip difficulty={item.difficulty} /> : null}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
