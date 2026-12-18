import {
  definePlugin,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
} from '@linear-anim/runtime';
import { wireTeachingStack } from '@linear-anim/runtime';
import { verdictAlwaysOk } from '@linear-anim/runtime';
import { goodCases, badCases, intro } from './cases';
import { quiz, codePieces, goSolution } from './practice';
import { ArrayBars, type BarTone } from '@linear-anim/runtime';
import { VizStatRow, VizStage, RailGroup, RailStat, RailResult } from '@linear-anim/runtime';
import { SortInspector } from '@linear-anim/runtime';

export interface SortInput {
  values: number[];
}

export interface SortState {
  values: number[];
  heapSize: number;
  parent: number | null;
  child: number | null;
  swap: [number, number] | null;
  sortedFrom: number;
  comparisons: number;
  swaps: number;
  phase: 'build' | 'sort' | 'done';
}

function record({ values: initial }: SortInput): Frame<SortState>[] {
  const values = initial.slice();
  const n = values.length;
  const frames: Frame<SortState>[] = [];
  let comparisons = 0;
  let swaps = 0;
  let heapSize = n;
  let sortedFrom = n;
  let phase: SortState['phase'] = 'build';

  const emit = (
    type: string,
    note: string,
    caption: string,
    parent: number | null,
    child: number | null,
    swap: [number, number] | null,
    tone?: 'good' | 'bad',
  ) =>
    frames.push({
      move: { type, note, caption, ...(tone !== undefined ? { tone } : {}) },
      state: {
        values: values.slice(),
        heapSize,
        parent,
        child,
        swap,
        sortedFrom,
        comparisons,
        swaps,
        phase,
      },
    });

  const siftDown = (root: number, size: number) => {
    let i = root;
    while (true) {
      const left = 2 * i + 1;
      const right = 2 * i + 2;
      let largest = i;
      if (left < size) {
        comparisons++;
        const parentVal = values[largest]!;
        const leftVal = values[left]!;
        emit(
          'SIFT',
          `${parentVal} ? L ${leftVal}`,
          `Compare parent ${parentVal} at index ${i} with its left child ${leftVal} at index ${left}.`,
          i,
          left,
          null,
        );
        if (leftVal > parentVal) largest = left;
      }
      if (right < size) {
        comparisons++;
        const largestVal = values[largest]!;
        const rightVal = values[right]!;
        emit(
          'SIFT',
          `${largestVal} ? R ${rightVal}`,
          `Compare current largest ${largestVal} at index ${largest} with the right child ${rightVal} at index ${right}.`,
          i,
          right,
          null,
        );
        if (rightVal > largestVal) largest = right;
      }
      if (largest === i) break;
      const atI = values[i]!;
      const atLargest = values[largest]!;
      values[i] = atLargest;
      values[largest] = atI;
      swaps++;
      emit(
        'SWAP',
        `swap ${i}↔${largest}`,
        `The child ${values[i]} at index ${largest} was larger, so swap it up to the parent slot ${i} to restore the heap property.`,
        i,
        largest,
        [i, largest],
      );
      i = largest;
    }
  };

  emit(
    'INIT',
    `n=${n}`,
    `Heap sort: read the array as a binary max-heap in level order — the children of index i live at 2i+1 and 2i+2. First build a max-heap, then repeatedly extract the root.`,
    null,
    null,
    null,
  );

  for (let i = Math.floor(n / 2) - 1; i >= 0; i--) {
    emit(
      'HEAPIFY',
      `heapify @${i}`,
      `Build phase: sift down the subtree rooted at index ${i} so its largest value rises to the top.`,
      i,
      null,
      null,
    );
    siftDown(i, n);
  }

  phase = 'sort';
  emit(
    'HEAPIFY',
    `max-heap ready`,
    `The max-heap is built — index 0 now holds the largest value of the whole array.`,
    0,
    null,
    null,
  );

  for (let end = n - 1; end > 0; end--) {
    const root = values[0]!;
    const tail = values[end]!;
    values[0] = tail;
    values[end] = root;
    swaps++;
    heapSize = end;
    sortedFrom = end;
    emit(
      'EXTRACT',
      `extract → ${end}`,
      `Extract the max: swap the root into the sorted tail at index ${end}, then shrink the heap to length ${end}.`,
      0,
      null,
      [0, end],
    );
    siftDown(0, end);
  }

  phase = 'done';
  sortedFrom = 0;
  heapSize = 0;
  emit(
    'DONE',
    'sorted ✓',
    `Every root has been extracted to the tail — the array is fully sorted.`,
    null,
    null,
    null,
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<SortState>) {
  const s = frame.state;
  const tone = (i: number): BarTone => {
    if (i >= s.sortedFrom) return 'sorted';
    if (s.swap && (s.swap[0] === i || s.swap[1] === i)) return 'swap';
    if (i === s.parent || i === s.child) return 'compare';
    if (s.phase === 'sort' && i === 0) return 'pivot';
    return 'idle';
  };
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="phase">
            <RailStat k="phase" v={s.phase} tone={s.phase === 'done' ? 'good' : 'accent'} />
            <RailStat k="heap" v={s.heapSize} />
          </RailGroup>
          <RailGroup label="ops">
            <RailStat k="cmp" v={s.comparisons} />
            <RailStat k="swap" v={s.swaps} />
          </RailGroup>
          {s.phase === 'done' && <RailResult label="result" value="sorted" tone="good" />}
        </>
      }
    >
      <ArrayBars values={s.values} tone={tone} />
    </VizStage>
  );
}

