import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface SortListInput {
  list: number[];
}

interface SortNode {
  id: number;
  value: number;
}

interface SortListState {
  // The whole list as it currently stands (the original head order until merges rebuild it).
  chain: number[];
  nodeIds: number[]; // stable original node ids
  nodeValues: number[]; // immutable value indexed by stable node id
  chainIds: number[]; // current left-to-right order of node ids
  next: (number | null)[]; // live Next target indexed by stable node id
  head: number | null; // live head node id
  // Range of `chain` the current step is operating on, [lo, hi] inclusive, or null.
  range: [number, number] | null;
  // Split point inside the active range (index of the first node of the right half), or null.
  split: number | null;
  // Two values being compared during a merge, by their position in `chain`, or null.
  compare: [number, number] | null;
  // Indices of `chain` already placed into the merged output for the active merge.
  placed: number[];
  // The fully sorted result once finished, else null.
  result: number[] | null;
  resultIds: number[] | null; // stable node ids in final sorted order
  depth: number;
  done: boolean;
}

function record({ list }: SortListInput): Frame<SortListState>[] {
  const nodeValues = list.slice();
  const nodeIds = list.map((_, id) => id);
  let chainNodes: SortNode[] = list.map((value, id) => ({ id, value }));
  const nextById = (): (number | null)[] => {
    const next = new Array<number | null>(nodeIds.length).fill(null);
    chainNodes.forEach((node, index) => {
      next[node.id] = index + 1 < chainNodes.length ? chainNodes[index + 1]!.id : null;
    });
    return next;
  };

  const { emit, frames } = createPrepRecorder<SortListState>(() => ({
    chain: chainNodes.map((node) => node.value),
    nodeIds: nodeIds.slice(),
    nodeValues: nodeValues.slice(),
    chainIds: chainNodes.map((node) => node.id),
    next: nextById(),
    head: chainNodes[0]?.id ?? null,
    range: null,
    split: null,
    compare: null,
    placed: [],
    result: null,
    resultIds: null,
    depth: 0,
    done: false,
  }));

  emit(
    'INIT',
    `n=${list.length}`,
    `Sort linked list with merge sort: repeatedly split the list at its middle (slow/fast pointers), sort each half recursively, then merge the two sorted halves back together. The chain below shows the node values left→right.`,
    {},
  );

  const valuesOf = (segment: SortNode[]): number[] => segment.map((node) => node.value);
  const indexOfId = (id: number): number => chainNodes.findIndex((node) => node.id === id);
  const rangeOf = (segment: SortNode[]): [number, number] | null => {
    if (segment.length === 0) return null;
    const positions = segment.map((node) => indexOfId(node.id)).filter((index) => index >= 0);
    if (positions.length === 0) return null;
    return [Math.min(...positions), Math.max(...positions)];
  };
  const placedPositions = (segment: SortNode[]): number[] =>
    segment.map((node) => indexOfId(node.id)).filter((index) => index >= 0);

  const sortRange = (segment: SortNode[], depth: number): SortNode[] => {
    if (segment.length <= 1) {
      if (segment.length === 1) {
        emit(
          'BASE',
          `[${segment[0]!.value}]`,
          `Base case: a single node ([${segment[0]!.value}]) is already sorted, so return it unchanged.`,
          { depth, range: rangeOf(segment), split: null, compare: null, placed: [] },
        );
      }
      return segment;
    }

    // slow/fast split: fast moves twice as fast, so slow lands just before the
    // midpoint. mid = slow.Next. With an array we split at length/2 (ceil for the
    // left, matching the Go pointers starting slow=head, fast=head.Next).
    const half = Math.ceil(segment.length / 2);
    const left = segment.slice(0, half);
    const right = segment.slice(half);
    const range = rangeOf(segment);
    const split = right[0] ? indexOfId(right[0].id) : null;
    emit(
      'SPLIT',
      `${left.length}|${right.length}`,
      `Run slow/fast pointers to find the middle and cut: left half = [${valuesOf(left).join(', ')}], right half = [${valuesOf(right).join(', ')}]. Sort each half on its own.`,
      { depth, range, split, compare: null, placed: [] },
    );

    const sortedLeft = sortRange(left, depth + 1);
    const sortedRight = sortRange(right, depth + 1);

    // mergeSorted: walk both sorted halves, always taking the smaller head.
    const merged: SortNode[] = [];
    let a = 0;
    let b = 0;
    const mergeRange = rangeOf([...sortedLeft, ...sortedRight]);
    const mergeSplit = sortedRight[0] ? indexOfId(sortedRight[0].id) : null;
    emit(
      'MERGE_START',
      `[${valuesOf(sortedLeft).join(',')}]+[${valuesOf(sortedRight).join(',')}]`,
      `Both halves are sorted now. Merge them: compare the front of [${valuesOf(sortedLeft).join(', ')}] with the front of [${valuesOf(sortedRight).join(', ')}] and append the smaller each time.`,
      { depth, range: mergeRange, split: mergeSplit, compare: null, placed: [] },
    );
    while (a < sortedLeft.length && b < sortedRight.length) {
      const av = sortedLeft[a]!;
      const bv = sortedRight[b]!;
      const compare: [number, number] = [indexOfId(av.id), indexOfId(bv.id)];
      if (av.value < bv.value) {
        emit(
          'COMPARE',
          `${av.value} < ${bv.value}`,
          `${av.value} (left) < ${bv.value} (right), so append ${av.value} to the merged list and advance the left pointer.`,
          { depth, range: mergeRange, split: mergeSplit, compare, placed: placedPositions(merged) },
        );
        merged.push(av);
        a++;
      } else {
        emit(
          'COMPARE',
          `${av.value} ≥ ${bv.value}`,
          `${bv.value} (right) ≤ ${av.value} (left), so append ${bv.value} to the merged list and advance the right pointer.`,
          { depth, range: mergeRange, split: mergeSplit, compare, placed: placedPositions(merged) },
        );
        merged.push(bv);
        b++;
      }
    }
    // Whichever half still has nodes is already sorted — attach it wholesale.
    while (a < sortedLeft.length) {
      merged.push(sortedLeft[a]!);
      a++;
    }
    while (b < sortedRight.length) {
      merged.push(sortedRight[b]!);
      b++;
    }

    chainNodes = rebuildChain(chainNodes, segment, merged);
    const mergedRange = rangeOf(merged);
    emit(
      'MERGED',
      `[${valuesOf(merged).join(',')}]`,
      `Merged into [${valuesOf(merged).join(', ')}]. This sorted run is stitched back into the chain shown below.`,
      {
        depth,
        range: mergedRange,
        split: null,
        compare: null,
        placed: mergedRange
          ? Array.from(
              { length: mergedRange[1] - mergedRange[0] + 1 },
              (_, i) => mergedRange[0] + i,
            )
          : [],
      },
      'good',
    );
    return merged;
  };

  const resultNodes = sortRange(chainNodes.slice(), 0);
  chainNodes = resultNodes.slice();
  const result = valuesOf(resultNodes);
  emit(
    'DONE',
    `[${result.join(',')}]`,
    result.length === 0
      ? `The list is empty, so it is already sorted: head (null) is returned with nothing to split or merge.`
      : result.length === 1
        ? `A single node is already sorted, so head is returned as is: [${result[0]!}].`
        : `Every half has been merged. The full list is sorted: [${result.join(', ')}]. Time O(n log n); space O(log n) for the recursion stack — the merges only relink nodes.`,
    {
      result,
      resultIds: resultNodes.map((node) => node.id),
      range: result.length ? [0, result.length - 1] : null,
      split: null,
      compare: null,
      placed: result.map((_, index) => index),
      done: true,
    },
    'good',
  );

  return frames;
}

