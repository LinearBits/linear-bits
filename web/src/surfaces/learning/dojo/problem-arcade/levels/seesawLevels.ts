import {
  rankOps,
  rankReadsCovered,
  simulateCanonical,
  type SeesawLevel,
  type SeesawOp,
  type SeesawPolicy,
} from '@/surfaces/learning/dojo/games/two-heaps/engine/seesaw';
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

/**
 * Which recipe each problem actually runs. The two median problems share a
 * board but not a push rule: one compares each arrival with the low root, the
 * other pushes low unconditionally and hands the root across. The rank tracker
 * keeps the queried prefix on the left and answers Get from the boundary.
 */
const POLICY_BY_PLUGIN: Record<string, SeesawPolicy> = {
  'prep-design-find-median-from-data-stream': 'compare',
  'prep-streams-io-find-median-in-stream': 'lowFirst',
  'prep-design-sequentially-ordinal-rank-tracker': 'rank',
};

/** Full recipe phrases, so a problem the table does not name still lands on its own rule. */
const POLICY_BY_PHRASE: readonly [string, SeesawPolicy][] = [
  ['push low, move its top to high', 'lowFirst'],
  ['two heaps around the current ordinal rank', 'rank'],
  ['balanced max-heap and min-heap', 'compare'],
];

export function seesawPolicyFor(spec: ProblemArcadeSpec): SeesawPolicy {
  const named = POLICY_BY_PLUGIN[spec.pluginId];
  if (named) return named;
  const haystack = `${spec.pattern} ${spec.nextMove}`.toLowerCase();
  for (const [phrase, policy] of POLICY_BY_PHRASE) if (haystack.includes(phrase)) return policy;
  return 'compare';
}

const TITLES: Record<SeesawPolicy, string[]> = {
  compare: [
    'First arrivals',
    'Keep it level',
    'Roots in the middle',
    'A longer stream',
    'The whole stream',
  ],
  lowFirst: [
    'Low first',
    'Hand the root across',
    'Square the sizes',
    'A longer stream',
    'The whole stream',
  ],
  rank: [
    'Next in rank',
    'Better than the boundary',
    'The pool grows',
    'Gets as they come',
    'The full ledger',
  ],
};

/** Rung 3 of the rank ladder is named for its ties, so it only claims them when it has some. */
function rankTitle(index: number, ops: SeesawOp[]): string {
  if (index !== 2) return TITLES.rank[index]!;
  const scores = ops.flatMap((op) => (op.kind === 'add' ? [op.chip.label.split(' ').pop()] : []));
  return new Set(scores).size < scores.length ? 'Ties by name' : TITLES.rank[index]!;
}

/** Written rung for rung against the policy's ladder: what each rung's board adds. */
const MECHANICS: Record<SeesawPolicy, string[]> = {
  compare: [
    'A chip at most the low root goes left, anything bigger goes right; the roots are the middle.',
    'Sizes may differ by one, never two: the low half two ahead hands its root right, and the high half even one ahead hands its root back — the low half is the side allowed to hold the extra.',
    'An odd count reads the low root alone; an even count reads the handshake of both roots.',
    'Every arrival costs one push and at most one cross, so the median is ready in O(log n).',
    'Two heaps and one size law keep the median at the beam through any order of arrivals.',
  ],
  lowFirst: [
    'Every chip enters the low side first, whatever its value.',
    'The low root is handed across right after the push; that handoff is what repairs the order.',
    'If the high side ends up ahead, its root crosses back: sizes square up to within one.',
    'Push, hand across, then square up only if the high side went ahead: two moves or three, decided by sizes alone.',
    'A branch-free recipe pays one extra cross per arrival and never has to compare on the way in.',
  ],
  rank: [
    'The ranked side holds the best places seen so far — the ranks already read plus the next one — worst at its root.',
    'A chip that ranks above the boundary goes left and evicts the worst back to the pool.',
    'Equal scores rank by name: the earlier name is the better place.',
    'Get reads the boundary without removing it, then admits the best remaining candidate.',
    'Each Get is two moves and each Add at most two, so every query stays O(log n).',
  ],
};

/**
 * The three recipes cost different moves per arrival, so one shared window
 * cannot be right for all of them: a compare arrival is one push plus at most
 * one cross, a rank Get is always two moves, and a lowFirst arrival is always
 * two or three. Each window is therefore derived from the rung's own shape,
 * with a floor that asks for a board with some rebalancing in it and a ceiling
 * at what that shape can actually cost — so a rung can never sit at a par the
 * recipe cannot reach and fall back to pickArcadeLevel's closest candidate.
 */
function parWindow(policy: SeesawPolicy, adds: number, reads: number): ParWindow {
  if (policy === 'lowFirst') {
    // Every arrival is push + handoff, and every other one squares back up, so
    // the action count is fixed by (adds, reads) alone — bracket it loosely.
    return { min: adds + reads, max: 3 * adds + reads };
  }
  if (policy === 'rank') {
    // One move per arrival, two when it outranks the boundary and evicts; two
    // per Get, which always admits a replacement afterwards.
    return { min: adds + 2 * reads + Math.ceil(adds / 4), max: 2 * (adds + reads) };
  }
  return { min: adds + reads + Math.ceil(adds / 3), max: 2 * adds + reads };
}

