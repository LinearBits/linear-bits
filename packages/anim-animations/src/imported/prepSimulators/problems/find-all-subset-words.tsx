import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import {
  ChipList,
  HashRow,
  MapShelf,
  type RowCell,
  type ShelfProbe,
  type ShelfTile,
  type TileTone,
  type Tone,
} from './hash-family-kit';

interface SubsetWordsInput {
  text: string;
  words: string[];
}

interface SubsetWordsState {
  text: string;
  cnt: [string, number][]; // text letter pile (sorted by letter)
  words: string[];
  wIdx: number | null; // which word we are checking
  word: string; // the word's characters
  i: number | null; // current char index within word
  ch: string | null; // current char
  used: number; // running count of ch within the word so far
  avail: number; // cnt[ch]! in the text pile
  fits: boolean | null; // did this char still fit?
  result: string[]; // words accepted so far
  done: boolean;
}

function record({ text, words }: SubsetWordsInput): Frame<SubsetWordsState>[] {
  const cnt = new Map<string, number>();
  for (const c of text) cnt.set(c, (cnt.get(c) ?? 0) + 1);
  const pile = (): [string, number][] =>
    [...cnt.entries()].sort((a, b) => a[0]!.localeCompare(b[0]!));

  const result: string[] = [];

  const { emit, frames } = createPrepRecorder<SubsetWordsState>(() => ({
    text,
    cnt: pile(),
    words,
    wIdx: null,
    word: '',
    i: null,
    ch: null,
    used: 0,
    avail: 0,
    fits: null,
    result: [...result],
    done: false,
  }));

  emit(
    'INIT',
    `text="${text}"`,
    'Each word is weighed against the full letter tally. One word does not spend letters for the next.',
    {},
  );

  for (let w = 0; w < words.length; w++) {
    const word = words[w]!;
    const tmp = new Map<string, number>();
    let ok = true;

    emit(
      'WORD',
      `try "${word}"`,
      `Now test the word "${word}". Walk its letters left to right, counting how many times each letter is needed and checking that the need never exceeds what the text pile holds.`,
      { wIdx: w, word, i: null },
    );

    for (let i = 0; i < word!.length; i++) {
      const ch = word![i];
      const used = (tmp.get(ch!) ?? 0) + 1;
      tmp.set(ch!, used);
      const avail = cnt.get(ch!) ?? 0;
      const fits = used <= avail;

      if (!fits) {
        ok = false;
        emit(
          'OVER',
          `'${ch}' ${used}>${avail}`,
          `Letter '${ch}' is now needed ${used} time(s), but the text pile only has ${avail}. The word "${word}" needs more '${ch}' than text can supply, so it fails — stop checking it.`,
          { wIdx: w, word, i, ch, used, avail, fits: false },
          'bad',
        );
        break;
      }

      emit(
        'FIT',
        `'${ch}' ${used}<=${avail}`,
        `Letter '${ch}' is needed ${used} time(s) so far and the text pile has ${avail} — it still fits (${used} ≤ ${avail}). Move to the next letter.`,
        { wIdx: w, word, i, ch, used, avail, fits: true },
      );
    }

    if (ok) {
      result.push(word!);
      emit(
        'ACCEPT',
        `"${word}" ✓`,
        `Every letter of "${word}" fit inside the text pile, so "${word}" is a subset word. Add it to the result.`,
        { wIdx: w, word, i: word!.length - 1, result: [...result] },
        'good',
      );
    }
  }

  emit(
    'DONE',
    result.length ? `${result.length} word(s)` : 'none',
    `All words have been tested. The subset words are [${result.map((w) => `"${w}"`).join(', ') || '∅'}].`,
    { done: true, wIdx: null, word: '', i: null },
    'good',
  );

  return frames;
}

const SUBSET_STEPS = [
  { id: 'pile', label: 'Pile' },
  { id: 'weigh', label: 'Weigh word' },
  { id: 'verdict', label: 'Keep / drop' },
  { id: 'answer', label: 'Answer' },
] as const;

