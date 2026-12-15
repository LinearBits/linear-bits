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

interface IsIsomorphicInput {
  s: string;
  t: string;
}

interface IsIsomorphicState {
  s: string[]; // characters of s
  t: string[]; // characters of t
  i: number | null; // current index being compared
  a: string | null; // s[i]!
  b: string | null; // t[i]!
  m1: [string, string][]; // s -> t mapping entries so far
  m2: [string, string][]; // t -> s mapping entries so far
  conflict: boolean; // the current step contradicted an existing mapping
  result: boolean | null; // final computed answer
  done: boolean;
}

function record({ s, t }: IsIsomorphicInput): Frame<IsIsomorphicState>[] {
  const sc = [...s];
  const tc = [...t];
  const m1 = new Map<string, string>();
  const m2 = new Map<string, string>();

  const { emit, frames } = createPrepRecorder<IsIsomorphicState>(() => ({
    s: sc,
    t: tc,
    i: null,
    a: null,
    b: null,
    m1: [...m1.entries()],
    m2: [...m2.entries()],
    conflict: false,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `"${s}" vs "${t}"`,
    `Is Isomorphic: two strings are isomorphic when characters in s can be replaced to get t with a consistent one-to-one mapping. Walk both strings in lockstep, enforcing s[i]→t[i] and t[i]→s[i] at every position.`,
    {},
  );

  if (sc.length !== tc.length) {
    emit(
      'LENGTH',
      'length mismatch',
      `The strings have different lengths (${sc.length} vs ${tc.length}), so no one-to-one character mapping can line them up. Not isomorphic.`,
      { result: false, done: true },
      'bad',
    );
    return frames;
  }

  for (let i = 0; i < sc.length; i++) {
    const a = sc[i]!;
    const b = tc[i]!;
    emit(
      'SCAN',
      `${a} ? ${b}`,
      `At index ${i} we pair s[${i}]='${a}' with t[${i}]='${b}'. Check both mapping tables: does '${a}' already map to something other than '${b}', or '${b}' to something other than '${a}'?`,
      { i, a, b },
    );

    const v1 = m1.get(a!);
    if (v1 !== undefined && v1 !== b) {
      emit(
        'CONFLICT',
        `${a}→${v1} ≠ ${b}`,
        `Conflict: '${a}' is already mapped to '${v1}', but here it would need to map to '${b}'. A character cannot map to two different characters, so the strings are not isomorphic — return false.`,
        { i, a, b, conflict: true, result: false, done: true },
        'bad',
      );
      return frames;
    }

    const v2 = m2.get(b!);
    if (v2 !== undefined && v2 !== a) {
      emit(
        'CONFLICT',
        `${b}←${v2} ≠ ${a}`,
        `Conflict: '${b}' in t is already the partner of '${v2}' from s, so '${a}' cannot map to '${b}' as well. Two different characters cannot map onto the same one, so the strings are not isomorphic — return false.`,
        { i, a, b, conflict: true, result: false, done: true },
        'bad',
      );
      return frames;
    }

    const seen = v1 === b;
    m1.set(a, b);
    m2.set(b, a);
    emit(
      'MAP',
      `${a}↔${b}`,
      seen
        ? `Consistent — '${a}'→'${b}' and '${b}'→'${a}' are already recorded, so both tables stay as they are. Continue to the next index.`
        : `Consistent — record '${a}'→'${b}' in the s→t table and '${b}'→'${a}' in the t→s table. Continue to the next index.`,
      { i, a, b },
      'good',
    );
  }

  emit(
    'DONE',
    'isomorphic',
    `Every position mapped consistently with no contradictions, so the two strings are isomorphic — return true.`,
    { result: true, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<IsIsomorphicState>) {
  const st = frame.state;

  const sPointers: ArrayPointer[] = [];
  const tPointers: ArrayPointer[] = [];
  if (st.i !== null) {
    const tone: ArrayPointer['tone'] = st.conflict ? 'bad' : st.done ? 'good' : 'accent';
    sPointers.push({ i: st.i, label: 'i', tone, place: 'above' });
    tPointers.push({ i: st.i, label: 'i', tone, place: 'above' });
  }

  const cellTone = (i: number) => {
    if (st.i === null) return '';
    if (i === st.i) return st.conflict ? 'bad' : 'match';
    return i < st.i ? 'found' : '';
  };

  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="i" v={st.i ?? '—'} tone="accent" />
        <RailStat k="s[i]" v={st.a ?? '—'} />
        <RailStat k="t[i]" v={st.b ?? '—'} />
      </RailGroup>
      <RailStack label="s→t" items={st.m1.map(([k, v]) => `${k}:${v}`)} />
      <RailStack label="t→s" items={st.m2.map(([k, v]) => `${k}:${v}`)} />
      {st.result !== null && (
        <RailResult
          label="answer"
          value={st.result ? 'isomorphic' : 'not isomorphic'}
          tone={st.result ? 'good' : 'bad'}
        />
      )}
    </>
  );

  return (
    <VizStage rail={rail}>
      <ArrayRow values={st.s} cellTone={cellTone} pointers={sPointers} windowRange={null} />
      <ArrayRow values={st.t} cellTone={cellTone} pointers={tPointers} windowRange={null} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<IsIsomorphicState>) {
  if (!frame) return <VizEmpty />;
  const st = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="i" v={st.i ?? '—'} />
      <VizStatRow k="s[i]" v={st.a ?? '—'} />
      <VizStatRow k="t[i]" v={st.b ?? '—'} />
      <VizStatRow k="s→t size" v={st.m1.length} />
      <VizStatRow k="t→s size" v={st.m2.length} />
      <VizStatRow
        k="result"
        v={
          st.result === null
            ? st.done
              ? 'none'
              : '…'
            : st.result
              ? 'isomorphic'
              : 'not isomorphic'
        }
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-strings-is-isomorphic';
export const title = 'Is isomorphic';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-strings-is-isomorphic');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'iso1', label: '"egg" vs "add"', value: { s: 'egg', t: 'add' } },
    { id: 'iso2', label: '"foo" vs "bar"', value: { s: 'foo', t: 'bar' } },
    {
      id: 'iso3',
      label: '"badc" vs "baba"',
      value: { s: 'badc', t: 'baba' },
      hint: 'false — at index 2, d would map to b, but the b in t is already the partner of the b in s. Only the t→s table catches this: an s→t table alone accepts b→b, a→a, d→b, c→a and wrongly answers true.',
    },
  ] satisfies SampleInput<IsIsomorphicInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const st = frames[frames.length - 1]?.state as IsIsomorphicState | undefined;
    return st?.result
      ? { ok: true, label: 'true (isomorphic)' }
      : { ok: false, label: 'false (not isomorphic)' };
  },
};
