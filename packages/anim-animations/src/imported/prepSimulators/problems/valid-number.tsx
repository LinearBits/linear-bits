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
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';

interface ValidNumberInput {
  s: string;
}

interface ValidNumberState {
  chars: string[];
  i: number | null; // char currently under inspection
  seenDigit: boolean;
  seenDot: boolean;
  seenExp: boolean;
  result: boolean | null; // final verdict, null while scanning
  done: boolean;
}

function isDigit(c: string): boolean {
  return c >= '0' && c <= '9';
}

function record({ s }: ValidNumberInput): Frame<ValidNumberState>[] {
  const chars = s.split('');
  let seenDigit = false;
  let seenDot = false;
  let seenExp = false;

  const { emit, frames } = createPrepRecorder<ValidNumberState>(() => ({
    chars,
    i: null,
    seenDigit,
    seenDot,
    seenExp,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `"${s}"`,
    `Valid Number: scan "${s}" once, tracking three flags — seenDigit, seenDot, seenExp. Every character must be legal in its position; at the end the string is valid only if seenDigit is true — the last part (the exponent, when there is one) must contain a digit.`,
    {},
  );

  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]!;

    if (isDigit(c!)) {
      seenDigit = true;
      emit(
        'DIGIT',
        `'${c}' digit`,
        `'${c}' is a digit — always allowed. Set seenDigit = true.`,
        { i },
        'good',
      );
      continue;
    }

    if (c === '+' || c === '-') {
      // A sign is only valid at the start or immediately after an exponent.
      if (i > 0 && chars[i - 1]! !== 'e' && chars[i - 1]! !== 'E') {
        emit(
          'REJECT',
          `'${c}' sign`,
          `'${c}' is a sign but it is at index ${i}, not the start and not right after 'e'/'E' (previous char is '${chars[i - 1]!}'). A sign is only legal leading the number or the exponent. Reject.`,
          { i, result: false, done: true },
          'bad',
        );
        return frames;
      }
      emit(
        'SIGN',
        `'${c}' sign ok`,
        `'${c}' is a sign in a valid spot — ${i === 0 ? 'it leads the number' : "it follows 'e'/'E'"}. No flag changes; a sign carries no digit on its own.`,
        { i },
      );
      continue;
    }

    if (c === 'e' || c === 'E') {
      if (seenExp || !seenDigit) {
        emit(
          'REJECT',
          `'${c}' exp`,
          `'${c}' starts an exponent, but ${seenExp ? 'we already saw one exponent' : 'no digit has appeared before it'}. An exponent needs a preceding digit and may appear only once. Reject.`,
          { i, result: false, done: true },
          'bad',
        );
        return frames;
      }
      seenExp = true;
      seenDigit = false; // the exponent must be followed by its own digits
      emit(
        'EXP',
        `'${c}' exp ok`,
        `'${c}' begins the exponent. Set seenExp = true and reset seenDigit = false, because the part after 'e'/'E' must contain its own digit.`,
        { i },
      );
      continue;
    }

    if (c === '.') {
      if (seenDot || seenExp) {
        emit(
          'REJECT',
          `'${c}' dot`,
          `'${c}' is a decimal point, but ${seenDot ? 'we already saw a dot' : 'we are past an exponent, where dots are not allowed'}. A dot may appear at most once and only before any exponent. Reject.`,
          { i, result: false, done: true },
          'bad',
        );
        return frames;
      }
      seenDot = true;
      emit(
        'DOT',
        `'${c}' dot ok`,
        `'${c}' is the first decimal point and comes before any exponent. Set seenDot = true.`,
        { i },
      );
      continue;
    }

    // Any other character is illegal.
    emit(
      'REJECT',
      `'${c}' bad`,
      `'${c}' is not a digit, sign, 'e'/'E', or '.', so it can never appear in a valid number. Reject.`,
      { i, result: false, done: true },
      'bad',
    );
    return frames;
  }

  emit(
    'DONE',
    seenDigit ? 'valid' : 'no digit',
    `Reached the end of the string. The answer is seenDigit = ${seenDigit} — ${
      seenDigit
        ? `the ${seenExp ? 'exponent after the e' : 'number'} contains a digit, so the string is a valid number.`
        : seenExp
          ? 'the exponent after the e has no digit of its own, so this is not a valid number.'
          : 'no digit appeared, so this is not a valid number.'
    }`,
    { result: seenDigit, done: true },
    seenDigit ? 'good' : 'bad',
  );
  return frames;
}

function View({ frame }: PluginViewProps<ValidNumberState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.i !== null) {
    pointers.push({
      i: s.i,
      label: 'i',
      tone: s.result === false ? 'bad' : 'accent',
      place: 'above',
    });
  }
  const tone = (i: number) => {
    if (s.i !== i) return '';
    if (s.result === false) return 'dead';
    return 'match';
  };
  const rail = (
    <>
      <RailGroup label="flags">
        <RailStat k="seenDigit" v={String(s.seenDigit)} tone={s.seenDigit ? 'good' : undefined} />
        <RailStat k="seenDot" v={String(s.seenDot)} tone={s.seenDot ? 'accent' : undefined} />
        <RailStat k="seenExp" v={String(s.seenExp)} tone={s.seenExp ? 'accent' : undefined} />
      </RailGroup>
      <RailGroup label="scan">
        <RailStat k="i" v={s.i ?? '—'} />
        <RailStat k="char" v={s.i !== null ? `'${s.chars[s.i]!}'` : '—'} tone="accent" />
      </RailGroup>
      {s.result !== null && (
        <RailResult
          label="answer"
          value={s.result ? 'valid' : 'invalid'}
          tone={s.result ? 'good' : 'bad'}
        />
      )}
    </>
  );
  return (
    <VizStage rail={rail}>
      {s.chars.length > 0 ? (
        <ArrayRow values={s.chars} cellTone={tone} pointers={pointers} windowRange={null} />
      ) : (
        <span className="font-mono text-ink3">(empty string)</span>
      )}
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<ValidNumberState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="char" v={s.i !== null ? `'${s.chars[s.i]!}'` : '—'} />
      <VizStatRow k="seenDigit" v={String(s.seenDigit)} />
      <VizStatRow k="seenDot" v={String(s.seenDot)} />
      <VizStatRow k="seenExp" v={String(s.seenExp)} />
      <VizStatRow
        k="result"
        v={s.result === null ? (s.done ? 'none' : '…') : s.result ? 'valid' : 'invalid'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-strings-valid-number';
export const title = 'Valid Number';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-strings-valid-number');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'vn1', label: '"2e-3" → valid', value: { s: '2e-3' } },
    { id: 'vn2', label: '"1a" → invalid', value: { s: '1a' } },
    {
      id: 'vn3',
      label: '"-.5E+3" → valid',
      value: { s: '-.5E+3' },
      hint: 'true — a leading sign, a decimal with no digit before the dot (.5), a capital E and a signed exponent are all legal: -.5E+3 means -500.',
    },
    {
      id: 'vn4',
      label: '"4e+" → invalid',
      value: { s: '4e+' },
      hint: 'false — the e resets seenDigit and the exponent never gets a digit of its own, so the final check fails even though 4 was a digit.',
    },
  ] satisfies SampleInput<ValidNumberInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ValidNumberState | undefined;
    const ok = s?.result === true;
    return { ok, label: ok ? 'true' : 'false' };
  },
};
