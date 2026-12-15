import { ArrowRight, BookOpen, Loader2, Lock, Plus } from 'lucide-react';
import { DifficultyChip } from '@linearbits/design/components';
import { CompanyAvatar } from '@/components/shared/CompanyAvatar';
import type { Catalog } from '@/content/catalog';
import type { CatalogAccessVerdict } from '@/content/catalogLock';
import type { InterviewCompany } from '@/content/interviewCompanies';
import { countLabel } from '@/lib/utils/plural';
import type { PlanTemplateView } from '../data/planTemplatesApi';
import { planItemFallbackTitle } from '../planItemLabel';
import type { PlanItemsAccess } from '../planState/usePlanItemsAccess';
import { usePlanTemplateImpression } from '../usePlanTemplateImpression';
import './company-practice.css';

export function CompanyPracticeCard({
  template,
  company,
  existing,
  busy,
  disabled,
  access,
  catalog,
  verdictFor,
  onUse,
  onOpenProblem,
  onOpenPlaybook,
}: {
  template: PlanTemplateView;
  company: InterviewCompany;
  existing: boolean;
  busy: boolean;
  disabled: boolean;
  access: PlanItemsAccess;
  catalog: Pick<Catalog, 'getItem'>;
  verdictFor: (id: string) => CatalogAccessVerdict;
  onUse: (template: PlanTemplateView) => void;
  onOpenProblem: (template: PlanTemplateView, itemId: string) => void;
  onOpenPlaybook?: ((companyId: string) => void) | undefined;
}) {
  const impressionRef = usePlanTemplateImpression<HTMLButtonElement>(template.id);
  const { lockedCount, signInUnlocks } = access;
  const count = countLabel(template.problemCount, 'problem');
  const ActionIcon = busy ? Loader2 : existing ? ArrowRight : Plus;

  return (
    <>
      <div className="company-practice__header">
        <div className="company-practice__title" aria-live="polite">
          <CompanyAvatar company={company} size="lg" />
          <div>
            <h2>{company.name}</h2>
            <p>
              {count}
              {lockedCount > 0 && (
                <>
                  {' '}
                  · {lockedCount}{' '}
                  {signInUnlocks
                    ? lockedCount === 1
                      ? 'needs a free account'
                      : 'need a free account'
                    : 'locked'}
                </>
              )}
            </p>
          </div>
        </div>
        <div className="company-practice__actions">
          {onOpenPlaybook && (
            <button
              type="button"
              aria-label={`Explore ${company.name} interview loop playbook`}
              onClick={() => onOpenPlaybook(company.id)}
            >
              <BookOpen aria-hidden className="size-4" />
              Playbook
            </button>
          )}
          <button
            ref={impressionRef}
            type="button"
            className="company-practice__create"
            disabled={disabled || busy || template.problemCount === 0}
            aria-busy={busy}
            onClick={() => onUse(template)}
            aria-label={`Use plan: ${template.title} — ${count}${lockedCount ? `, ${lockedCount} locked` : ''}`}
          >
            <ActionIcon aria-hidden className={busy ? 'size-4 animate-spin' : 'size-4'} />
            {existing ? 'Open plan' : 'Create plan'}
          </button>
        </div>
      </div>
      <ol className="company-practice__problems" aria-label={`${company.name} problems`}>
        {template.itemIds.map((id, index) => {
          const item = catalog.getItem(id);
          const title = item?.title ?? planItemFallbackTitle(id);
          const verdict = item && verdictFor(id);
          const locked = !verdict || verdict.locked || verdict.reason !== undefined;
          const Icon = locked ? Lock : ArrowRight;
          return (
            <li key={id}>
              <button
                type="button"
                aria-label={`Open ${title}${locked ? ', locked' : ''}`}
                onClick={() => onOpenProblem(template, id)}
              >
                <span className="company-practice__number" aria-hidden>
                  {index + 1}
                </span>
                <span className="company-practice__name">{title}</span>
                {item?.difficulty && <DifficultyChip difficulty={item.difficulty} />}
                <Icon
                  aria-hidden
                  className={locked ? 'size-3.5 text-ink3' : 'size-4 text-accent'}
                />
              </button>
            </li>
          );
        })}
      </ol>
    </>
  );
}
