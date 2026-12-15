import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas, Cell, Cells, Hopper, Lane, Track } from '../problems/array-canvas';
import type { AlternativeSimulator } from '../types';

interface IntersectInput {
  a: number[];
  b: number[];
}

type Phase = 'init' | 'count' | 'scan' | 'done';

interface CountState {
  a: number[];
  b: number[];
  phase: Phase;
  /** Index into b being counted. */
  j: number | null;
  /** Index into a being checked. */
  i: number | null;
  /** counts map entries in first-seen order. */
  counts: [number, number][];
  /** Key touched on this frame. */
  key: number | null;
  /** What happened to each a[i] already checked. */
  marks: ('take' | 'skip' | null)[];
  /** null until the intersection slice is created. */
  out: number[] | null;
  /** This frame's verdict on a[i]. */
  act: 'take' | 'spend' | 'skip' | null;
  done: boolean;
}

function mapText(entries: [number, number][]): string {
  return `{${entries.map(([k, c]) => `${k}:${c}`).join(', ')}}`;
}

function record({ a, b }: IntersectInput): Frame<CountState>[] {
  const blank = (): CountState => ({
    a,
    b,
    phase: 'init',
    j: null,
    i: null,
    counts: [],
    key: null,
    marks: a.map(() => null),
    out: null,
    act: null,
    done: false,
  });
  const { emit, frames, setState } = createPrepRecorder<CountState>(blank);
  let current = blank();
  const step = (
    type: string,
    note: string,
    caption: string,
    patch: Partial<CountState>,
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
    'Counting method: it ignores that the arrays are sorted. First tally every value of b in a counts map — one entry per distinct value, O(n) extra memory.',
    { phase: 'init' },
  );

  for (let j = 0; j < b.length; j++) {
    const value = b[j]!;
    const count = (counts.get(value) ?? 0) + 1;
    counts.set(value, count);
    step(
      'COUNT',
      `counts[${value}]=${count}`,
      `b[${j}] = ${value}: counts[${value}] becomes ${count}.`,
      {
        phase: 'count',
        j,
        counts: [...counts.entries()],
        key: value,
      },
    );
  }

  const out: number[] = [];
  const marks: ('take' | 'skip' | null)[] = a.map(() => null);
  step(
    'OUT',
    'out=[]',
    `b is fully counted: ${mapText([...counts.entries()])}. Start an empty intersection, then walk a and spend one count per match.`,
    { phase: 'scan', j: null, key: null, out: [] },
  );

  for (let i = 0; i < a.length; i++) {
    const value = a[i]!;
    const count = counts.get(value) ?? 0;
    if (count === 0) {
      marks[i] = 'skip';
      step(
        'SKIP',
        `skip ${value}`,
        counts.has(value)
          ? `a[${i}] = ${value}: counts[${value}] is 0 — every copy of ${value} in b is already used — so continue.`
          : `a[${i}] = ${value}: counts[${value}] is 0 because ${value} is not in b, so continue.`,
        { phase: 'scan', i, key: value, marks: marks.slice(), act: 'skip' },
        'bad',
      );
      continue;
    }
    out.push(value);
    marks[i] = 'take';
    step(
      'TAKE',
      `+${value}`,
      `a[${i}] = ${value}: counts[${value}] = ${count}, so ${value} is in both arrays — append it. intersection = [${out.join(', ')}].`,
      { phase: 'scan', i, key: value, marks: marks.slice(), out: out.slice(), act: 'take' },
      'good',
    );
    counts.set(value, count - 1);
    step(
      'SPEND',
      `counts[${value}]=${count - 1}`,
      count - 1 > 0
        ? `Spend that copy: counts[${value}] drops ${count} → ${count - 1}, so b still has ${count - 1} more ${value} for a later match.`
        : `Spend that copy: counts[${value}] drops ${count} → 0, so another ${value} in a will find no partner left in b.`,
      { phase: 'scan', i, key: value, counts: [...counts.entries()], act: 'spend' },
    );
  }

  step(
    'DONE',
    `∩ = [${out.join(',')}]`,
    `a is exhausted. Return [${out.join(', ')}] — the same answer as two pointers, but it read all of b and all of a and kept a map of b.`,
    { phase: 'done', i: null, key: null, act: null, done: true },
    'good',
  );
  return frames;
}

