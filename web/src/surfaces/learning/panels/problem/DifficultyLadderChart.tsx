import {
  DIFFICULTY_LADDER,
  difficultyLadderHeights,
  normalizeDifficulty,
} from '@/content/difficultyMeta';
import { cn } from '@/lib/utils/cn';

/** Three-step ladder highlighting the current difficulty tier. */
export function DifficultyLadderChart({
  difficulty,
  className,
}: {
  difficulty: string;
  className?: string;
}) {
  const level = normalizeDifficulty(difficulty);
  const heights = level ? difficultyLadderHeights(level) : [0.34, 0.56, 0.78];

  return (
    <figure
      className={cn('problem-learning-meta__difficulty-chart', className)}
      aria-label={`Difficulty ladder: ${difficulty}`}
    >
      <div className="problem-learning-meta__difficulty-chart-bars" role="img" aria-hidden>
        {DIFFICULTY_LADDER.map((step, index) => {
          const active = level === step;
          return (
            <div key={step} className="problem-learning-meta__difficulty-chart-bar-wrap">
              <div
                className={cn(
                  'problem-learning-meta__difficulty-chart-bar',
                  active && 'problem-learning-meta__difficulty-chart-bar--active',
                  step === 'Easy' && 'problem-learning-meta__difficulty-chart-bar--easy',
                  step === 'Medium' && 'problem-learning-meta__difficulty-chart-bar--medium',
                  step === 'Hard' && 'problem-learning-meta__difficulty-chart-bar--hard',
                )}
                style={{ height: `${Math.round(heights[index]! * 100)}%` }}
              />
              <span
                className={cn(
                  'problem-learning-meta__difficulty-chart-label',
                  active && 'problem-learning-meta__difficulty-chart-label--active',
                )}
              >
                {step}
              </span>
            </div>
          );
        })}
      </div>
    </figure>
  );
}
