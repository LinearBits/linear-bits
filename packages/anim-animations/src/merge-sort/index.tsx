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
import {
  VizStatRow,
  VizStage,
  VizHint,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import { SortInspector } from '@linear-anim/runtime';

export interface SortInput {
  values: number[];
}

export interface SortState {
  values: number[];
  leftRun: [number, number] | null;
  rightRun: [number, number] | null;
  writeIdx: number | null;
  compareA: number | null;
  compareB: number | null;
  comparisons: number;
  writes: number;
  /**
   * The merge reads from a copy of the two runs while it writes into `values`,
   * so the copy is drawn too: without it a value already overwritten in place
   * (and still waiting in the copy) seems to vanish.
   */
  merge: MergeBuffer | null;
}

export interface MergeBuffer {
  /** Snapshot of values[lo..hi] taken when the merge started. */
  values: number[];
  lo: number;
  /** Length of the left run inside `values`; the right run follows it. */
  leftLen: number;
  /** Next unread position in each run (buffer indices). */
  left: number;
  right: number;
}

function record({ values: initial }: SortInput): Frame<SortState>[] {
  const values = initial.slice();
  const n = values.length;
  const frames: Frame<SortState>[] = [];
  let comparisons = 0;
  let writes = 0;

  const emit = (
    type: string,
    note: string,
    caption: string,
    leftRun: [number, number] | null,
    rightRun: [number, number] | null,
    writeIdx: number | null,
    compareA: number | null,
    compareB: number | null,
    tone?: 'good' | 'bad',
  ) =>
    frames.push({
      move: { type, note, caption, ...(tone !== undefined ? { tone } : {}) },
      state: {
        values: values.slice(),
        leftRun,
        rightRun,
        writeIdx,
        compareA,
        compareB,
        comparisons,
        writes,
        merge: merge && { ...merge, values: merge.values.slice() },
      },
    });
  let merge: MergeBuffer | null = null;

  emit(
    'INIT',
    `n=${n}`,
    `Merge sort: treat each element as a sorted run of length 1, then repeatedly merge adjacent runs into larger sorted runs until one run covers the whole array.`,
    null,
    null,
    null,
    null,
    null,
  );

  for (let width = 1; width < n; width *= 2) {
    for (let lo = 0; lo + width < n; lo += 2 * width) {
      const mid = lo + width - 1;
      const hi = Math.min(lo + 2 * width - 1, n - 1);
      const leftRun: [number, number] = [lo, mid];
      const rightRun: [number, number] = [mid + 1, hi];

      const buffer = values.slice(lo, hi + 1);
      const leftLen = mid - lo + 1;
      let li = 0;
      let ri = leftLen;
      let write = lo;
      const track = () => {
        merge = { values: buffer, lo, leftLen, left: li, right: ri };
      };
      track();

      emit(
        'MERGE',
        `[${lo}..${mid}] + [${mid + 1}..${hi}]`,
        `Merge two adjacent sorted runs: left [${lo}..${mid}] and right [${mid + 1}..${hi}]. Copy them aside, compare their fronts and write the smaller value back, one slot at a time.`,
        leftRun,
        rightRun,
        null,
        null,
        null,
      );

      while (li < leftLen && ri < buffer.length) {
        const aIdx = lo + li;
        const bIdx = lo + ri;
        comparisons++;
        emit(
          'CMP',
          `${buffer[li]!} ? ${buffer[ri]!}`,
          `Compare the run fronts: left ${buffer[li]!} at ${aIdx} vs right ${buffer[ri]!} at ${bIdx}. The smaller one is written next.`,
          leftRun,
          rightRun,
          null,
          aIdx,
          bIdx,
        );
        const fromLeft = buffer[li]! <= buffer[ri]!;
        if (fromLeft) {
          values[write] = buffer[li]!;
          writes++;
          li++;
        } else {
          values[write] = buffer[ri]!;
          writes++;
          ri++;
        }
        track();
        emit(
          'WRITE',
          `pos ${write} = ${values[write]}`,
          `Write the smaller value ${values[write]}, from the ${fromLeft ? 'left' : 'right'} run, into position ${write}, then advance that run's front.`,
          leftRun,
          rightRun,
          write,
          null,
          null,
        );
        write++;
      }

      while (li < leftLen) {
        values[write] = buffer[li]!;
        writes++;
        li++;
        track();
        emit(
          'WRITE',
          `pos ${write} = ${values[write]}`,
          `Right run is exhausted, so copy the remaining left value ${values[write]} into position ${write}.`,
          leftRun,
          rightRun,
          write,
          null,
          null,
        );
        write++;
      }

      while (ri < buffer.length) {
        values[write] = buffer[ri]!;
        writes++;
        ri++;
        track();
        emit(
          'WRITE',
          `pos ${write} = ${values[write]}`,
          `Left run is exhausted, so copy the remaining right value ${values[write]} into position ${write}.`,
          leftRun,
          rightRun,
          write,
          null,
          null,
        );
        write++;
      }
      merge = null;
    }
  }

  emit(
    'DONE',
    'sorted ✓',
    `Every pair of runs has been merged up to a single run covering the array — it is fully sorted.`,
    null,
    null,
    null,
    null,
    null,
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<SortState>) {
  const s = frame.state;
  const done = s.leftRun === null && s.rightRun === null && frame.move.type === 'DONE';
  const inSpan = (i: number): boolean => {
    const l = s.leftRun;
    const r = s.rightRun;
    return (l !== null && i >= l[0] && i <= l[1]) || (r !== null && i >= r[0] && i <= r[1]);
  };
  const tone = (i: number): BarTone => {
    if (done) return 'sorted';
    if (s.writeIdx === i) return 'swap';
    // Mid-merge the compared values live in the buffer row, not at these slots.
    if (!s.merge && (s.compareA === i || s.compareB === i)) return 'compare';
    if (inSpan(i)) return 'pivot';
    return 'idle';
  };
  const merge = s.merge;
  const bufferPointers: ArrayPointer[] = [];
  if (merge && merge.left < merge.leftLen) {
    bufferPointers.push({ i: merge.left, label: 'L', tone: 'accent', place: 'above' });
  }
  if (merge && merge.right < merge.values.length) {
    bufferPointers.push({ i: merge.right, label: 'R', tone: 'warn', place: 'above' });
  }
  const bufferTone = (k: number): string => {
    if (!merge) return '';
    const consumed = k < merge.leftLen ? k < merge.left : k < merge.right;
    if (consumed) return 'dead';
    return k === merge.left || k === merge.right ? 'mid' : '';
  };
  const span =
    s.leftRun !== null && s.rightRun !== null
      ? `[${s.leftRun[0]}..${s.leftRun[1]}]+[${s.rightRun[0]}..${s.rightRun[1]}]`
      : '—';
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="ops">
            <RailStat k="cmps" v={s.comparisons} />
            <RailStat k="writes" v={s.writes} tone="accent" />
          </RailGroup>
          <RailGroup label="merge">
            <RailStat k="span" v={span} />
          </RailGroup>
          {done && <RailResult label="result" value="sorted" tone="good" />}
        </>
      }
    >
      <ArrayBars values={s.values} tone={tone} />
      {merge && (
        <>
          <VizHint>merge buffer · copy of the two runs</VizHint>
          <ArrayRow
            values={merge.values}
            cellTone={bufferTone}
            pointers={bufferPointers}
            windowRange={null}
            label={(k) => merge.lo + k}
          />
        </>
      )}
    </VizStage>
  );
}