/**
 * Replace the first contiguous run in `chain` equal to `oldSeg` (in order) with
 * `newSeg`. Both segments hold the same multiset, so the chain length is stable.
 */
function rebuildChain(chain: SortNode[], oldSeg: SortNode[], newSeg: SortNode[]): SortNode[] {
  if (oldSeg.length === 0) return chain;
  const ids = new Set(oldSeg.map((node) => node.id));
  const positions = chain
    .map((node, index) => (ids.has(node.id) ? index : -1))
    .filter((index) => index >= 0);
  if (positions.length !== oldSeg.length) return chain;
  const start = Math.min(...positions);
  const end = Math.max(...positions);
  if (end - start + 1 !== oldSeg.length) return chain;
  return [...chain.slice(0, start), ...newSeg, ...chain.slice(end + 1)];
}

function View({ frame }: PluginViewProps<SortListState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.split !== null) pointers.push({ i: s.split, label: 'mid', tone: 'warn', place: 'above' });

  const placed = new Set(s.placed);
  const tone = (i: number) => {
    if (s.result) return 'found';
    if (s.compare && (i === s.compare[0]! || i === s.compare[1]!)) return 'match';
    if (placed.has(i)) return 'in-window';
    return '';
  };

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        merge sort · <span className="font-mono text-ink">n = {s.chain.length}</span>
        {s.result && (
          <>
            {' · '}
            <span className="text-good">sorted</span>
          </>
        )}
      </div>
      <ArrayRow values={s.chain} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        → {s.chain.join(' → ')}
        {' → null'}
      </div>
      {s.result && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>
          sorted: [{s.result.join(', ')}]
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<SortListState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="n (nodes)" v={s.chain.length} />
      <VizStatRow k="depth" v={s.depth} />
      <VizStatRow
        k="comparing"
        v={s.compare ? `${s.chain[s.compare[0]!]} vs ${s.chain[s.compare[1]!]}` : '—'}
      />
      <VizStatRow k="placed" v={s.placed.length} />
      <VizStatRow k="chain" v={`[${s.chain.join(', ')}]`} />
      <VizStatRow k="result" v={s.result ? `[${s.result.join(', ')}]` : s.done ? 'none' : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-linked-lists-sort-linked-list';
export const title = 'Sort linked list';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-linked-lists-sort-linked-list');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'sl1', label: '[4,2,1,3]', value: { list: [4, 2, 1, 3] } },
    { id: 'sl2', label: '[-1,5,3,4,0]', value: { list: [-1, 5, 3, 4, 0] } },
    {
      id: 'sl3',
      label: '[3,1,3,-2,1] (duplicates)',
      value: { list: [3, 1, 3, -2, 1] },
      hint: 'Expected [-2, 1, 1, 3, 3]: both copies of 1 and of 3 must survive, and merging [1, 3] with [3] compares 3 with 3. A merge written as “if a < b … else if b < a …” never advances on that tie and loops forever.',
    },
    {
      id: 'sl4',
      label: 'empty list',
      value: { list: [] },
      hint: 'Expected an empty list (null): fewer than two nodes is the base case, so head is returned at once. Code that starts the slow/fast split before that check dereferences null.',
    },
  ] satisfies SampleInput<SortListInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SortListState | undefined;
    if (!s?.result) return { ok: false, label: 'unsorted' };
    const ok = s.result.every((v, i) => i === 0 || s.result![i - 1]! <= v);
    return { ok, label: `[${s.result.join(', ')}]` };
  },
};
