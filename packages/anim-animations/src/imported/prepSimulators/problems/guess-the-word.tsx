import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { designPracticeQuiz } from '../designPracticeQuizzes';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { Pane, TokenRow, type TokenSpec } from './hash-family-kit';
import { OpBanner, dkMeta, dkSteps } from './design-family-kit';

interface GuessInput {
  secret: string;
  words: string[];
}

interface GuessState {
  secret: string;
  cands: string[];
  guess: string;
  matches: number;
  /** Largest group the chosen guess leaves: candidates sharing one match count with it. */
  worst: number;
  round: number;
  found: boolean;
  op: string;
  done: boolean;
}

function matchCount(a: string, b: string): number {
  let c = 0;
  for (let i = 0; i < a.length; i++) if (a[i]! === b[i]!) c++;
  return c;
}

/** Size of the largest group of candidates that share one match count with `option`. */
function largestGroup(option: string, cands: readonly string[]): number {
  const groups = new Array<number>(option.length + 1).fill(0);
  let largest = 0;
  for (const w of cands) {
    const g = matchCount(option, w);
    const size = (groups[g] ?? 0) + 1;
    groups[g] = size;
    largest = Math.max(largest, size);
  }
  return largest;
}

/** The primary's pick: the candidate whose largest group is smallest, earliest on ties. */
function minimaxPick(cands: readonly string[]): { guess: string; worst: number } {
  let guess = cands[0]!;
  let worst = cands.length + 1;
  for (const option of cands) {
    const largest = largestGroup(option, cands);
    if (largest < worst) {
      guess = option;
      worst = largest;
    }
  }
  return { guess, worst };
}

function record({ secret, words }: GuessInput): Frame<GuessState>[] {
  let cands = [...words];
  let found = false;
  let rounds = 0;

  const { emit, frames } = createPrepRecorder<GuessState>(() => ({
    secret,
    cands: cands.slice(),
    guess: '',
    matches: 0,
    worst: 0,
    round: 0,
    found,
    op: '',
    done: false,
  }));

  emit(
    'INIT',
    `${words.length} words`,
    `Guess the Word: each round guesses the candidate whose largest same-score group is smallest, then keeps only the words that score against the guess exactly what the secret did (the master counts positions where guess[i] === secret[i]).`,
    {},
  );

  for (let round = 0; round < 10 && cands.length > 0; round++) {
    rounds = round + 1;
    const { guess, worst } = minimaxPick(cands);
    emit(
      'PICK',
      `${guess} · worst ${worst}`,
      cands.length === 1
        ? `Round ${round + 1}: only "${guess}" is left, so it is the guess.`
        : `Round ${round + 1}: score each of the ${cands.length} candidates against the others. "${guess}" splits them best: its largest same-score group holds ${worst} word${worst === 1 ? '' : 's'}, so it is the guess.`,
      { guess, worst, round: round + 1, op: `pick ${guess}` },
    );
    const m = matchCount(guess, secret);
    if (m === guess.length) {
      found = true;
      emit(
        'WIN',
        guess,
        `Guess "${guess}": ${m}/${guess.length} matches → secret found in ${round + 1} guess${round === 0 ? '' : 'es'}.`,
        { guess, matches: m, worst, round: round + 1, found: true, op: guess },
        'good',
      );
      break;
    }
    emit(
      'GUESS',
      `${guess} → ${m}`,
      `Guess "${guess}": master returns ${m} matching position(s).`,
      { guess, matches: m, worst, round: round + 1, op: guess },
    );
    cands = cands.filter((w) => w !== guess && matchCount(w, guess) === m);
    const kept = cands.length === 0 ? 'none' : cands.slice(0, 6).join(', ');
    emit(
      'FILTER',
      `${cands.length} left`,
      `Keep words that match "${guess}" in exactly ${m} position(s): ${kept}${cands.length > 6 ? ', …' : ''} (${cands.length} left).`,
      {
        guess,
        matches: m,
        worst,
        round: round + 1,
        cands: cands.slice(),
        op: `${cands.length} cands`,
      },
    );
  }

  emit(
    'DONE',
    found ? 'found' : `${cands.length} left`,
    found
      ? `Secret "${secret}" found in ${rounds} guess${rounds === 1 ? '' : 'es'}.`
      : `Stopped with ${cands.length} candidate(s).`,
    { op: 'done', done: true, found, round: rounds },
    found ? 'good' : undefined,
  );
  return frames;
}

