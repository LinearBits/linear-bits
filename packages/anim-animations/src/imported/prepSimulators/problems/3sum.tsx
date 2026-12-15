import {
  ArrayPatternInspector,
  VizEmpty,
  createPrepRecorder,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type QuizQuestion,
  type SampleInput,
} from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas/AlgorithmCanvas';
import type { ProblemSimulator } from '../types';
import { TrackMark, arcBetween, useHop, useRowMetrics } from './array-anchors';
import './three-sum-board.css';

interface ThreeSumInput {
  nums: number[];
}

type Triplet = [number, number, number];

interface ThreeSumState {
  nums: number[];
  replacedFrom: (number | null)[];
  phase: 'sort' | 'scan' | 'done';
  i: number | null;
  fromI: number | null;
  l: number | null;
  fromL: number | null;
  r: number | null;
  fromR: number | null;
  sum: number | null;
  justFound: boolean;
  skipIdx: number | null;
  skipTwinOf: number | null;
  results: Triplet[];
  done: boolean;
}

const ARC_H = 86;
const ARC_Y = 82;

const STEPS: readonly (readonly [string, string])[] = [
  ['01', 'Sort'],
  ['02', 'Fix i'],
  ['03', 'Squeeze l & r'],
  ['04', 'Skip twins / Found'],
];

