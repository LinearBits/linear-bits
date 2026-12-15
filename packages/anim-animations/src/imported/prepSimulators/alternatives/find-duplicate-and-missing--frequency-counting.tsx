import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import type { DupMissChipRole, DupMissInput } from '../problems/find-duplicate-and-missing';
import type { AlternativeSimulator } from '../types';
import '../problems/dup-miss-board.css';

type Phase = 'init' | 'count' | 'scan' | 'done';

interface CountState {
  nums: number[];
  n: number;
  phase: Phase;
  /** counts[0..n]; index 0 is allocated but never used. */
  counts: number[];
  /** How many array values have been tallied. */
  counted: number;
  /** Array index tallied on this frame. */
  liveIndex: number | null;
  /** Value 1..n whose count is being read on this frame. */
  liveValue: number | null;
  /** How many values 1..n have been checked. */
  checked: number;
  /** null until `duplicate, missing := 0, 0` runs. */
  duplicate: number | null;
  missing: number | null;
  done: boolean;
}

function record({ nums }: DupMissInput): Frame<CountState>[] {
  const n = nums.length;
  const blank = (): CountState => ({
    nums,
    n,
    phase: 'init',
    counts: new Array<number>(n + 1).fill(0),
    counted: 0,
    liveIndex: null,
    liveValue: null,
    checked: 0,
    duplicate: null,
    missing: null,
    done: false,
  });
  const { emit, frames, setState } = createPrepRecorder<CountState>(blank);
  let current = blank();
  const step = (
    type: string,
    note: string,
    caption: string,
    patch: Partial<CountState>,
    tone?: 'good',
  ) => {
    current = { ...current, ...patch };
    setState(current);
    emit(type, note, caption, current, tone);
  };

  const counts = new Array<number>(n + 1).fill(0);
  step(
    'INIT',
    `counts[${n + 1}]`,
    `Frequency counting: allocate counts with ${n + 1} zeros (index 0 unused) so counts[v] can tally each value 1..${n}. That array is the O(n) extra memory.`,
    { phase: 'init' },
  );

  for (let index = 0; index < n; index++) {
    const value = nums[index]!;
    counts[value] = (counts[value] ?? 0) + 1;
    const count = counts[value]!;
    step(
      'COUNT',
      `counts[${value}]=${count}`,
      `nums[${index}] = ${value}: counts[${value}] goes ${count - 1} → ${count}.${count === 2 ? ` That is a second copy of ${value}.` : ''}`,
      {
        phase: 'count',
        counts: counts.slice(),
        counted: index + 1,
        liveIndex: index,
        liveValue: null,
      },
    );
  }

  let duplicate = 0;
  let missing = 0;
  step(
    'ZERO',
    'dup=0, miss=0',
    `Every value is tallied. Start duplicate = 0 and missing = 0, then read the count of each value 1..${n}.`,
    { phase: 'scan', duplicate, missing, liveIndex: null, liveValue: null },
  );

  for (let value = 1; value <= n; value++) {
    const count = counts[value]!;
    if (count === 2) {
      duplicate = value;
      step(
        'DUP',
        `dup=${value}`,
        `counts[${value}] = 2 — ${value} appears twice, so duplicate = ${value}.`,
        {
          phase: 'scan',
          liveValue: value,
          checked: value,
          duplicate,
        },
      );
    } else if (count === 0) {
      missing = value;
      step(
        'HOLE',
        `miss=${value}`,
        `counts[${value}] = 0 — ${value} never appears, so missing = ${value}.`,
        {
          phase: 'scan',
          liveValue: value,
          checked: value,
          missing,
        },
      );
    } else {
      step(
        'CHECK',
        `counts[${value}]=${count}`,
        `counts[${value}] = ${count} — ${value} appears exactly once, so it is neither the duplicate nor missing.`,
        { phase: 'scan', liveValue: value, checked: value },
      );
    }
  }

  step(
    'DONE',
    `dup=${duplicate}, missing=${missing}`,
    `Return duplicate = ${duplicate}, missing = ${missing}. Two linear passes, but the counts array costs O(n) memory where the XOR method needs O(1).`,
    { phase: 'done', liveValue: null, done: true },
    'good',
  );
  return frames;
}

const STEPS = [
  { id: 'count', label: 'Count' },
  { id: 'scan', label: 'Scan' },
  { id: 'answer', label: 'Answer' },
] as const;

function actualRole(s: CountState, index: number): DupMissChipRole {
  const value = s.nums[index]!;
  if (s.liveIndex === index) return 'seek';
  if (s.duplicate !== null && s.duplicate !== 0 && value === s.duplicate) return 'dup';
  if (index < s.counted) return 'folded';
  return 'plain';
}

