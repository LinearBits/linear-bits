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
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';

interface LetterInput {
  letters: string[];
  target: string;
}

interface LetterState {
  letters: string[];
  target: string;
  lo: number;
  hi: number;
  mid: number | null;
  res: number | null;
  result: string | null;
  dead: boolean[];
  done: boolean;
}

function record({ letters, target }: LetterInput): Frame<LetterState>[] {
  const dead = new Array<boolean>(letters.length).fill(false);
  let lo = 0;
  let hi = letters.length - 1;
  let res: number | null = null;
  let result: string | null = null;

  const { emit, frames } = createRecorder<LetterState>(() => ({
    letters: letters,
    target: target,
    lo: lo,
    hi: hi,
    res: res,
    result: result,
    dead: dead.slice(),
    mid: null,
    done: false,
  }));
  const emitDone = (
    type: string,
    note: string,
    caption: string,
    partial: Partial<LetterState>,
    tone?: 'good' | 'bad',
  ) => emit(type, note, caption, { ...partial, done: true }, tone);

  emit(
    'INIT',
    `lo=0 hi=${hi}`,
    `Upper-bound search over sorted letters for the smallest one strictly greater than '${target}'. Whenever letters[mid] > '${target}' we remember mid as a candidate and keep looking left for something even smaller.`,
    { mid: null },
  );

  while (lo <= hi) {
    const mid = lo + ((hi - lo) >> 1);
    emit('MID', `mid=${mid}`, `Middle of the live window: mid=${mid}, letter '${letters[mid]}'.`, {
      mid: mid,
    });
    if (letters[mid]! > target) {
      res = mid;
      for (let i = mid; i <= hi; i++) dead[i] = true;
      hi = mid - 1;
      emit(
        'LEFT',
        `res=${mid} hi=${hi}`,
        `'${letters[mid]}' > '${target}', so it is a candidate — record res=${mid} and search the left half for an even smaller letter. Set hi = ${hi}.`,
        { mid: mid },
      );
    } else {
      for (let i = lo; i <= mid; i++) dead[i] = true;
      lo = mid + 1;
      emit(
        'RIGHT',
        `lo=${lo}`,
        `'${letters[mid]}' ≤ '${target}', so nothing here or to the left can beat it — search the right half. Set lo = ${lo}.`,
        { mid: mid },
      );
    }
  }

  if (res === null) {
    result! = letters[0]!;
    emitDone(
      'WRAP',
      `wrap → '${result}'`,
      `No letter is greater than '${target}', so wrap around to the first letter '${result}'.`,
      { mid: null },
      'good',
    );
  } else {
    result! = letters[res]!;
    emitDone(
      'DONE',
      `'${result}'`,
      `The smallest letter strictly greater than '${target}' is letters[${res}] = '${result}'.`,
      { mid: res },
      'good',
    );
  }
  return frames;
}

function View({ frame }: PluginViewProps<LetterState>) {
  const s = frame.state;
  const live = s.lo <= s.hi;
  const pointers: ArrayPointer[] = [];
  if (s.mid !== null) pointers.push({ i: s.mid, label: 'mid', tone: 'warn', place: 'above' });
  if (live) {
    pointers.push({ i: s.lo, label: 'low', tone: 'accent', place: 'below' });
    pointers.push({ i: s.hi, label: 'high', tone: 'bad', place: 'below' });
  }
  const winnerIdx = s.done && s.res !== null ? s.res : null;
  const tone = (i: number) => {
    if (winnerIdx === i) return 'found';
    if (s.mid === i) return 'mid';
    if (s.dead[i]) return 'dead';
    return '';
  };
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="search">
            <RailStat k="target" v={`'${s.target}'`} />
            <RailStat k="low" v={s.lo} tone="accent" />
            <RailStat k="high" v={s.hi} tone="bad" />
            <RailStat k="mid" v={s.mid ?? '—'} tone="warn" />
            <RailStat k="res" v={s.res ?? '—'} />
          </RailGroup>
          {s.result !== null && <RailResult label="answer" value={`'${s.result}'`} tone="good" />}
        </>
      }
    >
      <ArrayRow values={s.letters} cellTone={tone} pointers={pointers} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<LetterState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="target" v={`'${s.target}'`} />
      <VizStatRow k="low" v={s.lo} />
      <VizStatRow k="high" v={s.hi} />
      <VizStatRow k="mid" v={s.mid ?? '—'} />
      <VizStatRow k="candidate res" v={s.res ?? '—'} />
      <VizStatRow k="result" v={s.result !== null ? `'${s.result}'` : '…searching'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-48-find-smallest-letter-greater-than-target';
export const title = 'Find Smallest Letter Greater Than Target';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'l1', label: "['c','f','j'], t='a'", value: { letters: ['c', 'f', 'j'], target: 'a' } },
    { id: 'l2', label: "['c','f','j'], t='c'", value: { letters: ['c', 'f', 'j'], target: 'c' } },
    {
      id: 'l3',
      label: "['c','f','j'], t='j' (wrap)",
      value: { letters: ['c', 'f', 'j'], target: 'j' },
    },
    {
      id: 'l4',
      label: "['c','c','f','f','j'], t='c'",
      value: { letters: ['c', 'c', 'f', 'f', 'j'], target: 'c' },
      hint: "Expected 'f': both copies of c equal the target, so neither is strictly greater; the first letter past them is f.",
    },
  ] satisfies SampleInput<LetterInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as LetterState | undefined;
    return s && s.result !== null
      ? { ok: true, label: `'${s.result}'` }
      : { ok: false, label: '—' };
  },
};
