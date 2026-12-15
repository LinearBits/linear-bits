import {
  simulateCanonical,
  type LruOp,
  type SpliceLevel,
  type SpliceMode,
} from '@/surfaces/learning/dojo/games/list-splice/engine/splice';
import { countLabel } from '@/lib/utils/plural';
import {
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  pickArcadeLevel,
  type ArcadeRng,
  type ParWindow,
  type ProblemArcadeSpec,
} from './arcadeSpec';

/**
 * Which list this problem actually splices. Keyed on the problem first, then on
 * the full verbatim pattern phrase, so a problem can never drift onto a ladder
 * that is not its own algorithm.
 */
const MODE_BY_PROBLEM: Record<string, SpliceMode> = {
  'prep-design-lru-cache': 'lru',
  'prep-linked-lists-delete-every-kth-node-in-dll': 'kth',
  'prep-linked-lists-last-men-standing': 'josephus',
  'prep-linked-lists-insert-into-a-sorted-circular-linked-list': 'sortedRing',
};

const MODE_BY_PATTERN: readonly [string, SpliceMode][] = [
  ['hash map + doubly linked list lru', 'lru'],
  ['dll walk delete', 'kth'],
  ['josephus simulation', 'josephus'],
  ['circular-list boundary scan', 'sortedRing'],
];

export function spliceModeFor(spec: ProblemArcadeSpec): SpliceMode {
  const byId = MODE_BY_PROBLEM[spec.pluginId];
  if (byId) return byId;
  const pattern = spec.pattern.toLowerCase();
  for (const [phrase, mode] of MODE_BY_PATTERN) {
    if (pattern.includes(phrase)) return mode;
  }
  return 'kth';
}

const TITLES: Record<SpliceMode, readonly string[]> = {
  lru: ['First entries', 'A hit moves up', 'Over capacity', 'Miss and evict', 'The whole strip'],
  kth: ['Every second node', 'Count to k', 'Longer walk', 'Cut deep', 'The full row'],
  josephus: ['Every second man', 'Count to k', 'A wider ring', 'Long rounds', 'Last man standing'],
  sortedRing: ['Mind the gap', 'Over the top', 'Under the floor', 'Round trip', 'The full ring'],
};

/** One true line per rung, per list — the lesson pairs it with the problem's own training line. */
const MECHANICS: Record<SpliceMode, readonly string[]> = {
  lru: [
    'The map hands you the node in O(1): no walk, only jump, unlink, and hook it in behind the head.',
    'A get hit is unlink then insert-front — six pointer writes in four beats: u then b lift the node out, i then b hook it in behind the head, and the answer is the value the node carries.',
    'Over capacity, tail.prev is the least recently used entry: cut it on both sides and drop its key from the map.',
    'A get on a key the map does not hold is a miss: it answers nothing and touches no pointer at all.',
    'A put on a present key overwrites the value and still lifts the node to the front — most recent means most recently touched, not newest.',
  ],
  kth: [
    'Count as you walk; on the kth node, prev.next = next is the forward write and next.prev = prev is the back write, then the count restarts at 1 — a kth node that is the tail has no next, so it owes no back write.',
    'The back write is what a singly linked list never has — skip it and every backwards walk lands on a node that is no longer there.',
    'The cursor moves on with the cut: the node after the one you removed is count 1 of the next stretch.',
    'A cut costs two writes and the walk costs one step per survivor, so the bigger k gets, the more of the pass is counting rather than cutting.',
    'One pass, one counter, two pointer writes per kth node: the whole algorithm is O(n) with nothing allocated.',
  ],
  josephus: [
    'A singly linked ring cannot reach the node behind the cursor, so the cut is always cur.next = cur.next.next.',
    'Advance k−1 steps, cut the kth, and the count restarts from the node now sitting after the cursor.',
    'Each round costs k keys, and there are n−1 rounds, so the simulation is O(n·k) exactly as written.',
    'The cursor never leaves the ring: it stays on the survivor before each cut, which is why the cut needs no prev pointer.',
    'When one node points at itself the ring is a single man, and that is the answer.',
  ],
  sortedRing: [
    'A normal gap is cursor ≤ value ≤ cursor.next: walk until the value fits between the cursor and the node it points at, then link it in.',
    'The seam is the one place on the ring where prev > curr: anything above the maximum belongs there.',
    'Anything below the minimum also belongs at the seam — and the head you were handed can be anywhere on the ring.',
    'A full loop with no fitting gap means every node holds the same value: insert beside the head and stop.',
    'Every insert is one walk and two next writes: new.next = curr, prev.next = new — the ring never breaks.',
  ],
};

