import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { TrackMark, useHop } from '../problems/array-anchors';
import type { AlternativeSimulator } from '../types';
import '../problems/majority-board.css';

interface MajorityInput {
  nums: number[];
}

interface FreqState {
  nums: number[];
  i: number | null;
  /** Index the reader hopped from. Same as i when this frame stays put. */
  fromI: number | null;
  threshold: number | null;
  /** counts map entries in first-seen order. */
  counts: [number, number][];
  /** Key whose count changed on this frame. */
  key: number | null;
  result: number | null;
  done: boolean;
}

function record({ nums }: MajorityInput): Frame<FreqState>[] {
  const blank = (): FreqState => ({
    nums,
    i: null,
    fromI: null,
    threshold: null,
    counts: [],
    key: null,
    result: null,
    done: false,
  });
  const { emit, frames, setState } = createPrepRecorder<FreqState>(blank);
  let current = blank();
  const step = (
    type: string,
    note: string,
    caption: string,
    patch: Partial<FreqState>,
    tone?: 'good' | 'bad',
  ) => {
    current = { ...current, ...patch };
    setState(current);
    emit(type, note, caption, current, tone);
  };

  const counts = new Map<number, number>();
  step(
    'INIT',
    'counts={}',
    'Frequency map: count every value as it arrives. counts starts empty and can grow to one entry per distinct value — the O(n) memory this method pays.',
    {},
  );

  const threshold = Math.floor(nums.length / 2);
  step(
    'THRESHOLD',
    `threshold=${threshold}`,
    `threshold = ${nums.length} / 2 = ${threshold}. A majority appears more than ${threshold} times, so the first count to reach ${threshold + 1} is the answer.`,
    { threshold },
  );

  let fromI: number | null = null;
  for (let i = 0; i < nums.length; i++) {
    const value = nums[i]!;
    const before = counts.get(value) ?? 0;
    const count = before + 1;
    counts.set(value, count);
    const over = count > threshold;
    step(
      'COUNT',
      `counts[${value}]=${count}`,
      over
        ? `nums[${i}] = ${value}: counts[${value}] goes ${before} → ${count}, which is more than ${threshold}.`
        : `nums[${i}] = ${value}: counts[${value}] goes ${before} → ${count}. ${count} is not more than ${threshold}, so keep reading.`,
      { i, fromI: fromI ?? i, counts: [...counts.entries()], key: value },
    );
    fromI = i;
    if (over) {
      const unread = nums.length - i - 1;
      step(
        'FOUND',
        `majority=${value}`,
        `counts[${value}] = ${count} > ${threshold}, so return ${value} after reading ${i + 1} of ${nums.length} values${unread === 1 ? ' — the last value is never looked at' : unread ? ` — the last ${unread} are never looked at` : ''}.`,
        { i, fromI: i, key: value, result: value, done: true },
        'good',
      );
      return frames;
    }
  }

  step(
    'MISS',
    'none',
    `No count ever passed ${threshold}, so return 0.`,
    { key: null, done: true },
    'bad',
  );
  return frames;
}

const STEPS = [
  { id: 'threshold', label: 'Threshold' },
  { id: 'count', label: 'Count' },
  { id: 'done', label: 'Majority' },
] as const;

function boardStory(s: FreqState): string {
  if (s.result !== null) return `majority ${s.result}`;
  if (s.done) return 'no majority';
  if (s.i === null) return s.threshold === null ? 'counts = {}' : `need more than ${s.threshold}`;
  const value = s.nums[s.i]!;
  const count = s.counts.find(([k]) => k === value)?.[1] ?? 0;
  return `counts[${value}] = ${count}`;
}

function View({ frame }: PluginViewProps<FreqState>) {
  const s = frame.state;
  const n = s.nums.length;
  const step = s.done ? 2 : s.i !== null ? 1 : 0;
  const { shown, air, still } = useHop(s.fromI, s.i);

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

        <p className="maj-story">{boardStory(s)}</p>

        <div className="maj-stage">
          <div className="maj-track" style={{ ['--n' as string]: n }}>
            <div className="maj-cells">
              {s.nums.map((value, index) => {
                const now = s.i === index && !s.done;
                const majority = s.done && s.result === value && s.i !== null && index <= s.i;
                const seen =
                  !majority && s.i !== null && (index < s.i || (s.done && index !== s.i));
                return (
                  <div
                    key={index}
                    className={[
                      'maj-cell',
                      now ? 'is-now is-support' : '',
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

        <div className="maj-tally" style={{ flexWrap: 'wrap' }}>
          <div className={s.threshold !== null ? 'maj-cand is-live' : 'maj-cand'}>
            <span>need &gt;</span>
            <strong key={s.threshold ?? '—'}>{s.threshold ?? '—'}</strong>
          </div>
          {s.counts.length === 0 ? (
            <div className="maj-votes">
              <span>counts</span>
              <div className="maj-pips" />
              <em>{'{}'}</em>
            </div>
          ) : (
            s.counts.map(([key, count]) => {
              const live = key === s.key;
              const winner = s.result === key;
              return (
                <div
                  key={key}
                  className="maj-votes"
                  style={
                    winner
                      ? { ['--lane' as string]: 'var(--good)' }
                      : live
                        ? { ['--lane' as string]: 'var(--accent)' }
                        : undefined
                  }
                >
                  <span>counts[{key}]</span>
                  <div className="maj-pips" aria-label={`${count} copies of ${key}`}>
                    {Array.from({ length: count }, (_, index) => (
                      <i
                        key={index}
                        className={live && !s.done && index === count - 1 ? 'is-in' : undefined}
                      />
                    ))}
                  </div>
                  <em key={`${key}:${count}`}>{count}</em>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<FreqState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="value" v={s.i !== null ? s.nums[s.i]! : '—'} />
      <VizStatRow k="threshold" v={s.threshold ?? '—'} />
      <VizStatRow k="counts" v={`{${s.counts.map(([k, c]) => `${k}:${c}`).join(', ')}}`} />
      <VizStatRow k="map entries" v={s.counts.length} />
      <VizStatRow k="result" v={s.result ?? (s.done ? 'none' : '…')} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-find-majority-element';
export const approachId = 'frequency-map';

export const simulator: AlternativeSimulator = {
  time: 'O(n)',
  space: 'O(n)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as FreqState | undefined;
    return s?.result !== null && s?.result !== undefined
      ? { ok: true, label: `majority = ${s.result}` }
      : { ok: false, label: 'none' };
  },
};
