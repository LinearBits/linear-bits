import {
  computePar,
  type SkylineLevel,
} from '@/surfaces/learning/dojo/games/mono-stack/engine/skyline';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  type ProblemArcadeSpec,
} from './arcadeSpec';

const TITLES = ['Rising city', 'Falling city', 'Ties and all', 'Mixed skyline', 'Boss skyline'];

const MECHANICS = [
  'A taller newcomer answers everyone still waiting below it, then takes their place.',
  'Nothing resolves while the skyline falls — the stack just holds the waiting bars in order.',
  '“Next greater” means strictly taller, so an equal bar never pops the one before it.',
  'The stack always holds a decreasing run of bars still waiting for an answer.',
  'Each bar is pushed once and popped at most once — one pass, no nested scan.',
];

/** One monotonic-stack ladder, built from this problem's own skyline. */
export function buildSkylineArcadeLevels(spec: ProblemArcadeSpec): SkylineLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|skyline`);
  return TITLES.map((title, index) => {
    const size = 5 + index + difficultyStep(spec.difficulty);
    let heights: number[];
    if (index === 0) {
      let value = rng.int(1, 3);
      heights = Array.from({ length: size }, () => {
        value += rng.int(1, 3);
        return value;
      });
    } else if (index === 1) {
      let value = rng.int(9, 12);
      heights = Array.from({ length: size }, () => {
        value -= rng.int(1, 2);
        return Math.max(1, value);
      });
    } else if (index === 2) {
      const pool = [rng.int(2, 5), rng.int(2, 5), rng.int(6, 9)];
      heights = Array.from({ length: size }, () => rng.pick(pool));
    } else {
      heights = Array.from({ length: size }, () => rng.int(1, 9));
    }
    return {
      id: arcadeLevelId(index),
      title,
      objective: `Annotate every bar with its next greater bar across ${size} bars.`,
      lesson: arcadeLesson(spec, index, MECHANICS[index]!),
      heights,
      par: computePar(heights),
    };
  });
}
