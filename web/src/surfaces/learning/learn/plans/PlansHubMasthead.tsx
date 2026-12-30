import {
  ArrowDownRightIcon,
  ArrowRightIcon,
  Building2Icon,
  LayersIcon,
  TimerIcon,
} from 'lucide-react';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { PracticeIllustration } from './PracticeIllustration';

const views = [
  {
    id: 'companies',
    label: 'Companies',
    icon: Building2Icon,
    anchor: TOUR_ANCHORS.practiceCompanies,
  },
  { id: 'sets', label: 'Problem sets', icon: LayersIcon, anchor: TOUR_ANCHORS.practiceSets },
  { id: 'sessions', label: 'Sessions', icon: TimerIcon, anchor: TOUR_ANCHORS.practiceSession },
] as const;

export type PracticeView = (typeof views)[number]['id'];

export function PlansHubMasthead({
  view,
  onChange,
  hasCompanies,
  sessionCount,
  onOpenFree,
  onExplore,
}: {
  view: PracticeView;
  onChange: (view: PracticeView) => void;
  hasCompanies: boolean;
  sessionCount: number;
  onOpenFree?: (() => void) | undefined;
  onExplore: () => void;
}) {
  return (
    <>
      <header className="practice-intro" {...tourAnchor(TOUR_ANCHORS.practiceHeader)}>
        <div className="practice-intro__copy">
          <h1>
            Interview <em>practice</em>
          </h1>
          <p>
            Prepare for your target company, work through a LinearBits problem set, or build a drill
            for the time you have.
          </p>
          <div className="practice-intro__actions">
            {hasCompanies && (
              <button type="button" tabIndex={0} onClick={onExplore}>
                Explore companies <ArrowDownRightIcon aria-hidden />
              </button>
            )}
            {onOpenFree && (
              <button type="button" tabIndex={0} aria-haspopup="dialog" onClick={onOpenFree}>
                Free Practice Plan <ArrowRightIcon aria-hidden />
              </button>
            )}
          </div>
        </div>
        <PracticeIllustration />
      </header>
      <nav className="plans-hub__views" aria-label="Practice views">
        {views.map(({ id, label, icon: Icon, anchor }) =>
          id === 'companies' && !hasCompanies ? null : (
            <button
              key={id}
              type="button"
              tabIndex={0}
              aria-pressed={view === id}
              aria-controls={`practice-${id}`}
              onClick={(event) => {
                const nav = event.currentTarget.parentElement;
                const scroller = nav?.closest('.plans-hub__scroll');
                const docked =
                  nav &&
                  scroller &&
                  scroller.scrollTop > 0 &&
                  nav.getBoundingClientRect().top <= scroller.getBoundingClientRect().top + 1;
                onChange(id);
                if (docked)
                  requestAnimationFrame(() =>
                    document.getElementById(`practice-${id}`)?.scrollIntoView({ block: 'start' }),
                  );
              }}
              {...tourAnchor(anchor)}
            >
              <Icon aria-hidden />
              {label}
              {id === 'sessions' && sessionCount > 0 && <span aria-hidden>{sessionCount}</span>}
            </button>
          ),
        )}
      </nav>
    </>
  );
}
