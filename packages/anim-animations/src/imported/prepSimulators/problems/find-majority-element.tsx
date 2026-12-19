import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { createPrepRecorder } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { TrackMark, useHop } from './array-anchors';
import './majority-board.css';

interface MajorityInput {
  nums: number[];
}

interface MajorityState {
  nums: number[];
  i: number | null;
  /** Index the reader hopped from. Same as i when this frame stays put. */
  fromI: number | null;
  cand: number | null;
  count: number;
  picked: boolean;
  matched: boolean | null;
  done: boolean;
  result: number | null;
}

const STEPS = [
  { id: 'pick', label: 'Pick' },
  { id: 'tally', label: 'Tally' },
  { id: 'done', label: 'Majority' },
] as const;

function blank(nums: number[]): MajorityState {
  return {
    nums,
    i: null,
    fromI: null,
    cand: null,
    count: 0,
    picked: false,
    matched: null,
    done: false,
    result: null,
  };
}

export function record({ nums }: MajorityInput): Frame<MajorityState>[] {
  const { emit, frames, setState } = createPrepRecorder<MajorityState>(() => blank(nums));
  let current = blank(nums);
  const step = (
    type: string,
    note: string,
    caption: string,
    patch: Partial<MajorityState>,
    tone?: 'good' | 'bad',
  ) => {
    current = { ...current, ...patch };
    setState(current);
    emit(type, note, caption, current, tone);
  };

  step(
    'INIT',
    `n=${nums.length}`,
    'Start with count = 0 and no candidate yet. A match adds a vote and a rival cancels one; when the count hits 0, the next value becomes the candidate.',
    {},
  );

  let count = 0;
  let cand = 0;
  let fromI: number | null = null;

  for (let i = 0; i < nums.length; i++) {
    const value = nums[i]!;
    let picked = false;
    if (count === 0) {
      cand = value;
      picked = true;
      step(
        'PICK',
        `cand=${value}`,
        i === 0
          ? `The count starts at 0 with no candidate yet, so adopt nums[0] = ${value} as the first candidate.`
          : `The count hit 0, so the old candidate is fully cancelled. Adopt nums[${i}] = ${value} as the new candidate.`,
        { i, fromI, cand: value, count, picked: true, matched: true },
      );
      fromI = i;
    }
    if (value === cand) {
      count += 1;
      step(
        'VOTE_UP',
        `count=${count}`,
        `nums[${i}] = ${value} matches the candidate ${cand}, so add one vote. count = ${count}.`,
        { i, fromI, cand, count, picked, matched: true },
        'good',
      );
    } else {
      count -= 1;
      step(
        'VOTE_DOWN',
        `count=${count}`,
        `nums[${i}] = ${value} disagrees with candidate ${cand}, so a rival cancels one vote. count = ${count}.`,
        { i, fromI, cand, count, picked, matched: false },
        'bad',
      );
    }
    fromI = i;
  }

  step(
    'DONE',
    `majority=${cand}`,
    `The sweep is over and ${cand} is the last one standing — it is the majority element. Time O(n), Space O(1).`,
    {
      i: nums.length - 1,
      fromI,
      cand,
      count,
      picked: false,
      matched: null,
      done: true,
      result: cand,
    },
    'good',
  );
  return frames;
}

function activeStep(state: MajorityState): number {
  if (state.done) return 2;
  if (state.picked && state.count === 0) return 0;
  return 1;
}

function boardStory(state: MajorityState): string {
  if (state.done && state.result !== null) return `majority ${state.result}`;
  if (state.i === null) return 'count 0 · no candidate';
  const value = state.nums[state.i]!;
  if (state.picked && state.count === 0) return `adopt ${value}`;
  if (state.matched === false) return `${value} cancels ${state.cand} · count ${state.count}`;
  return `${value} supports ${state.cand} · count ${state.count}`;
}