/** Calibrated against the authored Splice Bench ladder (8, 8, 12, 18, 25 actions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 4, max: 10 },
  { min: 7, max: 13 },
  { min: 10, max: 18 },
  { min: 14, max: 24 },
  { min: 18, max: 30 },
];

function distinctValues(rng: ArcadeRng, count: number, spread: number): number[] {
  const pool = new Set<number>();
  while (pool.size < count) pool.add(rng.int(1, spread));
  return rng.shuffle([...pool]);
}

function kthBoard(rng: ArcadeRng, index: number, step: number): Pick<SpliceLevel, 'values' | 'k'> {
  // k rises with the rung, because "Count to k", "Cut deep" and the rung-4 line
  // are all about what a bigger count does to the pass — a ladder that redrew
  // k = 2 every time would never turn the knob it talks about. The row grows
  // with k so each rung still lands in its par window.
  const k = [2, 3, 3, 4, 4][index]!;
  const size = [rng.int(4, 5), rng.int(6, 7), rng.int(8, 10), rng.int(12, 14), rng.int(15, 17)][
    index
  ]!;
  return { values: distinctValues(rng, size, 40 + step * 20), k };
}

function josephusBoard(rng: ArcadeRng, index: number): Pick<SpliceLevel, 'values' | 'k'> {
  // Ring sizes never overlap between rungs, so no two rungs of the ladder can
  // draw the same ring; k rises with them.
  const size = [4, 5, rng.int(6, 7), 8, rng.int(9, 10)][index]!;
  const k = [2, 3, 3, rng.int(3, 4), rng.int(3, 4)][index]!;
  // Soldiers are numbered 1..n round the ring, so the survivor the board names
  // IS the position the problem asks for — a random first label would leave the
  // completion card naming a soldier the answer never mentions.
  return { values: Array.from({ length: size }, (_, at) => at + 1), k };
}

function sortedRingBoard(
  rng: ArcadeRng,
  index: number,
  step: number,
): Pick<SpliceLevel, 'values' | 'inserts'> {
  const size = [rng.int(3, 4), rng.int(4, 5), rng.int(4, 6), rng.int(5, 6), rng.int(6, 8)][index]!;
  const spread = 20 + step * 10;
  if (index === 3) {
    // Every node equal: the first value has no gap and must go all the way round.
    const flat = rng.int(3, spread - 4);
    const rest = Array.from({ length: 3 }, () => rng.int(1, spread));
    return {
      values: Array.from({ length: size }, () => flat),
      inserts: [flat + rng.int(1, 3), ...rest],
    };
  }
  const sorted = distinctValues(rng, size, spread).sort((a, b) => a - b);
  const min = sorted[0]!;
  const max = sorted[sorted.length - 1]!;
  const inside = (): number => rng.int(min, max);
  const count = [rng.int(1, 2), 2, rng.int(2, 3), 4, rng.int(3, 4)][index]!;
  const inserts: number[] = [];
  for (let at = 0; at < count; at += 1) {
    if (index === 1 && at === 1) inserts.push(max + rng.int(1, 4));
    else if (index === 2 && at === 1) inserts.push(Math.max(0, min - rng.int(1, 4)));
    else if (index === 4 && at === 2)
      inserts.push(rng.int(0, 1) ? max + rng.int(1, 4) : Math.max(0, min - rng.int(1, 4)));
    else inserts.push(inside());
  }
  // The head can be anywhere on the ring: rotate so the seam is not always last.
  const turn = index === 0 ? 0 : rng.int(0, size - 1);
  const values = [...sorted.slice(turn), ...sorted.slice(0, turn)];
  return { values, inserts };
}

type LruBeat = 'new' | 'hit' | 'miss' | 'over';

/** What each rung's strip is made of, in order — 'new' past capacity is the eviction. */
const LRU_STRIPS: readonly (readonly LruBeat[])[] = [
  ['new', 'hit'],
  ['new', 'new', 'hit'],
  ['new', 'new', 'hit', 'new'],
  ['new', 'new', 'new', 'miss', 'hit'],
  ['new', 'new', 'hit', 'new', 'miss', 'over'],
];

function lruBoard(
  rng: ArcadeRng,
  index: number,
  step: number,
): Pick<SpliceLevel, 'capacity' | 'ops'> {
  const strip = LRU_STRIPS[index]!;
  const freshKeys = strip.filter((beat) => beat === 'new').length;
  // "Over capacity", "Miss and evict" and "The whole strip" all promise an
  // eviction, so the cache must actually be smaller than the strip's distinct
  // keys — a drawn capacity that fits every key would make the title a lie.
  const capacity =
    index < 2 ? 2 : Math.min(rng.int(2, 2 + Math.min(step, 1)), Math.max(2, freshKeys - 1));
  const keyPool = rng.shuffle(Array.from({ length: 9 }, (_, at) => at + 1));
  let fresh = 0;
  const value = (key: number): number => key * 10 + rng.int(0, 9);
  // Mirror the cache so hits, misses and overwrites are what they claim to be.
  const order: number[] = [];
  const ops: LruOp[] = [];
  const touch = (key: number): void => {
    const at = order.indexOf(key);
    if (at !== -1) order.splice(at, 1);
    order.unshift(key);
    while (order.length > capacity) order.pop();
  };
  for (const beat of strip) {
    if (beat === 'new') {
      const key = keyPool[fresh]!;
      fresh += 1;
      ops.push({ kind: 'put', key, value: value(key) });
      touch(key);
    } else if (beat === 'hit') {
      // The least recent survivor, so the hit visibly moves something.
      const key = order[order.length - 1]!;
      ops.push({ kind: 'get', key });
      touch(key);
    } else if (beat === 'miss') {
      const gone = keyPool.slice(0, fresh).filter((key) => !order.includes(key));
      const key = gone.length ? rng.pick(gone) : keyPool[fresh + 3]!;
      ops.push({ kind: 'get', key });
    } else {
      const key = order[order.length - 1]!;
      ops.push({ kind: 'put', key, value: value(key) });
      touch(key);
    }
  }
  return { capacity, ops };
}

