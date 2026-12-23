import { CheckIcon, Clock3Icon, CompassIcon, ZapIcon } from 'lucide-react';
import { Meter } from '@linearbits/design/components';
import type { TopicJourney } from '../learningInsights';
import { CityGuideMark } from '@/components/shared/CityGuideMark';
import { cityBadgeForCourse, districtState, type DistrictState } from './learnCityDistricts';
import './dashboard-city.css';
import { countLabel } from '@/lib/utils/plural';

const STATE_LABEL: Record<DistrictState, string> = {
  mastered: 'Complete',
  fading: 'Needs review',
  active: 'In progress',
  fresh: 'Unexplored',
};

const STATE_ICON: Record<DistrictState, typeof CheckIcon> = {
  mastered: CheckIcon,
  fading: Clock3Icon,
  active: ZapIcon,
  fresh: CompassIcon,
};

function cardLabel(journey: TopicJourney, due: number, state: DistrictState): string {
  const base = `${journey.title} — ${journey.completed} of ${journey.total} complete`;
  if (state === 'fading') {
    return `${base}, ${countLabel(due, 'review')} due. Open course map.`;
  }
  return `${base}. Open course map.`;
}

/** What deserves the learner's attention first when the list is capped. */
const STATE_RANK: Record<DistrictState, number> = {
  fading: 0,
  active: 1,
  fresh: 2,
  mastered: 3,
};

/**
 * The district map: every course in the catalog as a block of BigO City.
 * Data is exactly what topicJourneys already computes — this component adds
 * the guide layer and a state read (lit / fading / active / unexplored),
 * never its own progress arithmetic. Depth encodes state, matching the
 * elevation contract in theme.css: unexplored sits flat, fading carries the
 * warn edge, mastered holds the lit badge.
 *
 * Each card is one button with a complete aria-label; everything inside is
 * presentational by the button contract, so the Meter and icons never fight
 * the accessible name.
 */
export function DistrictMap({
  journeys,
  dueByCourse,
  onEnterMap,
  dense = false,
  limit,
}: {
  journeys: TopicJourney[];
  dueByCourse: Record<string, number>;
  onEnterMap: (courseId: string) => void;
  /** Row layout instead of cards. Layout ONLY — nothing stops being rendered. */
  dense?: boolean;
  /** Show only the first N after ranking by state; unset shows every district. */
  limit?: number;
}) {
  if (journeys.length === 0) return null;

  // Ranked before slicing, so a cap keeps what needs review rather than
  // whatever the catalog happened to list first.
  const shown =
    limit == null
      ? journeys
      : [...journeys]
          .sort(
            (a, b) =>
              STATE_RANK[districtState(a, dueByCourse[a.id] ?? 0)] -
              STATE_RANK[districtState(b, dueByCourse[b.id] ?? 0)],
          )
          .slice(0, limit);

  return (
    <ul className="city-districts" {...(dense ? { 'data-dense': 'true' } : {})}>
      {shown.map((journey) => {
        const due = dueByCourse[journey.id] ?? 0;
        const state = districtState(journey, due);
        const badge = cityBadgeForCourse(journey.id);
        const StateIcon = STATE_ICON[state];
        return (
          <li key={journey.id} className="city-districts__cell">
            <button
              tabIndex={0}
              type="button"
              className="city-district"
              data-state={state}
              aria-label={cardLabel(journey, due, state)}
              onClick={() => onEnterMap(journey.id)}
            >
              <span className="city-district__top">
                {badge ? <CityGuideMark guideId={badge.guideId} /> : null}
                <span className="city-district__names">
                  <span className="city-district__name">{journey.title}</span>
                  <span className="city-district__place">
                    {badge
                      ? `${badge.name} · ${badge.place}`
                      : // Districts hold readings and quizzes too, so "problems"
                        // named a narrower set than it counted.
                        countLabel(journey.total, 'step')}
                  </span>
                </span>
                {due > 0 ? <i className="city-district__pin" /> : null}
              </span>
              <span className="city-district__meter">
                <Meter
                  value={journey.completed}
                  max={Math.max(1, journey.total)}
                  tone={state === 'fading' ? 'warn' : 'good'}
                  height={5}
                  label={`${journey.title} progress`}
                />
              </span>
              <span className="city-district__foot">
                <span className="city-district__state" data-state={state}>
                  <StateIcon aria-hidden="true" />
                  {STATE_LABEL[state]}
                  {state === 'fading' ? ` · ${due} due` : ''}
                </span>
                <span className="city-district__count">
                  {journey.completed}/{journey.total}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Legend for the district map's state vocabulary — plain word first. */
export function DistrictLegend() {
  return (
    <p className="city-legend">
      <span>
        <CheckIcon aria-hidden="true" /> complete — nothing due
      </span>
      <span>
        <Clock3Icon aria-hidden="true" /> needs review
      </span>
      <span>
        <ZapIcon aria-hidden="true" /> in progress
      </span>
      <span>
        <CompassIcon aria-hidden="true" /> unexplored
      </span>
    </p>
  );
}