function View({ frame }: PluginViewProps<MajorityState>) {
  const state = frame.state;
  const n = state.nums.length;
  const step = activeStep(state);
  const { shown, air, still } = useHop(state.fromI, state.i);
  const arriving = state.matched === true && state.count > 0;
  const leaving = state.matched === false;

  return (
    <div className="majority-board board-area" data-react-canvas="true">
      <div className="majority-board__body">
        <ol className="maj-steps">
          {STEPS.map((item, index) => (
            <li
              key={item.id}
              className={index === step ? 'is-active' : index < step ? 'is-complete' : undefined}
            >
              <span>{String(index + 1).padStart(2, '0')}</span>
              <strong>{item.label}</strong>
            </li>
          ))}
        </ol>

        <p className="maj-story">{boardStory(state)}</p>

        <div className="maj-stage">
          <div className="maj-track" style={{ ['--n' as string]: n }}>
            <div className="maj-cells">
              {state.nums.map((value, index) => {
                const now = state.i === index && !state.done;
                const majority = state.done && state.result === value;
                const seen = state.i !== null && index < state.i && !majority;
                const tone = now
                  ? state.picked && state.count === 0
                    ? 'is-pick'
                    : state.matched === false
                      ? 'is-rival'
                      : 'is-support'
                  : '';
                return (
                  <div
                    key={index}
                    className={[
                      'maj-cell',
                      now ? 'is-now' : '',
                      tone,
                      majority ? 'is-maj' : '',
                      seen ? 'is-seen' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    <span>{index}</span>
                    <strong key={value}>{value}</strong>
                  </div>
                );
              })}
            </div>
            {shown !== null ? (
              <TrackMark
                at={shown}
                row=".maj-cells"
                className={`maj-reader${still ? ' is-still' : ''}${air ? ' is-air' : ''}`}
              >
                <span key={air} className="maj-reader__pill">
                  read
                </span>
              </TrackMark>
            ) : null}
          </div>
        </div>

        <div className="maj-tally">
          <div className={state.cand !== null ? 'maj-cand is-live' : 'maj-cand'}>
            <span>candidate</span>
            <strong key={state.cand ?? '—'}>{state.cand ?? '—'}</strong>
          </div>
          <div className="maj-votes">
            <span>votes</span>
            <div className="maj-pips" aria-label={`${state.count} votes`}>
              {Array.from({ length: state.count }, (_, index) => (
                <i
                  key={index}
                  className={arriving && index === state.count - 1 ? 'is-in' : undefined}
                />
              ))}
              {leaving ? <i key={`out-${state.i}-${state.count}`} className="is-out" /> : null}
            </div>
            <em key={state.count}>{state.count}</em>
          </div>
        </div>
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<MajorityState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="nums[i]" v={s.i !== null ? s.nums[s.i]! : '—'} />
      <VizStatRow k="candidate" v={s.cand ?? '—'} />
      <VizStatRow k="count" v={s.count} />
      <VizStatRow
        k="this step"
        v={s.i === null ? '—' : s.matched === false ? '−1 rival' : '+1 support'}
      />
      <VizStatRow k="result" v={s.result ?? (s.done ? 'none' : '…')} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-find-majority-element';
export const title = 'Find majority element';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The array is [2, 2, 1, 1, 1, 2, 2]. What is the majority?',
    choices: [
      {
        label: '2: candidate switches to 1 at count 0, then the final 2 replaces it',
        correct: true,
      },
      { label: '1. The value in the middle occurs three times in a row' },
      { label: '2 from the first pair, assuming later cancellations never change it' },
      { label: 'Nothing. The count hits 0, so there is no majority' },
    ],
    explain: '2 occurs four times and 1 occurs three times. Four is more than half of seven.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The count is 0 and the remaining values are 1, 2, 2. What is the result?',
    choices: [
      { label: '2. Adopt 1, let the next 2 cancel it, and adopt the last 2', correct: true },
      { label: '1. A new candidate cannot be cancelled' },
      { label: 'The first 2. A zero count restores the original candidate' },
      { label: 'Nothing. A zero count means the scan is finished' },
    ],
    explain: 'A zero count takes the current value. The following rival spends that vote.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'The prefix is [2, 2, 1, 1]. What stays true?',
    choices: [
      { label: 'The count is 0. The two 1s cancelled the two opening 2s', correct: true },
      { label: '2 is still held with count 2. Rivals are skipped instead of cancelling' },
      { label: 'Both 2 and 1 are stored. Every distinct value keeps its own count' },
      { label: '1 has already been returned. Three equal values finish the sweep' },
    ],
    explain: 'Each 1 removes one vote from 2. After two removals the count is 0.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The array is [1, 1, 5, 5, 2, 5, 5, 5, 3]. What is the majority?',
    choices: [
      {
        label: '5: candidate updates 1 -> 2 -> 5, and the final 3 only decrements count',
        correct: true,
      },
      { label: '1. The first value is the majority' },
      { label: '3. The last value replaces the candidate' },
      { label: '2. The middle value is the one that survives' },
    ],
    explain: '5 occurs five times in nine values. 1, 2, and 3 are each cancelled.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'One candidate and one count are stored, and each value updates them once. What is the cost?',
    choices: [
      { label: 'O(n) time and O(1) space', correct: true },
      { label: 'O(n) time and O(n) space — a count is stored for every distinct value' },
      { label: 'O(1) time and O(1) space — the array is sorted first' },
      { label: 'O(n log n) time and O(1) space — the middle value is found by sorting' },
    ],
    explain: 'The sweep looks at each value once and stores only the candidate and the count.',
  },
];

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'me1', label: '[2,2,1,1,1,2,2]', value: { nums: [2, 2, 1, 1, 1, 2, 2] } },
    { id: 'me2', label: '[3,3,4,2,3,3,3]', value: { nums: [3, 3, 4, 2, 3, 3, 3] } },
    {
      id: 'me3',
      label: '[1,1,5,5,2,5,5,5,3]',
      value: { nums: [1, 1, 5, 5, 2, 5, 5, 5, 3] },
      hint: 'Answer 5 (5 of 9 votes): the candidate changes 1 → 2 → 5, and the first, middle and last values are all other numbers.',
    },
  ] satisfies SampleInput<MajorityInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MajorityState | undefined;
    return s?.result !== null && s?.result !== undefined
      ? { ok: true, label: `majority = ${s.result}` }
      : { ok: false, label: 'none' };
  },
};
