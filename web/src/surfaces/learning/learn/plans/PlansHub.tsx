import { ArrowUpRightIcon, CompassIcon, LockIcon } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { useCatalog } from '@/content/catalogLive';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { navigateToAppUrl, replaceAppUrl } from '@/lib/navigation/appRoute';
import { closeOverlay, openOverlay } from '@/lib/navigation/overlayRoute';
import { useAppSearch } from '@/lib/navigation/useAppLocation';
import { useProgressStats } from '@/store/persistence/progress';
import { useDeviceLearnProfile } from '@/store/persistence/learnProfile';
import { normalizeLearningProfile } from '@/domain/learn/learnProfile';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { isPrepPlanArchived, type PrepPlan, type PrepPlanSummary } from './data/prepPlansApi';
import {
  isFreePracticeTemplate,
  usePlanTemplates,
  type PlanTemplateView,
} from './data/planTemplatesApi';
import { PlanArt } from './planArt';
import { planItemsAccessFor, type PlanItemsAccess } from './planState/usePlanItemsAccess';
import { PlansSessionQueue } from './PlansSessionQueue';
import { PlanTemplateCard } from './cards/PlanTemplateCard';
import { SessionBuilder } from './session/SessionBuilder';
import { MultiWeekScheduleBuilder } from './session/MultiWeekScheduleBuilder';
import { CustomListsShelf } from './CustomListsShelf';
import { countLabel } from '@/lib/utils/plural';
import { FreePracticeHero } from './FreePracticeHero';
import { FeaturePlanGate } from '@/surfaces/learning/learn/premium/FeaturePlanGate';
import { PracticeDetailSheet } from './PracticeDetailSheet';
import { PracticeTemplateSheet } from './PracticeTemplateSheet';
import { PlansHubMasthead, type PracticeView } from './PlansHubMasthead';
import { MockInterviewQuickLauncher } from './MockInterviewQuickLauncher';
import { CompanyShelf, ShelfHead } from './PlansHubShelves';
import './plans-hub.css';
import './practice-collections.css';