function Inspector({ frame, selectedNode }: InspectorProps<SortState>) {
  return (
    <SortInspector
      frame={frame}
      selectedNode={selectedNode}
      metricLabel="writes"
      metricValue={(s) => s.writes}
      hideSorted
      extra={(s) => {
        const span =
          s.leftRun !== null && s.rightRun !== null
            ? `[${s.leftRun[0]}..${s.leftRun[1]}] + [${s.rightRun[0]}..${s.rightRun[1]}]`
            : '—';
        return <VizStatRow k="merge span" v={span} />;
      }}
    />
  );
}

const pySolution = `# Merge Sort -- O(n log n) time, O(n) auxiliary space
def merge_sort(nums: list[int]) -> None:
    n = len(nums)
    buf = [0] * n
    width = 1
    while width < n:
        lo = 0
        while lo + width < n:
            mid = lo + width
            hi = min(lo + 2 * width, n)
            i, j, k = lo, mid, lo
            while i < mid and j < hi:
                if nums[i] <= nums[j]:
                    buf[k] = nums[i]
                    i += 1
                else:
                    buf[k] = nums[j]
                    j += 1
                k += 1
            while i < mid:
                buf[k] = nums[i]
                i, k = i + 1, k + 1
            while j < hi:
                buf[k] = nums[j]
                j, k = j + 1, k + 1
            nums[lo:hi] = buf[lo:hi]
            lo += 2 * width
        width *= 2
`;

const javaSolution = `class Solution {
    void mergeSort(int[] nums) {
        int[] buffer = new int[nums.length];
        for (int width = 1; width < nums.length; width *= 2) {
            for (int lo = 0; lo + width < nums.length; lo += 2 * width) {
                int mid = lo + width;
                int hi = Math.min(lo + 2 * width, nums.length);
                int i = lo, j = mid, k = lo;
                while (i < mid && j < hi) {
                    buffer[k++] = nums[i] <= nums[j] ? nums[i++] : nums[j++];
                }
                while (i < mid) buffer[k++] = nums[i++];
                while (j < hi) buffer[k++] = nums[j++];
                System.arraycopy(buffer, lo, nums, lo, hi - lo);
            }
        }
    }
}
`;

const tsSolution = `// Merge Sort -- O(n log n) time, O(n) auxiliary space
function mergeSort(nums: number[]): void {
  const n = nums.length;
  const buf = new Array<number>(n);
  for (let width = 1; width < n; width *= 2) {
    for (let lo = 0; lo + width < n; lo += 2 * width) {
      const mid = lo + width;
      const hi = Math.min(lo + 2 * width, n);
      let i = lo;
      let j = mid;
      let k = lo;
      while (i < mid && j < hi) {
        buf[k++] = nums[i] <= nums[j] ? nums[i++] : nums[j++];
      }
      while (i < mid) buf[k++] = nums[i++];
      while (j < hi) buf[k++] = nums[j++];
      for (let t = lo; t < hi; t++) nums[t] = buf[t];
    }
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
    cases: { good: goodCases, bad: badCases, intro, goodLabel: 'merge steps' },
    simulateQuestion: 'Which merge or split happens next?',
  },
});

export const mergeSortPlugin = definePlugin<SortInput, SortState>({
  meta: {
    id: 'merge-sort',
    title: 'Merge Sort',
    difficulty: 'Medium',
    tags: ['array', 'sorting'],
    summary:
      'Treat each element as a sorted run, then repeatedly merge adjacent runs by comparing their fronts and writing the smaller value back, doubling run width each pass.',
    timeComplexity: 'O(n log n)',
    spaceComplexity: 'O(n)',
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
