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
import { markAlgorithmCanvasView } from '../../../canvas';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { TrackMark, arcBetween, useHop, useRowMetrics } from './array-anchors';
import './jump-game-board.css';

interface JumpGameInput {
  nums: number[];
}

type Phase = 'init' | 'scan' | 'reach' | 'done';

interface JumpGameState {
  nums: number[];
  i: number | null;
  /** Index the runner hopped from. Same as i when this frame stays put. */
  fromI: number | null;
  reach: number;
  prevReach: number;
  candidate: number | null;
  extended: boolean;
  phase: Phase;
  result: boolean | null;
  done: boolean;
}

const STEPS = [
  { id: 'scan', label: 'Scan' },
  { id: 'reach', label: 'Reach' },
  { id: 'done', label: 'Verdict' },
] as const;

function blank(nums: number[]): JumpGameState {
  return {
    nums,
    i: 0,
    fromI: 0,
    reach: 0,
    prevReach: 0,
    candidate: null,
    extended: false,
    phase: 'init',
    result: null,
    done: false,
  };
}

export function record({ nums }: JumpGameInput): Frame<JumpGameState>[] {
  const last = nums.length - 1;
  const { emit, frames, setState } = createPrepRecorder<JumpGameState>(() => blank(nums));
  let current = blank(nums);
  const step = (
    type: string,
    note: string,
    caption: string,
    patch: Partial<JumpGameState>,
    tone?: 'good' | 'bad',
  ) => {
    current = { ...current, ...patch };
    setState(current);
    emit(type, note, caption, current, tone);
  };

  step(
    'INIT',
    `reach=0`,
    `Jump Game: each value nums[i] is the max jump length from index i. Greedily track reach — the farthest index we can get to. Start at index 0 with reach = 0, and only ever step onto indices we can already reach.`,
    {},
  );

  let reach = 0;
  let fromI = 0;
  let i = 0;
  for (; i <= reach && i < nums.length; i++) {
    const jump = nums[i]!;
    const candidate = i + jump;
    step(
      'SCAN',
      `i=${i}, ${i}+${jump}=${candidate}`,
      `Index ${i} is reachable (i = ${i} ≤ reach = ${reach}). From here we can jump up to nums[${i}] = ${jump} step${jump === 1 ? '' : 's'}, landing as far as ${i} + ${jump} = ${candidate}.`,
      {
        i,
        fromI,
        reach,
        prevReach: reach,
        candidate,
        extended: false,
        phase: 'scan',
      },
    );
    if (candidate > reach) {
      const prev = reach;
      reach = candidate;
      step(
        'EXTEND',
        `reach ${prev}→${reach}`,
        reach >= last
          ? `${candidate} is farther than the old reach ${prev}, so we stretch reach to ${reach}, which covers the last index ${last}.`
          : `${candidate} is farther than the old reach ${prev}, so we stretch reach to ${reach}. We can now get to every index up through ${reach}.`,
        {
          i,
          fromI: i,
          reach,
          prevReach: prev,
          candidate,
          extended: true,
          phase: 'reach',
        },
        'good',
      );
    } else {
      step(
        'KEEP',
        `reach stays ${reach}`,
        `${candidate} does not beat the current reach ${reach}, so reach is unchanged. Move to the next reachable index.`,
        {
          i,
          fromI: i,
          reach,
          prevReach: reach,
          candidate,
          extended: false,
          phase: 'reach',
        },
      );
    }
    fromI = i;
  }

  const stoppedEarly = i <= last;
  const result = reach >= last;
  const stopAt = result ? last : Math.min(i, last);
  step(
    'DONE',
    result ? 'reachable' : 'stuck',
    result
      ? `reach = ${reach} ≥ last index ${last}, so the last index is reachable. Return true.`
      : `The loop stopped at i = ${i}: index ${i} sits beyond reach = ${reach}${stoppedEarly ? ' (a 0 trapped us)' : ''}, and reach ${reach} < last index ${last}. The end is unreachable — return false.`,
    {
      i: stopAt,
      fromI,
      reach,
      prevReach: reach,
      candidate: null,
      extended: false,
      phase: 'done',
      result,
      done: true,
    },
    result ? 'good' : 'bad',
  );

  return frames;
}

function jumpArc(from: number, candidate: number, last: number): string {
  const x0 = from + 0.5;
  if (candidate === from) {
    return `M ${x0} 1 C ${x0 - 0.42} 0.12, ${x0 + 0.42} 0.12, ${x0} 1`;
  }
  const end = Math.min(candidate, last);
  const x1 = end + 0.5;
  const mid = (x0 + x1) / 2;
  const lift = Math.min(0.92, 0.28 + Math.abs(x1 - x0) * 0.09);
  return `M ${x0} 1 Q ${mid} ${1 - lift} ${x1} 1`;
}

function boardStory(state: JumpGameState): string {
  if (state.done) return state.result ? 'reachable' : 'stuck';
  if (state.phase === 'init' || state.i === null) return 'reach 0 · start at 0';
  const jump = state.nums[state.i]!;
  if (state.phase === 'scan') return `${state.i} + ${jump} = ${state.candidate}`;
  if (state.extended) return `reach ${state.prevReach} → ${state.reach}`;
  return `reach stays ${state.reach}`;
}

