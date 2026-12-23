import { ChevronDownIcon, ChevronRightIcon, SearchIcon, XIcon } from 'lucide-react';
import { useId, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { CompanyAvatar } from '@/components/shared/CompanyAvatar';
import { getInterviewCompany, INTERVIEW_COMPANIES } from '@/content/interviewCompanies';
import type { Catalog } from '@/content/catalog';
import type { CatalogAccessVerdict } from '@/content/catalogLock';
import { canonicalItemId } from '@/lib/content/itemAliases';
import type { ProblemStat } from '@/store/persistence/progress';
import { studioChrome } from '@/shell/studioChrome';
import { CompanyPracticeCard } from './cards/CompanyPracticeCard';
import { findPlanIdFromTemplate, type PlanTemplateView } from './data/planTemplatesApi';
import type { PrepPlanSummary } from './data/prepPlansApi';
import type { PlanItemsAccess } from './planState/usePlanItemsAccess';

const EMPTY_PROGRESS: Readonly<Record<string, ProblemStat>> = {};
const SEARCH_THRESHOLD = 6;
const DISCLAIMER_COPY =
  'Based on historical community reports. These collections are independent of the companies shown.';

function isSolvedStat(stat: ProblemStat | undefined): boolean {
  return Boolean(stat && (stat.runPassed || stat.mastered || stat.correct > 0));
}

function countSolvedInTemplate(
  itemIds: readonly string[],
  progressStats: Readonly<Record<string, ProblemStat>>,
): number {
  let solved = 0;
  for (const id of itemIds) {
    if (isSolvedStat(progressStats[canonicalItemId(id)] ?? progressStats[id])) solved += 1;
  }
  return solved;
}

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
  progressStats = EMPTY_PROGRESS,
  plans,
  onUse,
  onOpenProblem,
  onOpenPlaybook,
  plansLocked = false,
}: {
  templates: readonly PlanTemplateView[];
  selection: string | null;
  onSelect: (id: string) => void;
  creatingTemplate: string | null;
  accessFor: (template: PlanTemplateView) => PlanItemsAccess;
  catalog: Pick<Catalog, 'getItem'>;
  verdictFor: (id: string) => CatalogAccessVerdict;
  progressStats?: Readonly<Record<string, ProblemStat>>;
  plans: readonly PrepPlanSummary[];
  onUse: (template: PlanTemplateView) => void;
  onOpenProblem: (template: PlanTemplateView, itemId: string) => void;
  onOpenPlaybook?: ((companyId: string) => void) | undefined;
  plansLocked?: boolean;
}) {
  const pickerId = useId();
  const searchId = useId();
  const [companyQuery, setCompanyQuery] = useState('');

  const companies = useMemo(
    () =>
      templates.flatMap((template) => {
        const company = getInterviewCompany(template.companyId ?? '');
        if (!company) return [];
        const solvedCount = countSolvedInTemplate(template.itemIds, progressStats);
        return [{ template, company, solvedCount }];
      }),
    [templates, progressStats],
  );

  const normalizedQuery = companyQuery.trim().toLocaleLowerCase();
  const filteredCompanies = useMemo(
    () =>
      normalizedQuery
        ? companies.filter(({ company }) =>
            company.name.toLocaleLowerCase().includes(normalizedQuery),
          )
        : companies,
    [companies, normalizedQuery],
  );

  const playbookOnlyCompanies = useMemo(() => {
    if (!onOpenPlaybook || companies.length <= 1) return [];
    const templateIds = new Set(companies.map(({ company }) => company.id));
    return INTERVIEW_COMPANIES.filter((employer) => !templateIds.has(employer.id));
  }, [companies, onOpenPlaybook]);

  const filteredPlaybookOnly = useMemo(
    () =>
      normalizedQuery
        ? playbookOnlyCompanies.filter((employer) =>
            employer.name.toLocaleLowerCase().includes(normalizedQuery),
          )
        : playbookOnlyCompanies,
    [playbookOnlyCompanies, normalizedQuery],
  );

  const totalListed = companies.length + playbookOnlyCompanies.length;
  const visibleListed = filteredCompanies.length + filteredPlaybookOnly.length;

  const selected = companies.find(({ template }) => template.id === selection) ?? companies[0];
  if (!selected) return null;
  const { template, company, solvedCount } = selected;
  const existing = findPlanIdFromTemplate(
    plans.filter((plan) => plan.completedCount < plan.itemCount),
    template.id,
  );
  const showSearch = totalListed > SEARCH_THRESHOLD;

  return (
    <section className="company-practice" aria-label="Practice by company">
      <aside className="company-practice__rail" aria-label="Companies directory">
        <div className="company-practice__rail-head">
          <span className="company-practice__rail-label">Companies</span>
          <span className="company-practice__rail-count">
            {normalizedQuery ? `${visibleListed}/${totalListed}` : totalListed}
          </span>
        </div>

        {showSearch && (
          <div className="company-practice__search">
            <SearchIcon aria-hidden className="size-3.5 shrink-0" />
            <input
              id={searchId}
              name="company-filter"
              type="search"
              value={companyQuery}
              onChange={(event) => setCompanyQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && companyQuery) {
                  event.stopPropagation();
                  setCompanyQuery('');
                }
              }}
              placeholder="Filter companies"
              aria-label="Filter companies"
            />
            {companyQuery && (
              <button
                tabIndex={0}
                type="button"
                className="company-practice__search-clear"
                aria-label="Clear company filter"
                onClick={() => setCompanyQuery('')}
              >
                <XIcon aria-hidden className="size-3" />
              </button>
            )}
          </div>
        )}

        <div className="company-practice__list" role="group" aria-label="Choose a company">
          {visibleListed === 0 ? (
            <div className="company-practice__list-empty">
              <p>No companies match &ldquo;{companyQuery.trim()}&rdquo;.</p>
              <button tabIndex={0} type="button" onClick={() => setCompanyQuery('')}>
                Show all companies
              </button>
            </div>
          ) : (
            <>
              {filteredCompanies.map(
                ({ template: option, company: employer, solvedCount: solved }) => {
                  const active = option.id === template.id;
                  return (
                    <button
                      tabIndex={0}
                      key={option.id}
                      type="button"
                      aria-label={employer.name}
                      aria-pressed={active}
                      style={{ '--company-color': employer.color } as CSSProperties}
                      onClick={() => onSelect(option.id)}
                    >
                      <CompanyAvatar company={employer} />
                      <span className="company-practice__list-name">{employer.name}</span>
                      <span
                        className={
                          solved > 0
                            ? 'company-practice__list-count is-started'
                            : 'company-practice__list-count'
                        }
                        aria-hidden
                      >
                        {solved > 0 ? `${solved}/${option.problemCount}` : option.problemCount}
                      </span>
                    </button>
                  );
                },
              )}

              {filteredPlaybookOnly.length > 0 && onOpenPlaybook && (
                <div className="company-practice__playbook-group">
                  <span className="company-practice__rail-sublabel">Playbook only</span>
                  {filteredPlaybookOnly.map((employer) => (
                    <button
                      tabIndex={0}
                      key={employer.id}
                      type="button"
                      className="company-practice__playbook-link"
                      aria-label={`Explore ${employer.name} interview loop playbook`}
                      style={{ '--company-color': employer.color } as CSSProperties}
                      onClick={() => onOpenPlaybook(employer.id)}
                    >
                      <CompanyAvatar company={employer} />
                      <span className="company-practice__list-name">{employer.name}</span>
                      <ChevronRightIcon aria-hidden className="size-3.5 shrink-0 opacity-50" />
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <p className="company-practice__note company-practice__note--rail">{DISCLAIMER_COPY}</p>
      </aside>

      <div className="company-practice__content">
        <label className="company-practice__picker" htmlFor={pickerId}>
          <CompanyAvatar company={company} />
          <select
            id={pickerId}
            name="company-practice-select"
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
          <ChevronDownIcon aria-hidden className="size-4" />
        </label>

        <CompanyPracticeCard
          key={template.id}
          template={template}
          company={company}
          existing={Boolean(existing)}
          busy={creatingTemplate === template.id}
          disabled={creatingTemplate !== null}
          access={accessFor(template)}
          catalog={catalog}
          verdictFor={verdictFor}
          progressStats={progressStats}
          solvedCount={solvedCount}
          onUse={onUse}
          onOpenProblem={onOpenProblem}
          onOpenPlaybook={onOpenPlaybook}
          plansLocked={plansLocked}
        />

        {playbookOnlyCompanies.length > 0 && onOpenPlaybook && (
          <div className="company-practice__mobile-playbooks">
            <span className="company-practice__rail-sublabel">Playbook only</span>
            <div className="company-practice__mobile-playbook-row">
              {playbookOnlyCompanies.map((employer) => (
                <button
                  tabIndex={0}
                  key={employer.id}
                  type="button"
                  className="company-practice__mobile-playbook-chip"
                  onClick={() => onOpenPlaybook(employer.id)}
                >
                  <CompanyAvatar company={employer} />
                  <span>{employer.name} playbook</span>
                  <ChevronRightIcon aria-hidden className="size-3.5 opacity-55" />
                </button>
              ))}
            </div>
          </div>
        )}

        <p className="company-practice__note company-practice__note--mobile">{DISCLAIMER_COPY}</p>
      </div>
    </section>
  );
}
