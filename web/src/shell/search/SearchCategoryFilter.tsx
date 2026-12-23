import { ArrowLeftIcon } from 'lucide-react';
import type { KeyboardEvent } from 'react';
import type { SearchHitKind, SearchSection } from '@/lib/search';
import { cn } from '@/lib/utils/cn';

const scopes = {
  all: 'All',
  erp: 'ERP records',
  action: 'Actions',
  problem: 'Lessons & problems',
  course: 'Courses',
  jobs: 'Jobs',
  docs: 'Resources',
  practice: 'Practice',
  contacts: 'People & support',
} as const;

export type SearchScope = keyof typeof scopes;

const kindScope = {
  erp_customer: 'erp',
  erp_order: 'erp',
  erp_invoice: 'erp',
  erp_product: 'erp',
  erp_employee: 'erp',
  erp_ticket: 'erp',
  erp_document: 'erp',
  job_application: 'jobs',
  resume: 'jobs',
  company: 'jobs',
  problem: 'problem',
  course: 'course',
  glossary: 'docs',
  article: 'docs',
  knowledge: 'docs',
  category: 'docs',
  skill: 'docs',
  interview: 'practice',
  game: 'practice',
  room: 'practice',
  canvas: 'practice',
  plan: 'practice',
  person: 'contacts',
  ticket: 'contacts',
  booking: 'contacts',
  action: 'action',
  panel: 'action',
  effect: 'action',
} satisfies Record<SearchHitKind, Exclude<SearchScope, 'all'>>;

export function matchesSearchScope(scope: SearchScope, kind: SearchHitKind): boolean {
  return scope === 'all' || kindScope[kind] === scope;
}

function navigateFilters(event: KeyboardEvent<HTMLDivElement>) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  const buttons = Array.from(event.currentTarget.querySelectorAll('button'));
  const index = buttons.findIndex((button) => button === event.target);
  if (index < 0) return;
  event.preventDefault();
  const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
  const step = (event.key === 'ArrowLeft') === rtl ? 1 : -1;
  const next =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? buttons.length - 1
        : (index + step + buttons.length) % buttons.length;
  buttons[next]?.focus();
}

export function SearchCategoryFilter({
  sections,
  selected,
  onSelect,
}: {
  sections: readonly SearchSection[];
  selected: SearchScope;
  onSelect: (scope: SearchScope) => void;
}) {
  const counts = new Map<SearchScope, number>();
  for (const section of sections) {
    for (const hit of section.hits) {
      const scope = kindScope[hit.kind];
      counts.set(scope, (counts.get(scope) ?? 0) + 1);
      counts.set('all', (counts.get('all') ?? 0) + 1);
    }
  }
  if (selected !== 'all') {
    return (
      <div className="flex shrink-0 items-center gap-2 border-b border-edge bg-panel2/40 px-3 py-1">
        <button
          tabIndex={0}
          type="button"
          aria-label={`Search all categories. Current filter: ${scopes[selected]}`}
          onClick={() => onSelect('all')}
          className="inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-ink hover:bg-panel2 focus-visible:outline-2 pointer-coarse:min-h-11"
        >
          <ArrowLeftIcon aria-hidden="true" className="size-3.5 rtl:rotate-180" />
          {scopes[selected]}
        </button>
        <span className="text-xs text-ink3 tabular-nums">
          {counts.get(selected) ?? 0} of {counts.get('all') ?? 0}
        </span>
      </div>
    );
  }
  if (counts.size < 3) return null;
  return (
    <div
      className="flex shrink-0 items-center gap-1 overflow-x-auto overscroll-x-contain border-b border-edge px-2"
      onKeyDown={navigateFilters}
      role="group"
      aria-label="Filter results by category"
    >
      {(Object.keys(scopes) as SearchScope[]).map((scope) => {
        const count = counts.get(scope);
        if (!count) return null;
        return (
          <button
            tabIndex={0}
            key={scope}
            type="button"
            onClick={() => onSelect(scope)}
            aria-pressed={selected === scope}
            className={cn(
              'inline-flex min-h-9 shrink-0 items-center gap-1.5 border-b-2 px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 pointer-coarse:min-h-11',
              selected === scope
                ? 'border-current text-ink'
                : 'border-transparent text-ink2 hover:text-ink',
            )}
          >
            <span>{scopes[scope]}</span>
            <span className="rounded-md bg-panel2 px-1.5 text-[length:var(--fs-2xs)] tabular-nums">
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
