import {
  ArrowUpRightIcon,
  BookOpenIcon,
  CheckCircle2Icon,
  ListOrderedIcon,
  SearchIcon,
  XIcon,
} from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { CompanyAvatar } from '@/components/shared/CompanyAvatar';
import type { Catalog } from '@/content/catalog';
import { getInterviewCompany, INTERVIEW_COMPANIES } from '@/content/interviewCompanies';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { countLabel } from '@/lib/utils/plural';
import type { ProblemStat } from '@/store/persistence/progress';
import type { PlanTemplateView } from './data/planTemplatesApi';
import { CompanyCover } from './PracticeIllustration';
import { planItemFallbackTitle } from './planItemLabel';

export function ShelfHead({
  title,
  titleId,
  aside,
  description,
}: {
  title: string;
  titleId: string;
  aside?: ReactNode;
  description?: string;
}) {
  return (
    <div className="plans-hub__shelf-head">
      <div className="min-w-0">
        <h2 id={titleId}>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {aside}
    </div>
  );
}

export function CompanyShelf({
  templates,
  onSelect,
  catalog,
  progressStats,
  onOpenPlaybook,
  plansLocked,
}: {
  templates: readonly PlanTemplateView[];
  onSelect: (template: PlanTemplateView) => void;
  catalog: Pick<Catalog, 'getItem'>;
  progressStats: Readonly<Record<string, ProblemStat>>;
  plansLocked: boolean;
  onOpenPlaybook?: ((companyId: string) => void) | undefined;
}) {
  const searchId = useId();
  const [query, setQuery] = useState('');
  const companies = templates.flatMap((template) => {
    const company = getInterviewCompany(template.companyId ?? '');
    return company ? [{ company, template }] : [];
  });
  const templateCompanies = new Set(companies.map(({ company }) => company.id));
  const playbooks = onOpenPlaybook
    ? INTERVIEW_COMPANIES.filter((company) => !templateCompanies.has(company.id))
    : [];
  const matches = (name: string) =>
    name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  const filtered = companies.filter(({ company }) => matches(company.name));
  const playbookMatches = playbooks.filter((company) => matches(company.name));
  const resultCount = filtered.length + playbookMatches.length;
  return (
    <section className="practice-directory" aria-label="Practice by company">
      <ShelfHead
        titleId="company-collections-title"
        title="Company collections"
        description="Explore reported problems and interview rounds for the company you have in mind."
        aside={
          <label className="practice-directory__search" htmlFor={searchId}>
            <SearchIcon aria-hidden />
            <input
              type="search"
              id={searchId}
              name="company-filter"
              placeholder="Find a company"
              aria-label="Filter companies"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setQuery('');
              }}
            />
            {query && (
              <button
                type="button"
                tabIndex={0}
                aria-label="Clear company filter"
                onClick={() => setQuery('')}
              >
                <XIcon aria-hidden />
              </button>
            )}
          </label>
        }
      />
      {query.trim() && (
        <p className="practice-directory__count" role="status">
          {countLabel(resultCount, 'match', 'matches')}
        </p>
      )}
      <div className="practice-company-grid" role="group" aria-label="Choose a company">
        {filtered.map(({ company, template }) => {
          const index = INTERVIEW_COMPANIES.findIndex((item) => item.id === company.id);
          const solved = template.itemIds.filter((id) => {
            const stat = progressStats[canonicalItemId(id)] ?? progressStats[id];
            return stat && (stat.runPassed || stat.mastered || stat.correct > 0);
          }).length;
          const examples = template.itemIds
            .filter((_, i) => i === 0 || i === template.itemIds.length - 1)
            .map((id) => catalog.getItem(id)?.title || planItemFallbackTitle(id));
          return (
            <button
              className="practice-company"
              key={template.id}
              type="button"
              tabIndex={0}
              aria-label={company.name}
              aria-describedby={`practice-meta-${template.id}`}
              aria-haspopup="dialog"
              onClick={() => onSelect(template)}
              data-palette={index % 6}
            >
              <span className="practice-company__plate">
                <CompanyCover variant={index} />
                <CompanyAvatar company={company} size="lg" />
              </span>
              <span className="practice-company__body">
                <span className="practice-company__name">
                  {company.name}
                  <ArrowUpRightIcon aria-hidden />
                </span>
                {examples.length > 0 && (
                  <span className="practice-company__examples">{examples.join(' · ')}</span>
                )}
              </span>
              <span className="practice-company__foot" id={`practice-meta-${template.id}`}>
                <span>
                  <ListOrderedIcon aria-hidden />
                  {countLabel(template.problemCount, 'problem')}
                  {plansLocked ? ' · Pro' : ''}
                </span>
                {solved > 0 ? (
                  <span>
                    <CheckCircle2Icon aria-hidden />
                    {solved} solved
                  </span>
                ) : (
                  onOpenPlaybook && (
                    <span>
                      <BookOpenIcon aria-hidden />
                      {plansLocked ? 'Junior playbook' : 'Playbook'}
                    </span>
                  )
                )}
              </span>
            </button>
          );
        })}
        {playbookMatches.map((company) => (
          <button
            key={company.id}
            type="button"
            tabIndex={0}
            className="practice-playbook-link"
            aria-haspopup="dialog"
            aria-label={`Explore ${company.name} interview loop playbook`}
            onClick={() => onOpenPlaybook?.(company.id)}
          >
            <CompanyAvatar company={company} />
            <span>
              {company.name}
              <small>Interview playbook</small>
            </span>
            <ArrowUpRightIcon aria-hidden />
          </button>
        ))}
        {resultCount === 0 && (
          <div className="practice-directory__empty">
            <p>No companies match “{query.trim()}”.</p>
            <button type="button" tabIndex={0} onClick={() => setQuery('')}>
              Show all companies
            </button>
          </div>
        )}
      </div>
      <p className="practice-directory__note">
        Based on historical community reports. These collections are independent of the companies
        shown.
      </p>
    </section>
  );
}
