import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas, Hopper, Track } from '../problems/array-canvas';
import type { AlternativeSimulator } from '../types';

interface TrapInput {
  height: number[];
}

interface ScanState {
  height: number[];
  left: number | null;
  right: number | null;
  wall: number | null; // shorter of the two lines
  area: number | null;
  best: number;
  bestPair: [number, number] | null;
  improved: boolean;
  /** Pairs measured so far: the quadratic work this method pays for. */
  checked: number;
  done: boolean;
}

function record({ height }: TrapInput): Frame<ScanState>[] {
  const n = height.length;
  const totalPairs = (n * (n - 1)) / 2;
  let best = 0;
  let bestPair: [number, number] | null = null;
  let checked = 0;
  const { emit, frames } = createPrepRecorder<ScanState>(() => ({
    height,
    left: null,
    right: null,
    wall: null,
    area: null,
    best,
    bestPair: bestPair ? [bestPair[0], bestPair[1]] : null,
    improved: false,
    checked,
    done: false,
  }));

  emit(
    'INIT',
    'best=0',
    `All-pairs scan: best = 0, then measure every pair of lines — (right − left) × the shorter line. No pointer reasoning, but n·(n−1)/2 = ${totalPairs} pairs to measure.`,
    {},
  );

  for (let left = 0; left < n; left++) {
    emit(
      'OUTER',
      `left=${left}`,
      left + 1 < n
        ? `Fix left = ${left} (height ${height[left]}). Pair it with every line after it, starting at ${left + 1}.`
        : `left = ${left} is the last line — nothing after it to pair with.`,
      { left },
    );
    for (let right = left + 1; right < n; right++) {
      const wall = Math.min(height[left]!, height[right]!);
      const area = (right - left) * wall;
      checked += 1;
      const improved = area > best;
      emit(
        'AREA',
        `area=${area}`,
        `Lines ${left} (${height[left]}) and ${right} (${height[right]}): wall = min = ${wall}, area = (${right} − ${left}) × ${wall} = ${area}.${improved ? ` That beats best ${best}.` : ` Not more than best ${best}.`}`,
        { left, right, wall, area, improved },
      );
      if (improved) {
        const prev = best;
        best = area;
        bestPair = [left, right];
        emit(
          'BEST',
          `best=${best}`,
          `${area} > ${prev}, so best = ${area} (lines ${left} and ${right}).`,
          { left, right, wall, area, improved: true },
          'good',
        );
      }
    }
  }

  emit(
    'DONE',
    `best=${best}`,
    `All ${checked} pairs measured. The most water any container holds is ${best}${bestPair ? `, from lines ${bestPair[0]} and ${bestPair[1]}` : ''}.`,
    { done: true },
    'good',
  );
  return frames;
}

const SCAN_STEPS = [
  { id: 'fix', label: 'Fix left' },
  { id: 'try', label: 'Try right' },
  { id: 'best', label: 'Most' },
] as const;

function View({ frame }: PluginViewProps<ScanState>) {
  const s = frame.state;
  const n = Math.max(s.height.length, 1);
  const max = Math.max(1, ...s.height);
  const step = s.done ? 2 : s.right !== null ? 1 : 0;
  const pair: [number, number] | null = s.done
    ? s.bestPair
    : s.left !== null && s.right !== null
      ? [s.left, s.right]
      : null;
  const bandH = pair ? Math.min(s.height[pair[0]] ?? 0, s.height[pair[1]] ?? 0) : 0;
  const total = (s.height.length * (s.height.length - 1)) / 2;
  const story = s.done
    ? `most ${s.best}`
    : s.area !== null
      ? `${s.right! - s.left!} × ${s.wall} = ${s.area}`
      : s.left === null
        ? 'every pair'
        : `left = ${s.left}`;
  return (
    <ArrayCanvas
      steps={SCAN_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'area', v: s.area == null ? '—' : String(s.area) },
        { k: 'pairs', v: `${s.checked}/${total}` },
        { k: 'best', v: String(s.best), ...(s.done || s.improved ? { tone: 'yes' as const } : {}) },
      ]}
    >
      <Track n={n}>
        <div className="ac-bars" style={{ ['--n' as string]: n, ['--max' as string]: max }}>
          {pair && bandH > 0 ? (
            <div
              className="ac-band"
              style={{
                ['--l' as string]: pair[0],
                ['--r' as string]: pair[1],
                ['--h' as string]: bandH,
                ['--max' as string]: max,
                ['--n' as string]: n,
              }}
            />
          ) : null}
          {s.height.map((height, index) => {
            const isBest =
              s.done && s.bestPair && (index === s.bestPair[0] || index === s.bestPair[1]);
            const tone = isBest
              ? 'is-good'
              : index === s.left
                ? 'is-now'
                : index === s.right
                  ? s.improved
                    ? 'is-good'
                    : 'is-bad'
                  : !s.done && s.left !== null && index < s.left
                    ? 'is-dim'
                    : '';
            return (
              <div key={index} className={`ac-col ${tone}`}>
                <div className="shaft">
                  <b style={{ height: `${(height / max) * 100}%` }} />
                </div>
                <small>{height}</small>
              </div>
            );
          })}
        </div>
        <Hopper at={s.done ? (s.bestPair?.[0] ?? null) : s.left} label="left" side="left" />
        <Hopper
          at={s.done ? (s.bestPair?.[1] ?? null) : s.right}
          label="right"
          tone={s.done || s.improved ? 'good' : 'bad'}
          side="right"
        />
      </Track>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<ScanState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="left" v={s.left ?? '—'} />
      <VizStatRow k="right" v={s.right ?? '—'} />
      <VizStatRow k="wall (min)" v={s.wall ?? '—'} />
      <VizStatRow k="area" v={s.area ?? '—'} />
      <VizStatRow k="best" v={s.best} />
      <VizStatRow k="best pair" v={s.bestPair ? `[${s.bestPair.join(', ')}]` : '—'} />
      <VizStatRow k="pairs measured" v={s.checked} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-trap-most-water';
export const approachId = 'all-pairs-area-scan';

export const simulator: AlternativeSimulator = {
  time: 'O(n²)',
  space: 'O(1)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ScanState | undefined;
    return s ? { ok: true, label: `best ${s.best}` } : { ok: false, label: 'no data' };
  },
};
