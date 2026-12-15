import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { TrackMark, arcBetween, useRowMetrics } from '../problems/array-anchors';
import '../problems/jump-game-board.css';
import type { AlternativeSimulator } from '../types';

interface JumpGameInput {
  nums: number[];
}

type Phase = 'init' | 'scan' | 'mark' | 'dead' | 'done';

interface DpState {
  nums: number[];
  /** The `reachable` table exactly as the code holds it. */
  reachable: boolean[];
  /** Entries at or right of this index are settled answers; left of it still hold make()'s false. */
  decided: number;
  index: number | null;
  furthest: number | null;
  next: number | null;
  /** reachable[next] was true on this frame. */
  hit: boolean;
  /** How many reachable[next] reads the scans have made so far. */
  lookups: number;
  phase: Phase;
  result: boolean | null;
  done: boolean;
}

function record({ nums }: JumpGameInput): Frame<DpState>[] {
  const n = nums.length;
  const last = n - 1;
  const reachable: boolean[] = new Array<boolean>(n).fill(false);
  let decided = n;
  let lookups = 0;
  const { emit, frames } = createPrepRecorder<DpState>(() => ({
    nums,
    reachable: [...reachable],
    decided,
    index: null,
    furthest: null,
    next: null,
    hit: false,
    lookups,
    phase: 'init',
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `reachable[${n}]`,
    `Bottom-up DP: reachable[i] will say whether index i can reach the end. Make a table of ${n} entries, all false, and fill it from the right, so every answer can reuse the answers to its right.`,
    {},
  );

  reachable[last] = true;
  decided = last;
  emit(
    'SEED',
    `reachable[${last}]=true`,
    `Index ${last} is the last index, so it is already at the end: reachable[${last}] = true. That one known answer seeds the table.`,
    {},
    'good',
  );

  for (let index = n - 2; index >= 0; index--) {
    const furthest = index + nums[index]!;
    const land = Math.min(furthest, last);
    emit(
      'FURTHEST',
      `furthest=${furthest}`,
      `index = ${index}: nums[${index}] = ${nums[index]}, so the longest jump from here lands at ${index} + ${nums[index]} = ${furthest}.`,
      { index, furthest, phase: 'scan' },
    );

    if (furthest >= last) {
      reachable[index] = true;
      decided = index;
      emit(
        'DIRECT',
        `reachable[${index}]=true`,
        `furthest = ${furthest} ≥ last index ${last}: one jump from ${index} reaches the end, so no table lookup is needed. Set reachable[${index}] = true.`,
        { index, furthest, phase: 'mark', hit: true },
        'good',
      );
      continue;
    }

    let found = false;
    for (let next = index + 1; next <= furthest; next++) {
      lookups += 1;
      if (reachable[next]) {
        reachable[index] = true;
        decided = index;
        found = true;
        emit(
          'HIT',
          `reachable[${next}] ✓`,
          `reachable[${next}] is true: jump ${index} → ${next}, and ${next} already reaches the end. Set reachable[${index}] = true and break the scan.`,
          { index, furthest, next, hit: true, phase: 'mark' },
          'good',
        );
        break;
      }
      emit(
        'LOOK',
        `reachable[${next}] ✗`,
        next < land
          ? `reachable[${next}] is false: landing on ${next} leads nowhere. Try the next landing spot, ${next + 1}.`
          : `reachable[${next}] is false: landing on ${next} leads nowhere, and ${next} is the farthest spot in range.`,
        { index, furthest, next, phase: 'scan' },
        'bad',
      );
    }

    if (!found) {
      decided = index;
      emit(
        'DEAD',
        `reachable[${index}]=false`,
        furthest === index
          ? `nums[${index}] = 0, so there is no jump at all: the scan range ${index + 1}..${furthest} is empty and reachable[${index}] stays false.`
          : `Every landing spot ${index + 1}..${furthest} is false, so index ${index} cannot reach the end: reachable[${index}] stays false.`,
        { index, furthest, phase: 'dead' },
        'bad',
      );
    }
  }

  const result = reachable[0]!;
  emit(
    'DONE',
    result ? 'true' : 'false',
    `The table is full. Return reachable[0] = ${result}: ${result ? 'index 0 can reach the last index.' : 'no path from index 0 reaches the last index.'}`,
    { index: 0, phase: 'done', result, done: true },
    result ? 'good' : 'bad',
  );

  return frames;
}

const STEPS = [
  { id: 'seed', label: 'Seed' },
  { id: 'scan', label: 'Look ahead' },
  { id: 'done', label: 'Verdict' },
] as const;

function boardStory(s: DpState): string {
  if (s.done) return s.result ? 'reachable[0] = true' : 'reachable[0] = false';
  if (s.index === null) {
    return s.decided < s.nums.length
      ? `reachable[${s.nums.length - 1}] = true`
      : `table of ${s.nums.length}`;
  }
  if (s.phase === 'mark') return `reachable[${s.index}] = true`;
  if (s.phase === 'dead') return `reachable[${s.index}] = false`;
  if (s.next !== null) return `reachable[${s.next}]?`;
  return `${s.index} + ${s.nums[s.index]} = ${s.furthest}`;
}

function View({ frame }: PluginViewProps<DpState>) {
  const s = frame.state;
  const n = s.nums.length;
  const last = n - 1;
  const step = s.done ? 2 : s.furthest !== null ? 1 : 0;
  const cells = useRowMetrics(n);
  const land = s.furthest === null ? null : Math.min(s.furthest, last);
  const showArc = !s.done && s.index !== null && land !== null && s.phase !== 'dead';
  const arcKind = s.phase === 'mark' ? 'is-extend' : 'is-propose';
  const arc = (() => {
    if (!showArc || s.index === null || land === null) return '';
    const target = s.next ?? land;
    const x0 = cells.metrics.centers[s.index];
    const x1 = cells.metrics.centers[target];
    if (x0 == null || x1 == null)
      return `M ${s.index + 0.5} 1 Q ${(s.index + target + 1) / 2} 0.3 ${target + 0.5} 1`;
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

        <p className="jg-story">{boardStory(s)}</p>

        <div className="jg-stage">
          <div className="jg-track" style={{ ['--n' as string]: n }}>
            {showArc ? (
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
                <path d={arc} className={arcKind} />
              </svg>
            ) : null}
            <div className="jg-cells" ref={cells.ref}>
              {s.nums.map((value, index) => {
                const now = !s.done && index === s.index;
                const landing = !s.done && s.next === index;
                const yes = s.done && s.result === true && index === 0;
                const no = s.done && s.result === false && index === 0;
                // Left of the cursor is still unprocessed work.
                const far = !s.done && s.index !== null && index < s.index;
                return (
                  <div
                    key={index}
                    className={[
                      'jg-cell',
                      now ? 'is-now' : '',
                      landing ? 'is-land' : '',
                      landing && s.hit ? 'is-extend' : '',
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
            {s.index !== null && !s.done ? (
              <TrackMark at={s.index} row=".jg-cells" className="jg-runner">
                <span className="jg-runner__pill">index</span>
              </TrackMark>
            ) : null}
          </div>

          <div
            className="jg-cells"
            style={{
              marginTop: 10,
              ...(cells.metrics.width ? { width: cells.metrics.width } : {}),
            }}
            aria-label="reachable table"
          >
            {s.reachable.map((value, index) => {
              const settled = index >= s.decided;
              const fresh = !s.done && index === s.index && settled;
              return (
                <div
                  key={index}
                  className={[
                    'jg-cell',
                    settled ? (value ? 'is-yes' : 'is-no') : 'is-far',
                    fresh || (!s.done && s.next === index) ? 'is-now' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={{
                    height: 44,
                    ...(cells.metrics.widths[index]
                      ? { width: cells.metrics.widths[index], flex: '0 0 auto' }
                      : {}),
                  }}
                >
                  <span>reach</span>
                  <strong style={{ fontSize: 15 }}>{settled ? (value ? 'T' : 'F') : '·'}</strong>
                </div>
              );
            })}
          </div>
        </div>

        <div className="jg-meta">
          <div>
            <span>index</span>
            <strong key={String(s.index)}>{s.index ?? '—'}</strong>
          </div>
          <div>
            <span>furthest</span>
            <strong key={String(s.furthest)}>{s.furthest ?? '—'}</strong>
          </div>
          <div>
            <span>lookups</span>
            <strong key={s.lookups}>{s.lookups}</strong>
          </div>
          <div className={s.result === true ? 'is-yes' : s.result === false ? 'is-no' : undefined}>
            <span>verdict</span>
            <strong key={String(s.result)}>
              {s.result === null ? '…' : s.result ? 'true' : 'false'}
            </strong>
          </div>
        </div>
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<DpState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="index" v={s.index ?? '—'} />
      <VizStatRow k="nums[index]" v={s.index !== null ? s.nums[s.index]! : '—'} />
      <VizStatRow k="furthest" v={s.furthest ?? '—'} />
      <VizStatRow k="next" v={s.next ?? '—'} />
      <VizStatRow
        k="reachable"
        v={s.reachable
          .map((value, index) => (index >= s.decided ? (value ? 'T' : 'F') : '·'))
          .join(' ')}
      />
      <VizStatRow k="lookups" v={s.lookups} />
      <VizStatRow k="result" v={s.result === null ? '…' : s.result ? 'true' : 'false'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-jump-game';
export const approachId = 'bottom-up-reachability';

export const simulator: AlternativeSimulator = {
  time: 'O(n²)',
  space: 'O(n)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DpState | undefined;
    const ok = s?.result ?? false;
    return { ok, label: ok ? 'reachable: true' : 'stuck: false' };
  },
};
