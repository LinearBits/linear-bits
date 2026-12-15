import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { useHop, useSiblingCenter } from '../problems/array-anchors';
import type { DupInput } from '../problems/find-duplicate-number';
import type { AlternativeSimulator } from '../types';
import '../problems/find-duplicate-number.css';

interface SeenState {
  nums: number[];
  i: number | null;
  fromI: number | null;
  /** Values in the hash set, in insertion order. */
  seen: number[];
  /** Index where each value in `seen` was first read. */
  firstAt: number[];
  result: number | null;
  done: boolean;
}

function record({ nums }: DupInput): Frame<SeenState>[] {
  const blank = (): SeenState => ({
    nums,
    i: null,
    fromI: null,
    seen: [],
    firstAt: [],
    result: null,
    done: false,
  });
  const { emit, frames, setState } = createPrepRecorder<SeenState>(blank);
  let current = blank();
  const step = (
    type: string,
    note: string,
    caption: string,
    patch: Partial<SeenState>,
    tone?: 'good' | 'bad',
  ) => {
    current = { ...current, ...patch };
    setState(current);
    emit(type, note, caption, current, tone);
  };

  step(
    'INIT',
    'seen={}',
    'Hash set lookup: read values left to right and remember each one in seen. The first value already in seen is the duplicate. Simple, but seen can hold up to n values.',
    {},
  );

  const seen = new Set<number>();
  const firstAt: number[] = [];
  let fromI: number | null = null;
  for (let i = 0; i < nums.length; i++) {
    const value = nums[i]!;
    if (seen.has(value)) {
      const first = firstAt[[...seen].indexOf(value)]!;
      step(
        'FOUND',
        `dup=${value}`,
        `nums[${i}] = ${value} is already in seen (first read at index ${first}), so return ${value}. By then seen held ${seen.size} value${seen.size === 1 ? '' : 's'} — memory Floyd's walk never needs.`,
        { i, fromI: fromI ?? i, result: value, done: true },
        'good',
      );
      return frames;
    }
    seen.add(value);
    firstAt.push(i);
    step(
      'ADD',
      `seen+=${value}`,
      `nums[${i}] = ${value} is not in seen yet, so add it. seen = {${[...seen].join(', ')}}.`,
      { i, fromI: fromI ?? i, seen: [...seen], firstAt: firstAt.slice() },
    );
    fromI = i;
  }

  step(
    'MISS',
    'none',
    'Every value was new, so there is no duplicate — return 0.',
    { done: true },
    'bad',
  );
  return frames;
}

const STEPS = [
  { id: 'empty', label: 'Empty set' },
  { id: 'add', label: 'Remember' },
  { id: 'found', label: 'Repeat' },
] as const;

function Reader({ from, at }: { from: number | null; at: number }) {
  const { shown, air, still } = useHop(from, at);
  const { ref, left } = useSiblingCenter(shown, '.floyd-cells');
  return (
    <span
      ref={ref}
      className={`floyd-walker is-fast${still ? ' is-still' : ''}${air ? ' is-air' : ''}`}
      style={{
        ['--at' as string]: shown ?? at,
        translate: '-50% 0',
        ...(left != null ? { left: `${left}px` } : {}),
      }}
    >
      <span key={air} className="floyd-walker__pill">
        read
      </span>
    </span>
  );
}

function View({ frame }: PluginViewProps<SeenState>) {
  const s = frame.state;
  const n = s.nums.length;
  const step = s.result !== null || s.done ? 2 : s.i !== null ? 1 : 0;
  const firstDup = s.result !== null ? (s.firstAt[s.seen.indexOf(s.result)] ?? null) : null;
  const story =
    s.result !== null
      ? `${s.result} is already in seen`
      : s.done
        ? 'no repeat'
        : s.i === null
          ? 'seen = {}'
          : `${s.nums[s.i]} is new · remember it`;

  return (
    <div className="floyd-array-board board-area" data-react-canvas="true">
      <div className="floyd-array-board__body">
        <ol className="floyd-steps">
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

        <p className="floyd-story">{story}</p>

        <div className="floyd-stage">
          <div className="floyd-track" style={{ ['--n' as string]: n }}>
            <div className="floyd-cells">
              {s.nums.map((value, index) => {
                const now = s.i === index;
                const dup = s.result !== null && (index === s.i || index === firstDup);
                const stored = s.firstAt.includes(index) && !dup;
                return (
                  <div
                    key={index}
                    className={[
                      'floyd-cell',
                      dup ? 'is-dup' : now ? 'is-fast' : '',
                      stored ? 'is-cycle' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={{ cursor: 'default' }}
                  >
                    <span>{index}</span>
                    <strong>{value}</strong>
                    <i>{dup ? 'repeat' : stored ? 'in seen' : ' '}</i>
                  </div>
                );
              })}
            </div>
            {s.i !== null ? <Reader from={s.fromI} at={s.i} /> : null}
          </div>
        </div>

        <div className="floyd-answer">
          <div>
            <span>value</span>
            <strong key={s.i ?? '—'}>{s.i !== null ? s.nums[s.i] : '—'}</strong>
          </div>
          <div>
            <span>seen · {s.seen.length}</span>
            <strong key={s.seen.length}>{`{${s.seen.join(', ')}}`}</strong>
          </div>
          <div className={s.result !== null ? 'is-dup' : undefined}>
            <span>duplicate</span>
            <strong key={s.result ?? '…'}>{s.result ?? (s.done ? 'none' : '…')}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<SeenState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="value" v={s.i !== null ? s.nums[s.i]! : '—'} />
      <VizStatRow k="seen" v={`{${s.seen.join(', ')}}`} />
      <VizStatRow k="set size" v={s.seen.length} />
      <VizStatRow k="duplicate" v={s.result ?? (s.done ? 'none' : '…')} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-find-duplicate-number';
export const approachId = 'hash-set-lookup';

export const simulator: AlternativeSimulator = {
  time: 'O(n)',
  space: 'O(n)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SeenState | undefined;
    return s?.result !== null && s?.result !== undefined
      ? { ok: true, label: `dup = ${s.result}` }
      : { ok: false, label: 'no duplicate' };
  },
};