function practiceUrl(view: PracticeView) {
  const params = new URLSearchParams(location.search);
  params.set('practiceView', view);
  params.delete('practiceSet');
  return `${location.pathname}?${params}${location.hash}`;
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
  detailOpen = false,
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
  detailOpen?: boolean;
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
  const selectedTemplate = templates.find((template) => template.id === params.get('practiceSet'));
  const defaultView = !hasCompanies || prefersFundamentals || forMock ? 'sets' : 'companies';
  const templateView = selectedTemplate?.companyId ? 'companies' : 'sets';
  const requestedView = selectedView ?? (selectedTemplate ? templateView : defaultView);
  const view =
    requestedView === 'sets' || requestedView === 'sessions'
      ? requestedView
      : hasCompanies
        ? 'companies'
        : 'sets';
  const sheetTemplate =
    selectedTemplate && view === (selectedTemplate.companyId ? 'companies' : 'sets')
      ? selectedTemplate
      : null;
  const changeView = (next: PracticeView) => replaceAppUrl(practiceUrl(next));
  const selectTemplate = (template: PlanTemplateView) => {
    changeView(template.companyId ? 'companies' : 'sets');
    openOverlay('practiceSet', template.id);
  };
  const closeTemplate = () => {
    closeOverlay('practiceSet');
    if (!selectedView && view !== defaultView) changeView(view);
  };
  const exploreCompanies = () => {
    changeView('companies');
    requestAnimationFrame(() => {
      const section = document.getElementById('practice-companies');
      section?.focus({ preventScroll: true });
      section?.scrollIntoView({ block: 'start' });
    });
  };
  const [builder, setBuilder] = useState<'drill' | 'schedule' | null>(null);
  const { activePlans, archivedPlans } = useMemo(() => {
    const active: PrepPlanSummary[] = [];
    const archived: PrepPlanSummary[] = [];
    for (const plan of plans) (isPrepPlanArchived(plan) ? archived : active).push(plan);
    return { activePlans: active, archivedPlans: archived };
  }, [plans]);
  const finishBuilder =
    (action: (plan: PrepPlan) => void | Promise<void>) => async (plan: PrepPlan) => {
      await action(plan);
      setBuilder(null);
    };

  return (
    <section aria-label="Practice" className="plans-hub flex min-h-0 flex-1 flex-col">
      <div className="plans-hub__scroll min-h-0 flex-1">
        <div className="plans-hub__frame">
          <PlansHubMasthead
            view={view}
            onChange={changeView}
            onExplore={exploreCompanies}
            onOpenFree={freeTemplate ? () => selectTemplate(freeTemplate) : undefined}
            hasCompanies={hasCompanies}
            sessionCount={activePlans.length}
          />
          <MockInterviewQuickLauncher
            catalog={catalog}
            progressStats={progressStats}
            verdictFor={verdictFor}
          />
          {hasCompanies && (
            <div id="practice-companies" tabIndex={-1} hidden={view !== 'companies'}>
              <CompanyShelf
                templates={companyTemplates}
                plansLocked={plansLocked}
                onSelect={selectTemplate}
                catalog={catalog}
                progressStats={progressStats}
                onOpenPlaybook={onOpenCompanyLoop}
              />
            </div>
          )}

          <section
            id="practice-sessions"
            hidden={view !== 'sessions'}
            className="plans-hub__desk"
            aria-label="Your practice"
          >
            <ShelfHead
              title="Drill sessions"
              titleId="drill-sessions-title"
              description="Pick up a saved session or build a practice run around your time and topics."
            />
            {plansLocked ? (
              <div className="plans-session-gate flex w-full flex-col items-start gap-3">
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
                  onClick={() => (freeTemplate ? selectTemplate(freeTemplate) : changeView('sets'))}
                  className="text-sm font-medium text-accent underline"
                >
                  Open the Free Practice Plan
                </button>
              </div>
            ) : (
              <>
                <PlansSessionQueue
                  activePlans={activePlans}
                  archivedPlans={archivedPlans}
                  queueBusy={queueBusy}
                  freeTemplate={freeTemplate}
                  creatingTemplate={creatingTemplate}
                  loadFailed={loadFailed}
                  onRetryLoad={onRetryLoad}
                  onOpenPlan={onOpenPlan}
                  onStartPlan={onStartPlan}
                  onDeletePlan={onDeletePlan}
                  onArchivePlan={onArchivePlan}
                  onExploreFree={freeTemplate ? () => selectTemplate(freeTemplate) : undefined}
                />
                <div className="practice-session-actions">
                  <button
                    type="button"
                    tabIndex={0}
                    aria-haspopup="dialog"
                    onClick={() => setBuilder('drill')}
                  >
                    <PlanArt
                      artId="session-sprint"
                      animated={false}
                      accent="#c58348"
                      fit="contain"
                    />
                    <span>
                      <strong>Build a drill</strong>
                      <small>Choose a time budget and topics for today.</small>
                    </span>
                    <ArrowUpRightIcon aria-hidden />
                  </button>
                  <button
                    type="button"
                    tabIndex={0}
                    aria-haspopup="dialog"
                    onClick={() => setBuilder('schedule')}
                  >
                    <PlanArt
                      artId="linearbits-75"
                      animated={false}
                      accent="#9985b6"
                      fit="contain"
                    />
                    <span>
                      <strong>Plan a schedule</strong>
                      <small>Spread your problems across several weeks.</small>
                    </span>
                    <ArrowUpRightIcon aria-hidden />
                  </button>
                </div>
                <CustomListsShelf plans={templates} />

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
                onUse={selectTemplate}
              />
            ) : null}

            <section
              className="plans-hub__shelf plans-hub__starters"
              aria-labelledby="default-sets-title"
            >
              <ShelfHead
                title="LinearBits problem sets"
                description="Handpicked sequences for learning patterns and rehearsing interview questions."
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
                        onUse={selectTemplate}
                      />
                    ))}
              </div>
            </section>
          </div>
        </div>
      </div>
      {view === 'sessions' && builder && !plansLocked && !detailOpen && (
        <PracticeDetailSheet
          title={builder === 'drill' ? 'Build a drill' : 'Plan a schedule'}
          onClose={() => setBuilder(null)}
        >
          {builder === 'drill' ? (
            <SessionBuilder
              onPlanCreated={finishBuilder(onSessionPlanCreated)}
              onStartRun={finishBuilder(onSessionStartRun)}
            />
          ) : (
            <MultiWeekScheduleBuilder
              onPlanCreated={finishBuilder(onSessionPlanCreated)}
              onStartRun={finishBuilder(onSessionStartRun)}
              verdictFor={verdictFor}
            />
          )}
        </PracticeDetailSheet>
      )}
      {sheetTemplate && !detailOpen && (
        <PracticeTemplateSheet
          key={sheetTemplate.id}
          template={sheetTemplate}
          access={accessFor(sheetTemplate)}
          catalog={catalog}
          verdictFor={verdictFor}
          progressStats={progressStats}
          plans={activePlans}
          creatingTemplate={creatingTemplate}
          plansLocked={plansLocked}
          loading={queueBusy}
          onClose={closeTemplate}
          onUse={onUseTemplate}
          onOpenProblem={onOpenProblem}
          onStartPlan={onStartPlan}
          onOpenPlaybook={onOpenCompanyLoop}
          forMock={forMock}
        />
      )}
    </section>
  );
}
