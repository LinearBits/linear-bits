import { useEffect } from 'react';
import { recordEngagement } from '@/lib/analytics/engagement';
import { ArrowLeft, BookMarked, Loader2, Play, Shuffle, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { Meter, Tooltip } from '@linearbits/design/components';
import { chromeText } from '@/shell/chromeUi';
import { studioChrome } from '@/shell/studioChrome';
import { usePlan } from './PlanContext';
import { PlanProblemsTable } from './PlanProblemsTable';
import { usePlanReachable } from './usePlanReachable';
import { PlanCompanyTags } from './cards/PlanCompanyTags';
import { OrbitButton } from '@/surfaces/learning/learn/orbit/OrbitButton';
import { companyForPlanTemplate } from './data/companyPlanTemplates';
import { PlanDetailStudyTools } from './PlanDetailStudyTools';
import { PlanPacingLine } from './PlanPacingLine';
import { PlanPrintActions } from './PlanPrintActions';
import { PlanDetailCompanyLoopBar } from './companyLoops/PlanDetailCompanyLoopBar';
import type { CompanyLoopLevel } from '@/platform/api/companyLoopsApi';
import { AddToBoardButton } from '@/components/shared/surfaceSlots';
import { LocalSaveNotice } from '@/shell/auth/LocalSaveNotice';
import { SaveToAccountHint } from '@/shell/SaveToAccountHint';
import { useAuthOptional } from '@/platform/session/authContext';
import { useWorkspaceNavigation } from '@/store/workspace';
import {
  practiceSessionFor,
  recordPracticePagerScope,
  shufflePracticeOrder,
} from './practicePagerScope';

// ─── Plan detail view ─────────────────────────────────────────────────────────

export function PlanDetailView({
  onBack,
  onDelete,
  onStart,
  onOpenCompanyLoop,
}: {
  onBack: () => void;
  onDelete: () => void;
  onStart: () => void;
  onOpenCompanyLoop?: ((companyId: string, level?: CompanyLoopLevel) => void) | undefined;
}) {
  const { activePlan, itemIds, completed, saving } = usePlan();
  const planId = activePlan?.id;
  useEffect(() => {
    if (planId) recordEngagement('plan_viewed', { section: 'plans', planId });
  }, [planId]);
  const auth = useAuthOptional();
  // A guest's plan lives on this device only. Said once auth has settled so the
  // notice does not flash in and out for a learner who is in fact signed in.
  const deviceOnly =
    auth !== null && !auth.loading && !(Boolean(auth.userId) && auth.isAnonymous === false);
  const { unreachableIds, reachable } = usePlanReachable();
  const { openProblem } = useWorkspaceNavigation();

  if (!activePlan) return null;

  // A shuffled pass: same set, random walk — recall without the plan's order
  // as a cue. ←/→, the sidebar and the dialogs follow the shuffled order.
  const shufflePractice = () => {
    const order = shufflePracticeOrder(itemIds);
    // The navigator's "Skip done" survives a reshuffle, as its own Shuffle keeps it.
    const todoOnly = practiceSessionFor(activePlan.id)?.todoOnly;
    const first =
      (todoOnly ? order.find((id) => !unreachableIds.has(id) && !completed.has(id)) : undefined) ??
      order.find((id) => !unreachableIds.has(id));
    if (!first) return;
    recordPracticePagerScope({
      planId: activePlan.id,
      title: activePlan.title,
      itemIds: order,
      shuffled: true,
      todoOnly,
    });
    openProblem(first);
  };

  const pct = reachable.pct;
  const allDone = reachable.total > 0 && reachable.completed === reachable.total;
  const hasLockedItems = reachable.total < itemIds.length;
  const planCompany = companyForPlanTemplate(activePlan.sourceTemplateId);

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <header className="flex h-12 shrink-0 items-center gap-2.5 border-b border-edge bg-panel px-4 sm:px-6">
        <Tooltip label="Back to Practice" side="bottom">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Practice"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-[var(--radius)] border border-edge bg-panel2 text-ink3 transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </Tooltip>

        <span
          aria-hidden="true"
          className="grid h-7 w-7 shrink-0 place-items-center rounded-[var(--radius)] border border-edge bg-panel2 text-accent [&>svg]:h-3.5 [&>svg]:w-3.5"
        >
          <BookMarked />
        </span>

        <div className="min-w-0 flex-1">
          <h1
            id="plan-detail-title"
            className="truncate text-base font-semibold leading-tight text-ink"
          >
            {activePlan.title}
          </h1>
          <span className={cn('block truncate', studioChrome.metaLabel)}>
            Practice
            {saving && (
              <Loader2 className="ml-1 inline h-2.5 w-2.5 animate-spin" aria-hidden="true" />
            )}
          </span>
        </div>

        <AddToBoardButton
          compact
          entity={{ kind: 'app', type: 'plan', id: activePlan.id, title: activePlan.title }}
        />

        {/* A plan is one learner's; the thing everyone shares is the template it
            came from, so the orbit hangs off that and a freehand plan has none. */}
        {activePlan.sourceTemplateId ? (
          <OrbitButton
            entityType="plan_template"
            entityId={activePlan.sourceTemplateId}
            title={activePlan.title}
          />
        ) : null}
      </header>

      {/* Body */}
      <section
        aria-labelledby="plan-detail-title"
        className="flex min-h-0 flex-1 flex-col overflow-auto"
      >
        <div className="plan-detail__body mx-auto flex w-full max-w-3xl flex-col gap-2.5 px-3 py-3">
          {deviceOnly ? (
            <LocalSaveNotice feature="your plan" className="!px-0 !py-0" />
          ) : (
            <SaveToAccountHint source="plan-detail" what="this plan" />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <PlanCompanyTags flush itemIds={itemIds} preferredCompanyId={planCompany?.id} />
            <PlanPrintActions medium />
          </div>

          {planCompany && onOpenCompanyLoop ? (
            <PlanDetailCompanyLoopBar
              companyId={planCompany.id}
              onOpenPlaybook={onOpenCompanyLoop}
            />
          ) : null}

          <PlanDetailStudyTools />

          <section className="studio-surface-card">
            <div className="studio-surface-card__head">
              <div>
                <span className={studioChrome.metaLabel}>session sequence</span>
                <h2>Problems</h2>
              </div>
              {itemIds.length > 0 ? (
                <div className="flex min-w-0 max-w-[14rem] flex-1 flex-col items-end gap-1 pl-3">
                  <span className={cn('tabular-nums text-ink3', chromeText.xs)}>
                    {reachable.total === 0
                      ? 'Every problem is locked'
                      : `${reachable.completed}/${reachable.total}${hasLockedItems ? ' available' : ''} · ${pct}%`}
                  </span>
                  <Meter
                    value={reachable.completed}
                    max={reachable.total}
                    tone={allDone ? 'good' : 'accent'}
                    label="Plan progress"
                    height={4}
                  />
                  <PlanPacingLine
                    startedAt={activePlan.createdAt}
                    updatedAt={activePlan.updatedAt}
                    itemIds={itemIds}
                    completed={completed}
                    excluded={unreachableIds}
                  />
                </div>
              ) : null}
            </div>
            <div className="studio-surface-card__body">
              <PlanProblemsTable />
            </div>
          </section>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onStart}
              disabled={itemIds.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-[var(--accent-contrast)] shadow-theme-sm transition hover:opacity-90 disabled:opacity-40"
            >
              <Play className="h-3.5 w-3.5" />
              Start run
            </button>
            <Tooltip label="Practise the set in a random order" side="top">
              <button
                type="button"
                onClick={shufflePractice}
                disabled={reachable.total === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-edge px-3 py-1.5 text-sm font-medium text-ink2 transition hover:bg-panel2 hover:text-ink disabled:opacity-40"
              >
                <Shuffle className="h-3.5 w-3.5" />
                Shuffle
              </button>
            </Tooltip>
            <button
              type="button"
              onClick={onDelete}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-edge px-3 py-1.5 text-sm font-medium text-ink3 transition hover:border-bad/50 hover:bg-panel2 hover:text-bad"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete session
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