/** How many arrivals and reads each rung scripts, per recipe. */
const ADDS: Record<SeesawPolicy, number[]> = {
  compare: [3, 4, 5, 6, 7],
  lowFirst: [2, 3, 4, 5, 6],
  rank: [3, 4, 5, 6, 7],
};
const READS: Record<SeesawPolicy, number[]> = {
  compare: [2, 2, 3, 3, 4],
  lowFirst: [1, 2, 2, 3, 3],
  rank: [1, 2, 2, 3, 4],
};

const NAMES = [
  'Aster',
  'Birch',
  'Cedar',
  'Delta',
  'Elm',
  'Fern',
  'Gale',
  'Holt',
  'Iris',
  'Juno',
  'Kelp',
  'Lark',
  'Moss',
  'Nook',
  'Opal',
  'Pine',
  'Quay',
  'Reed',
  'Sage',
  'Tarn',
  'Vale',
  'Wren',
];

/**
 * Interleave reads into a run of adds. Every read waits for at least one add,
 * a rank read always has a chip left in the pool to admit afterwards, and no
 * two reads ever sit side by side — back-to-back reads would answer the same
 * stream state twice and waste a rung's whole read budget on one chip.
 */
function scriptSlots(adds: number, reads: number, policy: SeesawPolicy, rng: ArcadeRng): boolean[] {
  // true = add, false = read
  const slots: boolean[] = Array.from({ length: adds }, () => true);
  const minAt = policy === 'rank' ? 1 : 0;
  /** Where a read would go if it followed add `at` (0-based), or null if one already does. */
  const pointAfter = (at: number): number | null => {
    let seen = 0;
    for (let i = 0; i < slots.length; i += 1) {
      if (slots[i]) seen += 1;
      if (seen === at + 1) return slots[i + 1] === false ? null : i + 1;
    }
    return null;
  };
  let placed = 0;
  let guard = 0;
  while (placed < reads && guard < 64) {
    guard += 1;
    const insert = pointAfter(rng.int(minAt, adds - 1));
    if (insert === null) continue;
    slots.splice(insert, 0, false);
    placed += 1;
  }
  // Deterministic fallback: fill the latest free gaps, still never doubling up.
  for (let at = adds - 1; placed < reads && at >= minAt; at -= 1) {
    const insert = pointAfter(at);
    if (insert === null) continue;
    slots.splice(insert, 0, false);
    placed += 1;
  }
  return slots;
}

function medianOps(
  adds: number,
  reads: number,
  policy: SeesawPolicy,
  step: number,
  rng: ArcadeRng,
): SeesawOp[] {
  const spread = 12 + step * 8 + adds * 2;
  const slots = scriptSlots(adds, reads, policy, rng);
  return slots.map((isAdd) => {
    if (!isAdd) return { kind: 'read' };
    const value = rng.int(1, spread);
    return { kind: 'add', chip: { label: String(value), key: value } };
  });
}

function rankScript(adds: number, reads: number, step: number, rng: ArcadeRng): SeesawOp[] {
  const names = rng.shuffle(NAMES).slice(0, adds);
  const slots = scriptSlots(adds, reads, 'rank', rng);
  // A couple of tied scores on harder boards, so the name rule has to be used.
  const ties = Math.min(step, adds >> 1);
  const scores = names.map(() => rng.int(10, 95));
  for (let i = 0; i < ties; i += 1) scores[i + 1] = scores[i]!;
  let nameAt = 0;
  return rankOps(
    slots.map((isAdd) => {
      if (!isAdd) return 'read' as const;
      const entry = { name: names[nameAt]!, score: scores[nameAt]! };
      nameAt += 1;
      return entry;
    }),
  );
}

/**
 * One two-heap ladder — this problem's own stream. The recipe is fixed by the
 * problem; the rungs grow the stream and the number of reads, and harder
 * problems draw wider values and more ties.
 */
export function buildTwoHeapsArcadeLevels(spec: ProblemArcadeSpec): SeesawLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|seesaw`);
  const step = difficultyStep(spec.difficulty);
  const policy = seesawPolicyFor(spec);
  return TITLES[policy].map((title, index) => {
    const adds = Math.min(
      policy === 'lowFirst' ? 7 : 8,
      ADDS[policy][index]! + (index >= 3 ? Math.min(step, 1) : 0),
    );
    const reads = READS[policy][index]!;
    return pickArcadeLevel<SeesawLevel>(
      () => {
        const ops =
          policy === 'rank'
            ? rankScript(adds, reads, step, rng)
            : medianOps(adds, reads, policy, step, rng);
        const draft: SeesawLevel = {
          id: arcadeLevelId(index),
          title: policy === 'rank' ? rankTitle(index, ops) : title,
          objective:
            policy === 'rank'
              ? `Add ${countLabel(adds, 'scored place')} and answer ${countLabel(reads, 'Get')} from the boundary.`
              : policy === 'lowFirst'
                ? `Push ${countLabel(adds, 'chip')} low, hand each root across, and read the median ${countLabel(reads, 'time')}.`
                : `Seat ${countLabel(adds, 'chip')} by comparing with the low root and read the median ${countLabel(reads, 'time')}.`,
          lesson: arcadeLesson(spec, index, MECHANICS[policy][index]!),
          policy,
          ops,
          par: 12,
        };
        if (!rankReadsCovered(draft)) return { ...draft, par: Number.MAX_SAFE_INTEGER };
        try {
          return { ...draft, par: simulateCanonical(draft).actions };
        } catch {
          return { ...draft, par: Number.MAX_SAFE_INTEGER };
        }
      },
      parWindow(policy, adds, reads),
    );
  });
}
