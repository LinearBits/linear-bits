import { memo, type CSSProperties } from 'react';
import { Gamepad2Icon } from 'lucide-react';
import type { Difficulty } from '@/content/types';
import { cn } from '@/lib/utils/cn';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import type { LibraryProgressSummary } from '@/store/study/studioLibraryRows';

const DIFFICULTIES: readonly Difficulty[] = ['Easy', 'Medium', 'Hard'];

function share(part: number, whole: number): CSSProperties {
  const pct = whole > 0 ? Math.round((part / whole) * 100) : 0;
  return { '--library-share': `${pct}%` } as CSSProperties;
}

/**
 * Where the learner stands in the current course/topic/search scope. The
 * difficulty meters double as the Difficulty filter, so the question "how many
 * Hards are left?" is one click from the list of them.
 */
export const LibraryProgressStrip = memo(function LibraryProgressStrip({
  summary,
  noun,
  activeDifficulty,
  onPickDifficulty,
  showGames,
}: {
  summary: LibraryProgressSummary;
  /** Plural noun for the rows in scope, e.g. "problems". */
  noun: string;
  activeDifficulty: Difficulty | null;
  onPickDifficulty: (difficulty: Difficulty) => void;
  showGames: boolean;
}) {
  if (summary.total === 0) return null;
  const difficulties = DIFFICULTIES.filter(
    (difficulty) => summary.difficulty[difficulty].total > 0,
  );
  const { games } = summary;

  return (
    <section
      className="studio-library-progress"
      aria-label="Progress in this view"
      data-testid="library-progress"
      {...tourAnchor(TOUR_ANCHORS.libraryProgress)}
    >
      <p className="studio-library-progress__lead">
        <span className="studio-library-progress__value">
          {summary.solved}
          <span className="studio-library-progress__of">/{summary.total}</span>
        </span>
        <span className="studio-library-progress__label">{noun} solved</span>
        {summary.attempted > 0 ? (
          <span className="studio-library-progress__aside">· {summary.attempted} in progress</span>
        ) : null}
        <span
          className="studio-library-progress__meter"
          style={share(summary.solved, summary.total)}
          aria-hidden
        />
      </p>
      {difficulties.length > 0 ? (
        <div
          className="studio-library-progress__split"
          role="group"
          aria-label="Solved by difficulty"
        >
          {difficulties.map((difficulty) => {
            const { solved, total } = summary.difficulty[difficulty];
            const pressed = activeDifficulty === difficulty;
            return (
              <button
                tabIndex={0}
                key={difficulty}
                type="button"
                className={cn(
                  'studio-library-progress__diff',
                  `studio-library-progress__diff--${difficulty.toLowerCase()}`,
                )}
                aria-pressed={pressed}
                aria-label={`${difficulty}: ${solved} of ${total} solved. ${
                  pressed ? 'Show every difficulty' : `Show only ${difficulty}`
                }`}
                onClick={() => onPickDifficulty(difficulty)}
              >
                <span className="studio-library-progress__diff-name">{difficulty}</span>
                <span className="studio-library-progress__diff-count">
                  {solved}/{total}
                </span>
                <span
                  className="studio-library-progress__meter"
                  style={share(solved, total)}
                  aria-hidden
                />
              </button>
            );
          })}
        </div>
      ) : null}
      {showGames && games.total > 0 ? (
        <p className="studio-library-progress__games">
          <Gamepad2Icon className="h-3.5 w-3.5" aria-hidden />
          <span>
            {games.levelsCleared}/{games.levelsTotal} game levels
          </span>
          {games.cleared > 0 ? (
            <span className="studio-library-progress__aside">
              · {games.cleared} {games.cleared === 1 ? 'game' : 'games'} cleared
            </span>
          ) : null}
        </p>
      ) : null}
    </section>
  );
});