const STEPS = [
  { id: 'count', label: 'Count b' },
  { id: 'scan', label: 'Scan a' },
  { id: 'out', label: 'Result' },
] as const;

function View({ frame }: PluginViewProps<CountState>) {
  const s = frame.state;
  const step = s.phase === 'done' ? 2 : s.phase === 'scan' ? 1 : 0;
  const reading =
    s.phase === 'count' && s.j !== null
      ? s.b[s.j]!
      : s.phase === 'scan' && s.i !== null
        ? s.a[s.i]!
        : null;
  const out = s.out ?? [];
  const story =
    s.phase === 'init'
      ? 'counts = {}'
      : s.phase === 'count'
        ? `counts[${reading}] = ${s.counts.find(([k]) => k === reading)?.[1] ?? 0}`
        : s.phase === 'done'
          ? out.length
            ? `[${out.join(', ')}]`
            : 'empty'
          : s.act === 'skip'
            ? `${reading} has no count left`
            : s.act === 'take'
              ? `${reading} is in both`
              : s.act === 'spend'
                ? `counts[${reading}] − 1`
                : 'walk a';

  return (
    <ArrayCanvas
      steps={STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'reading', v: reading == null ? '—' : String(reading) },
        { k: 'map keys', v: String(s.counts.length) },
        {
          k: 'intersection',
          v: s.out === null ? '—' : `[${out.join(',')}]`,
          ...(s.done ? { tone: out.length ? ('yes' as const) : ('no' as const) } : {}),
        },
      ]}
    >
      <Lane label="a">
        <Track n={s.a.length}>
          <Cells n={s.a.length}>
            {s.a.map((value, index) => {
              const now = s.i === index && !s.done;
              const mark = s.marks[index];
              const tone = now
                ? s.act === 'skip'
                  ? 'is-bad'
                  : s.act === 'take' || s.act === 'spend'
                    ? 'is-good'
                    : 'is-now'
                : mark === 'take'
                  ? 'is-good'
                  : mark === 'skip'
                    ? 'is-dim'
                    : '';
              return <Cell key={index} i={index} value={value} tone={tone} />;
            })}
          </Cells>
          <Hopper
            at={s.done ? null : s.i}
            label="read"
            tone={s.act === 'skip' ? 'bad' : s.act ? 'good' : 'accent'}
          />
        </Track>
      </Lane>
      <Lane label="b">
        <Track n={s.b.length}>
          <Cells n={s.b.length}>
            {s.b.map((value, index) => {
              const tone =
                s.phase === 'count' && s.j === index
                  ? 'is-now'
                  : s.phase !== 'init' && (s.j === null || index < s.j)
                    ? 'is-dim'
                    : '';
              return <Cell key={index} i={index} value={value} tone={tone} />;
            })}
          </Cells>
          <Hopper at={s.phase === 'count' ? s.j : null} label="read" />
        </Track>
      </Lane>
      <div className="ac-chips">
        <em>counts</em>
        {s.counts.length === 0 ? (
          <i>{'{}'}</i>
        ) : (
          s.counts.map(([key, count]) => (
            <i
              key={key}
              className={s.key === key && s.act !== 'skip' ? 'is-good' : undefined}
              style={count === 0 ? { opacity: 0.45 } : undefined}
            >
              {key}
              <b>×{count}</b>
            </i>
          ))
        )}
      </div>
      <div className="ac-chips">
        <em>out</em>
        {out.length === 0 ? (
          <i>{s.out === null ? '—' : 'none yet'}</i>
        ) : (
          out.map((value, index) => (
            <i key={`${value}-${index}`} className="is-good">
              {value}
            </i>
          ))
        )}
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<CountState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="j (b)" v={s.j ?? '—'} />
      <VizStatRow k="i (a)" v={s.i ?? '—'} />
      <VizStatRow k="counts" v={mapText(s.counts)} />
      <VizStatRow k="map keys" v={s.counts.length} />
      <VizStatRow k="intersection" v={s.out === null ? '—' : `[${s.out.join(', ')}]`} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-find-intersection-of-two-sorted';
export const approachId = 'frequency-counted-intersection';

export const simulator: AlternativeSimulator = {
  time: 'O(m + n)',
  space: 'O(n) including output',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CountState | undefined;
    return { ok: true, label: `[${(s?.out ?? []).join(', ')}]` };
  },
};