function View({ frame }: PluginViewProps<SubsetWordsState>) {
  const s = frame.state;
  const move = frame.move.type;
  const step = s.done
    ? 3
    : move === 'ACCEPT' || move === 'OVER'
      ? 2
      : move === 'WORD' || move === 'FIT'
        ? 1
        : 0;
  // Between words (start and end) the row shows the text the pile was built from.
  const testing = s.word !== '';
  const letters = (testing ? s.word : s.text).split('');
  const inWord = new Set(s.word.split(''));
  const accepted = move === 'ACCEPT';
  const over = move === 'OVER';
  const checking = testing && s.ch !== null && s.i !== null;
  // The earlier copy of this letter in the word: the need it adds to.
  let twin: number | null = null;
  if (checking && s.used > 1) {
    for (let j = s.i! - 1; j >= 0; j--) {
      if (s.word[j] === s.ch) {
        twin = j;
        break;
      }
    }
  }

  const cells: RowCell[] = letters.map((c, index) => {
    const at = checking && index === s.i;
    let tone: Tone | '' = '';
    if (!testing) tone = s.done ? 'dim' : '';
    else if (accepted) tone = 'good';
    else if (checking) {
      if (at) tone = over ? 'bad' : 'now';
      else if (index === twin) tone = 'look';
      else if (index < s.i!) tone = 'mem';
      else if (over) tone = 'dim';
    }
    return {
      value: c,
      tone,
      ...(at
        ? {
            sub: `${s.used} ${over ? '>' : '≤'} ${s.avail}`,
            subTone: over ? ('bad' as const) : ('good' as const),
          }
        : {}),
    };
  });

  const tiles: ShelfTile[] = s.cnt.map(([c, n]) => {
    let tone: TileTone | undefined;
    if (testing) {
      if (checking && c === s.ch) tone = over ? 'miss' : 'look';
      else if (accepted && inWord.has(c)) tone = 'pick';
      else if (!inWord.has(c)) tone = 'dim';
    }
    return { id: c, k: c, v: n, pips: n, tone };
  });

  const probe: ShelfProbe | null = checking
    ? { k: s.ch!, state: over ? 'miss' : 'hit', note: `need ${s.used}` }
    : null;

  const total = s.words.length;
  const story = s.done
    ? s.result.length
      ? `${s.result.length} word${s.result.length === 1 ? '' : 's'} kept`
      : 'no word fits'
    : accepted
      ? `"${s.word}" fits → keep`
      : checking
        ? over
          ? `'${s.ch!}' ${s.used} > ${s.avail} → drop`
          : `'${s.ch!}' need ${s.used} ≤ ${s.avail}`
        : testing
          ? `try "${s.word}"`
          : `text "${s.text}"`.length <= 32
            ? `text "${s.text}"`
            : `text of ${s.text.length} letters`;

  return (
    <ArrayCanvas
      className="hk-board hk-dense"
      steps={SUBSET_STEPS}
      step={step}
      story={story}
      meta={[
        {
          k: 'word',
          v: s.done
            ? `${total}/${total}`
            : s.wIdx === null
              ? `0/${total}`
              : `${s.wIdx + 1}/${total}`,
        },
        { k: 'need', v: checking ? `'${s.ch!}' ×${s.used}` : '—' },
        { k: 'has', v: checking ? String(s.avail) : '—' },
        {
          k: 'kept',
          v: String(s.result.length),
          ...(s.done ? { tone: s.result.length ? ('yes' as const) : ('no' as const) } : {}),
        },
      ]}
    >
      <HashRow
        label={testing ? 'word' : 'text'}
        cells={cells}
        linkGutter
        pointers={[
          { at: checking ? s.i : null, label: 'i', ...(over ? { tone: 'bad' as const } : {}) },
        ]}
        links={
          twin !== null && s.i !== null
            ? [{ from: s.i, to: twin, tone: over ? 'bad' : 'look', label: `×${s.used}` }]
            : []
        }
      />
      <MapShelf label="pile" kv="char → count" probe={probe} tiles={tiles} limit={8} />
      <ChipList
        label="kept"
        items={s.result.map((w, at) => ({
          id: `${at}:${w}`,
          v: w,
          tone: accepted && at === s.result.length - 1 ? 'hit' : 'pick',
        }))}
        empty={s.done ? 'none' : 'none yet'}
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<SubsetWordsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="text" v={`"${s.text}"`} />
      <VizStatRow k="word" v={s.word ? `"${s.word}"` : '—'} />
      <VizStatRow k="char" v={s.ch ?? '—'} />
      <VizStatRow k="used (need)" v={s.ch !== null ? s.used : '—'} />
      <VizStatRow k="avail (text)" v={s.ch !== null ? s.avail : '—'} />
      <VizStatRow k="fits" v={s.fits === null ? '—' : s.fits ? 'yes' : 'no'} />
      <VizStatRow k="result" v={`[${s.result.join(', ')}]`} />
    </VizInspector>
  );
}

