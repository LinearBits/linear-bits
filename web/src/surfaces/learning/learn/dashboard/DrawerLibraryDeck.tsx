import { CourseMapWidget } from './CourseMapWidget';
import { DashboardNotesWidget } from './DashboardNotesWidget';
import type { TopicJourney } from './learningInsights';

/**
 * "Your library" — the map of courses and the notes written along the way.
 * Bookmarks and tags live on the My Scratch page.
 * Reachable in one click, out of the way until asked for.
 *
 * Lazily mounted on first open, which keeps the notes store and the city
 * module off the first paint entirely.
 */
export default function DrawerLibraryDeck({
  journeys,
  cityDue,
  litDistricts,
  fadingDistricts,
  reviewCountsVisible,
  onEnterMap,
  onOpenProblem,
}: {
  journeys: TopicJourney[];
  cityDue: Record<string, number>;
  litDistricts: number;
  fadingDistricts: number;
  reviewCountsVisible: boolean;
  onEnterMap: (courseId?: string) => void;
  onOpenProblem: (id: string) => void;
}) {
  return (
    <>
      <CourseMapWidget
        journeys={journeys}
        cityDue={cityDue}
        litDistricts={litDistricts}
        fadingDistricts={fadingDistricts}
        reviewCountsVisible={reviewCountsVisible}
        onEnterMap={onEnterMap}
      />
      <DashboardNotesWidget onOpenProblem={onOpenProblem} />
    </>
  );
}
