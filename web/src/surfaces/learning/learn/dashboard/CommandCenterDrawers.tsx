import { Suspense, useMemo, useState } from 'react';
import { countLabel } from '@/lib/utils/plural';
import { useBookmarkCount } from '@/store/persistence/bookmarks';
import { useWrittenNoteCount } from '@/store/persistence/notes';
import { useLearnDeckPrefs, type LearnDrawerId } from '@/store/user-prefs/learnDeckPrefs';
import { censusLine } from './learningCommandCenterModel';
import type { TopicJourney } from './learningInsights';
import type { DashboardAggregates } from './useDashboardAggregates';
import type { ProgressionView } from '@/hooks/useProgression';
import { preloadableLazy } from '@/shell/preloadableLazy';
import { LearnDrawer } from './widgets/LearnDrawer';

const DrawerProgressDeck = preloadableLazy(() =>
  import('./DrawerProgressDeck').then((module) => module.default),
);
const DrawerLibraryDeck = preloadableLazy(() =>
  import('./DrawerLibraryDeck').then((module) => module.default),
);

interface CommandCenterDrawersProps {
  activityDays: Record<string, number>;
  streak: number;
  progression: ProgressionView;
  journeys: TopicJourney[];
  aggregates: DashboardAggregates;
  onEnterMap: (courseId?: string) => void;
  onOpenProblem: (id: string, options?: { stage?: string }) => void;
}

/** The two folds below the open widgets: "Your progress" and "Your library". */
export function CommandCenterDrawers({
  activityDays,
  streak,
  progression,
  journeys,
  aggregates,
  onEnterMap,
  onOpenProblem,
}: CommandCenterDrawersProps) {
  // Drawer chrome, per device. `everOpened` latches so a drawer that has been
  // opened once keeps its deck mounted — re-closing should not throw away the
  // heatmap and re-fetch it on the next open.
  const [deckPrefs, setDrawerOpen] = useLearnDeckPrefs();
  const [everOpened, setEverOpened] = useState<Record<LearnDrawerId, boolean>>(() => ({
    progress: deckPrefs.open.includes('progress'),
    library: deckPrefs.open.includes('library'),
  }));
  const toggleDrawer = (id: LearnDrawerId, open: boolean) => {
    if (open) setEverOpened((current) => (current[id] ? current : { ...current, [id]: true }));
    setDrawerOpen(id, open);
  };

  // Census lines: what a CLOSED drawer still tells you. Built here because the
  // decks inside are not mounted until first open and could not report.
  const savedCount = useBookmarkCount();
  // Same rule as the notes panel inside this drawer: an erased note leaves an
  // empty entry behind, which must not count as a note.
  const noteCount = useWrittenNoteCount();
  const activeDayCount = useMemo(
    () => Object.values(activityDays).filter((count) => count > 0).length,
    [activityDays],
  );
  const progressCensus = censusLine([
    activeDayCount > 0 ? countLabel(activeDayCount, 'active day') : '',
    `Level ${progression.level}`,
    progression.badges.length > 0
      ? `${progression.earnedCount}/${progression.badges.length} badges`
      : '',
  ]);
  const libraryCensus = censusLine([
    journeys.length > 0
      ? `${aggregates.litDistricts}/${countLabel(journeys.length, 'district')} complete`
      : '',
    savedCount > 0 ? countLabel(savedCount, 'saved') : '',
    noteCount > 0 ? countLabel(noteCount, 'note') : '',
  ]);

  return (
    <>
      <LearnDrawer
        id="progress"
        title="Your progress"
        census={progressCensus}
        open={deckPrefs.open.includes('progress')}
        onToggle={(next) => toggleDrawer('progress', next)}
        onIntent={() => void DrawerProgressDeck.preload()}
      >
        {everOpened.progress ? (
          <Suspense fallback={null}>
            <DrawerProgressDeck
              activityDays={activityDays}
              streak={streak}
              progression={progression}
            />
          </Suspense>
        ) : null}
      </LearnDrawer>

      <LearnDrawer
        id="library"
        title="Your library"
        census={libraryCensus}
        open={deckPrefs.open.includes('library')}
        onToggle={(next) => toggleDrawer('library', next)}
        onIntent={() => void DrawerLibraryDeck.preload()}
      >
        {everOpened.library ? (
          <Suspense fallback={null}>
            <DrawerLibraryDeck
              journeys={journeys}
              cityDue={aggregates.cityDue}
              litDistricts={aggregates.litDistricts}
              fadingDistricts={aggregates.fadingDistricts}
              reviewCountsVisible={aggregates.reviewCountsVisible}
              onEnterMap={onEnterMap}
              onOpenProblem={onOpenProblem}
            />
          </Suspense>
        ) : null}
      </LearnDrawer>
    </>
  );
}
