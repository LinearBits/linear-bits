import { countLabel } from '@/lib/utils/plural';
import {
  hasRepeatedOp,
  simulateCanonical,
  type MaskLevel,
  type MaskOp,
} from '@/surfaces/learning/dojo/games/bitmask/engine/mask';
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
  'Set the dials',
  'Ask the register',
  'Count the dials',
  'Walk the submasks',
  'Open the vault',
];

/** One line per slot, describing the mode that slot actually runs. */
const MECHANICS = [
  'A subset is one integer: mask |= 1 << i adds an item and leaves every other dial exactly as it was.',
  'Membership is a shift and one &: (mask >> i) & 1 answers in constant time however large the set is.',
  'The number of lit dials is the size of the set, so counting a subset is arithmetic on the same value.',
  'sub = (sub - 1) & mask lands on the next submask down and never on a bit the mask does not own.',
  'Subset DP visits masks in increasing numeric order, so every submask it needs was already solved.',
];

/** Calibrated against the authored Mask Vault ladder (5, 4, 5, 8, 10 actions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 4, max: 7 },
  { min: 3, max: 6 },
  { min: 3, max: 9 },
  { min: 4, max: 14 },
  { min: 8, max: 18 },
];

const ITEMS = ['ruby', 'coin', 'seal', 'gem', 'key', 'disc', 'opal', 'tag', 'pin', 'bar'];

/** A mask over `n` dials with exactly `bits` of them lit. */
function maskWith(rng: ArcadeRng, n: number, bits: number): number {
  const want = Math.max(1, Math.min(bits, n));
  const order = rng.shuffle(Array.from({ length: n }, (_, index) => index));
  let mask = 0;
  for (let index = 0; index < want; index += 1) mask |= 1 << order[index]!;
  return mask;
}

/** A dial that is in the mask (or out of it), so a test has the answer asked for. */
function bitFrom(rng: ArcadeRng, n: number, mask: number, inSet: boolean): number {
  const candidates = Array.from({ length: n }, (_, index) => index).filter(
    (index) => (((mask >> index) & 1) === 1) === inSet,
  );
  return candidates.length ? rng.pick(candidates) : rng.int(0, n - 1);
}

/** One bitmask ladder — this problem's own vault of dials. */
export function buildMaskArcadeLevels(spec: ProblemArcadeSpec): MaskLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|mask`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    const n = Math.min(5, 3 + step + (index === 4 ? 1 : 0));
    return pickArcadeLevel<MaskLevel>(() => {
      const items = rng.shuffle(ITEMS).slice(0, n);
      const ops: MaskOp[] = [];
      if (index === 0) {
        ops.push(
          { kind: 'build', want: maskWith(rng, n, 2) },
          { kind: 'build', want: maskWith(rng, n, 2 + rng.int(0, 1)) },
        );
      } else if (index === 1) {
        // The first two tests are deliberately one yes and one no, so the slot
        // always shows the shift reading both ways.
        const mask = maskWith(rng, n, Math.min(2 + rng.int(0, 1), n - 1));
        ops.push({ kind: 'test', mask, bit: bitFrom(rng, n, mask, true) });
        ops.push({ kind: 'test', mask, bit: bitFrom(rng, n, mask, false) });
        const second = maskWith(rng, n, Math.min(2, n - 1));
        ops.push({ kind: 'test', mask: second, bit: bitFrom(rng, n, second, true) });
        for (let extra = 0; extra < step; extra += 1) {
          const more = maskWith(rng, n, Math.min(2 + (extra % 2), n - 1));
          ops.push({ kind: 'test', mask: more, bit: bitFrom(rng, n, more, extra % 2 === 0) });
        }
      } else if (index === 2) {
        ops.push({ kind: 'popcount', mask: maskWith(rng, n, 2 + rng.int(0, 1)) });
        ops.push({ kind: 'build', want: maskWith(rng, n, 2 + rng.int(0, 1)) });
        if (step >= 1) ops.push({ kind: 'popcount', mask: maskWith(rng, n, 2 + rng.int(0, 1)) });
        if (step >= 2) ops.push({ kind: 'build', want: maskWith(rng, n, 2 + rng.int(0, 1)) });
      } else if (index === 3) {
        // Every walk costs 2^popcount actions, so the masks stay at three bits.
        const walks = step >= 2 ? 2 : 1;
        for (let walk = 0; walk < walks; walk += 1) {
          const bits = walk === 0 ? 2 + Math.min(step, 1) : 2;
          ops.push({ kind: 'enumerate', mask: maskWith(rng, n, bits) });
        }
      } else {
        const probe = maskWith(rng, n, Math.min(3, n - 1));
        ops.push({ kind: 'build', want: maskWith(rng, n, 2 + rng.int(0, 1)) });
        ops.push({ kind: 'test', mask: probe, bit: bitFrom(rng, n, probe, true) });
        if (step >= 1) ops.push({ kind: 'test', mask: probe, bit: bitFrom(rng, n, probe, false) });
        ops.push({ kind: 'popcount', mask: maskWith(rng, n, 2 + rng.int(0, 1)) });
        if (step >= 2) ops.push({ kind: 'build', want: maskWith(rng, n, 2) });
        ops.push({ kind: 'enumerate', mask: maskWith(rng, n, 2 + Math.min(step, 1)) });
      }
      const draft: MaskLevel = {
        id: arcadeLevelId(index),
        title,
        objective: `Settle ${countLabel(ops.length, 'op')} on a vault of ${countLabel(n, 'dial')}.`,
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        n,
        items,
        ops,
        par: 12,
      };
      // The masks are drawn per op, so a slot can land on the same question
      // twice — the same target built twice, or one membership test repeated
      // back to back. That is not a level either, so hand back the same
      // out-of-window par the unsettleable case uses and let pickArcadeLevel
      // draw the next candidate.
      if (hasRepeatedOp(ops)) return { ...draft, par: Number.MAX_SAFE_INTEGER };
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        // A generated op the canonical run cannot settle is not a level.
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!);
  });
}
