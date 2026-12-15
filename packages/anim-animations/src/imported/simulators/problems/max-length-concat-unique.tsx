import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  RailStack,
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';

interface MaxLenInput {
  arr: string[];
}

interface MaxLenState {
  arr: string[];
  selected: number[]; // indices currently in the selection
  consider: number | null; // index under consideration this step
  curLen: number; // total chars in the current selection
  best: number; // best total length seen so far
  valid: boolean[]; // per-string: has all-unique chars (eligible)?
  done: boolean;
}

function record({ arr }: MaxLenInput): Frame<MaxLenState>[] {
  const selected: number[] = [];
  let best = 0;

  // Eligibility: a string with internal duplicate chars can never be used.
  const valid = arr.map((s) => new Set(s).size === s.length);

  const lenOf = () => selected.reduce((sum, i) => sum + arr[i]!.length, 0);

  const { emit, frames } = createRecorder<MaxLenState>(() => ({
    arr: arr,
    selected: selected.slice(),
    curLen: lenOf(),
    best: best,
    valid: valid.slice(),
    consider: null,
    done: false,
  }));

  const dupList = arr
    .map((s, i) => (valid[i] ? null : `"${s}"`))
    .filter((x): x is string => x !== null);

  emit(
    'INIT',
    `${arr.length} strings`,
    `Build the longest concatenation of these strings whose combined characters are all unique. Backtrack: include a string only if its own chars are unique and disjoint from the current selection.${dupList.length ? ` (${dupList.join(', ')} ${dupList.length === 1 ? 'has' : 'have'} a repeated letter, so ${dupList.length === 1 ? 'it is' : 'they are'} never usable.)` : ''}`,
    { consider: null },
  );

  const usedChars = (): Set<string> => {
    const set = new Set<string>();
    for (const i of selected) for (const ch of arr[i]!) set.add(ch);
    return set;
  };

  // Try-each-remaining backtracking (mirrors the bitmask version's branching).
  const bt = (start: number) => {
    const cur = lenOf();
    if (cur > best) {
      best = cur;
      emit(
        'BEST',
        `best=${best}`,
        `Selection ${fmt(selected, arr)} totals ${cur} unique chars — new best length ${best}.`,
        { consider: null },
        'good',
      );
    }
    for (let i = start; i < arr.length; i++) {
      if (!valid[i]) {
        emit(
          'SKIP',
          `skip "${arr[i]}"`,
          `"${arr[i]}" repeats a letter, so it can never be part of a unique concatenation — skip it.`,
          { consider: i },
        );
        continue;
      }
      const taken = usedChars();
      const overlap = [...arr[i]!].filter((ch) => taken.has(ch));
      if (overlap.length > 0) {
        emit(
          'CONFLICT',
          `clash "${arr[i]}"`,
          `"${arr[i]}" shares '${overlap[0]}' with the current selection ${fmt(selected, arr)} — skip it.`,
          { consider: i },
        );
        continue;
      }
      selected.push(i);
      emit(
        'INCLUDE',
        `+"${arr[i]}"`,
        `"${arr[i]}" is disjoint from the selection — include it. Selection ${fmt(selected, arr)}, length ${lenOf()}.`,
        { consider: i },
      );
      bt(i + 1);
      selected.pop();
      emit(
        'BACKTRACK',
        `−"${arr[i]}"`,
        `Backtrack: drop "${arr[i]}" to explore other branches. Selection ${fmt(selected, arr)}.`,
        { consider: i },
      );
    }
  };

  bt(0);
  emit(
    'DONE',
    `max=${best}`,
    `All subsets explored — the longest concatenation with all-unique characters has length ${best}.`,
    { consider: null, done: true },
    'good',
  );
  return frames;
}

function fmt(selected: number[], arr: string[]): string {
  return selected.length ? `["${selected.map((i) => arr[i]).join('", "')}"]` : '[]';
}

function View({ frame }: PluginViewProps<MaxLenState>) {
  const s = frame.state;
  const inSel = new Set(s.selected);
  const taken = new Set(s.selected.flatMap((i) => [...(s.arr[i] ?? '')]));
  // A string under consideration that repeats a letter or shares one with the
  // selection is about to be skipped — show the rejection, not just the cursor.
  const clashes = (i: number) => !s.valid[i] || [...(s.arr[i] ?? '')].some((ch) => taken.has(ch));
  const pointers: ArrayPointer[] = [];
  if (s.consider !== null)
    pointers.push({
      i: s.consider,
      label: 'try',
      tone: !inSel.has(s.consider) && clashes(s.consider) ? 'bad' : 'warn',
      place: 'above',
    });
  const tone = (i: number) => {
    if (inSel.has(i)) return 'match';
    if (s.consider === i) return clashes(i) ? 'bad' : 'mid';
    if (!s.valid[i]) return 'bad';
    return '';
  };
  const rail = (
    <>
      <RailStack
        label="selection"
        items={s.selected.map((i) => s.arr[i] ?? '')}
        highlightEnd="bottom"
      />
      <RailGroup label="lengths">
        <RailStat k="cur" v={s.curLen} tone="accent" />
        <RailStat k="best" v={s.best} />
      </RailGroup>
      {s.done && <RailResult label="answer" value={s.best} tone="good" />}
    </>
  );
  return (
    <VizStage rail={rail}>
      <ArrayRow values={s.arr} cellTone={tone} pointers={pointers} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<MaxLenState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="strings" v={s.arr.length} />
      <VizStatRow k="selection" v={fmt(s.selected, s.arr)} />
      <VizStatRow k="current length" v={s.curLen} />
      <VizStatRow k="best" v={s.best} />
    </VizInspector>
  );
}

export const manifestId = 'imp-37-maximum-length-of-a-concatenated-string-with-uni';
export const title = 'Maximum Length of a Concatenated String with Unique Characters';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'un-iq-ue', label: '["un","iq","ue"]', value: { arr: ['un', 'iq', 'ue'] } },
    {
      id: 'cha-r-act-ers',
      label: '["cha","r","act","ers"]',
      value: { arr: ['cha', 'r', 'act', 'ers'] },
    },
    {
      id: 'aa-bc',
      label: '["aa","bc"] (repeated letter)',
      value: { arr: ['aa', 'bc'] },
      hint: 'Expected 2: "aa" repeats a letter, so it can never be used and "bc" alone is the answer. Without the repeated-letter check, "aa" becomes the single bit a and joins "bc": counting bits then answers 3 and summing lengths answers 4.',
    },
    {
      id: 'ab-a',
      label: '["ab","a"] (best set stops early)',
      value: { arr: ['ab', 'a'] },
      hint: 'Expected 2: "ab" alone. "a" clashes with it, so the branch holding "ab" stops at index 1 and never reaches the end of the list; scoring only when the index reaches the end sees just "a" and answers 1.',
    },
  ] satisfies SampleInput<MaxLenInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MaxLenState | undefined;
    return { ok: true, label: `max ${s ? s.best : 0}` };
  },
};
