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

interface DifferInput {
  dict: string[];
}

interface DifferState {
  dict: string[];
  L: number; // shared word length
  col: number | null; // wildcard column being processed
  wordIdx: number | null; // index of the current word within dict
  pattern: string | null; // wildcard key for the current word at this column
  seen: string[]; // wildcard keys seen so far in this column
  matchWord: number | null; // earlier word index whose key collided
  result: boolean | null; // true = found a differ-by-one pair; false = none
  done: boolean;
}

function wildcard(word: string, col: number): string {
  return word.slice(0, col) + '*' + word.slice(col + 1);
}

function record({ dict }: DifferInput): Frame<DifferState>[] {
  const L = dict.length === 0 ? 0 : dict[0]!.length;

  const { emit, frames } = createPrepRecorder<DifferState>(() => ({
    dict,
    L,
    col: null,
    wordIdx: null,
    pattern: null,
    seen: [],
    matchWord: null,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `${dict.length} words · len ${L}`,
    `Strings Differ by One Character: is there a pair of words that match everywhere except at exactly one position? For each column we blank that column with "*"; two words sharing the same blanked key differ only at that column.`,
    {},
  );

  if (dict.length === 0) {
    emit(
      'DONE',
      'empty dict',
      `The dictionary is empty, so there is no pair to compare. Answer: false.`,
      { result: false, done: true },
      'bad',
    );
    return frames;
  }

  for (let col = 0; col < L; col++) {
    const seen = new Set<string>();
    const seenOwner = new Map<string, number>();
    emit(
      'COLUMN',
      `col ${col}`,
      `Sweep column ${col}: replace character ${col} of every word with "*" and collect the resulting keys. A repeated key means two words are identical apart from column ${col}.`,
      { col },
    );

    for (let w = 0; w < dict.length; w++) {
      const p = wildcard(dict[w]!, col);
      const seenList = [...seen];
      if (seen.has(p)) {
        const owner = seenOwner.get(p)!;
        emit(
          'FOUND',
          `${p}`,
          `Word ${w} ("${dict[w]!}") makes key "${p}", which word ${owner} ("${dict[owner]!}") already produced this column. They agree everywhere except column ${col}, so they differ by exactly one character. Answer: true.`,
          {
            col,
            wordIdx: w,
            pattern: p,
            seen: seenList,
            matchWord: owner,
            result: true,
            done: true,
          },
          'good',
        );
        return frames;
      }
      emit(
        'STORE',
        `${p}`,
        `Word ${w} ("${dict[w]!}") blanks column ${col} to key "${p}". It is new for this column, so remember it and continue.`,
        { col, wordIdx: w, pattern: p, seen: seenList },
      );
      seen.add(p);
      seenOwner.set(p, w);
    }
  }

  emit(
    'DONE',
    'no pair',
    `Every column was swept with no repeated wildcard key, so no two words differ by exactly one character. Answer: false.`,
    { result: false, done: true },
    'bad',
  );
  return frames;
}

function View({ frame }: PluginViewProps<DifferState>) {
  const s = frame.state;
  const chars = s.wordIdx !== null ? s.dict[s.wordIdx]!.split('') : (s.dict[0]! ?? '').split('');
  const pointers: ArrayPointer[] = [];
  if (s.col !== null) pointers.push({ i: s.col, label: '*', tone: 'accent', place: 'above' });
  const tone = (i: number) => (s.col === i ? 'match' : '');

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        column = <span className="font-mono text-ink">{s.col ?? '—'}</span>
        {s.wordIdx !== null && (
          <>
            {' · '}word {s.wordIdx} ={' '}
            <span className="font-mono text-ink">"{s.dict[s.wordIdx]!}"</span>
          </>
        )}
      </div>
      <ArrayRow values={chars} cellTone={tone} pointers={pointers} windowRange={null} />
      {s.pattern !== null && (
        <div
          className={cn(
            'mt-1 font-mono',
            vizText.base,
            s.matchWord !== null ? 'text-good' : 'text-ink',
          )}
        >
          key = "{s.pattern}"
          {s.matchWord !== null && <span className="text-good"> ← matches word {s.matchWord}</span>}
        </div>
      )}
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        seen {'{'}
        {s.seen.map((k) => `"${k}"`).join(', ')}
        {'}'}
      </div>
      {s.result !== null && (
        <div className={cn('mt-1 font-mono', s.result ? 'text-good' : 'text-bad', vizText.base)}>
          → {s.result ? 'true' : 'false'}
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<DifferState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="words" v={s.dict.length} />
      <VizStatRow k="word length L" v={s.L} />
      <VizStatRow k="column" v={s.col ?? '—'} />
      <VizStatRow k="word idx" v={s.wordIdx ?? '—'} />
      <VizStatRow k="key" v={s.pattern !== null ? `"${s.pattern}"` : '—'} />
      <VizStatRow k="seen (col)" v={s.seen.length} />
      <VizStatRow k="collides with" v={s.matchWord ?? '—'} />
      <VizStatRow
        k="result"
        v={s.result === null ? (s.done ? 'none' : '…') : s.result ? 'true' : 'false'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-strings-strings-differ-by-one-character';
export const title = 'Strings Differ by One Character';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-strings-strings-differ-by-one-character');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'sdoc1', label: '[abcd, acbd, aacd]', value: { dict: ['abcd', 'acbd', 'aacd'] } },
    { id: 'sdoc2', label: '[ab, cd, yz]', value: { dict: ['ab', 'cd', 'yz'] } },
    {
      id: 'sdoc3',
      label: '[abcd, abdc, abce]',
      value: { dict: ['abcd', 'abdc', 'abce'] },
      hint: 'Only abcd and abce differ in exactly one place, the last column (d vs e), so the sweep must reach column 3; abcd and abdc differ in two places. Answer: true.',
    },
    {
      id: 'sdoc4',
      label: '[abcd, abdc, bacd]',
      value: { dict: ['abcd', 'abdc', 'bacd'] },
      hint: 'Every pair differs in at least two places (abdc and bacd swap letters of abcd), so no blanked key ever repeats. Answer: false.',
    },
  ] satisfies SampleInput<DifferInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DifferState | undefined;
    return s?.result
      ? { ok: true, label: 'true — differ by one' }
      : { ok: false, label: 'false — no pair' };
  },
};
