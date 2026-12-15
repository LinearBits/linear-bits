import { countLabel } from '@/lib/utils/plural';
import {
  simulateCanonical,
  type BallotLevel,
} from '@/surfaces/learning/dojo/games/voting/engine/ballot';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  pickArcadeLevel,
  type ParWindow,
  type ProblemArcadeSpec,
} from './arcadeSpec';

const TITLES = [
  'Landslide',
  'The dial hits zero',
  'Pure cancellation',
  'The late surge',
  'The full count',
];

const MECHANICS = [
  'An empty dial means the past has cancelled itself out completely, so the next ballot takes the card.',
  'Every drop of the dial pairs one candidate ballot against exactly one rival ballot, never more.',
  'Perfect alternation burns both sides one for one, yet the strict majority always keeps a ballot left over.',
  'An early leader can be wrong: the dial forgets it the moment its support is fully cancelled out.',
  'One pass, one card, one counter — the majority vote finds the winner without a tally per party.',
];

/** Calibrated against the authored Ballot Box ladder (6, 7, 7, 9, 14 actions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 5, max: 8 },
  { min: 6, max: 10 },
  { min: 6, max: 10 },
  { min: 7, max: 12 },
  { min: 10, max: 16 },
];

const GLYPHS = ['A', 'B', 'C', 'D', 'E', 'G', 'H', 'K', 'M', 'N', 'P', 'R', 'S', 'T', 'V', 'W'];

/** One majority-vote ladder — this problem's own election night. */
export function buildBallotArcadeLevels(spec: ProblemArcadeSpec): BallotLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|ballot`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    return pickArcadeLevel<BallotLevel>(() => {
      const [maj, rivalA, rivalB] = rng.shuffle(GLYPHS).slice(0, 3) as [string, string, string];
      let stream: string[];
      if (index === 0) {
        // Two supporters up front, then every rival is answered at once, so the
        // dial never touches zero.
        const rivals = 1 + (step > 0 ? rng.int(0, 1) : 0);
        stream = [maj, maj];
        for (let block = 0; block < rivals; block += 1) stream.push(rivalA, maj);
        const pad = rng.int(2, 3) + (step === 2 ? 1 : 0);
        for (let extra = 0; extra < pad; extra += 1) stream.push(maj);
      } else if (index === 1) {
        // Open on a rival so the dial dies at ballot two and the card changes
        // hands; one more rival hides in the majority tail.
        const tailLength = rng.int(1, 3) + step;
        const tail = Array.from({ length: tailLength + 2 }, () => maj);
        tail[rng.int(0, tailLength)] = rivalA;
        stream = [rivalA, maj, maj, ...tail];
      } else if (index === 2) {
        // Strict alternation: every rival cancels one supporter, and the odd
        // ballot out is the majority's unpaired winner.
        const half = 3 + (step === 2 ? 1 : step === 1 ? rng.int(0, 1) : 0);
        stream = [];
        for (let pair = 0; pair < half; pair += 1) stream.push(maj, rivalA);
        stream.push(maj);
      } else if (index === 3) {
        // The early leader rides the dial first, then the true majority surges
        // past it — strictly, so the survivor is never the opener.
        const early = 3 + (step === 2 ? rng.int(0, 1) : 0);
        const trail = rng.int(0, 1);
        const surge = early + trail + 1 + rng.int(0, 1 + step);
        stream = [
          ...Array.from({ length: early }, () => rivalA),
          ...Array.from({ length: surge }, () => maj),
          ...Array.from({ length: trail }, () => rivalA),
        ];
      } else {
        // A long three-party mix, shuffled — the majority holds one more than
        // half no matter where its ballots land.
        const length = 10 + rng.int(0, 2) + 2 * step;
        const majCount = Math.floor(length / 2) + 1;
        const rest = length - majCount;
        const second = rng.int(1, rest - 1);
        stream = rng.shuffle([
          ...Array.from({ length: majCount }, () => maj),
          ...Array.from({ length: second }, () => rivalA),
          ...Array.from({ length: rest - second }, () => rivalB),
        ]);
      }
      const draft: BallotLevel = {
        id: arcadeLevelId(index),
        title,
        objective: `Count ${countLabel(stream.length, 'ballot')} in one pass — adopt, support, or cancel each one.`,
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        stream,
        par: stream.length,
      };
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        // A stream without a strict majority breaks the algorithm's promise —
        // not a level.
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!);
  });
}