function Inspector({ frame, selectedNode }: InspectorProps<SortState>) {
  return (
    <SortInspector
      frame={frame}
      selectedNode={selectedNode}
      hideSorted
      extra={(s) => (
        <>
          <VizStatRow k="heap size" v={s.heapSize} />
          <VizStatRow k="phase" v={s.phase} />
        </>
      )}
    />
  );
}

const pySolution = `# Heap Sort -- O(n log n) time, O(1) space
def heap_sort(nums: list[int]) -> None:
    for root in range(len(nums) // 2 - 1, -1, -1):
        sift_down(nums, root, len(nums))
    for end in range(len(nums) - 1, 0, -1):
        nums[0], nums[end] = nums[end], nums[0]
        sift_down(nums, 0, end)


def sift_down(nums: list[int], root: int, size: int) -> None:
    while True:
        largest = root
        left, right = 2 * root + 1, 2 * root + 2
        if left < size and nums[left] > nums[largest]:
            largest = left
        if right < size and nums[right] > nums[largest]:
            largest = right
        if largest == root:
            return
        nums[root], nums[largest] = nums[largest], nums[root]
        root = largest
`;

const javaSolution = `class Solution {
    void heapSort(int[] nums) {
        for (int root = nums.length / 2 - 1; root >= 0; root--) {
            siftDown(nums, root, nums.length);
        }
        for (int end = nums.length - 1; end > 0; end--) {
            int value = nums[0];
            nums[0] = nums[end];
            nums[end] = value;
            siftDown(nums, 0, end);
        }
    }

    private void siftDown(int[] nums, int root, int size) {
        while (true) {
            int largest = root;
            int left = 2 * root + 1;
            int right = left + 1;
            if (left < size && nums[left] > nums[largest]) largest = left;
            if (right < size && nums[right] > nums[largest]) largest = right;
            if (largest == root) return;
            int value = nums[root];
            nums[root] = nums[largest];
            nums[largest] = value;
            root = largest;
        }
    }
}
`;

const tsSolution = `// Heap Sort -- O(n log n) time, O(1) space
function heapSort(nums: number[]): void {
  for (let root = Math.floor(nums.length / 2) - 1; root >= 0; root--) {
    siftDown(nums, root, nums.length);
  }
  for (let end = nums.length - 1; end > 0; end--) {
    [nums[0], nums[end]] = [nums[end], nums[0]];
    siftDown(nums, 0, end);
  }
}

function siftDown(nums: number[], root: number, size: number): void {
  while (true) {
    let largest = root;
    const left = 2 * root + 1;
    const right = left + 1;
    if (left < size && nums[left] > nums[largest]) largest = left;
    if (right < size && nums[right] > nums[largest]) largest = right;
    if (largest === root) return;
    [nums[root], nums[largest]] = [nums[largest], nums[root]];
    root = largest;
  }
}
`;

const inputs = [
  { id: 'mix', label: '[5, 2, 8, 1, 9, 3]', value: { values: [5, 2, 8, 1, 9, 3] } },
  {
    id: 'rev',
    label: '[8, 7, 6, 5, 4, 3, 2] · reversed',
    value: { values: [8, 7, 6, 5, 4, 3, 2] },
  },
  {
    id: 'dup',
    label: '[4, 2, 4, 1, 3, 2, 4, 1] · dups',
    value: { values: [4, 2, 4, 1, 3, 2, 4, 1] },
  },
];
const verdict = verdictAlwaysOk('sorted');
const teaching = wireTeachingStack({
  record,
  View,
  inputs,
  verdict,
  practice: {
    quiz,
    codePieces,
    cases: { good: goodCases, bad: badCases, intro, goodLabel: 'heapify steps' },
    simulateQuestion: 'Which heap sift happens next?',
  },
});

export const heapSortPlugin = definePlugin<SortInput, SortState>({
  meta: {
    id: 'heap-sort',
    title: 'Heap Sort',
    difficulty: 'Medium',
    tags: ['array', 'sorting', 'heap'],
    summary:
      'Read the array as an in-place binary max-heap, build it by sifting parents down, then repeatedly swap the root to the tail and re-heapify the shrinking prefix.',
    timeComplexity: 'O(n log n)',
    spaceComplexity: 'O(1)',
  },
  inputs,
  record,
  View,
  Inspector,
  verdict,
  code: { text: goSolution, lang: 'go', file: 'solution.go' },
  extraCode: [
    { text: pySolution, lang: 'python', file: 'solution.py' },
    { text: javaSolution, lang: 'java', file: 'Solution.java' },
    { text: tsSolution, lang: 'typescript', file: 'solution.ts' },
  ],
  codePieces,
  quiz,
  tabs: teaching.tabs,
  wires: teaching.wires,
  editable: [{ key: 'values', label: 'Array', type: 'numberArray', min: 0, max: 99 }],
});
