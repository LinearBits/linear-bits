import {
  ArrayPatternInspector,
  VizEmpty,
  createPrepRecorder,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
} from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas/AlgorithmCanvas';
import { TrackMark, arcBetween, useHop, useRowMetrics } from '../problems/array-anchors';
import '../problems/three-sum-board.css';
import type { AlternativeSimulator } from '../types';

interface ThreeSumInput {
  nums: number[];
}

type Triplet = [number, number, number];
type SeenEntry = { idx: number; val: number };

interface HashSetState {
  nums: number[];
  replacedFrom: (number | null)[];
  phase: 'init' | 'sorted' | 'sweep' | 'order' | 'done';
  first: number | null;
  fromFirst: number | null;
  third: number | null;
  fromThird: number | null;
  second: number | null;
  secondIdx: number | null;
  previous: SeenEntry[];
  results: Triplet[];
  justFound: boolean;
  dupBlocked: Triplet | null;
  skipFirstIdx: number | null;
  done: boolean;
}

const ARC_H = 86;
const ARC_Y = 82;

const STEPS: readonly (readonly [string, string])[] = [
  ['01', 'Sort & Fix first'],
  ['02', 'Need second'],
  ['03', 'Seen Set Lookup'],
  ['04', 'Dedupe & Sort'],
];