function View({ frame }: PluginViewProps<JumpGameState>) {
  const state = frame.state;
  const n = state.nums.length;
  const last = n - 1;
  const step = state.phase === 'done' ? 2 : state.phase === 'reach' ? 1 : 0;
  const { shown, air, still } = useHop(state.fromI, state.i);
  const showArc =
    state.phase !== 'init' &&
    state.phase !== 'done' &&
    state.i !== null &&
    state.candidate !== null;
  const arcKind = state.extended ? 'is-extend' : state.phase === 'scan' ? 'is-propose' : 'is-short';
  const land = state.candidate == null ? null : Math.min(state.candidate, last);
  const reachAt = Math.min(Math.max(state.reach, 0), Math.max(last, 0));
  const cells = useRowMetrics(n);
  const arc = (() => {
    const from = state.i;
    if (!showArc || from == null || land == null) return '';
    const centers = cells.metrics.centers;
    const x0 = centers[from];
    const x1 = centers[Math.min(land, centers.length - 1)];
    if (x0 == null || x1 == null) return jumpArc(from, state.candidate ?? from, last);
    return arcBetween(x0, x1, 118);
  })();

  return (
    <div className="jump-game-board board-area" data-react-canvas="true">
      <div className="jump-game-board__body">
        <ol className="jg-steps">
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

        <p className="jg-story">{boardStory(state)}</p>

        <div className="jg-stage">
          <div className="jg-track" style={{ ['--n' as string]: n }}>
            {showArc && state.i !== null && state.candidate !== null ? (
              <svg
                className="jg-arcs"
                viewBox={cells.metrics.width ? `0 0 ${cells.metrics.width} 118` : `0 0 ${n} 1`}
                preserveAspectRatio="none"
                style={
                  cells.metrics.width
                    ? { left: cells.metrics.left, width: cells.metrics.width }
                    : undefined
                }
                aria-hidden="true"
              >
                <path d={arc || jumpArc(state.i, state.candidate, last)} className={arcKind} />
              </svg>
            ) : null}
            <div className="jg-cells" ref={cells.ref}>
              {state.nums.map((value, index) => {
                const now = state.i === index && !state.done;
                const landing = showArc && land === index && index !== state.i;
                const yes = state.done && state.result === true && index === last;
                const no = state.done && state.result === false && index === state.i;
                const covered = index <= state.reach && !now && !landing && !yes && !no;
                const far = index > state.reach && !no;
                return (
                  <div
                    key={index}
                    className={[
                      'jg-cell',
                      now ? 'is-now' : '',
                      landing ? 'is-land' : '',
                      landing && state.extended ? 'is-extend' : '',
                      covered ? 'is-covered' : '',
                      yes ? 'is-yes' : '',
                      no ? 'is-no' : '',
                      far ? 'is-far' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    <span>{index}</span>
                    <strong>{value}</strong>
                  </div>
                );
              })}
            </div>
            {shown !== null ? (
              <TrackMark
                at={shown}
                row=".jg-cells"
                className={`jg-runner${still ? ' is-still' : ''}${air ? ' is-air' : ''}`}
              >
                <span key={air} className="jg-runner__pill">
                  here
                </span>
              </TrackMark>
            ) : null}
          </div>
          <div
            className="jg-span"
            style={{
              ['--n' as string]: n,
              ...(cells.metrics.width ? { width: cells.metrics.width } : {}),
            }}
          >
            {state.nums.map((_, index) => (
              <i
                key={index}
                className={index <= state.reach ? 'is-in' : undefined}
                style={
                  cells.metrics.widths[index]
                    ? { width: cells.metrics.widths[index], flex: '0 0 auto' }
                    : undefined
                }
              />
            ))}
            <em
              className="jg-flag"
              style={
                cells.metrics.centers[reachAt] != null
                  ? { left: cells.metrics.centers[reachAt] }
                  : { ['--at' as string]: reachAt }
              }
            >
              reach
            </em>
          </div>
        </div>

        <div className="jg-meta">
          <div>
            <span>reach</span>
            <strong key={state.reach}>{state.reach}</strong>
          </div>
          <div>
            <span>last</span>
            <strong key={last}>{last}</strong>
          </div>
          <div
            className={
              state.result === true ? 'is-yes' : state.result === false ? 'is-no' : undefined
            }
          >
            <span>verdict</span>
            <strong key={String(state.result)}>
              {state.result === null ? '…' : state.result ? 'true' : 'false'}
            </strong>
          </div>
        </div>
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<JumpGameState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const last = s.nums.length - 1;
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="nums[i]" v={s.i !== null ? s.nums[s.i]! : '—'} />
      <VizStatRow k="i + nums[i]" v={s.candidate ?? '—'} />
      <VizStatRow k="reach" v={s.reach} />
      <VizStatRow k="last index" v={last} />
      <VizStatRow
        k="result"
        v={s.result === null ? (s.done ? 'none' : '…') : s.result ? 'true' : 'false'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-jump-game';
export const title = 'Jump game';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-arrays-jump-game');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'jg1', label: '[2,3,1,1,4] → true', value: { nums: [2, 3, 1, 1, 4] } },
    { id: 'jg2', label: '[3,2,1,0,4] → false', value: { nums: [3, 2, 1, 0, 4] } },
    {
      id: 'jg3',
      label: '[2,3,0,1,4] → true',
      value: { nums: [2, 3, 0, 1, 4] },
      hint: 'Answer true: always taking the full jump from index 0 lands on the 0 at index 2, but the shorter hop to index 1 reaches 1 + 3 = 4, the last index.',
    },
  ] satisfies SampleInput<JumpGameInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as JumpGameState | undefined;
    const ok = s?.result ?? false;
    return { ok, label: ok ? 'reachable: true' : 'stuck: false' };
  },
};
