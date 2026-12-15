import { ChevronDown, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { CompanyAvatar } from '@/components/shared/CompanyAvatar';
import { getInterviewCompany } from '@/content/interviewCompanies';
import type { Catalog } from '@/content/catalog';
import type { CatalogAccessVerdict } from '@/content/catalogLock';
import { studioChrome } from '@/shell/studioChrome';
import { CompanyPracticeCard } from './cards/CompanyPracticeCard';
import { findPlanIdFromTemplate, type PlanTemplateView } from './data/planTemplatesApi';
import type { PrepPlanSummary } from './data/prepPlansApi';
import type { PlanItemsAccess } from './planState/usePlanItemsAccess';

export function ShelfHead({
  eyebrow,
  title,
  titleId,
  aside,
}: {
  eyebrow: string;
  title: string;
  titleId: string;
  aside?: ReactNode;
}) {
  return (
    <div className="plans-hub__shelf-head">
      <div className="min-w-0">
        <span className={studioChrome.metaLabel}>{eyebrow}</span>
        <h2 id={titleId}>{title}</h2>
      </div>
      {aside}
    </div>
  );
}

export function CompanyShelf({
  templates,
  selection,
  onSelect,
  creatingTemplate,
  accessFor,
  catalog,
  verdictFor,
  plans,
  onUse,
  onOpenProblem,
  onOpenPlaybook,
}: {
  templates: readonly PlanTemplateView[];
  selection: string | null;
  onSelect: (id: string) => void;
  creatingTemplate: string | null;
  accessFor: (template: PlanTemplateView) => PlanItemsAccess;
  catalog: Pick<Catalog, 'getItem'>;
  verdictFor: (id: string) => CatalogAccessVerdict;
  plans: readonly PrepPlanSummary[];
  onUse: (template: PlanTemplateView) => void;
  onOpenProblem: (template: PlanTemplateView, itemId: string) => void;
  onOpenPlaybook?: ((companyId: string) => void) | undefined;
}) {
  const companies = templates.flatMap((template) => {
    const company = getInterviewCompany(template.companyId ?? '');
    return company ? [{ template, company }] : [];
  });
  const selected = companies.find(({ template }) => template.id === selection) ?? companies[0];
  if (!selected) return null;
  const { template, company } = selected;
  const existing = findPlanIdFromTemplate(
    plans.filter((plan) => plan.completedCount < plan.itemCount),
    template.id,
  );

  return (
    <section className="company-practice" aria-label="Practice by company">
      <div className="company-practice__list" role="group" aria-label="Choose a company">
        {companies.map(({ template: option, company: employer }) => (
          <button
            key={option.id}
            type="button"
            aria-label={employer.name}
            aria-pressed={option.id === template.id}
            onClick={() => onSelect(option.id)}
          >
            <CompanyAvatar company={employer} />
            {employer.name}
            {option.id === template.id && <ChevronRight aria-hidden className="ms-auto size-4" />}
          </button>
        ))}
      </div>
      <div className="company-practice__content">
        <label className="company-practice__picker">
          <CompanyAvatar company={company} />
          <select
            aria-label="Choose a company"
            value={template.id}
            onChange={(event) => onSelect(event.target.value)}
          >
            {companies.map(({ template: option, company: employer }) => (
              <option key={option.id} value={option.id}>
                {employer.name}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden className="size-4" />
        </label>
        <CompanyPracticeCard
          template={template}
          company={company}
          existing={Boolean(existing)}
          busy={creatingTemplate === template.id}
          disabled={creatingTemplate !== null}
          access={accessFor(template)}
          catalog={catalog}
          verdictFor={verdictFor}
          onUse={onUse}
          onOpenProblem={onOpenProblem}
          onOpenPlaybook={onOpenPlaybook}
        />
        <p className="company-practice__note">
          Based on historical community reports. These collections are independent of the companies
          shown.
        </p>
      </div>
    </section>
  );
}
