import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  RailStack,
  VizStatRow,
  VizInspector,
  VizEmpty,
  vizText,
} from '@linear-anim/runtime';

interface CartesianInput {
  lists: string[][];
}

interface CartesianState {
  lists: string[][];
  path: string[]; // chosen element from each list so far
  picks: number[]; // index chosen in each list so far (duplicates make values ambiguous)
  depth: number | null; // which list index we are choosing from (the active row)
  pick: number | null; // index within lists[depth] currently chosen
  results: string[][];
  skipped: number; // finished paths whose tuple was already in the key set
  done: boolean;
}

/** The reference's key: every element length-prefixed, so element boundaries survive. */
function pathKey(path: string[]): string {
  return path.map((v) => `${v.length}:${v};`).join('');
}

function record({ lists }: CartesianInput): Frame<CartesianState>[] {
  const path: string[] = [];
  const picks: number[] = [];
  const results: string[][] = [];
  const seen = new Set<string>();
  let skipped = 0;

  const { emit, frames } = createRecorder<CartesianState>(() => ({
    lists: lists,
    path: path.slice(),
    picks: picks.slice(),
    results: results.map((r) => r.slice()),
    skipped,
    depth: null,
    pick: null,
    done: false,
  }));

  const total = lists.reduce((acc, l) => acc * l.length, 1);
  // Quote elements when they contain commas or spaces, or the captions become ambiguous.
  const quoted = lists.some((l) => l.some((v) => /[,\s]/.test(v)));
  const show = (v: string) => (quoted ? JSON.stringify(v) : v);
  const fmt = (xs: string[]) => `(${xs.map(show).join(', ')})`;
  const plural = (k: number, word: string) => `${k} ${word}${k === 1 ? '' : 's'}`;

  emit(
    'INIT',
    `${lists.length} lists`,
    'Pick one element from each list, then drop the last pick. A key set keeps a repeated tuple once.',
    { depth: 0, pick: null },
  );

  const backtrack = (i: number) => {
    if (i === lists.length) {
      const key = pathKey(path);
      const keyText = quoted ? ` (key ${key})` : '';
      if (seen.has(key)) {
        skipped += 1;
        emit(
          'SKIP',
          `dup ${fmt(path)}`,
          `Picked from every list, but ${fmt(path)}${keyText} is already in the key set — a repeated element built it again, so skip it.`,
          { depth: null, pick: null },
        );
        return;
      }
      seen.add(key);
      results.push(path.slice());
      emit(
        'RECORD',
        `+${fmt(path)}`,
        `Picked from every list — ${fmt(path)}${keyText} is not in the key set yet, so record it (${results.length} so far).`,
        { depth: null, pick: null },
        'good',
      );
      return;
    }
    const list = lists[i]!;
    if (list.length === 0) {
      emit(
        'PRUNE',
        `list ${i} empty`,
        `List ${i} is empty, so there is nothing to pick and no tuple can be completed on this path.`,
        { depth: i, pick: null },
      );
      return;
    }
    for (let j = 0; j < list.length; j++) {
      const v = list[j]!;
      path.push(v);
      picks.push(j);
      emit(
        'CHOOSE',
        `list ${i} → ${v}`,
        `From list ${i} = [${list.map(show).join(', ')}] choose ${JSON.stringify(v)} and recurse into list ${i + 1}. Tuple so far is ${fmt(path)}.`,
        { depth: i, pick: j },
      );
      backtrack(i + 1);
      path.pop();
      picks.pop();
      const next =
        j + 1 < list.length
          ? `try the next element of list ${i}`
          : i === 0
            ? 'list 0 is used up, so the search is over'
            : `list ${i} is used up, so return to list ${i - 1}`;
      emit(
        'BACKTRACK',
        `undo ${v}`,
        `Back in list ${i}: drop ${JSON.stringify(v)} and ${next}. Tuple so far is ${fmt(path)}.`,
        { depth: i, pick: j },
      );
    }
  };

  backtrack(0);
  emit(
    'DONE',
    `${results.length} tuples`,
    skipped === 0
      ? `All branches explored — ${plural(total, 'path')}, ${plural(results.length, 'distinct tuple')}.`
      : `All branches explored — ${plural(total, 'path')} gave ${plural(results.length, 'distinct tuple')}; the key set skipped ${plural(skipped, 'repeat')}.`,
    { depth: null, pick: null, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<CartesianState>) {
  const s = frame.state;
  const rail = (
    <>
      <RailGroup label="tuple">
        <RailStat k="path" v={s.path.length ? `(${s.path.join(', ')})` : '—'} tone="accent" />
        <RailStat k="skipped" v={s.skipped} />
      </RailGroup>
      <RailStack
        label="results"
        items={s.results.map((r) => `(${r.join(', ')})`)}
        topLabel="last"
      />
      {s.done && <RailResult label="answer" value={`${s.results.length} tuples`} tone="good" />}
    </>
  );
  return (
    <VizStage rail={rail}>
      <div className="flex flex-col gap-2">
        {s.lists.map((list, i) => {
          const isActive = s.depth === i;
          const chosenIdx = i < s.picks.length ? s.picks[i]! : -1;
          const pointers: ArrayPointer[] = [];
          if (isActive && s.pick !== null) {
            pointers.push({ i: s.pick, label: 'pick', tone: 'warn', place: 'above' });
          }
          const tone = (j: number) => {
            if (isActive && s.pick === j) return 'mid';
            if (!isActive && j === chosenIdx) return 'match';
            return '';
          };
          return (
            <div key={i} className="flex items-center gap-2">
              <span className={cn('w-12 shrink-0 text-ink3', vizText.xs)}>list {i}</span>
              {list.length ? (
                <ArrayRow values={list} cellTone={tone} pointers={pointers} />
              ) : (
                <span className={cn('text-ink3', vizText.xs)}>(empty)</span>
              )}
            </div>
          );
        })}
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<CartesianState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const total = s.lists.reduce((acc, l) => acc * l.length, 1);
  return (
    <VizInspector>
      <VizStatRow k="lists" v={s.lists.length} />
      <VizStatRow k="active list" v={s.depth ?? '—'} />
      <VizStatRow k="tuple" v={`(${s.path.join(', ')})`} />
      <VizStatRow k="key" v={s.path.length ? pathKey(s.path) : '—'} />
      <VizStatRow k="found" v={s.results.length} />
      <VizStatRow k="skipped repeats" v={s.skipped} />
      <VizStatRow k="paths (∏ sizes)" v={total} />
    </VizInspector>
  );
}

export const manifestId = 'imp-42-cartesian-product-of-multiple-arrays';
export const title = 'Cartesian Product of Multiple Arrays';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'small', label: '[[1,2],[3,4],[5]]', value: { lists: [['1', '2'], ['3', '4'], ['5']] } },
    {
      id: 'colors',
      label: '[[a,b],[x,y]]',
      value: {
        lists: [
          ['a', 'b'],
          ['x', 'y'],
        ],
      },
    },
    {
      id: 'dupes',
      label: '[[1,1],[2],[3,4]]',
      value: { lists: [['1', '1'], ['2'], ['3', '4']] },
      hint: '2 tuples: [1,2,3] and [1,2,4]. The two 1s in list 0 build each of those rows twice, and the key set keeps each row once.',
    },
    {
      id: 'commas',
      label: '[["a,b","a"],["c","b,c"]]',
      value: {
        lists: [
          ['a,b', 'a'],
          ['c', 'b,c'],
        ],
      },
      hint: '4 distinct tuples: ["a,b","c"], ["a,b","b,c"], ["a","c"] and ["a","b,c"]. A key made by joining with "," gives ["a,b","c"] and ["a","b,c"] the same key a,b,c and drops a real tuple, so the key must keep element boundaries.',
    },
  ] satisfies SampleInput<CartesianInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CartesianState | undefined;
    return { ok: true, label: `${s ? s.results.length : 0} tuples` };
  },
};
