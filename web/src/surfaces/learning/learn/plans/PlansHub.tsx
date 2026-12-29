import {
  ArchiveIcon,
  BookMarkedIcon,
  CompassIcon,
  Loader2Icon,
  LockIcon,
  PlayIcon,
  SearchIcon,
} from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { useCatalog } from '@/content/catalogLive';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { navigateToAppUrl, replaceAppUrl } from '@/lib/navigation/appRoute';
import { useAppSearch } from '@/lib/navigation/useAppLocation';
import { useProgressStats } from '@/store/persistence/progress';
import { useDeviceLearnProfile } from '@/store/persistence/learnProfile';
import { normalizeLearningProfile } from '@/domain/learn/learnProfile';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { studioChrome } from '@/shell/studioChrome';
import { isPrepPlanArchived, type PrepPlan, type PrepPlanSummary } from './data/prepPlansApi';
import {
  isFreePracticeTemplate,
  usePlanTemplates,
  type PlanTemplateView,
} from './data/planTemplatesApi';
import { PlanArt } from './planArt';
import { planItemsAccessFor, type PlanItemsAccess } from './planState/usePlanItemsAccess';
import { PlanCard } from './cards/PlanCard';
import { PlanTemplateCard } from './cards/PlanTemplateCard';
import { SessionBuilder } from './session/SessionBuilder';
import { MultiWeekScheduleBuilder } from './session/MultiWeekScheduleBuilder';
import { CustomListsShelf } from './CustomListsShelf';
import { countLabel } from '@/lib/utils/plural';
import { FreePracticeHero } from './FreePracticeHero';
import { FeaturePlanGate } from '@/surfaces/learning/learn/premium/FeaturePlanGate';
import { PlansHubMasthead } from './PlansHubMasthead';
import { CompanyShelf, ShelfHead } from './PlansHubShelves';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import './plans-hub.css';

const SESSION_PREVIEW_COUNT = 5;
type ProgressFilter = 'all' | 'new' | 'started' | 'complete';

function progressState(plan: PrepPlanSummary): Exclude<ProgressFilter, 'all'> {
  if (plan.itemCount <= 0 || plan.completedCount <= 0) return 'new';
  return plan.completedCount >= plan.itemCount ? 'complete' : 'started';
}

function updatePracticeView(key: 'practiceSet' | 'practiceView', value: string | null) {
  const params = new URLSearchParams(location.search);
  if (value) params.set(key, value);
  else params.delete(key);
  const query = params.toString();
  replaceAppUrl(`${location.pathname}${query ? `?${query}` : ''}${location.hash}`);
}

