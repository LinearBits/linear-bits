import {
  countBars,
  frameSize,
  simulateCanonical,
  type FramesLevel,
  type FramesMark,
} from '@/surfaces/learning/dojo/games/task-frames/engine/frames';
import { countLabel } from '@/lib/utils/plural';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  pickArcadeLevel,
  type ArcadeRng,
  type ParWindow,
  type ProblemArcadeSpec,
} from './arcadeSpec';

/** A board before it has letters: the cooldown and each bar's count in scan order. */
interface FramesShape {
  n: number;
  counts: number[];
}

interface Rung {
  title: string;
  mechanic: string;
  /** Draw one candidate shape for this rung. */
  shape: (step: number, attempt: number, rng: ArcadeRng) => FramesShape;
  /** What this rung's board must show, so its MECHANIC line is true of it. */
  holds: (shape: FramesShape, marks: readonly FramesMark[]) => boolean;
  window: ParWindow;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

/** Every board stays small enough to read at a glance and to scan in one breath. */
const MAX_TASKS = 20;

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function framesOf(shape: FramesShape): { frame: number; len: number; maxF: number; top: number } {
  const maxF = Math.max(...shape.counts);
  const top = shape.counts.filter((count) => count === maxF).length;
  return { frame: frameSize(maxF, top, shape.n), len: sum(shape.counts), maxF, top };
}

/** The calls the scan makes over these counts, in order. */
function marksOf(counts: readonly number[]): FramesMark[] {
  let maxF = 0;
  return counts.map((count) => {
    if (count > maxF) {
      maxF = count;
      return 'max';
    }
    return count === maxF ? 'tie' : 'skip';
  });
}

/**
 * One ladder; every rung's MECHANIC is written against the board that rung
 * builds, and `holds` rejects any draw that would make the sentence false.
 * Par is closed-form — one call per distinct letter plus the verdict — so the
 * window is just the rung's letter count plus one.
 */
const RUNGS: readonly Rung[] = [
  {
    title: 'One letter sets the frame',
    mechanic:
      'One letter runs more often than the rest: its maxF − 1 gaps of n + 1 intervals set the frame, and the other tasks cannot fill them all, so idles pad the schedule.',
    shape: (step, attempt, rng) => {
      const maxF = 3 + step;
      return {
        n: 2 + (attempt % 2),
        counts: [maxF, rng.int(1, maxF - 1), rng.int(1, maxF - 1)],
      };
    },
    holds: (shape) => {
      const { frame, len, top } = framesOf(shape);
      return top === 1 && frame > len;
    },
    window: { min: 4, max: 4 },
  },
  {
    title: 'A tie widens the last row',
    mechanic:
      'Two letters tie at the top count, so countMax = 2: both run once in every row, the last row widens to two cells, and the frame — longer than the task list — is the answer.',
    shape: (step, attempt, rng) => {
      const maxF = 3 + step;
      const lower = Array.from({ length: 1 + (attempt % 2) }, () => rng.int(1, maxF - 1));
      return { n: rng.int(2, 3), counts: [maxF, ...rng.shuffle([maxF, ...lower])] };
    },
    holds: (shape) => {
      const { frame, len, top } = framesOf(shape);
      return top === 2 && frame > len;
    },
    window: { min: 4, max: 5 },
  },
  {
    title: 'A later letter takes over',
    mechanic:
      'Two letters tie early and countMax climbs to 2, then a later letter runs more often: it becomes the new maxF and countMax resets to 1, because the earlier tie now sits below it.',
    shape: (step, attempt, rng) => {
      const tied = 2 + step;
      const maxF = tied + 1;
      const tail = rng.shuffle([rng.int(1, tied - 1), maxF]);
      const extra = attempt % 2 === 1 ? [rng.int(1, maxF - 1)] : [];
      return { n: rng.int(2, 3), counts: [tied, tied, ...tail, ...extra] };
    },
    holds: (shape, marks) => {
      const { top } = framesOf(shape);
      const takeover = marks.lastIndexOf('max');
      return top === 1 && marks[1] === 'tie' && takeover >= 2;
    },
    window: { min: 5, max: 6 },
  },
  {
    title: 'Too busy to idle',
    mechanic:
      'Many distinct letters and a cooldown of 1: the other tasks overflow the frame, every gap is already filled, and len — not the frame — is the answer.',
    shape: (step, attempt, rng) => {
      const distinct = Math.min(8, 6 + step + (attempt % 2));
      const counts = Array.from({ length: distinct }, () => rng.int(1, 3));
      counts[rng.int(0, distinct - 1)] = 3;
      return { n: 1, counts };
    },
    holds: (shape) => {
      const { frame, len, top } = framesOf(shape);
      return len > frame && top <= shape.n + 1;
    },
    window: { min: 7, max: 9 },
  },
  {
    title: 'The full scan',
    mechanic:
      'A longer board mixes every scan call — new max, tie and skip — before the one comparison: whichever of the frame and len is larger is the answer.',
    shape: (step, attempt, rng) => {
      const distinct = Math.min(8, 5 + step + (attempt % 2));
      const ceiling = 4 + Math.min(1, step);
      return {
        n: rng.int(1, 3),
        counts: Array.from({ length: distinct }, () => rng.int(1, ceiling)),
      };
    },
    holds: (shape, marks) => {
      const { top } = framesOf(shape);
      const tally = (mark: FramesMark) => marks.filter((entry) => entry === mark).length;
      return tally('max') >= 2 && tally('tie') >= 1 && tally('skip') >= 1 && top <= shape.n + 1;
    },
    window: { min: 6, max: 9 },
  },
];

/**
 * Lay the units out as the CPU was handed them: a random interleave in which
 * the letters still first appear in bar order, so the count pass the board
 * shows reads the bars in exactly the order the shape was built in.
 */
function interleave(names: readonly string[], counts: readonly number[], rng: ArcadeRng): string[] {
  const left = [...counts];
  const tasks: string[] = [];
  let introduced = 0;
  const total = sum(counts);
  while (tasks.length < total) {
    const pool: number[] = [];
    if (introduced < names.length) pool.push(introduced);
    for (let index = 0; index < introduced; index += 1) if (left[index]! > 0) pool.push(index);
    const pick = rng.pick(pool);
    if (pick === introduced) introduced += 1;
    left[pick]! -= 1;
    tasks.push(names[pick]!);
  }
  return tasks;
}

function objectiveFor(level: FramesLevel): string {
  const distinct = countBars(level.tasks).length;
  return `${countLabel(level.tasks.length, 'task')} with cooldown n = ${level.n}: scan ${countLabel(distinct, 'letter count')} for maxF and countMax, then answer with the larger of the frame and len.`;
}

/** Draws inside one attempt before the rung gives up and pickArcadeLevel moves on. */
const DRAWS = 40;

/**
 * One cooldown-frame ladder — this problem's own task lists. Each rung redraws
 * its counts until the board shows what the rung's mechanic says, so a level
 * that does not teach its sentence is never handed out; a rung that cannot
 * draw one is priced out of the par window instead.
 */
export function buildTaskFramesArcadeLevels(spec: ProblemArcadeSpec): FramesLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|frames`);
  const step = difficultyStep(spec.difficulty);

  return RUNGS.map((rung, index) =>
    pickArcadeLevel<FramesLevel>((attempt) => {
      const draft: FramesLevel = {
        id: arcadeLevelId(index),
        title: rung.title,
        objective: '',
        lesson: arcadeLesson(spec, index, rung.mechanic),
        tasks: [],
        n: 0,
        par: Number.MAX_SAFE_INTEGER,
      };
      for (let draw = 0; draw < DRAWS; draw += 1) {
        const shape = rung.shape(step, attempt, rng);
        if (sum(shape.counts) > MAX_TASKS) continue;
        if (!rung.holds(shape, marksOf(shape.counts))) continue;
        const names = rng.shuffle(ALPHABET).slice(0, shape.counts.length);
        const level: FramesLevel = {
          ...draft,
          tasks: interleave(names, shape.counts, rng),
          n: shape.n,
        };
        level.objective = objectiveFor(level);
        try {
          return { ...level, par: simulateCanonical(level).actions };
        } catch {
          return draft;
        }
      }
      return draft;
    }, rung.window),
  );
}