function View({ frame }: PluginViewProps<GuessState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;

  const isFilter = frame.move.type === 'FILTER';
  const isWin = s.found;
  const step = s.done || isWin ? 3 : isFilter ? 2 : s.guess ? 1 : 0;

  const candTokens: TokenSpec[] = s.cands.slice(0, 12).map((w, i) => {
    const isGuess = w === s.guess;
    const score = s.guess ? matchCount(w, s.guess) : null;
    const grp = largestGroup(w, s.cands);
    return {
      id: `cand-${w}`,
      text: w,
      idx: i,
      sub: isGuess
        ? `GUESS (worst=${grp})`
        : score !== null
          ? `match=${score} · grp=${grp}`
          : `worst=${grp}`,
      state:
        isGuess && isWin
          ? 'hit'
          : isGuess
            ? 'active'
            : score === s.matches && s.guess
              ? 'stored'
              : 'idle',
    };
  });

  const charTokens: TokenSpec[] = s.guess
    ? [...s.guess].map((ch, i) => {
        const hit = ch === s.secret[i];
        return {
          id: `ch-${i}`,
          text: `${ch} vs ${s.secret[i]}`,
          idx: i,
          sub: hit ? 'MATCH' : 'diff',
          state: hit ? 'hit' : 'miss',
        };
      })
    : [];

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'minimax: pick word with smallest max-bucket',
        'call master.guess(word) → exact matches m',
        'filter cands where matchCount(w, guess) == m',
        'repeat until m == 6',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'round', v: s.round || 'init', tone: 'now' },
        { k: 'candidates', v: s.cands.length, tone: 'mem' },
        ...(s.guess
          ? [
              {
                k: 'matches',
                v: `${s.matches}/6`,
                tone: (s.found ? 'good' : 'look') as 'good' | 'look',
              },
            ]
          : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={s.found ? 'FOUND' : s.done ? 'DONE' : s.guess ? `ROUND ${s.round}` : 'INIT'}
          sig={
            s.guess
              ? `master.guess("${s.guess}") → ${s.matches}/6 matches`
              : `findSecretWord(${s.cands.length} words, secret="${s.secret}")`
          }
          tone={s.found ? 'good' : 'now'}
          pills={[
            { label: 'remaining', value: `${s.cands.length} word(s)`, tone: 'mem' },
            ...(s.worst > 0
              ? [{ label: 'minimax worst', value: s.worst, tone: 'look' as const }]
              : []),
            ...(s.guess
              ? [
                  {
                    label: 'score',
                    value: `${s.matches}/6`,
                    tone: (s.found ? 'good' : 'now') as 'good' | 'now',
                  },
                ]
              : []),
          ]}
        />

        <Pane
          label="Surviving Candidate Pool — Minimax Partition & Exact-Match Filter"
          tag={`${s.cands.length} candidate(s)`}
          tagTone={s.found ? 'good' : 'now'}
        >
          {candTokens.length === 0 ? (
            <span className="hk-empty">no candidates remaining</span>
          ) : (
            <TokenRow tokens={candTokens} />
          )}
        </Pane>

        {charTokens.length > 0 && (
          <Pane
            label={`Positional Oracle Check — guess "${s.guess}" vs secret "${s.secret}"`}
            tag={`${s.matches} of ${s.guess.length} positions match`}
            tagTone={s.found ? 'good' : 'look'}
          >
            <TokenRow tokens={charTokens} />
          </Pane>
        )}
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<GuessState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="round" v={s.round || '—'} />
      <VizStatRow k="guess" v={s.guess || '—'} />
      <VizStatRow k="largest group" v={s.worst || '—'} />
      <VizStatRow k="matches" v={s.matches || '—'} />
      <VizStatRow k="candidates" v={s.cands.length} />
      <VizStatRow k="found" v={s.found ? 'yes' : 'no'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-guess-the-word';
export const title = 'Guess the Word';

const practiceQuiz: QuizQuestion[] = designPracticeQuiz('guess-the-word');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'gw1',
      label: '6-letter word list',
      value: {
        secret: 'acckzz',
        words: ['acckzz', 'ccbazz', 'eiowzz', 'abcczz'],
      },
    },
    {
      id: 'gw2',
      label: 'secret abcczz · 2 rounds',
      value: {
        secret: 'abcczz',
        words: ['acckzz', 'ccbazz', 'eiowzz', 'abcczz'],
      },
      hint: 'Found in 2 guesses: acckzz goes first because the other words score 3, 2 and 4 against it, so its largest group is 1. It matches the secret in 4 positions (a, c, z, z), only abcczz also matches acckzz in exactly 4, and round 2 guesses it and scores 6.',
    },
  ] satisfies SampleInput<GuessInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as GuessState | undefined;
    return s?.done
      ? {
          ok: true,
          label: s.found
            ? `"${s.secret}" found in ${s.round} guess${s.round === 1 ? '' : 'es'}`
            : `${s.cands.length} left`,
        }
      : { ok: false, label: 'incomplete' };
  },
};