export function PlansHub({
  loading,
  plans,
  loadFailed = false,
  onRetryLoad,
  fetching,
  creatingTemplate,
  onUseTemplate,
  onOpenPlan,
  onStartPlan,
  onDeletePlan,
  onArchivePlan,
  onSessionPlanCreated,
  onSessionStartRun,
  onOpenCompanyLoop,
  onOpenProblem,
  studyTools,
  plansLocked = false,
}: {
  loading: boolean;
  plans: PrepPlanSummary[];
  /** The last summaries fetch failed. An empty list is not "no sessions". */
  loadFailed?: boolean;
  onRetryLoad?: () => void;
  fetching: boolean;
  creatingTemplate: string | null;
  onUseTemplate: (template: PlanTemplateView, stage?: 'overview') => void;
  onOpenPlan: (planId: string) => void;
  onStartPlan: (planId: string) => void;
  onDeletePlan: (planId: string) => void;
  /** Archive (true) or restore (false). Archived sessions leave the queue, never deleted. */
  onArchivePlan?: ((planId: string, archived: boolean) => void) | undefined;
  onSessionPlanCreated: (plan: PrepPlan) => void | Promise<void>;
  onSessionStartRun: (plan: PrepPlan) => void | Promise<void>;
  onOpenProblem: (template: PlanTemplateView, itemId: string) => void;
  onOpenCompanyLoop?: ((companyId: string) => void) | undefined;
  studyTools?: ReactNode;
  /** True when the viewer lacks the `plans` entitlement (Free Practice & Junior loops stay open). */
  plansLocked?: boolean;
}) {
  const { templates, loading: templatesLoading } = usePlanTemplates();
  // One catalog + viewer verdict for the whole hub: every card used to open its
  // own copy of the ~30-hook verdict chain, so a tokens or entitlements tick
  // re-ran a dozen verdicts per card across twenty cards.
  const { catalog } = useCatalog();
  const verdictFor = useCatalogItemVerdict();
  const progressStats = useProgressStats();
  const accessFor = useMemo(() => {
    const cache = new WeakMap<PlanTemplateView, PlanItemsAccess>();
    return (template: PlanTemplateView): PlanItemsAccess => {
      let access = cache.get(template);
      if (!access) {
        access = planItemsAccessFor(template.itemIds, catalog, verdictFor);
        cache.set(template, access);
      }
      return access;
    };
  }, [catalog, verdictFor]);
  // Auth/session settle should not blank the whole hub — show shell immediately and
  // keep the prep-queue spinner while identity or summaries are still resolving.
  const queueBusy = loading || fetching;
  const freeTemplate = templates.find(isFreePracticeTemplate) ?? null;
  // Pulled out of the grid, not just promoted above it — two cards for the same
  // plan would read as two different plans.
  const companyTemplates = templates.filter((template) => template.companyId);
  const gridTemplates = templates.filter(
    (template) => !isFreePracticeTemplate(template) && !template.companyId,
  );
  const params = new URLSearchParams(useAppSearch());
  const selectedView = params.get('practiceView');
  const forMock = params.get('mock') === '1';
  const deviceProfile = useDeviceLearnProfile();
  const learnerProfile = useMemo(
    () => normalizeLearningProfile(deviceProfile.profile),
    [deviceProfile.profile],
  );
  const prefersFundamentals =
    (learnerProfile.goal === 'first' || learnerProfile.goal === 'curious') &&
    !learnerProfile.targetCompanyId &&
    !learnerProfile.interviewDate;
  const hasCompanies = companyTemplates.length > 0;
  const view =
    selectedView === 'sessions'
      ? 'sessions'
      : selectedView === 'companies'
        ? hasCompanies
          ? 'companies'
          : 'sets'
        : selectedView === 'sets' || !hasCompanies || prefersFundamentals || plansLocked
          ? 'sets'
          : 'companies';
  const [sessionQuery, setSessionQuery] = useState('');
  const [progressFilter, setProgressFilter] = useState<ProgressFilter>('all');
  const [visibleSessionCount, setVisibleSessionCount] = useState(SESSION_PREVIEW_COUNT);
  // Archived sessions leave the working queue but stay one click away under
  // Archived, where they can be opened or restored.
  const [showArchived, setShowArchived] = useState(false);
  const { activePlans, archivedPlans } = useMemo(() => {
    const active: PrepPlanSummary[] = [];
    const archived: PrepPlanSummary[] = [];
    for (const plan of plans) (isPrepPlanArchived(plan) ? archived : active).push(plan);
    return { activePlans: active, archivedPlans: archived };
  }, [plans]);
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
    <section aria-label="Practice" className="plans-hub flex min-h-0 flex-1 flex-col">
      <PlansHubMasthead
        view={view}
        onChange={(next) =>
          updatePracticeView(
            'practiceView',
            next === 'companies' && !prefersFundamentals ? null : next,
          )
        }
        hasCompanies={hasCompanies}
        sessionCount={activePlans.length}
      />
      <div className="plans-hub__scroll min-h-0 flex-1">
        <div className="plans-hub__frame">
          {hasCompanies && (
            <div id="practice-companies" hidden={view !== 'companies'}>
              <CompanyShelf
                templates={companyTemplates}
                selection={params.get('practiceSet')}
                onSelect={(id) => updatePracticeView('practiceSet', id)}
                creatingTemplate={creatingTemplate}
                accessFor={accessFor}
                catalog={catalog}
                verdictFor={verdictFor}
                progressStats={progressStats}
                plans={activePlans}
                onUse={onUseTemplate}
                onOpenProblem={onOpenProblem}
                onOpenPlaybook={onOpenCompanyLoop}
                plansLocked={plansLocked}
              />
            </div>
          )}

          <section
            id="practice-sessions"
            hidden={view !== 'sessions'}
            className="plans-hub__desk"
            aria-label="Your practice"
          >
            {plansLocked ? (
              <div className="mx-auto flex w-full max-w-xl flex-col items-start gap-3 py-6">
                <FeaturePlanGate
                  feature="plans"
                  variant="inline"
                  title="Custom sessions and saved plans come with Pro"
                  lede="Build custom drill sessions, multi-week schedules, and saved study plans with Pro. The 24-problem Free Practice Plan and Junior company playbooks stay open."
                >
                  {null}
                </FeaturePlanGate>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => updatePracticeView('practiceView', 'sets')}
                  className="text-sm font-medium text-accent underline"
                >
                  Open the Free Practice Plan
                </button>
              </div>
            ) : (
              <>
                <SessionBuilder
                  onPlanCreated={onSessionPlanCreated}
                  onStartRun={onSessionStartRun}
                />
                <MultiWeekScheduleBuilder
                  onPlanCreated={onSessionPlanCreated}
                  onStartRun={onSessionStartRun}
                  verdictFor={verdictFor}
                />
                <CustomListsShelf plans={templates} />

                <section
                  className="plans-hub__queue studio-surface-card"
                  aria-labelledby="plans-queue-title"
                  {...tourAnchor(TOUR_ANCHORS.practiceQueue)}
                >
                  <div className="studio-surface-card__head">
                    <div>
                      <span className={studioChrome.metaLabel}>prep queue</span>
                      <h2 id="plans-queue-title">Your sessions</h2>
                    </div>
                    {queueBusy ? (
                      <Loader2Icon className="h-3.5 w-3.5 animate-spin text-ink3" />
                    ) : queuePlans.length > 0 ? (
                      <span
                        className={cn('font-mono tabular-nums text-ink3', chromeText.xs)}
                        role="status"
                      >
                        {filtering ? `${matchingSessions.length} of ` : ''}
                        {countLabel(
                          queuePlans.length,
                          showArchived ? 'archived session' : 'session',
                        )}
                      </span>
                    ) : (
                      <BookMarkedIcon className="h-3.5 w-3.5 text-accent" />
                    )}
                  </div>
                  <div className="plans-hub__queue-body studio-surface-card__body">
                    {!queueBusy && plans.length === 0 ? (
                      <div className="plans-hub__empty">
                        <div className="plans-hub__empty-art">
                          <PlanArt
                            artId="empty"
                            animated={false}
                            className="absolute inset-0 h-full w-full"
                          />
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
                                  onClick={() => onUseTemplate(freeTemplate)}
                                  disabled={
                                    creatingTemplate !== null || freeTemplate.problemCount === 0
                                  }
                                  className="plans-hub__empty-cta"
                                >
                                  {creatingTemplate === freeTemplate.id ? (
                                    <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden />
                                  ) : (
                                    <PlayIcon className="h-3.5 w-3.5" aria-hidden />
                                  )}
                                  Start with the free set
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
                              title={
                                showArchived ? 'Back to your sessions' : 'Show archived sessions'
                              }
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
                                onClick={() =>
                                  setVisibleSessionCount((count) => count + SESSION_PREVIEW_COUNT)
                                }
                                className={cn(
                                  'w-full rounded-lg border border-edge py-2 text-ink2 hover:bg-panel2',
                                  chromeText.sm,
                                )}
                              >
                                Show more sessions ({matchingSessions.length - visibleSessionCount}{' '}
                                remaining)
                              </button>
                            ) : null}
                            {visibleSessionCount > SESSION_PREVIEW_COUNT ? (
                              <button
                                tabIndex={0}
                                type="button"
                                onClick={() => setVisibleSessionCount(SESSION_PREVIEW_COUNT)}
                                className={cn(
                                  'w-full py-1.5 text-ink3 hover:text-ink',
                                  chromeText.sm,
                                )}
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

                {studyTools ? <div className="plans-hub__tools">{studyTools}</div> : null}
              </>
            )}
          </section>

          <div
            id="practice-sets"
            hidden={view !== 'sets'}
            className="plans-hub__catalog"
            role="region"
            aria-label="Start practicing"
          >
            {freeTemplate ? (
              <FreePracticeHero
                template={freeTemplate}
                busy={creatingTemplate === freeTemplate.id}
                disabled={creatingTemplate !== null}
                access={accessFor(freeTemplate)}
                forMock={forMock}
                onUse={forMock ? (template) => onUseTemplate(template, 'overview') : onUseTemplate}
              />
            ) : null}

            <section
              className="plans-hub__shelf plans-hub__starters"
              aria-labelledby="default-sets-title"
            >
              <ShelfHead
                eyebrow="curated sets"
                title="Default sets"
                titleId="default-sets-title"
                aside={
                  <div className="flex items-center gap-2">
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => navigateToAppUrl('/learn/map?view=roadmap')}
                      className="inline-flex items-center gap-1 rounded-lg border border-accent/30 bg-accent/8 px-2.5 py-1 text-xs font-semibold text-accent transition hover:bg-accent/15"
                    >
                      <CompassIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      Skill Roadmap
                    </button>
                    {plansLocked ? (
                      <span
                        className="inline-flex items-center gap-1 rounded-full border border-edge bg-panel2 px-2 py-0.5 text-[length:var(--fs-2xs)] font-semibold text-ink2"
                        data-testid="default-sets-pro-badge"
                      >
                        <LockIcon className="h-2.5 w-2.5 text-accent" aria-hidden />
                        Pro
                      </span>
                    ) : null}
                    {gridTemplates.length > 0 ? (
                      <span className={cn('font-mono tabular-nums text-ink3', chromeText.xs)}>
                        {countLabel(gridTemplates.length, 'set')}
                      </span>
                    ) : null}
                  </div>
                }
              />
              <div className="plan-art-grid">
                {templatesLoading && gridTemplates.length === 0
                  ? [0, 1, 2, 3, 4].map((i) => (
                      <div key={i} className="plan-art-skeleton" aria-hidden />
                    ))
                  : gridTemplates.map((template, i) => (
                      <PlanTemplateCard
                        key={template.id}
                        template={template}
                        index={i}
                        busy={creatingTemplate === template.id}
                        disabled={creatingTemplate !== null}
                        access={accessFor(template)}
                        plansLocked={plansLocked}
                        onUse={onUseTemplate}
                      />
                    ))}
              </div>
            </section>
          </div>
        </div>
      </div>
    </section>
  );
}
