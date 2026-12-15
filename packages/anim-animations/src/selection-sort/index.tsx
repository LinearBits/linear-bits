import {
  definePlugin,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
} from '@linear-anim/runtime';
import { ArrayBars, type BarTone } from '@linear-anim/runtime';
import { wireTeachingStack } from '@linear-anim/runtime';
import {
  createSelectionSortRecorder,
  type SortInput,
  type SelectionSortState as SortState,
} from '@linear-anim/runtime';
import { verdictAlwaysOk } from '@linear-anim/runtime';
import { goodCases, badCases, intro } from './cases';
import { quiz, codePieces } from './practice';
import { SortInspector } from '@linear-anim/runtime';
import { VizStage, RailGroup, RailStat, RailResult } from '@linear-anim/runtime';

function record({ values: initial }: SortInput): Frame<SortState>[] {
  const { values, n, frames, emit, incCompare, incSwap, setSortedUpto } =
    createSelectionSortRecorder(initial);

  emit(
    'INIT',
    `n=${n}`,
    `Selection sort: each round, scan the unsorted suffix to find the smallest value, then swap it to the front. The prefix stays sorted.`,
    null,
    null,
  );

  for (let i = 0; i < n - 1; i++) {
    let minIdx = i;
    emit(
      'MIN',
      `min=${minIdx}`,
      `Start round ${i + 1}: assume the smallest of the unsorted part is at ${minIdx} (value ${values[minIdx]}).`,
      null,
      minIdx,
    );
    for (let j = i + 1; j < n; j++) {
      incCompare();
      const atJ = values[j]!;
      const atMin = values[minIdx]!;
      emit(
        'SCAN',
        `${atJ} ? ${atMin}`,
        `Compare ${atJ} at index ${j} against the current minimum ${atMin}.`,
        j,
        minIdx,
      );
      if (atJ < atMin) {
        minIdx = j;
        emit(
          'MIN',
          `min=${minIdx}`,
          `${atJ} is smaller, so the new minimum is at index ${minIdx}.`,
          null,
          minIdx,
        );
      }
    }
    if (minIdx !== i) {
      const atI = values[i]!;
      const atMin = values[minIdx]!;
      values[i] = atMin;
      values[minIdx] = atI;
      incSwap();
      emit(
        'SWAP',
        `swap ${i}↔${minIdx}`,
        `Swap the minimum ${atMin} from index ${minIdx} into position ${i}; it now holds its final value.`,
        null,
        i,
      );
    } else {
      emit(
        'SWAP',
        `min already @${i}`,
        `The minimum is already at index ${i}, so no swap is needed.`,
        null,
        i,
      );
    }
    setSortedUpto(i + 1);
    emit(
      'LOCK',
      `sorted ${i + 1}`,
      `Index ${i} is locked in. The sorted prefix now spans the first ${i + 1} element${i === 0 ? '' : 's'}.`,
      null,
      null,
    );
  }
  setSortedUpto(n);
  emit(
    'DONE',
    'sorted ✓',
    `Only one element remains, so it's already in place — the array is fully sorted.`,
    null,
    null,
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<SortState>) {
  const s = frame.state;
  const done = frame.move.type === 'DONE';
  const tone = (i: number): BarTone => {
    if (i < s.sortedUpto) return 'sorted';
    if (i === s.minIdx) return 'min';
    if (i === s.compare) return 'compare';
    return 'idle';
  };
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="round">
            <RailStat k="min@" v={s.minIdx ?? '—'} tone="accent" />
            <RailStat k="sorted" v={s.sortedUpto} tone={s.sortedUpto > 0 ? 'good' : undefined} />
          </RailGroup>
          <RailGroup label="stats">
            <RailStat k="cmps" v={s.comparisons} />
            <RailStat k="swaps" v={s.swaps} />
          </RailGroup>
          {done && <RailResult label="result" value="sorted ✓" tone="good" />}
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
      sortedLabel="sorted prefix"
      sortedValue={(s) =>
        s.sortedUpto > 0 ? `${s.sortedUpto} element${s.sortedUpto === 1 ? '' : 's'}` : '— (none)'
      }
    />
  );
}

const goSolution = `func selectionSort(nums []int) {
	n := len(nums)
	for i := 0; i < n-1; i++ {
		minIdx := i
		for j := i + 1; j < n; j++ {
			if nums[j] < nums[minIdx] {
				minIdx = j
			}
		}
		if minIdx != i {
			nums[i], nums[minIdx] = nums[minIdx], nums[i]
		}
	}
}
`;

const pySolution = `# Selection Sort -- O(n^2) comparisons, O(1) space

def selection_sort(nums: list[int]) -> None:
    n = len(nums)
    for i in range(n - 1):
        min_idx = i
        for j in range(i + 1, n):
            if nums[j] < nums[min_idx]:
                min_idx = j
        if min_idx != i:
            nums[i], nums[min_idx] = nums[min_idx], nums[i]
`;

const javaSolution = `class Solution {
    void selectionSort(int[] nums) {
        for (int i = 0; i < nums.length - 1; i++) {
            int minIndex = i;
            for (int j = i + 1; j < nums.length; j++) {
                if (nums[j] < nums[minIndex]) minIndex = j;
            }
            if (minIndex != i) {
                int value = nums[i];
                nums[i] = nums[minIndex];
                nums[minIndex] = value;
            }
        }
    }
}
`;

const tsSolution = `// Selection Sort -- O(n^2) comparisons, O(1) space

function selectionSort(nums: number[]): void {
  const n = nums.length;
  for (let i = 0; i < n - 1; i++) {
    let minIdx = i;
    for (let j = i + 1; j < n; j++) {
      if (nums[j] < nums[minIdx]) minIdx = j;
    }
    if (minIdx !== i) [nums[i], nums[minIdx]] = [nums[minIdx], nums[i]];
  }
}
`;

const inputs = [
  { id: 'mix', label: '[5, 2, 8, 1, 9, 3]', value: { values: [5, 2, 8, 1, 9, 3] } },
  { id: 'rev', label: '[7, 6, 5, 4, 3] · worst', value: { values: [7, 6, 5, 4, 3] } },
  { id: 'near', label: '[1, 2, 4, 3, 5] · nearly sorted', value: { values: [1, 2, 4, 3, 5] } },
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
    cases: {
      good: goodCases,
      bad: badCases,
      intro,
      goodLabel: 'selection passes',
      badLabel: 'worst cases',
    },
    simulateQuestion: 'Which index is chosen as the minimum next?',
  },
});

export const selectionSortPlugin = definePlugin<SortInput, SortState>({
  meta: {
    id: 'selection-sort',
    title: 'Selection Sort',
    difficulty: 'Easy',
    tags: ['array', 'sorting'],
    summary:
      'Each round, scan the unsorted suffix for its minimum and swap it into the next slot; the prefix grows sorted one element at a time.',
    timeComplexity: 'O(n²)',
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