function countRole(s: CountState, value: number): DupMissChipRole {
  if (value === 0) return 'gone';
  if (s.liveValue === value) return 'seek';
  if (s.liveIndex !== null && s.nums[s.liveIndex] === value) return 'seek';
  const count = s.counts[value] ?? 0;
  if (s.phase === 'scan' || s.phase === 'done') {
    if (value <= s.checked || s.phase === 'done') {
      if (count === 2) return 'dup';
      if (count === 0) return 'miss';
      return 'gone';
    }
  }
  return count > 0 ? 'folded' : 'plain';
}

function Chip({ value, role, tag }: { value: number; role: DupMissChipRole; tag?: string }) {
  return (
    <span className={`dup-miss-chip is-${role}`}>
      <b key={value}>{value}</b>
      {tag ? <i>{tag}</i> : null}
    </span>
  );
}

function Lane({
  label,
  value,
  className,
}: {
  label: string;
  value: string | number;
  className?: string;
}) {
  return (
    <div className={`dup-miss-lane${className ? ` ${className}` : ''}`}>
      <span className="dup-miss-lane__rail" aria-hidden="true" />
      <span className="dup-miss-bucket__name">{label}</span>
      <span className="dup-miss-members" />
      <strong
        key={`${label}:${value}`}
        className={typeof value === 'number' ? 'dup-miss-figure is-value' : 'dup-miss-figure'}
      >
        {value}
      </strong>
    </div>
  );
}

function boardStory(s: CountState): string {
  if (s.phase === 'init') return `counts = ${s.n + 1} zeros`;
  if (s.phase === 'count' && s.liveIndex !== null) {
    const value = s.nums[s.liveIndex]!;
    return `counts[${value}]++ → ${s.counts[value]}`;
  }
  if (s.phase === 'scan' && s.liveValue === null) return `read counts[1..${s.n}]`;
  if (s.phase === 'scan' && s.liveValue !== null) {
    const count = s.counts[s.liveValue] ?? 0;
    return count === 2
      ? `counts[${s.liveValue}] = 2 · duplicate`
      : count === 0
        ? `counts[${s.liveValue}] = 0 · missing`
        : `counts[${s.liveValue}] = 1`;
  }
  return `dup ${s.duplicate} · miss ${s.missing}`;
}

function View({ frame }: PluginViewProps<CountState>) {
  const s = frame.state;
  const step = s.phase === 'done' ? 2 : s.phase === 'scan' ? 1 : 0;
  const story = boardStory(s);
  const dupKnown = s.duplicate !== null && s.duplicate !== 0;
  const missKnown = s.missing !== null && s.missing !== 0;

  return (
    <div className="dup-miss-board board-area" data-react-canvas="true">
      <div className="dup-miss-board__body">
        <ol className="dup-miss-steps">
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

        <div className="dup-miss-rows">
          <div className="dup-miss-row">
            <span>actual</span>
            <div className="dup-miss-row__chips">
              {s.nums.map((value, index) => (
                <Chip key={`a-${index}`} value={value} role={actualRole(s, index)} />
              ))}
            </div>
          </div>
          <div className="dup-miss-row">
            <span>counts</span>
            <div className="dup-miss-row__chips">
              {s.counts.map((count, value) => (
                <Chip
                  key={`c-${value}`}
                  value={count}
                  role={countRole(s, value)}
                  tag={`[${value}]`}
                />
              ))}
            </div>
          </div>
        </div>

        <p key={story} className="dup-miss-story">
          {story}
        </p>

        <div className="dup-miss-buckets">
          <Lane
            label="tallied"
            value={`${s.counted}/${s.n}`}
            className="dup-miss-bucket is-x is-live"
          />
          <Lane
            label="extra memory"
            value={`${s.n + 1} ints`}
            className="dup-miss-bucket is-y is-live"
          />
        </div>

        <div className="dup-miss-answer">
          <Lane
            label="duplicate"
            value={s.duplicate ?? '…'}
            className={dupKnown ? 'is-dup' : undefined}
          />
          <Lane
            label="missing"
            value={s.missing ?? '…'}
            className={missKnown ? 'is-miss' : undefined}
          />
        </div>
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<CountState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="n" v={s.n} />
      <VizStatRow k="phase" v={s.phase} />
      <VizStatRow k="counts" v={`[${s.counts.join(', ')}]`} />
      <VizStatRow
        k="value"
        v={s.liveValue ?? (s.liveIndex !== null ? s.nums[s.liveIndex]! : '—')}
      />
      <VizStatRow k="duplicate" v={s.duplicate ?? '…'} />
      <VizStatRow k="missing" v={s.missing ?? '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-find-duplicate-and-missing';
export const approachId = 'frequency-counting';

export const simulator: AlternativeSimulator = {
  time: 'O(n)',
  space: 'O(n)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CountState | undefined;
    if (!s || !s.duplicate || !s.missing) return { ok: false, label: 'no answer' };
    return { ok: true, label: `dup ${s.duplicate}, missing ${s.missing}` };
  },
};
