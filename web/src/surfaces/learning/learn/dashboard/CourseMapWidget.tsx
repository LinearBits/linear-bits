import { lazy, Suspense } from 'react';
import { MapIcon as MapIcon } from 'lucide-react';
import { plural } from '@/lib/utils/plural';
import { LearnWidget } from './widgets/LearnWidget';
import type { TopicJourney } from './learningInsights';

// Kept off the boot graph: the city module pulls the guide portraits and the
// district stylesheet, and neither is needed to paint the first screen.
const DistrictMap = lazy(() =>
  import('./city/DistrictMap').then((module) => ({ default: module.DistrictMap })),
);
const DistrictLegend = lazy(() =>
  import('./city/DistrictMap').then((module) => ({ default: module.DistrictLegend })),
);

/** How many districts the widget shows before deferring to the atlas. */
const VISIBLE_DISTRICTS = 5;

/**
 * Every course as a district, ranked so what needs review is what you see.
 *
 * The map used to render all ~24 as full cards — four columns by six rows,
 * a whole screen of the page's tallest chrome. Dense rows carry the same
 * reading in a fraction of the height, and the atlas is one click away for
 * the rest.
 */
export function CourseMapWidget({
  journeys,
  cityDue,
  litDistricts,
  fadingDistricts,
  /** False unless reviews are actually visible to this learner: "0 need
      review" is a claim the page was never allowed to check. */
  reviewCountsVisible,
  onEnterMap,
}: {
  journeys: TopicJourney[];
  cityDue: Record<string, number>;
  litDistricts: number;
  fadingDistricts: number;
  reviewCountsVisible: boolean;
  onEnterMap: (courseId?: string) => void;
}) {
  const openMap = (
    <button
      tabIndex={0}
      type="button"
      className="lw-btn"
      data-weight="ghost"
      onClick={() => onEnterMap()}
    >
      <MapIcon aria-hidden="true" />
      Open map
    </button>
  );

  if (journeys.length === 0) {
    return (
      <LearnWidget
        id="map"
        title="Course map"
        action={openMap}
        teach="Open the atlas to see every course and topic."
      />
    );
  }

  const hidden = journeys.length - VISIBLE_DISTRICTS;

  return (
    <LearnWidget
      id="map"
      title="Course map"
      {...(reviewCountsVisible
        ? {
            stat: `${litDistricts} complete · ${fadingDistricts} ${plural(
              fadingDistricts,
              'needs review',
              'need review',
            )}`,
          }
        : { stat: `${litDistricts} complete` })}
      action={openMap}
    >
      <Suspense fallback={null}>
        <DistrictMap
          journeys={journeys}
          dueByCourse={cityDue}
          onEnterMap={(courseId) => onEnterMap(courseId)}
          dense
          limit={VISIBLE_DISTRICTS}
        />
      </Suspense>
      {hidden > 0 ? (
        <button
          tabIndex={0}
          type="button"
          className="lw-btn"
          data-weight="ghost"
          onClick={() => onEnterMap()}
        >
          +{hidden} more {plural(hidden, 'district', 'districts')}
        </button>
      ) : null}
      {/* The legend is vocabulary, not a reading: it earns a disclosure, not a
          permanent strip under every visit. */}
      <details className="lw__legend">
        <summary>What the states mean</summary>
        <Suspense fallback={null}>
          <DistrictLegend />
        </Suspense>
      </details>
    </LearnWidget>
  );
}
