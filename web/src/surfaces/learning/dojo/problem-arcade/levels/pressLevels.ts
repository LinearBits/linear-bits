import {
  simulateCanonical,
  type PressLevel,
  type PressOp,
} from '@/surfaces/learning/dojo/games/string-scan/engine/press';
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
  'First stamp',
  'The long galley',
  'Mirror proof',
  'The broken mirror',
  'The whole shop',
];

const MECHANICS = [
  'One cursor and one open run encode the text without ever re-reading a tile.',
  'A run boundary is where the letter changes — stamp there, then move on; the pass never returns.',
  'Two pointers meet in the middle: once they cross, every pair is already proved.',
  'A single unequal pair settles the verdict without touching the rest of the text.',
  'Stamping runs or matching pairs, the discipline is one touch per character.',
];

/** Calibrated against the authored Letter Press ladder (6, 9, 4, 5, 11 actions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 6, max: 12 },
  { min: 8, max: 14 },
  { min: 4, max: 9 },
  { min: 6, max: 13 },
  { min: 10, max: 22 },
];

const LETTERS = ['b', 'd', 'e', 'g', 'l', 'm', 'o', 'p', 'r', 's', 't', 'w'];

/** A text of adjacent runs — neighbouring runs never share a letter. */
function runText(rng: ArcadeRng, runs: number, longest: number): string {
  let text = '';
  let prev = '';
  for (let index = 0; index < runs; index += 1) {
    let letter = rng.pick(LETTERS);
    while (letter === prev) letter = rng.pick(LETTERS);
    text += letter.repeat(rng.int(index === 0 ? 2 : 1, longest));
    prev = letter;
  }
  return text;
}

/** A half-mirrored string; `breakAt` plants a mismatch on that pointer pair. */
function mirrorText(rng: ArcadeRng, half: number, breakAt: number | null): string {
  const left = Array.from({ length: half }, () => rng.pick(LETTERS));
  const middle = rng.int(0, 1) === 1 ? [rng.pick(LETTERS)] : [];
  const right = [...left].reverse();
  if (breakAt !== null) {
    // Corrupt the tile that pointer pair `breakAt` reads on the right side.
    let letter = rng.pick(LETTERS);
    while (letter === left[breakAt]) letter = rng.pick(LETTERS);
    right[half - 1 - breakAt] = letter;
  }
  return [...left, ...middle, ...right].join('');
}

/** One print-shop ladder — this problem's own galley of texts. */
export function buildPressArcadeLevels(spec: ProblemArcadeSpec): PressLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|press`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    return pickArcadeLevel<PressLevel>(() => {
      const ops: PressOp[] = [];
      if (index === 0) {
        ops.push({ kind: 'rle', text: runText(rng, 2, 4 + step) });
      } else if (index === 1) {
        ops.push({ kind: 'rle', text: runText(rng, 3 + (step > 0 ? 1 : 0), 3 + step) });
      } else if (index === 2) {
        ops.push({ kind: 'mirror', text: mirrorText(rng, rng.int(3, 4 + step), null) });
      } else if (index === 3) {
        const half = rng.int(3, 4 + step);
        ops.push(
          { kind: 'mirror', text: mirrorText(rng, half, rng.int(1, half - 1)) },
          { kind: 'mirror', text: mirrorText(rng, rng.int(2, 3 + step), null) },
        );
      } else {
        const half = rng.int(2, 3 + step);
        ops.push(
          { kind: 'rle', text: runText(rng, 2 + rng.int(0, 1), 3 + step) },
          {
            kind: 'mirror',
            text: mirrorText(rng, half, rng.int(0, 1) === 1 ? rng.int(1, half - 1) : null),
          },
        );
      }
      const draft: PressLevel = {
        id: arcadeLevelId(index),
        title,
        objective: `Run ${countLabel(ops.length, 'op')} through the press — one pass, no re-reads.`,
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        ops,
        par: 12,
      };
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        // A generated op the canonical pass cannot settle is not a level.
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!);
  });
}
