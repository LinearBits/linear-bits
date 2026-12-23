import { BookMarkedIcon } from 'lucide-react';
import { WorkspacePageHeader } from '@linearbits/design';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';

const views = [
  { id: 'companies', label: 'Companies', anchor: TOUR_ANCHORS.practiceCompanies },
  { id: 'sets', label: 'Problem sets', anchor: TOUR_ANCHORS.practiceSets },
  { id: 'sessions', label: 'Sessions', anchor: TOUR_ANCHORS.practiceSession },
] as const;

export type PracticeView = (typeof views)[number]['id'];

export function PlansHubMasthead({
  view,
  onChange,
  hasCompanies,
  sessionCount,
}: {
  view: PracticeView;
  onChange: (view: PracticeView) => void;
  hasCompanies: boolean;
  sessionCount: number;
}) {
  return (
    <div className="shrink-0" {...tourAnchor(TOUR_ANCHORS.practiceHeader)}>
      <WorkspacePageHeader
        className="plans-hub__masthead-bar"
        innerClassName="plans-hub__masthead-inner"
        icon={<BookMarkedIcon className="h-4 w-4" aria-hidden />}
        title="Practice"
        subtitle="Company playbooks, curated problem sets, and custom drill sessions"
        tabsLabel="Practice views"
        actions={
          <div className="plans-hub__views" role="group" aria-label="Practice views">
            {views.map(({ id, label, anchor }) =>
              id === 'companies' && !hasCompanies ? null : (
                <button
                  key={id}
                  type="button"
                  aria-pressed={view === id}
                  aria-controls={`practice-${id}`}
                  onClick={() => onChange(id)}
                  tabIndex={0}
                  {...tourAnchor(anchor)}
                >
                  {label}
                  {id === 'sessions' && sessionCount > 0 && <span aria-hidden>{sessionCount}</span>}
                </button>
              ),
            )}
          </div>
        }
      />
    </div>
  );
}
