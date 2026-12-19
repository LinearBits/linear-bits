import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import {
  diffMap,
  HashRow,
  MapShelf,
  type RowCell,
  type ShelfProbe,
  type ShelfTile,
  type TileTone,
  type Tone,
} from './hash-family-kit';

interface AnagramInput {
  s: string;
  t: string;
}

interface AnagramState {
  s: string;
  t: string;
  i: number | null; // current index scanned in both strings
  cnt: [string, number][]; // shared tally: ++ for s, -- for t
  lenOk: boolean; // did the length precheck pass
  checkKey: string | null; // key being verified in the zero-check pass
  result: boolean | null; // final answer, null until decided
  done: boolean;
}

function record({ s, t }: AnagramInput): Frame<AnagramState>[] {
  const cnt = new Map<string, number>();

  const { emit, frames } = createPrepRecorder<AnagramState>(() => ({
    s,
    t,
    i: null,
    cnt: [...cnt.entries()],
    lenOk: s.length === t.length,
    checkKey: null,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `"${s}" vs "${t}"`,
    `Is Anagram: two strings are anagrams if they use exactly the same letters the same number of times. We keep one shared tally: ++ for every letter of s and -- for every letter of t. If every count cancels to zero, they match.`,
    {},
  );

  // Length precheck (Go: if len(s) != len(t) return false).
  if (s.length !== t.length) {
    emit(
      'LEN',
      `${s.length} ≠ ${t.length}`,
      `Length precheck: len(s) = ${s.length} but len(t) = ${t.length}. Different lengths can never be anagrams, so return false immediately.`,
      { result: false, done: true },
      'bad',
    );
    return frames;
  }

  emit(
    'LEN',
    `${s.length} = ${t.length}`,
    `Length precheck passed: both strings have length ${s.length}, so it is still possible for them to be anagrams. Now tally the letters.`,
    {},
  );

  // Single pass: ++cnt[s[i]!], --cnt[t[i]!].
  const signed = (v: number): string => (v > 0 ? `+${v}` : String(v));
  for (let i = 0; i < s.length; i++) {
    const cs = s[i]!;
    const ct = t[i]!;
    cnt.set(cs, (cnt.get(cs) ?? 0) + 1);
    cnt.set(ct, (cnt.get(ct) ?? 0) - 1);
    emit(
      'TALLY',
      `+${cs} −${ct}`,
      cs === ct
        ? `Index ${i}: s[${i}] and t[${i}] are both '${cs}', so its count goes up and straight back down — it stays at ${signed(cnt.get(cs) ?? 0)}.`
        : `Index ${i}: add s[${i}]='${cs}' (++) and subtract t[${i}]='${ct}' (−−). The tally now reads ${signed(cnt.get(cs) ?? 0)} for '${cs}' and ${signed(cnt.get(ct) ?? 0)} for '${ct}'.`,
      { i },
    );
  }

  // Verify every count is zero (Go: for _, v := range cnt).
  for (const [k, v] of cnt.entries()) {
    if (v !== 0) {
      emit(
        'CHECK',
        `${k}=${v}`,
        `Zero-check: letter '${k}' has a leftover count of ${v} (not zero), meaning s and t use it a different number of times. They are not anagrams — return false.`,
        { checkKey: k, result: false, done: true },
        'bad',
      );
      return frames;
    }
    emit(
      'CHECK',
      `${k}=0`,
      `Zero-check: letter '${k}' cancelled to 0 — s and t use it equally often. Keep checking the remaining letters.`,
      { checkKey: k },
    );
  }

  emit(
    'DONE',
    'anagram',
    `Every letter cancelled to zero, so s and t are made of exactly the same letters. They are anagrams — return true.`,
    { result: true, done: true },
    'good',
  );
  return frames;
}

const ANAGRAM_STEPS = [
  { id: 'length', label: 'Length' },
  { id: 'tally', label: 'Tally' },
  { id: 'zero', label: 'Zero-check' },
  { id: 'answer', label: 'Answer' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<AnagramState>) {
  const s = frame.state;
  const move = frame.move.type;
  const step = s.done ? 3 : move === 'CHECK' ? 2 : move === 'TALLY' ? 1 : 0;
  const signed = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');
  const diff = diffMap(s.cnt, previousFrame?.state.cnt);
  const countOf = new Map(s.cnt);
  const keys = s.cnt.map(([k]) => k);
  // Both strings share one column grid, so s[i] and t[i] sit on top of each other.
  const width = Math.max(s.s.length, s.t.length, 1);
  const shorter = Math.min(s.s.length, s.t.length);
  const lenFail = move === 'LEN' && s.result === false;
  const checking = move === 'CHECK' && s.checkKey !== null;
  const failKey = checking && s.result === false ? s.checkKey : null;
  const checkAt = checking ? keys.indexOf(s.checkKey!) : -1;
  const tallying = move === 'TALLY' && s.i !== null;
  const cs = tallying ? (s.s[s.i!] ?? null) : null;
  const ct = tallying ? (s.t[s.i!] ?? null) : null;

  const lane = (str: string, delta: string): RowCell[] =>
    Array.from({ length: width }, (_, index) => {
      const c = str[index];
      if (c === undefined) return { value: '·', index: '', tone: 'dim' };
      let tone: Tone | '' = '';
      if (s.result === true) tone = 'good';
      else if (lenFail) tone = index >= shorter ? 'bad' : 'dim';
      else if (failKey !== null) tone = c === failKey ? 'bad' : 'dim';
      else if (checking)
        tone = c === s.checkKey ? 'look' : keys.indexOf(c) < checkAt ? 'dim' : 'mem';
      else if (tallying) tone = index === s.i ? 'now' : index < s.i! ? 'mem' : '';
      return {
        value: c,
        tone,
        ...(tallying && index === s.i ? { sub: delta, subTone: 'now' as const } : {}),
      };
    });

  const tiles: ShelfTile[] = s.cnt.map(([k, v], at) => {
    let tone: TileTone | undefined;
    if (s.result === true) tone = 'pick';
    else if (failKey !== null) tone = k === failKey ? 'miss' : 'dim';
    else if (checking) tone = k === s.checkKey ? 'look' : at < checkAt ? 'dim' : undefined;
    else if (diff.added.has(k)) tone = 'new';
    else if (diff.was.has(k)) tone = 'bump';
    else if (k === cs || k === ct) tone = 'look';
    return {
      id: k,
      k,
      v: signed(v),
      tone,
      ...(diff.was.has(k) ? { was: signed(diff.was.get(k) as number) } : {}),
    };
  });

  const probe: ShelfProbe | null =
    move === 'LEN'
      ? {
          k: `${s.s.length} ${lenFail ? '≠' : '='} ${s.t.length}`,
          state: lenFail ? 'miss' : 'hit',
          note: 'length',
        }
      : checking
        ? {
            k: s.checkKey!,
            state: failKey !== null ? 'miss' : 'hit',
            note: `= ${signed(countOf.get(s.checkKey!) ?? 0)}`,
          }
        : null;

  const intro = `"${s.s}" vs "${s.t}"`;
  const story =
    s.result === true
      ? 'every count is 0 → true'
      : lenFail
        ? `len ${s.s.length} ≠ ${s.t.length} → false`
        : failKey !== null
          ? `cnt['${failKey}'] = ${signed(countOf.get(failKey) ?? 0)} → false`
          : checking
            ? `cnt['${s.checkKey!}'] = 0 ✓`
            : cs !== null && ct !== null
              ? cs === ct
                ? `'${cs}' +1 −1 → ${signed(countOf.get(cs) ?? 0)}`
                : `cnt['${cs}']++ · cnt['${ct}']−−`
              : move === 'LEN'
                ? `len ${s.s.length} = ${s.t.length} · tally`
                : intro.length <= 32
                  ? intro
                  : `len ${s.s.length} vs ${s.t.length}`;

  return (
    <ArrayCanvas
      className="hk-board hk-dense"
      steps={ANAGRAM_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'len', v: `${s.s.length} · ${s.t.length}` },
        { k: 'i', v: s.i === null ? '—' : String(s.i) },
        { k: 'non-zero', v: String(s.cnt.filter(([, v]) => v !== 0).length) },
        {
          k: 'anagram',
          v: s.result === null ? '…' : String(s.result),
          ...(s.result === true
            ? { tone: 'yes' as const }
            : s.result === false
              ? { tone: 'no' as const }
              : {}),
        },
      ]}
    >
      <HashRow
        label="s ++"
        cells={lane(s.s, '+1')}
        pointers={[{ at: tallying ? s.i : null, label: 'i' }]}
      />
      <HashRow
        label="t −−"
        cells={lane(s.t, '−1')}
        pointers={[{ at: tallying ? s.i : null, label: 'i' }]}
      />
      <MapShelf
        label="tally"
        kv="char → s − t"
        probe={probe}
        tiles={tiles}
        limit={8}
        empty={lenFail ? 'never built' : 'no letters yet'}
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<AnagramState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const nonZero = s.cnt.filter(([, v]) => v !== 0).length;
  return (
    <VizInspector>
      <VizStatRow k="len(s)" v={s.s.length} />
      <VizStatRow k="len(t)" v={s.t.length} />
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="s[i]" v={s.i !== null ? s.s[s.i]! : '—'} />
      <VizStatRow k="t[i]" v={s.i !== null ? s.t[s.i]! : '—'} />
      <VizStatRow k="nonzero counts" v={nonZero} />
      <VizStatRow k="result" v={s.result === null ? (s.done ? 'none' : '…') : String(s.result)} />
    </VizInspector>
  );
}

export const manifestId = 'prep-strings-is-anagram';
export const title = 'Is anagram';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-strings-is-anagram');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'ia1', label: '"anagram" vs "nagaram"', value: { s: 'anagram', t: 'nagaram' } },
    { id: 'ia2', label: '"rat" vs "car"', value: { s: 'rat', t: 'car' } },
    {
      id: 'ia3',
      label: '"aab" vs "aabb"',
      value: { s: 'aab', t: 'aabb' },
      hint: 'false — the lengths differ (3 vs 4), so the precheck rejects at once. Without it, a walk over the 3 indices of s never reads the last b of t, every count cancels, and the answer wrongly comes out true.',
    },
    {
      id: 'ia4',
      label: '"aab" vs "abb"',
      value: { s: 'aab', t: 'abb' },
      hint: 'false — same length and the same letter set {a, b}, but s has two a’s and t has one: the tally ends at a +1, b −1. Comparing letter sets instead of counts wrongly says true.',
    },
  ] satisfies SampleInput<AnagramInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as AnagramState | undefined;
    const ok = s?.result === true;
    return { ok, label: ok ? 'true (anagram)' : 'false (not anagram)' };
  },
};
