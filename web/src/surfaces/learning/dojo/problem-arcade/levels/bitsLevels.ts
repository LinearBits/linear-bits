import {
  simulateCanonical,
  type BitOp,
  type BitsLevel,
} from '@/surfaces/learning/dojo/games/bitwise/engine/bits';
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

const TITLES = [
  'Snuff the lamps',
  'The lone lamp',
  'Pairs cancel',
  'Read one lamp',
  'The full toolbox',
];

const MECHANICS = [
  'One strike of n AND (n-1) snuffs exactly the lowest lit lamp and touches nothing else.',
  'A power of two keeps a single lamp lit, so one n AND (n-1) probe darkens it completely.',
  'XOR is its own inverse: fold the stream and every pair cancels into darkness, leaving the survivor.',
  'Each right shift halves the number, sliding the wanted bit one lamp closer to the mask at position zero.',
  'Count, probe, fold, shift: four jobs, one small kit of identities, and never a loop over lamps that do not matter.',
];

/** Calibrated against the authored Bit Smith ladder (4, 4, 6, 7, 16 actions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 3, max: 7 },
  { min: 4, max: 6 },
  { min: 5, max: 9 },
  { min: 5, max: 9 },
  { min: 10, max: 18 },
];

/** A number with exactly `bits` lamps lit, drawn from the problem's stream. */
function glowing(rng: ArcadeRng, width: number, bits: number): number {
  const positions = rng.shuffle(Array.from({ length: width }, (_, i) => i)).slice(0, bits);
  return positions.reduce((n, position) => n | (1 << position), 0);
}

/** popcount >= 2, so the strike count always clears the par floor. */
function countOp(
  rng: ArcadeRng,
  width: number,
  maxBits: number,
): Extract<BitOp, { kind: 'count' }> {
  return { kind: 'count', n: glowing(rng, width, rng.int(2, Math.min(maxBits, width))) };
}

function powerYes(rng: ArcadeRng, width: number): BitOp {
  return { kind: 'power', n: 1 << rng.int(0, width - 1) };
}

function powerNo(rng: ArcadeRng, width: number): BitOp {
  return { kind: 'power', n: glowing(rng, width, rng.int(2, Math.min(3, width))) };
}

/** Shuffled pairs plus one survivor, the survivor small enough to type as a digit. */
function singleOp(
  rng: ArcadeRng,
  width: number,
  pairCount: number,
): Extract<BitOp, { kind: 'single' }> {
  // Neither the survivor nor a pair may be 0: folding 0 is the XOR identity,
  // so a 0,0 pair would change nothing on the lamps and teach nothing.
  const survivor = rng.int(1, 9);
  const pool = rng
    .shuffle(Array.from({ length: (1 << width) - 1 }, (_, value) => value + 1))
    .filter((value) => value !== survivor)
    .slice(0, pairCount);
  return { kind: 'single', values: rng.shuffle([survivor, ...pool, ...pool]) };
}

function extractOp(rng: ArcadeRng, width: number, minBit: number, maxBit: number): BitOp {
  return {
    kind: 'extract',
    n: rng.int(1, (1 << width) - 1),
    bit: rng.int(minBit, Math.min(maxBit, width - 1)),
  };
}

/** One bit-forge ladder — this problem's own numbers on the lamps. */
export function buildBitsArcadeLevels(spec: ProblemArcadeSpec): BitsLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|bits`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    return pickArcadeLevel<BitsLevel>(() => {
      const width = Math.min(rng.int(4 + step, 5 + step), 6);
      const ops: BitOp[] = [];
      let objective = '';
      if (index === 0) {
        const op = countOp(rng, width, 3 + step);
        ops.push(op);
        objective = `Strike ${op.n} dark with &, then name the strike count.`;
      } else if (index === 1) {
        // Always one honest power and one impostor; Hard adds a wildcard probe.
        const probes = [powerYes(rng, width), powerNo(rng, width)];
        if (step === 2)
          probes.push(rng.int(0, 1) === 0 ? powerYes(rng, width) : powerNo(rng, width));
        ops.push(...rng.shuffle(probes));
        objective = `Probe ${countLabel(ops.length, 'number')} — claim each power of two, reject the rest.`;
      } else if (index === 2) {
        const pairCount = step === 0 ? 2 : step === 1 ? rng.int(2, 3) : 3;
        const op = singleOp(rng, width, pairCount);
        ops.push(op);
        objective = `Fold ${countLabel(op.values.length, 'value')} with ^, then name the survivor.`;
      } else if (index === 3) {
        ops.push(extractOp(rng, width, 0, 2), extractOp(rng, width, 1, 2 + step));
        objective = 'Shift each wanted bit down to lamp 0, mask it, and call the verdict.';
      } else {
        const toolbox: BitOp[] = [
          countOp(rng, width, 3),
          rng.int(0, 1) === 0 ? powerYes(rng, width) : powerNo(rng, width),
          singleOp(rng, width, step === 2 ? 3 : 2),
          extractOp(rng, width, 0, 2 + step),
        ];
        ops.push(...rng.shuffle(toolbox));
        objective = `Run the whole toolbox — ${countLabel(ops.length, 'op')}, one identity each.`;
      }
      const draft: BitsLevel = {
        id: arcadeLevelId(index),
        title,
        objective,
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        width,
        ops,
        par: 12,
      };
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        // A generated op the canonical run cannot settle is not a level.
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!);
  });
}