export const manifestId = 'prep-strings-find-all-subset-words';
export const title = 'Find all subset words';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The text is aabbc and the words are abc, aab, and bbb. Which words fit?',
    choices: [
      { label: '["abc", "aab"]. bbb needs three b letters and the text has two', correct: true },
      { label: '["abc"]. Accepting abc spends a b, so aab no longer fits' },
      { label: '["abc", "aab", "bbb"]. A letter only has to appear once' },
      { label: 'Nothing. bbb overdraws, so the scan stops' },
    ],
    explain: 'abc and aab each fit two a, two b, and one c. The third b in bbb does not.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'aabbc still has two a, two b, and one c. What happens to aab and bbb?',
    choices: [
      { label: 'Accept aab. Reject bbb when its third b exceeds two', correct: true },
      { label: 'Reject aab. The second a is more than the text holds' },
      { label: 'Accept bbb. Two b letters are enough for three' },
      { label: 'Stop after abc. A later word is not tested' },
    ],
    explain: 'aab needs two a and one b. bbb needs three b, and that word fails alone.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'abc has just been accepted from aabbc. What is the tally now?',
    choices: [
      { label: 'Still two a, two b, and one c. aab has not been tested', correct: true },
      { label: 'One a, one b, and no c. abc spent those letters' },
      { label: 'aab is already rejected. The next word inherits the remainder' },
      { label: 'The tally is empty. The first accepted word clears the pile' },
    ],
    explain: 'Every word starts from the same tally. Accepting abc does not change aabbc.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The text is codebase and the words are code, base, cab, ace, and bad. What is returned?',
    choices: [
      { label: 'All five. Accepting code leaves the c that cab still needs', correct: true },
      { label: 'Only code. The later words share one pile and run out of letters' },
      { label: 'code and base. cab repeats c, so it fails after code' },
      { label: 'Nothing. Five words cannot all fit inside one eight-letter text' },
    ],
    explain: 'Each word is weighed against codebase on its own. All five fit that pile.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each word is weighed against one fixed letter tally. What is the cost?',
    choices: [
      { label: 'O(n) time and O(1) space', correct: true },
      { label: 'O(2^n) time and O(n) space — every subset of the text is tried' },
      { label: 'O(n) time and O(words) space — a tally is stored per word' },
      { label: 'O(n log n) time and O(1) space — the letters are sorted first' },
    ],
    explain:
      'The text is tallied once and each word is checked once. The tally size is the fixed alphabet.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'fsw1',
      label: 'text="codebase" · 5 words',
      value: { text: 'codebase', words: ['code', 'base', 'cab', 'ace', 'bad'] },
    },
    {
      id: 'fsw2',
      label: 'text="aabbc" · 3 words',
      value: { text: 'aabbc', words: ['abc', 'aab', 'bbb'] },
    },
  ] satisfies SampleInput<SubsetWordsInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SubsetWordsState | undefined;
    const got = s?.result ?? [];
    return { ok: got.length > 0, label: got.length ? `[${got.join(', ')}]` : 'none' };
  },
};