function record({ nums }: ThreeSumInput): Frame<ThreeSumState>[] {
  const raw = nums.slice();
  const sorted = nums.slice().sort((x, y) => x - y);
  const replacedFrom = sorted.map((v, idx) => (raw[idx] !== v ? raw[idx]! : null));
  let a = raw.slice();
  const n = a.length;
  const results: Triplet[] = [];

  let prevI: number | null = null;
  let prevL: number | null = null;
  let prevR: number | null = null;

  const { emit: rawEmit, frames } = createPrepRecorder<ThreeSumState>(() => ({
    nums: a.slice(),
    replacedFrom: a.map(() => null),
    phase: 'scan',
    i: null,
    fromI: null,
    l: null,
    fromL: null,
    r: null,
    fromR: null,
    sum: null,
    justFound: false,
    skipIdx: null,
    skipTwinOf: null,
    results: results.map((t) => [...t] as Triplet),
    done: false,
  }));

  const emit = (
    type: string,
    label: string,
    caption: string,
    patch: Partial<ThreeSumState>,
    tone?: 'good' | 'bad',
  ) => {
    const nextI = patch.i !== undefined ? patch.i : null;
    const nextL = patch.l !== undefined ? patch.l : null;
    const nextR = patch.r !== undefined ? patch.r : null;
    rawEmit(
      type,
      label,
      caption,
      {
        ...patch,
        fromI: prevI !== null && nextI !== null ? prevI : null,
        fromL: prevL !== null && nextL !== null ? prevL : null,
        fromR: prevR !== null && nextR !== null ? prevR : null,
      },
      tone,
    );
    prevI = nextI;
    prevL = nextL;
    prevR = nextR;
  };

  emit(
    'INIT',
    `n=${n}`,
    `Sort [${raw.join(', ')}], then fix each anchor i and squeeze left/right pointers inward. Equal neighbor values are skipped in O(1).`,
    { phase: 'sort' },
  );

  a = sorted.slice();
  emit(
    'SORTED',
    `[${a.join(',')}]`,
    `Array sorted in O(n log n): [${a.join(', ')}]. Identical numbers now sit side-by-side and two pointers become monotonic.`,
    {
      phase: 'scan',
      replacedFrom,
    },
  );

  for (let i = 0; i < n - 2; i++) {
    if (i > 0 && a[i]! === a[i - 1]!) {
      emit(
        'SKIP_I',
        `dup ${a[i]!}`,
        `nums[${i}] = ${a[i]!} equals previous anchor nums[${i - 1}] = ${a[i - 1]!}; skip i=${i} so we never repeat triplets.`,
        {
          phase: 'scan',
          i,
          skipIdx: i,
          skipTwinOf: i - 1,
        },
      );
      continue;
    }

    let l = i + 1;
    let r = n - 1;
    emit(
      'FIX_I',
      `anchor ${a[i]!}`,
      `Fix anchor i = ${i} (nums[${i}] = ${a[i]!}). Set l = ${l} and r = ${r}, seeking two-sum target ${-a[i]!}.`,
      { phase: 'scan', i, l, r },
    );

    while (l < r) {
      const sum = a[i]! + a[l]! + a[r]!;
      emit(
        'SUM',
        `sum=${sum}`,
        `Check triple: nums[${i}](${a[i]!}) + nums[${l}](${a[l]!}) + nums[${r}](${a[r]!}) = ${sum}.`,
        { phase: 'scan', i, l, r, sum },
      );

      if (sum === 0) {
        results.push([a[i]!, a[l]!, a[r]!]);
        emit(
          'FOUND',
          `[${a[i]!},${a[l]!},${a[r]!}]`,
          `Zero sum! Record [${a[i]!}, ${a[l]!}, ${a[r]!}], then step both pointers inward (l++, r--) and skip duplicates.`,
          {
            phase: 'scan',
            i,
            l,
            r,
            sum: 0,
            justFound: true,
          },
          'good',
        );
        l += 1;
        r -= 1;
        while (l < r && a[l]! === a[l - 1]!) {
          emit(
            'SKIP_L',
            `skip l=${l}`,
            `nums[${l}] = ${a[l]!} duplicates nums[${l - 1}] = ${a[l - 1]!}; advance l past the twin value.`,
            {
              phase: 'scan',
              i,
              l,
              r,
              skipIdx: l,
              skipTwinOf: l - 1,
            },
          );
          l += 1;
        }
        while (l < r && a[r]! === a[r + 1]!) {
          emit(
            'SKIP_R',
            `skip r=${r}`,
            `nums[${r}] = ${a[r]!} duplicates nums[${r + 1}] = ${a[r + 1]!}; decrement r past the twin value.`,
            {
              phase: 'scan',
              i,
              l,
              r,
              skipIdx: r,
              skipTwinOf: r + 1,
            },
          );
          r -= 1;
        }
      } else if (sum < 0) {
        l += 1;
        emit(
          'MOVE_L',
          `l→${l}`,
          `sum = ${sum} < 0 is too small; advance l to ${l} (nums[${l}] = ${a[l]!}) for a larger value.`,
          { phase: 'scan', i, l, r },
        );
      } else {
        r -= 1;
        emit(
          'MOVE_R',
          `r→${r}`,
          `sum = ${sum} > 0 is too large; decrement r to ${r} (nums[${r}] = ${a[r]!}) for a smaller value.`,
          { phase: 'scan', i, l, r },
        );
      }
    }
  }

  emit(
    'DONE',
    `${results.length} found`,
    results.length > 0
      ? `All anchors explored. Found ${results.length} unique zero-sum triplet${results.length === 1 ? '' : 's'}.`
      : `All anchors explored and no three elements sum to 0. Return [].`,
    { phase: 'done', done: true },
    results.length > 0 ? 'good' : 'bad',
  );

  return frames;
}

function activeStepIndex(moveType: string): number {
  switch (moveType) {
    case 'INIT':
    case 'SORTED':
      return 0;
    case 'FIX_I':
    case 'SKIP_I':
      return 1;
    case 'SUM':
    case 'MOVE_L':
    case 'MOVE_R':
      return 2;
    case 'FOUND':
    case 'SKIP_L':
    case 'SKIP_R':
      return 3;
    case 'DONE':
    default:
      return 4;
  }
}