function record({ nums }: ThreeSumInput): Frame<HashSetState>[] {
  const raw = nums.slice();
  const sorted = nums.slice().sort((x, y) => x - y);
  const replacedFrom = sorted.map((v, idx) => (raw[idx] !== v ? raw[idx]! : null));
  let a = raw.slice();
  const results: Triplet[] = [];
  const foundKeys = new Set<string>();
  let previous: SeenEntry[] = [];

  let prevFirst: number | null = null;
  let prevThird: number | null = null;

  const { emit: rawEmit, frames } = createPrepRecorder<HashSetState>(() => ({
    nums: a.slice(),
    replacedFrom: a.map(() => null),
    phase: 'sweep',
    first: null,
    fromFirst: null,
    third: null,
    fromThird: null,
    second: null,
    secondIdx: null,
    previous: previous.map((e) => ({ ...e })),
    results: results.map((t) => [...t] as Triplet),
    justFound: false,
    dupBlocked: null,
    skipFirstIdx: null,
    done: false,
  }));

  const emit = (
    type: string,
    label: string,
    caption: string,
    patch: Partial<HashSetState>,
    tone?: 'good' | 'bad',
  ) => {
    const nextFirst = patch.first !== undefined ? patch.first : null;
    const nextThird = patch.third !== undefined ? patch.third : null;
    rawEmit(
      type,
      label,
      caption,
      {
        ...patch,
        fromFirst: prevFirst !== null && nextFirst !== null ? prevFirst : null,
        fromThird: prevThird !== null && nextThird !== null ? prevThird : null,
      },
      tone,
    );
    prevFirst = nextFirst;
    prevThird = nextThird;
  };

  emit(
    'INIT',
    `n=${a.length}`,
    `Sort [${raw.join(', ')}], then for each anchor first use a hash set previous to find complement second = −first − third.`,
    { phase: 'init' },
  );

  a = sorted.slice();
  emit(
    'SORTED',
    `[${a.join(',')}]`,
    `Sorted ascending → [${a.join(', ')}]. Duplicate first anchors are now adjacent.`,
    {
      phase: 'sorted',
      replacedFrom,
    },
  );

  for (let first = 0; first < a.length; first++) {
    if (first > 0 && a[first]! === a[first - 1]!) {
      previous = [];
      emit(
        'SKIP_FIRST',
        `dup ${a[first]!}`,
        `nums[${first}] = ${a[first]!} equals nums[${first - 1}] = ${a[first - 1]!}; skip duplicate outer anchor first = ${first}.`,
        {
          phase: 'sweep',
          first,
          skipFirstIdx: first,
        },
      );
      continue;
    }

    previous = [];
    emit(
      'FIX_FIRST',
      `first=${first}`,
      `Fix first = ${first} (nums[${first}] = ${a[first]!}) and initialize empty hash set previous = ∅.`,
      {
        phase: 'sweep',
        first,
      },
    );

    for (let third = first + 1; third < a.length; third++) {
      const second = -a[first]! - a[third]!;
      const matched = previous.find((entry) => entry.val === second) ?? null;

      emit(
        'PROBE',
        `need ${second}`,
        `third = ${third} (nums[${third}] = ${a[third]!}): need second = −(${a[first]!}) − (${a[third]!}) = ${second} → ${
          matched ? `hit in previous at [${matched.idx}]!` : 'not in previous yet.'
        }`,
        {
          phase: 'sweep',
          first,
          third,
          second,
          secondIdx: matched ? matched.idx : null,
        },
      );

      if (matched) {
        const triple: Triplet = [a[first]!, second, a[third]!];
        const key = `${triple[0]},${triple[1]},${triple[2]}`;
        if (!foundKeys.has(key)) {
          foundKeys.add(key);
          results.push(triple);
          emit(
            'FOUND_TRIPLE',
            `[${triple.join(',')}]`,
            `Complement ${second} found in previous! Record new triplet [${triple.join(', ')}] in found & result.`,
            {
              phase: 'sweep',
              first,
              third,
              second,
              secondIdx: matched.idx,
              justFound: true,
            },
            'good',
          );
        } else {
          emit(
            'DUP_TRIPLE',
            `dup [${triple.join(',')}]`,
            `Triplet [${triple.join(', ')}] is already in found — deduplication set blocks repeat.`,
            {
              phase: 'sweep',
              first,
              third,
              second,
              secondIdx: matched.idx,
              dupBlocked: triple,
            },
            'bad',
          );
        }
      }

      if (!previous.some((e) => e.val === a[third]!)) {
        previous.push({ idx: third, val: a[third]! });
      }
      emit(
        'STORE_PREV',
        `+=${a[third]!}`,
        `Add nums[${third}] = ${a[third]!} to previous → {${previous.map((e) => e.val).join(', ')}}.`,
        {
          phase: 'sweep',
          first,
          third,
          second,
        },
      );
    }
  }

  previous = [];
  results.sort((left, right) => {
    for (let idx = 0; idx < 3; idx++) {
      if (left[idx] !== right[idx]) return left[idx]! - right[idx]!;
    }
    return 0;
  });

  emit(
    'SORT_RESULT',
    `sort(${results.length})`,
    `Sort result lexicographically (${results.length} unique triplet${results.length === 1 ? '' : 's'}).`,
    {
      phase: 'order',
    },
  );

  emit(
    'DONE',
    `${results.length} found`,
    results.length > 0
      ? `Done. Returned ${results.length} unique zero-sum triplet${results.length === 1 ? '' : 's'}.`
      : `Done. No three elements sum to 0; return [].`,
    {
      phase: 'done',
      done: true,
    },
    results.length > 0 ? 'good' : 'bad',
  );

  return frames;
}

function activeStepIndex(moveType: string): number {
  switch (moveType) {
    case 'INIT':
    case 'SORTED':
    case 'FIX_FIRST':
    case 'SKIP_FIRST':
      return 0;
    case 'PROBE':
      return 1;
    case 'STORE_PREV':
      return 2;
    case 'FOUND_TRIPLE':
    case 'DUP_TRIPLE':
    case 'SORT_RESULT':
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
}: {
  from: number | null;
  at: number | null;
  label: string;
  tone: 'anchor' | 'r' | 'good' | 'bad';
}) {
  const hop = useHop(from, at);
  if (hop.shown == null || hop.shown < 0) return null;
  return (
    <TrackMark
      at={hop.shown}
      row=".ts-cells"
      className={`ts-hopper is-${tone}${hop.still ? ' is-still' : ''}${hop.air ? ' is-air' : ''}`}
    >
      <span key={hop.air} className="ts-hopper__pill">
        {label}
      </span>
    </TrackMark>
  );
}

