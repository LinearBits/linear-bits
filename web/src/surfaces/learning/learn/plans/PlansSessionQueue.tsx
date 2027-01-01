import { ArchiveIcon, BookMarkedIcon, Loader2Icon, PlayIcon, SearchIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { chromeText } from '@/shell/chromeUi';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { PlanCard } from './cards/PlanCard';
import { isPrepPlanArchived, type PrepPlanSummary } from './data/prepPlansApi';
import type { PlanTemplateView } from './data/planTemplatesApi';
import { PlanArt } from './planArt';

const SESSION_PREVIEW_COUNT = 5;
type ProgressFilter = 'all' | 'new' | 'started' | 'complete';

function progressState(plan: PrepPlanSummary): Exclude<ProgressFilter, 'all'> {
  if (plan.itemCount <= 0 || plan.completedCount <= 0) return 'new';
  return plan.completedCount >= plan.itemCount ? 'complete' : 'started';
}

export function PlansSessionQueue({
  activePlans,
  archivedPlans,
  queueBusy,
  freeTemplate,
  creatingTemplate,
  loadFailed,
  onRetryLoad,
  onOpenPlan,
  onStartPlan,
  onDeletePlan,
  onArchivePlan,
  onExploreFree,
}: {
  activePlans: PrepPlanSummary[];
  archivedPlans: PrepPlanSummary[];
  queueBusy: boolean;
  freeTemplate: PlanTemplateView | null;
  creatingTemplate: string | null;
  loadFailed: boolean;
  onRetryLoad?: (() => void) | undefined;
  onOpenPlan: (id: string) => void;
  onStartPlan: (id: string) => void;
  onDeletePlan: (id: string) => void;
  onArchivePlan?: ((id: string, archived: boolean) => void) | undefined;
  onExploreFree?: (() => void) | undefined;
}) {
  const [sessionQuery, setSessionQuery] = useState('');
  const [progressFilter, setProgressFilter] = useState<ProgressFilter>('all');
  const [visibleSessionCount, setVisibleSessionCount] = useState(SESSION_PREVIEW_COUNT);
  // Archived sessions leave the working queue but stay one click away under
  // Archived, where they can be opened or restored.
  const [showArchived, setShowArchived] = useState(false);
  const queueTotals = useMemo(() => {
    let done = 0;
    let total = 0;
    for (const plan of activePlans) {
      done += Math.min(plan.completedCount, plan.itemCount);
      total += plan.itemCount;
    }
    return { done, total };
  }, [activePlans]);
  const queuePlans = showArchived ? archivedPlans : activePlans;
  const matchingSessions = useMemo(() => {
    const query = sessionQuery.trim().toLocaleLowerCase();
    return queuePlans.filter(
      (plan) =>
        (progressFilter === 'all' || progressState(plan) === progressFilter) &&
        plan.title.toLocaleLowerCase().includes(query),
    );
  }, [queuePlans, sessionQuery, progressFilter]);
  const filtering = !!sessionQuery.trim() || progressFilter !== 'all';
  return (
    <section
      className="plans-hub__queue studio-surface-card"
      aria-labelledby="plans-queue-title"
      {...tourAnchor(TOUR_ANCHORS.practiceQueue)}
    >
      <div className="studio-surface-card__head">
        <div>
          <h2 id="plans-queue-title">Your sessions</h2>
        </div>
        {queueBusy ? (
          <Loader2Icon className="h-3.5 w-3.5 animate-spin text-ink3" />
        ) : queuePlans.length > 0 ? (
          <span className={cn('font-mono tabular-nums text-ink3', chromeText.xs)} role="status">
            {filtering ? `${matchingSessions.length} of ` : ''}
            {countLabel(queuePlans.length, showArchived ? 'archived session' : 'session')}
          </span>
        ) : (
          <BookMarkedIcon className="h-3.5 w-3.5 text-accent" />
        )}
      </div>
      <div className="plans-hub__queue-body studio-surface-card__body">
        {!queueBusy && activePlans.length === 0 && archivedPlans.length === 0 ? (
          <div className="plans-hub__empty">
            <div className="plans-hub__empty-art">
              <PlanArt artId="empty" animated={false} className="absolute inset-0 h-full w-full" />
            </div>
            <div>
              {loadFailed ? (
                <>
                  <p className="font-semibold text-ink">Couldn't load your sessions</p>
                  <p className={cn('mt-1 text-ink3', chromeText.sm)}>
                    The queue didn't load. Try again.
                  </p>
                  <button
                    tabIndex={0}
                    type="button"
                    className="mt-2 rounded-lg border border-edge px-2.5 py-1 text-sm font-medium text-ink"
                    onClick={onRetryLoad}
                  >
                    Retry
                  </button>
                </>
              ) : (
                <>
                  <p className="font-semibold text-ink">No sessions yet</p>
                  <p className={cn('mt-1 text-ink3', chromeText.sm)}>
                    Build a session, or start a curated set to track progress.
                  </p>
                  {freeTemplate ? (
                    // The one start that needs no choosing, offered where a
                    // newcomer's eye lands first: their empty queue.
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => onExploreFree?.()}
                      disabled={creatingTemplate !== null || freeTemplate.problemCount === 0}
                      className="plans-hub__empty-cta"
                    >
                      {creatingTemplate === freeTemplate.id ? (
                        <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden />
                      ) : (
                        <PlayIcon className="h-3.5 w-3.5" aria-hidden />
                      )}
                      Explore the free set
                    </button>
                  ) : null}
                </>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="plans-hub__filters">
              <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-edge bg-panel2 px-2.5 py-1.5 text-ink3 focus-within:border-accent">
                <SearchIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="sr-only">Find a session</span>
                <input
                  id="plans-session-search"
                  name="session-search"
                  type="search"
                  value={sessionQuery}
                  onChange={(event) => {
                    setSessionQuery(event.target.value);
                    setVisibleSessionCount(SESSION_PREVIEW_COUNT);
                  }}
                  placeholder="Find a session"
                  className={cn(
                    'min-w-0 w-full bg-transparent text-ink outline-none',
                    chromeText.sm,
                  )}
                />
              </label>
              <select
                id="plans-session-progress-filter"
                name="session-progress"
                aria-label="Filter sessions by progress"
                value={progressFilter}
                onChange={(event) => {
                  setProgressFilter(event.target.value as ProgressFilter);
                  setVisibleSessionCount(SESSION_PREVIEW_COUNT);
                }}
              >
                <option value="all">All progress</option>
                <option value="new">Not started</option>
                <option value="started">In progress</option>
                <option value="complete">Completed</option>
              </select>
              {archivedPlans.length > 0 || showArchived ? (
                <button
                  tabIndex={0}
                  type="button"
                  aria-pressed={showArchived}
                  onClick={() => {
                    setShowArchived((open) => !open);
                    setVisibleSessionCount(SESSION_PREVIEW_COUNT);
                  }}
                  title={showArchived ? 'Back to your sessions' : 'Show archived sessions'}
                  data-testid="plans-filter-archived"
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 transition',
                    showArchived
                      ? 'border-accent bg-accent/10 text-ink'
                      : 'border-edge text-ink3 hover:bg-panel2 hover:text-ink',
                    chromeText.xs,
                  )}
                >
                  <ArchiveIcon className="h-3.5 w-3.5" aria-hidden />
                  Archived
                  <span className="font-mono tabular-nums">{archivedPlans.length}</span>
                </button>
              ) : null}
            </div>
            {filtering ? (
              <button
                tabIndex={0}
                type="button"
                className="plans-hub__reset"
                onClick={() => {
                  setSessionQuery('');
                  setProgressFilter('all');
                  setVisibleSessionCount(SESSION_PREVIEW_COUNT);
                }}
              >
                Clear session filters
              </button>
            ) : null}
            {matchingSessions.length === 0 ? (
              <p className={cn('py-4 text-center text-ink3', chromeText.sm)}>
                {progressFilter !== 'all'
                  ? 'No sessions match these filters.'
                  : sessionQuery.trim()
                    ? 'No sessions match your search.'
                    : showArchived
                      ? 'No archived sessions.'
                      : 'No active sessions. Archived sessions stay under Archived.'}
              </p>
            ) : (
              <>
                <div className="plans-hub__queue-list">
                  {matchingSessions.slice(0, visibleSessionCount).map((plan, i) => (
                    <PlanCard
                      key={plan.id}
                      plan={plan}
                      index={i}
                      layout="row"
                      onOpen={() => onOpenPlan(plan.id)}
                      onStart={() => onStartPlan(plan.id)}
                      onDelete={() => onDeletePlan(plan.id)}
                      onArchive={
                        onArchivePlan
                          ? () => onArchivePlan(plan.id, !isPrepPlanArchived(plan))
                          : undefined
                      }
                    />
                  ))}
                </div>
                {matchingSessions.length > visibleSessionCount ? (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => setVisibleSessionCount((count) => count + SESSION_PREVIEW_COUNT)}
                    className={cn(
                      'w-full rounded-lg border border-edge py-2 text-ink2 hover:bg-panel2',
                      chromeText.sm,
                    )}
                  >
                    Show more sessions ({matchingSessions.length - visibleSessionCount} remaining)
                  </button>
                ) : null}
                {visibleSessionCount > SESSION_PREVIEW_COUNT ? (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => setVisibleSessionCount(SESSION_PREVIEW_COUNT)}
                    className={cn('w-full py-1.5 text-ink3 hover:text-ink', chromeText.sm)}
                  >
                    Show fewer sessions
                  </button>
                ) : null}
              </>
            )}
            {!showArchived && queueTotals.total > 0 ? (
              <div className="plans-hub__queue-total">
                <div className="flex items-baseline justify-between gap-2">
                  <span>Across your sessions</span>
                  <span className="font-mono tabular-nums text-ink2">
                    {queueTotals.done}/{queueTotals.total} solved
                  </span>
                </div>
                <div className="plans-hub__queue-bar" aria-hidden>
                  <span
                    style={{
                      width: `${(queueTotals.done / queueTotals.total) * 100}%`,
                    }}
                  />
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