function PointerHopper({
  from,
  at,
  label,
  tone,
  shift,
}: {
  from: number | null;
  at: number | null;
  label: string;
  tone: 'anchor' | 'l' | 'r' | 'good' | 'bad';
  shift?: 'left' | 'right';
}) {
  const hop = useHop(from, at);
  if (hop.shown == null || hop.shown < 0) return null;
  const shiftClass =
    shift === 'left' ? ' is-shift-left' : shift === 'right' ? ' is-shift-right' : '';
  return (
    <TrackMark
      at={hop.shown}
      row=".ts-cells"
      className={`ts-hopper is-${tone}${shiftClass}${hop.still ? ' is-still' : ''}${
        hop.air ? ' is-air' : ''
      }`}
    >
      <span key={hop.air} className="ts-hopper__pill">
        {label}
      </span>
    </TrackMark>
  );
}

function View({ frame, selectedNode, onSelectNode }: PluginViewProps<ThreeSumState>) {
  const s = frame.state;
  const moveType = frame.move.type;
  const {
    nums,
    replacedFrom,
    phase,
    i,
    fromI,
    l,
    fromL,
    r,
    fromR,
    sum,
    justFound,
    skipIdx,
    skipTwinOf,
    results,
    done,
  } = s;

  const { ref: rowRef, metrics } = useRowMetrics(nums.length);
  const stepIdx = activeStepIndex(moveType);

  const hasPointers = i !== null && l !== null && r !== null;
  const shareLR = l !== null && r !== null && l === r;

  const squeezeX0 = hasPointers && l < r ? metrics.centers[l] : undefined;
  const squeezeX1 = hasPointers && l < r ? metrics.centers[r] : undefined;

  const twinX0 =
    skipIdx !== null && skipTwinOf !== null ? metrics.centers[skipTwinOf] : undefined;
  const twinX1 =
    skipIdx !== null && skipTwinOf !== null ? metrics.centers[skipIdx] : undefined;

  const sortedTwinPairs: [number, number][] = [];
  if (moveType === 'SORTED') {
    for (let k = 1; k < nums.length; k++) {
      if (nums[k] === nums[k - 1]) sortedTwinPairs.push([k - 1, k]);
    }
  }

  const squeezeTone =
    sum === 0
      ? ' is-zero'
      : sum !== null && sum < 0
        ? ' is-low'
        : sum !== null && sum > 0
          ? ' is-high'
          : '';

  const eqTone =
    skipIdx !== null
      ? ' is-skip'
      : sum === 0 || justFound
        ? ' is-zero'
        : sum !== null && sum < 0
          ? ' is-low'
          : sum !== null && sum > 0
            ? ' is-high'
            : '';

  return (
    <div className="three-sum-board board-area">
      <div className="three-sum-board__body">
        <ol className="ts-steps">
          {STEPS.map(([num, label], idx) => {
            const state =
              stepIdx > idx || done
                ? ' is-complete'
                : stepIdx === idx
                  ? ' is-active'
                  : '';
            return (
              <li key={num} className={state.trim()}>
                <span>{num}</span>
                <strong>{label}</strong>
              </li>
            );
          })}
        </ol>

        <p className="ts-story">{frame.move.caption}</p>

        <div className="ts-stage">
          <div className="ts-track" style={{ ['--n' as string]: Math.max(nums.length, 1) }}>
            {metrics.width > 0 ? (
              <svg
                className="ts-arcs"
                viewBox={`0 0 ${metrics.width} ${ARC_H}`}
                style={{ left: `${metrics.left}px`, width: `${metrics.width}px` }}
                aria-hidden="true"
              >
                {squeezeX0 != null && squeezeX1 != null ? (
                  <path
                    className={`ts-arcs__squeeze is-squeeze${squeezeTone}`}
                    d={arcBetween(squeezeX0, squeezeX1, ARC_Y)}
                  />
                ) : null}
                {twinX0 != null && twinX1 != null ? (
                  <path
                    className="ts-arcs__twin is-twin"
                    d={arcBetween(twinX0, twinX1, ARC_Y)}
                  />
                ) : null}
                {sortedTwinPairs.map(([aIdx, bIdx]) => {
                  const xa = metrics.centers[aIdx];
                  const xb = metrics.centers[bIdx];
                  if (xa == null || xb == null) return null;
                  return (
                    <path
                      key={`twin-${aIdx}-${bIdx}`}
                      className="ts-arcs__twin is-twin"
                      d={arcBetween(xa, xb, ARC_Y)}
                    />
                  );
                })}
              </svg>
            ) : null}

            {i !== null ? (
              <PointerHopper
                from={fromI}
                at={i}
                label={skipIdx === i ? 'skip i' : `i=${i}`}
                tone={skipIdx === i ? 'bad' : justFound ? 'good' : 'anchor'}
              />
            ) : null}
            {l !== null ? (
              <PointerHopper
                from={fromL}
                at={l}
                label={skipIdx === l ? 'skip l' : `l=${l}`}
                tone={skipIdx === l ? 'bad' : justFound ? 'good' : 'l'}
                shift={shareLR ? 'left' : undefined}
              />
            ) : null}
            {r !== null ? (
              <PointerHopper
                from={fromR}
                at={r}
                label={skipIdx === r ? 'skip r' : `r=${r}`}
                tone={skipIdx === r ? 'bad' : justFound ? 'good' : 'r'}
                shift={shareLR ? 'right' : undefined}
              />
            ) : null}

            <div ref={rowRef} className="ts-cells">
              {nums.map((v, idx) => {
                const isAnchor = idx === i;
                const isLeft = idx === l;
                const isRight = idx === r;
                const isSkipped = idx === skipIdx;
                const isTwinRef = idx === skipTwinOf;
                const isSortedTwin =
                  moveType === 'SORTED' &&
                  ((idx > 0 && nums[idx] === nums[idx - 1]) ||
                    (idx + 1 < nums.length && nums[idx] === nums[idx + 1]));
                const inWindow =
                  hasPointers && idx > i && idx >= l && idx <= r && !isLeft && !isRight;
                const isExhausted =
                  phase === 'scan' && i !== null && idx < i && !isSkipped && !isTwinRef;
                const prevVal = replacedFrom[idx];

                let role = '';
                if (isSkipped) role = 'twin ✗';
                else if (isTwinRef) role = 'seen twin';
                else if (isAnchor && isLeft) role = 'i & l';
                else if (isLeft && isRight) role = 'l == r';
                else if (isAnchor) role = 'anchor i';
                else if (isLeft) role = 'left l';
                else if (isRight) role = 'right r';
                else if (isSortedTwin) role = 'adjacent =';
                else if (phase === 'sort') role = 'unsorted';

                const classes = ['ts-cell'];
                if (prevVal != null) classes.push('has-prev');
                if (justFound && (isAnchor || isLeft || isRight)) classes.push('is-good');
                else if (isSkipped) classes.push('is-skip');
                else if (isAnchor) classes.push('is-anchor');
                else if (isLeft) classes.push('is-left');
                else if (isRight) classes.push('is-right');
                else if (inWindow) classes.push('is-window');
                else if (isExhausted) classes.push('is-dim');
                if (isSortedTwin || isTwinRef) classes.push('is-twin-adj');
                if (selectedNode === idx) classes.push('is-selected');

                return (
                  <button
                    key={idx}
                    type="button"
                    className={classes.join(' ')}
                    onClick={() => onSelectNode?.(idx)}
                  >
                    <span className="ts-cell__idx">[{idx}]</span>
                    <span className="ts-cell__val">
                      {prevVal != null ? <s className="ts-prev">{prevVal}</s> : null}
                      <strong>{v}</strong>
                    </span>
                    <em className="ts-cell__role">{role}</em>
                  </button>
                );
              })}
            </div>
          </div>

          <div className={`ts-equation${eqTone}`}>
            {skipIdx !== null && skipTwinOf !== null ? (
              <>
                <div className="ts-equation__math">
                  <span>Twin guard:</span>
                  <span className="ts-term">
                    <small>[{skipIdx}]</small> {nums[skipIdx]}
                  </span>
                  <span>==</span>
                  <span className="ts-term">
                    <small>[{skipTwinOf}]</small> {nums[skipTwinOf]}
                  </span>
                </div>
                <span className="ts-equation__cue">skip duplicate ✗</span>
              </>
            ) : hasPointers ? (
              <>
                <div className="ts-equation__math">
                  <span className={`ts-term ${justFound ? 'is-good' : 'is-anchor'}`}>
                    <small>a[{i}]</small>
                    {nums[i]}
                  </span>
                  <span>+</span>
                  <span className={`ts-term ${justFound ? 'is-good' : 'is-l'}`}>
                    <small>a[{l}]</small>
                    {nums[l]}
                  </span>
                  <span>+</span>
                  <span className={`ts-term ${justFound ? 'is-good' : 'is-r'}`}>
                    <small>a[{r}]</small>
                    {nums[r]}
                  </span>
                  <span>=</span>
                  <strong>{sum !== null ? sum : nums[i]! + nums[l]! + nums[r]!}</strong>
                </div>
                <span className="ts-equation__cue">
                  {justFound || sum === 0
                    ? '✓ zero-sum triplet'
                    : sum !== null && sum < 0
                      ? 'sum < 0 · advance l →'
                      : sum !== null && sum > 0
                        ? 'sum > 0 · ← shrink r'
                        : `need l + r = ${-nums[i]!}`}
                </span>
              </>
            ) : phase === 'sort' ? (
              <>
                <div className="ts-equation__math">
                  <span>Raw input has {nums.length} elements — sort ascending in O(n log n)</span>
                </div>
                <span className="ts-equation__cue">step 01 · sort</span>
              </>
            ) : moveType === 'SORTED' ? (
              <>
                <div className="ts-equation__math">
                  <span>Sorted order unlocks monotonic squeeze + adjacent duplicate skips</span>
                </div>
                <span className="ts-equation__cue">ready to sweep</span>
              </>
            ) : (
              <>
                <div className="ts-equation__math">
                  <span>Sweep complete — all unique zero-sum triplets collected</span>
                </div>
                <span className="ts-equation__cue">
                  {results.length} triplet{results.length === 1 ? '' : 's'}
                </span>
              </>
            )}
          </div>

          <div className="ts-trays">
            <div className="ts-tray">
              <em>triplets</em>
              <div className="ts-chips">
                {results.length === 0 ? (
                  <i className="ts-chip is-muted">none yet</i>
                ) : (
                  results.map((t, idx) => {
                    const isLatest = justFound && idx === results.length - 1;
                    return (
                      <i
                        key={`${idx}-${t.join(',')}`}
                        className={`ts-chip${isLatest ? ' is-good' : ''}`}
                      >
                        [{t.join(', ')}]
                      </i>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="ts-meta">
          <div>
            <span>anchor i</span>
            <strong key={i !== null ? `${i}:${nums[i]}` : 'none'}>
              {i !== null ? `a[${i}] = ${nums[i]}` : '—'}
            </strong>
          </div>
          <div>
            <span>3-sum</span>
            <strong key={sum !== null ? String(sum) : 'dash'}>
              {sum !== null ? String(sum) : '—'}
            </strong>
          </div>
          <div>
            <span>triplets</span>
            <strong key={results.length}>{results.length}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<ThreeSumState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const at = (idx: number | null) =>
    idx !== null && idx >= 0 && idx < s.nums.length ? s.nums[idx]! : '—';
  return (
    <ArrayPatternInspector
      rows={[
        ['phase', s.phase],
        ['i (anchor)', s.i ?? '—'],
        ['nums[i]', at(s.i)],
        ['target (−nums[i])', s.i !== null ? -s.nums[s.i]! : '—'],
        ['l', s.l !== null ? `${s.l} (${at(s.l)})` : '—'],
        ['r', s.r !== null ? `${s.r} (${at(s.r)})` : '—'],
        ['sum', s.sum ?? '—'],
        [
          'triplets',
          s.results.length
            ? s.results.map((t) => `[${t.join(', ')}]`).join(' ')
            : '[]',
        ],
      ]}
    />
  );
}

export const manifestId = 'prep-sorting-3sum';
export const title = '3Sum';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      'Sorted [-4, -1, -1, 0, 1, 2]. Anchor -4, left -1, right 2. The sum is -3. What happens?',
    choices: [
      { label: 'Step the right pointer. A short sum needs a smaller value' },
      { label: 'Step the left pointer. A short sum needs a larger value', correct: true },
      { label: 'Record [-4, -1, 2]. A negative sum still counts' },
      { label: 'Skip the anchor. -4 can never sit in a triplet' },
    ],
    explain: 'The array is sorted, so moving left raises a short sum. -4 + -1 + 2 is -3.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'Anchor -1, left -1, right 2. The sum is 0. What is next?',
    choices: [
      { label: 'Record it and stop. One triplet ends the search' },
      { label: 'Record [-1, -1, 2], then step both pointers inward', correct: true },
      { label: 'Step only the left pointer' },
      { label: 'Skip it. Two -1 values cannot share a triplet' },
    ],
    explain: 'A zero sum is a hit. Both pointers move so the next pair is new.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'After recording [-2, 0, 2], the next left value is another 0. What must you check?',
    choices: [
      { label: 'Record [-2, 0, 2] again. Both zeros are real positions' },
      { label: 'Skip that 0. The same triplet would be recorded twice', correct: true },
      { label: 'Stop the anchor. The first hit is the only one' },
      { label: 'Step the right pointer onto the same 2' },
    ],
    explain: 'A repeated pointer value reprints the triplet. Advance past the duplicate 0.',
  },
  {
    id: 'medium-edge',
    difficulty: 'Medium',
    prompt: 'Sorted [-2, -1, 1, 2]. The pointers meet. What is the answer?',
    choices: [
      { label: '[-2, 1, 1]. The meeting index can be used twice' },
      { label: '[]. No three different positions sum to 0', correct: true },
      { label: '[-2, -1, 1]. Close enough to 0' },
      { label: '[-1, 1, 2]. The leftover pair is a triplet by itself' },
    ],
    explain: 'The pair walk stops when the pointers meet. Nothing summed to 0.',
  },
];

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'ts1', label: '[-1,0,1,2,-1,-4]', value: { nums: [-1, 0, 1, 2, -1, -4] } },
    { id: 'ts2', label: '[0,0,0,0]', value: { nums: [0, 0, 0, 0] } },
    {
      id: 'ts3',
      label: '[-2,0,0,2,2]',
      value: { nums: [-2, 0, 0, 2, 2] },
      hint: 'Answer [[-2,0,2]]: after the hit at l = 1, r = 4 the next pair (l = 2, r = 3) is 0 and 2 again, so l must skip the repeated 0 or the triplet is recorded twice.',
    },
    {
      id: 'ts4',
      label: '[1,2,-2,-1]',
      value: { nums: [1, 2, -2, -1] },
      hint: 'Answer []: no three positions of the sorted -2, -1, 1, 2 sum to 0, so return an empty list. Letting l and r meet would wrongly count -2 + 1 + 1.',
    },
    {
      id: 'ts5',
      label: '[-3,0,1,2,3,3]',
      value: { nums: [-3, 0, 1, 2, 3, 3] },
      hint: 'Answer [[-3,0,3],[-3,1,2]]: after recording [-3, 0, 3], r steps from 5 to 4 where another 3 sits while l = 2 < r = 4, so r must skip the duplicate 3 before finding [-3, 1, 2].',
    },
  ] satisfies SampleInput<ThreeSumInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ThreeSumState | undefined;
    const count = s?.results.length ?? 0;
    return count > 0
      ? { ok: true, label: `${count} triplet${count === 1 ? '' : 's'}` }
      : { ok: true, label: 'no triplets' };
  },
};