function View({ frame, selectedNode, onSelectNode }: PluginViewProps<HashSetState>) {
  const s = frame.state;
  const moveType = frame.move.type;
  const {
    nums,
    replacedFrom,
    phase,
    first,
    fromFirst,
    third,
    fromThird,
    second,
    secondIdx,
    previous,
    results,
    justFound,
    dupBlocked,
    skipFirstIdx,
    done,
  } = s;

  const { ref: rowRef, metrics } = useRowMetrics(nums.length);
  const stepIdx = activeStepIndex(moveType);

  const prevIdxSet = new Set(previous.map((e) => e.idx));

  const compX0 = secondIdx !== null && third !== null ? metrics.centers[secondIdx] : undefined;
  const compX1 = secondIdx !== null && third !== null ? metrics.centers[third] : undefined;

  const twinX0 = skipFirstIdx !== null ? metrics.centers[skipFirstIdx - 1] : undefined;
  const twinX1 = skipFirstIdx !== null ? metrics.centers[skipFirstIdx] : undefined;

  const eqTone =
    skipFirstIdx !== null || dupBlocked !== null
      ? ' is-skip'
      : justFound || secondIdx !== null
        ? ' is-zero'
        : second !== null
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
                {compX0 != null && compX1 != null ? (
                  <path
                    className={`ts-arcs__complement ${dupBlocked ? 'is-twin' : 'is-complement'}`}
                    d={arcBetween(compX0, compX1, ARC_Y)}
                  />
                ) : null}
                {twinX0 != null && twinX1 != null ? (
                  <path
                    className="ts-arcs__twin is-twin"
                    d={arcBetween(twinX0, twinX1, ARC_Y)}
                  />
                ) : null}
              </svg>
            ) : null}

            {first !== null ? (
              <PointerHopper
                from={fromFirst}
                at={first}
                label={skipFirstIdx === first ? 'skip 1st' : `1st=${first}`}
                tone={skipFirstIdx === first ? 'bad' : justFound ? 'good' : 'anchor'}
              />
            ) : null}
            {third !== null ? (
              <PointerHopper
                from={fromThird}
                at={third}
                label={`3rd=${third}`}
                tone={dupBlocked ? 'bad' : justFound ? 'good' : 'r'}
              />
            ) : null}

            <div ref={rowRef} className="ts-cells">
              {nums.map((v, idx) => {
                const isFirst = idx === first;
                const isThird = idx === third;
                const isSecondHit = idx === secondIdx;
                const isSkipped = idx === skipFirstIdx;
                const inPrev = prevIdxSet.has(idx);
                const isExhausted =
                  phase === 'sweep' && first !== null && idx < first && !isSkipped;
                const prevVal = replacedFrom[idx];

                let role = '';
                if (isSkipped) role = 'twin ✗';
                else if (isFirst) role = 'first';
                else if (isSecondHit) role = 'second ✓';
                else if (isThird) role = 'third';
                else if (inPrev) role = 'in set';
                else if (phase === 'init') role = 'unsorted';

                const classes = ['ts-cell'];
                if (prevVal != null) classes.push('has-prev');
                if (justFound && (isFirst || isSecondHit || isThird)) classes.push('is-good');
                else if (isSkipped || (dupBlocked && (isSecondHit || isThird))) classes.push('is-skip');
                else if (isFirst) classes.push('is-anchor');
                else if (isSecondHit) classes.push('is-left');
                else if (isThird) classes.push('is-right');
                else if (inPrev) classes.push('is-seen-set');
                else if (isExhausted) classes.push('is-dim');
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
            {skipFirstIdx !== null ? (
              <>
                <div className="ts-equation__math">
                  <span>Twin outer anchor:</span>
                  <span className="ts-term">
                    <small>[{skipFirstIdx}]</small> {nums[skipFirstIdx]}
                  </span>
                  <span>==</span>
                  <span className="ts-term">
                    <small>[{skipFirstIdx - 1}]</small> {nums[skipFirstIdx - 1]}
                  </span>
                </div>
                <span className="ts-equation__cue">skip duplicate 1st ✗</span>
              </>
            ) : first !== null && third !== null && second !== null ? (
              <>
                <div className="ts-equation__math">
                  <span>second =</span>
                  <span>−</span>
                  <span className="ts-term is-anchor">
                    <small>1st</small>
                    {nums[first]}
                  </span>
                  <span>−</span>
                  <span className="ts-term is-r">
                    <small>3rd</small>
                    {nums[third]}
                  </span>
                  <span>=</span>
                  <span className={`ts-term ${secondIdx !== null ? 'is-good' : 'is-l'}`}>
                    <small>need</small>
                    {second}
                  </span>
                </div>
                <span className="ts-equation__cue">
                  {dupBlocked
                    ? 'repeat in found ✗'
                    : justFound || secondIdx !== null
                      ? '✓ in previous set'
                      : 'not in previous'}
                </span>
              </>
            ) : first !== null ? (
              <>
                <div className="ts-equation__math">
                  <span>
                    Anchor first = a[{first}] ({nums[first]}) · scan third from {first + 1}..
                    {nums.length - 1}
                  </span>
                </div>
                <span className="ts-equation__cue">previous = ∅</span>
              </>
            ) : phase === 'order' ? (
              <>
                <div className="ts-equation__math">
                  <span>Lexicographically sort found triplets for canonical output order</span>
                </div>
                <span className="ts-equation__cue">result.sort()</span>
              </>
            ) : (
              <>
                <div className="ts-equation__math">
                  <span>Pair-complement hash set · O(n) seen set per anchor + found dedupe</span>
                </div>
                <span className="ts-equation__cue">
                  {results.length} triplet{results.length === 1 ? '' : 's'}
                </span>
              </>
            )}
          </div>

          <div className="ts-trays">
            <div className="ts-tray">
              <em>previous</em>
              <div className="ts-chips">
                {previous.length === 0 ? (
                  <i className="ts-chip is-muted">∅ empty</i>
                ) : (
                  previous.map((entry) => (
                    <i
                      key={entry.idx}
                      className={`ts-chip${secondIdx === entry.idx ? ' is-good' : ''}`}
                    >
                      {entry.val}
                    </i>
                  ))
                )}
              </div>
            </div>
            <div className="ts-tray">
              <em>found</em>
              <div className="ts-chips">
                {results.length === 0 ? (
                  <i className="ts-chip is-muted">none yet</i>
                ) : (
                  results.map((t, idx) => {
                    const isLatest = justFound && idx === results.length - 1;
                    const isDup =
                      dupBlocked !== null &&
                      t[0] === dupBlocked[0] &&
                      t[1] === dupBlocked[1] &&
                      t[2] === dupBlocked[2];
                    return (
                      <i
                        key={`${idx}-${t.join(',')}`}
                        className={`ts-chip${isLatest ? ' is-good' : isDup ? ' is-bad' : ''}`}
                      >
                        [{t.join(', ')}]{isDup ? ' ✗' : ''}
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
            <span>first</span>
            <strong key={first !== null ? `${first}:${nums[first]}` : 'none'}>
              {first !== null ? `a[${first}] = ${nums[first]}` : '—'}
            </strong>
          </div>
          <div>
            <span>need 2nd</span>
            <strong key={second !== null ? String(second) : 'dash'}>
              {second !== null ? String(second) : '—'}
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

function Inspector({ frame }: InspectorProps<HashSetState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const at = (idx: number | null) =>
    idx !== null && idx >= 0 && idx < s.nums.length ? s.nums[idx]! : '—';
  return (
    <ArrayPatternInspector
      rows={[
        ['phase', s.phase],
        ['first', s.first !== null ? `${s.first} (${at(s.first)})` : '—'],
        ['third', s.third !== null ? `${s.third} (${at(s.third)})` : '—'],
        ['need second', s.second ?? '—'],
        [
          'previous set',
          s.previous.length ? `{${s.previous.map((e) => e.val).join(', ')}}` : '∅',
        ],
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
export const approachId = 'pair-complement-hash-set';

export const simulator: AlternativeSimulator = {
  time: 'O(n² + K log K)',
  space: 'O(n + K)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as HashSetState | undefined;
    const count = s?.results.length ?? 0;
    return count > 0
      ? { ok: true, label: `${count} triplet${count === 1 ? '' : 's'}` }
      : { ok: true, label: 'no triplets' };
  },
};
