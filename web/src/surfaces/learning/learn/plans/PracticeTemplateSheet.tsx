import { ArrowRightIcon, LockIcon, PlayIcon } from 'lucide-react';
import type { Catalog } from '@/content/catalog';
import type { CatalogAccessVerdict } from '@/content/catalogLock';
import { getInterviewCompany } from '@/content/interviewCompanies';
import type { ProblemStat } from '@/store/persistence/progress';
import { CompanyPracticeCard, resolveRowProgress } from './cards/CompanyPracticeCard';
import {
  findPlanIdFromTemplate,
  isFreePracticeTemplate,
  type PlanTemplateView,
} from './data/planTemplatesApi';
import { isPrepPlanArchived, type PrepPlanSummary } from './data/prepPlansApi';
import { PlanArt } from './planArt';
import { planItemFallbackTitle } from './planItemLabel';
import type { PlanItemsAccess } from './planState/usePlanItemsAccess';
import { PracticeDetailSheet } from './PracticeDetailSheet';

export function PracticeTemplateSheet({
  template,
  access,
  catalog,
  verdictFor,
  progressStats,
  plans,
  creatingTemplate,
  loading,
  plansLocked,
  forMock,
  onClose,
  onUse,
  onStartPlan,
  onOpenProblem,
  onOpenPlaybook,
}: {
  template: PlanTemplateView;
  access: PlanItemsAccess;
  catalog: Pick<Catalog, 'getItem'>;
  verdictFor: (id: string) => CatalogAccessVerdict;
  progressStats: Readonly<Record<string, ProblemStat>>;
  plans: readonly PrepPlanSummary[];
  creatingTemplate: string | null;
  loading: boolean;
  plansLocked: boolean;
  forMock: boolean;
  onClose: () => void;
  onUse: (template: PlanTemplateView, stage?: 'overview') => void;
  onStartPlan: (id: string) => void;
  onOpenProblem: (template: PlanTemplateView, itemId: string) => void;
  onOpenPlaybook?: ((companyId: string) => void) | undefined;
}) {
  const company = getInterviewCompany(template.companyId ?? '');
  const free = isFreePracticeTemplate(template);
  const gated = plansLocked && !free;
  const savedId = findPlanIdFromTemplate(
    plans.filter(
      (plan) => free || (!isPrepPlanArchived(plan) && plan.completedCount < plan.itemCount),
    ),
    template.id,
  );
  const openIds = template.itemIds.filter((id) => {
    const verdict = verdictFor(id);
    return catalog.getItem(id) && !verdict.locked && !verdict.reason;
  });
  const solvedCount = template.itemIds.filter(
    (id) => resolveRowProgress(id, progressStats) === 'solved',
  ).length;
  const nextId =
    openIds.find((id) => resolveRowProgress(id, progressStats) !== 'solved') ??
    openIds[0] ??
    template.itemIds[0];
  const mock = free && forMock;
  const enter = () => {
    if (mock) return onUse(template, 'overview');
    if (free || gated) return onUse(template);
    if (savedId) return onStartPlan(savedId);
    if (nextId) onOpenProblem(template, nextId);
  };
  const label = mock
    ? 'Use this set for a mock interview'
    : gated
      ? 'Unlock with Pro'
      : savedId || solvedCount > 0
        ? 'Continue practice'
        : 'Start practice';
  const Icon = gated ? LockIcon : savedId ? ArrowRightIcon : PlayIcon;
  const showNext = !gated && !free && !savedId && nextId;

  return (
    <PracticeDetailSheet
      title={company ? 'Company problem set' : 'LinearBits problem set'}
      onClose={onClose}
      footer={
        <>
          <div className="practice-detail-sheet__next">
            {showNext ? (
              <>
                <span>Up next</span>
                <strong>{catalog.getItem(nextId)?.title ?? planItemFallbackTitle(nextId)}</strong>
              </>
            ) : (
              <strong>{template.title}</strong>
            )}
          </div>
          <button
            type="button"
            tabIndex={0}
            className="practice-detail-sheet__start"
            disabled={loading || creatingTemplate !== null || !template.itemIds.length}
            onClick={enter}
          >
            <Icon aria-hidden size={15} />
            {label}
          </button>
        </>
      }
    >
      <div className="practice-set-sheet">
        <div className="practice-set-sheet__art">
          <PlanArt
            artId={template.id}
            accent={company?.color ?? template.accent ?? 'var(--accent)'}
            fit="contain"
            animated={false}
          />
        </div>
        <div className="company-practice practice-set-sheet__collection">
          <CompanyPracticeCard
            key={template.id}
            template={template}
            company={company}
            existing={Boolean(savedId)}
            busy={creatingTemplate === template.id}
            disabled={loading || creatingTemplate !== null}
            access={access}
            catalog={catalog}
            verdictFor={verdictFor}
            progressStats={progressStats}
            solvedCount={solvedCount}
            onUse={onUse}
            onOpenProblem={onOpenProblem}
            onOpenPlaybook={onOpenPlaybook}
            plansLocked={gated}
          />
        </div>
      </div>
    </PracticeDetailSheet>
  );
}