function objectiveFor(level: SpliceLevel): string {
  const { mode, values } = level;
  if (mode === 'kth') {
    // When k divides the row exactly, the last kth node IS the tail: it has no
    // next to fix, so that one cut owes no back write and the objective must not
    // promise two writes on every cut.
    const tailCut = values.length % level.k! === 0;
    return `Walk ${countLabel(values.length, 'node')} of a doubly linked list and cut every ${ordinal(level.k!)} one on both sides${tailCut ? ' — except the last, which is the tail and has no next to fix' : ''}.`;
  }
  if (mode === 'josephus') {
    return `${countLabel(values.length, 'soldier')} in a ring: count ${level.k}, cut the ${ordinal(level.k!)}, repeat until one stands.`;
  }
  if (mode === 'sortedRing') {
    return `Link ${countLabel(level.inserts!.length, 'value')} into a sorted ring of ${values.length}, each from the head you are handed.`;
  }
  const gets = level.ops!.filter((op) => op.kind === 'get').length;
  return `Run ${countLabel(level.ops!.length, 'op')} at capacity ${level.capacity} — ${countLabel(gets, 'get')} to answer, every hit lifted to the front.`;
}

function ordinal(n: number): string {
  return n === 2 ? 'second' : n === 3 ? 'third' : n === 4 ? 'fourth' : `${n}th`;
}

/**
 * The problem line each rung's lesson ends on. The linked-list family's shared
 * training rows are the reversal template — "the processed prefix has its final
 * links", "save the next pointer before rewiring", "moves one node into the
 * finished prefix" — and none of that is true of these four: an LRU cache has no
 * processed prefix, a Josephus ring saves no next pointer, and the sentinels
 * exist precisely to delete the one-node special case. So the ladder only ever
 * appends rows that are this problem's own — its statement, a line derived
 * from this board, its pattern, and the complexity its proof states.
 */
function spliceProblemLine(spec: ProblemArcadeSpec, index: number, level: SpliceLevel): string {
  const at = spec.proof.indexOf('Complexity:');
  const boardLine =
    level.mode === 'kth'
      ? `On this row k = ${level.k}: cut every ${ordinal(level.k!)} node, then restart the count at 1 on the next survivor.`
      : level.mode === 'josephus'
        ? `Here k = ${level.k}: count around the ring, cut the ${ordinal(level.k!)} node, and start again after the cut.`
        : level.mode === 'sortedRing'
          ? level.values.every((value) => value === level.values[0])
            ? `All ${countLabel(level.values.length, 'starting node')} hold the same value; scan a full loop before inserting beside the given head.`
            : `Insert ${countLabel(level.inserts!.length, 'value')} from the given head; the sorted order wraps once at the seam.`
          : `At capacity ${level.capacity}, a present get lifts its node to the front and a miss leaves the list alone.`;
  const lines = [
    spec.statement,
    boardLine,
    `The pattern is ${spec.pattern}, and the board in front of you is that list.`,
    boardLine,
    at === -1 ? boardLine : spec.proof.slice(at),
  ];
  return lines[index % lines.length]!;
}

/**
 * One splice ladder in the problem's own list shape: five rungs of the same
 * algorithm on bigger boards. The mode is the problem's, never a rotation, so
 * the LRU cache never asks for a Josephus count and the ring never grows a
 * prev pointer.
 */
export function buildListSpliceArcadeLevels(spec: ProblemArcadeSpec): SpliceLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|splice`);
  const step = difficultyStep(spec.difficulty);
  const mode = spliceModeFor(spec);
  return TITLES[mode].map((title, index) =>
    pickArcadeLevel<SpliceLevel>(() => {
      const board =
        mode === 'lru'
          ? { values: [], ...lruBoard(rng, index, step) }
          : mode === 'kth'
            ? kthBoard(rng, index, step)
            : mode === 'josephus'
              ? josephusBoard(rng, index)
              : sortedRingBoard(rng, index, step);
      const draft: SpliceLevel = {
        id: arcadeLevelId(index),
        title,
        objective: '',
        lesson: '',
        mode,
        par: 12,
        ...board,
      };
      draft.objective = objectiveFor(draft);
      draft.lesson = `${MECHANICS[mode][index]!} ${spliceProblemLine(spec, index, draft)}`;
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!),
  );
}
