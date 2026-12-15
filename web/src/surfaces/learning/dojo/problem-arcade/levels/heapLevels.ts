import {
  HEAP_TREE_CAPACITY,
  applyMove,
  canSiftUp,
  createState,
  isComplete,
  leftChildIndex,
  smallerChildIndex,
  type HeapLevel,
  type HeapMove,
  type HeapOp,
} from '@/surfaces/learning/dojo/games/heap/engine/heap';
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

const TITLES = ['Rise up', 'Serve the minimum', 'Mixed shift', 'Deeper tree', 'Boss heap'];

const MECHANICS = [
  'A new value joins at the next free slot and bubbles up while its parent is bigger.',
  'Pop serves the root, the last element takes its place, and the repair sifts down.',
  'Inserts and pops interleave, and the invariant has to hold after every single one.',
  'Depth costs a swap, not a scan: repairs walk one path of the tree, never the whole array.',
  'Parent ≤ children after every operation — that promise is the entire data structure.',
];

/** Calibrated against the authored Top of the Heap ladder (8, 8, 12, 12, 16 moves). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 5, max: 10 },
  { min: 6, max: 12 },
  { min: 8, max: 15 },
  { min: 9, max: 18 },
  { min: 11, max: 22 },
];

/** The textbook repair run: sift while the invariant is broken, settle the moment it holds. */
export function canonicalHeapActions(level: HeapLevel): number | null {
  let state = createState(level);
  let actions = 0;
  for (let guard = 0; guard < 4000; guard += 1) {
    if (isComplete(state)) return actions;
    const phase = state.phase;
    if (phase.kind === 'done') return actions;
    let move: HeapMove;
    if (phase.kind === 'siftUp') {
      move = canSiftUp(state.heap, phase.index) ? 'up' : 'settle';
    } else {
      const child = smallerChildIndex(state.heap, phase.index);
      move =
        child !== null && state.heap[child]! < state.heap[phase.index]!
          ? child === leftChildIndex(phase.index)
            ? 'left'
            : 'right'
          : 'settle';
    }
    const result = applyMove(state, move);
    if (!result.ok) return null;
    state = result.state;
    actions += 1;
  }
  return null;
}

function minHeapSeed(rng: ArcadeRng, size: number): number[] {
  const heap: number[] = [];
  for (let count = 0; count < size; count += 1) {
    heap.push(rng.int(1, 60));
    let index = heap.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (heap[parent]! <= heap[index]!) break;
      [heap[parent], heap[index]] = [heap[index]!, heap[parent]!];
      index = parent;
    }
  }
  return heap;
}

/** One min-heap ladder — this problem's own seed arrays and operation scripts. */
export function buildHeapArcadeLevels(spec: ProblemArcadeSpec): HeapLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|heap`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    const seedSize = index === 0 ? 3 : Math.min(9, 3 + index + step);
    return pickArcadeLevel<HeapLevel>(() => {
      const seed = minHeapSeed(rng, seedSize);
      const ops: HeapOp[] = [];
      let live = seed.length;
      const opCount = 2 + index + step;
      for (let count = 0; count < opCount; count += 1) {
        const wantsPop = index === 1 ? true : index === 0 ? false : live > 1 && rng.int(0, 1) === 1;
        // The tree board draws at most HEAP_TREE_CAPACITY nodes — never insert past it.
        if ((wantsPop || live >= HEAP_TREE_CAPACITY) && live > 0) {
          ops.push({ kind: 'pop' });
          live -= 1;
        } else {
          ops.push({ kind: 'insert', value: rng.int(1, 60) });
          live += 1;
        }
      }
      const draft: HeapLevel = {
        id: arcadeLevelId(index),
        title,
        objective: `Run ${ops.length} operations and keep every parent ≤ its children.`,
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        seed,
        ops,
        par: ops.length * 3,
      };
      // An unrepairable script scores as infinitely far from the window.
      return { ...draft, par: canonicalHeapActions(draft) ?? Number.MAX_SAFE_INTEGER };
    }, PAR_WINDOWS[index]!);
  });
}
