import {
  definePlugin,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { STRUDEL_NODE_W } from '@linear-anim/runtime';
import { wireTeachingStack } from '@linear-anim/runtime';
import { goodCases, badCases, intro } from './cases';
import { quiz, codePieces } from './practice';
import { cn } from '@linear-anim/runtime';
import { GraphInspector, GraphStatRow as InspectorRow } from '@linear-anim/runtime';
import { vizText, VizStage, RailGroup, RailStat, RailResult } from '@linear-anim/runtime';

export interface SchedInput {
  intervals: [number, number][];
}

type Status = 'pending' | 'accepted' | 'rejected' | 'current';

export interface SchedState {
  sorted: [number, number][];
  status: Status[];
  cur: number | null;
  lastEnd: number;
  acceptedCount: number;
  tMin: number;
  tMax: number;
}

function record({ intervals }: SchedInput): Frame<SchedState>[] {
  const frames: Frame<SchedState>[] = [];
  // Ties on end go to the smaller start, so a zero-length [e,e] comes after every longer
  // interval ending at e and can still follow it (the Go primary sorts the same way).
  const sorted = intervals.slice().sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const status: Status[] = new Array(sorted.length).fill('pending');
  const tMin = sorted.length > 0 ? Math.min(...sorted.map((iv) => iv[0])) : 0;
  const tMax = sorted.length > 0 ? Math.max(...sorted.map((iv) => iv[1])) : 0;
  let lastEnd = sorted.length > 0 ? sorted[0]![0] : 0;
  let acceptedCount = 0;
  let cur: number | null = null;

  const emit = (type: string, note: string, caption: string, tone?: 'good' | 'bad') =>
    frames.push({
      move: { type, note, caption, ...(tone !== undefined ? { tone } : {}) },
      state: {
        sorted: sorted.map((iv) => [iv[0], iv[1]] as [number, number]),
        status: status.slice(),
        cur,
        lastEnd,
        acceptedCount,
        tMin,
        tMax,
      },
    });

  emit(
    'INIT',
    `n=${sorted.length}`,
    `Sort by end time. Keep an interval when its start is at or after the last kept end. Sharing that endpoint is allowed.`,
  );

  for (let i = 0; i < sorted.length; i++) {
    const iv = sorted[i]!;
    const [start, end] = iv;
    cur = i;
    status[i] = 'current';
    emit(
      'CONSIDER',
      `[${start},${end}]`,
      acceptedCount === 0
        ? `Consider interval [${start},${end}] — it ends first. Nothing is kept yet, so lastEnd starts at its own start, ${lastEnd}, and it always qualifies.`
        : `Consider interval [${start},${end}] — the next one by end time. The last accepted interval ended at ${lastEnd}.`,
    );
    if (start >= lastEnd) {
      const prevEnd = lastEnd;
      const first = acceptedCount === 0;
      status[i] = 'accepted';
      lastEnd = end;
      acceptedCount += 1;
      cur = null;
      const moved =
        end === prevEnd
          ? `lastEnd stays at ${end} (a zero-length interval)`
          : `lastEnd advances to ${end}`;
      emit(
        'ACCEPT',
        `take → ${acceptedCount}`,
        first
          ? `${start} >= ${prevEnd} (the seed): accept it. ${moved}; 1 chosen so far.`
          : `${start} >= ${prevEnd}: it starts at or after the last accepted end, so accept it. ${moved}; ${acceptedCount} chosen so far.`,
        'good',
      );
    } else {
      status[i] = 'rejected';
      cur = null;
      emit(
        'REJECT',
        `skip [${start},${end}]`,
        `${start} < ${lastEnd}: it overlaps the last accepted interval, so reject it and move on.`,
      );
    }
  }

  emit(
    'DONE',
    `${acceptedCount} chosen`,
    `Sweep complete: return ${formatChosen(sorted, status)} — ${acceptedCount} non-overlapping interval${acceptedCount === 1 ? '' : 's'}, the most possible.`,
    'good',
  );
  return frames;
}

function formatChosen(sorted: [number, number][], status: Status[]): string {
  const kept = sorted.filter((_, i) => status[i] === 'accepted');
  return `[${kept.map(([start, end]) => `[${start},${end}]`).join(',')}]`;
}

/** Status glyphs for the label gutter, so the verdict reads without relying on colour. */
const GLYPH: Record<Status, string> = { accepted: '✓', rejected: '✗', current: '▸', pending: '' };

function View({ frame }: PluginViewProps<SchedState>) {
  const s = frame.state;
  const span = s.tMax - s.tMin || 1;
  const rowHeight = 22;
  const rowGap = 6;
  const offset = rowHeight + rowGap;
  // Bands of the track: the lastEnd tag on top, one lane per interval, the time axis below.
  const tagH = 18;
  const axisH = 18;
  const lanesH = s.sorted.length * offset - rowGap;
  const height = tagH + lanesH + axisH + 8;
  // Track coordinates are inset from the frame, so 0% and 100% clear its border.
  const inset = 12;
  const pct = (v: number) => ((v - s.tMin) / span) * 100;
  const step = Math.max(1, Math.ceil(span / 12));
  const ticks: number[] = [];
  for (let t = s.tMin; t <= s.tMax; t += step) ticks.push(t);
  if (ticks[ticks.length - 1] !== s.tMax) ticks.push(s.tMax);
  // Keep the tag inside the track at either end of the timeline.
  const tagShift = pct(s.lastEnd) < 12 ? '0' : pct(s.lastEnd) > 88 ? '-100%' : '-50%';

  const palette: Record<Status, { bg: string; fg: string }> = {
    accepted: { bg: 'var(--good-bg)', fg: 'var(--good)' },
    rejected: { bg: 'var(--bad-bg)', fg: 'var(--bad)' },
    current: { bg: 'var(--accent-bg)', fg: 'var(--accent)' },
    pending: { bg: 'var(--surface-2)', fg: 'var(--text-3)' },
  };
  const mono = 'var(--font-mono, var(--mono, monospace))';

  const curIv =
    s.cur !== null && s.sorted[s.cur] !== undefined
      ? `[${s.sorted[s.cur]![0]},${s.sorted[s.cur]![1]}]`
      : '—';
  const done = frame.move.type === 'DONE';

  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="lastEnd" v={s.lastEnd} tone="accent" />
        <RailStat k="current" v={curIv} />
      </RailGroup>
      <RailResult label="accepted" value={s.acceptedCount} tone={done ? 'good' : 'accent'} />
    </>
  );

  // Labels live in a gutter left of the track, so the lastEnd line only ever
  // crosses bars, never text; a zero-length interval still gets a visible tick.
  return (
    <VizStage rail={rail}>
      <div className={cn(vizText.sm, 'text-ink3')}>
        sorted by end time · lastEnd ={' '}
        <span className="font-mono text-ink">{s.lastEnd}</span>
      </div>
      <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: `${rowGap}px`,
            paddingTop: `${tagH + 4}px`,
            fontFamily: mono,
            fontSize: 'var(--fs-xs, 11px)',
          }}
        >
          {s.sorted.map(([start, end], i) => {
            const st = s.status[i] ?? 'pending';
            return (
              <div
                key={i}
                style={{
                  height: `${rowHeight}px`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: '6px',
                  whiteSpace: 'nowrap',
                  color: st === 'pending' ? 'var(--text-3)' : palette[st].fg,
                }}
              >
                [{start},{end}]
                <span style={{ width: '1.2em', textAlign: 'center' }}>{GLYPH[st]}</span>
              </div>
            );
          })}
        </div>
        <div
          style={{
            position: 'relative',
            flex: '1 1 auto',
            minWidth: STRUDEL_NODE_W - 120,
            height: `${height}px`,
            border: '1px solid var(--border, var(--surface-2))',
            borderRadius: '8px',
            background: 'var(--surface, transparent)',
          }}
        >
          <div style={{ position: 'absolute', top: 0, bottom: 0, left: inset, right: inset }}>
            <div
              style={{
                position: 'absolute',
                top: '3px',
                left: `${pct(s.lastEnd)}%`,
                transform: `translateX(${tagShift})`,
                fontFamily: mono,
                fontSize: 'var(--fs-2xs, 9px)',
                lineHeight: `${tagH - 4}px`,
                color: 'var(--accent)',
                whiteSpace: 'nowrap',
              }}
            >
              lastEnd {s.lastEnd}
            </div>
            <div
              style={{
                position: 'absolute',
                top: `${tagH}px`,
                bottom: `${axisH}px`,
                left: `${pct(s.lastEnd)}%`,
                width: '2px',
                marginLeft: '-1px',
                background: 'var(--accent)',
                opacity: 0.8,
                zIndex: 2,
              }}
              title={`lastEnd = ${s.lastEnd}`}
            />
            {s.sorted.map(([start, end], i) => {
              const st = s.status[i] ?? 'pending';
              const c = palette[st];
              const zero = end === start;
              return (
                <div
                  key={i}
                  style={{
                    position: 'absolute',
                    left: `${pct(start)}%`,
                    width: zero ? '6px' : `${((end - start) / span) * 100}%`,
                    marginLeft: zero ? '-3px' : 0,
                    top: `${tagH + 4 + i * offset}px`,
                    height: `${rowHeight}px`,
                    background: c.bg,
                    border: `1px solid ${c.fg}`,
                    borderWidth: st === 'current' ? '2px' : '1px',
                    borderRadius: '5px',
                    boxSizing: 'border-box',
                    zIndex: 1,
                  }}
                />
              );
            })}
            {ticks.map((t) => (
              <div
                key={t}
                style={{
                  position: 'absolute',
                  bottom: '2px',
                  left: `${pct(t)}%`,
                  transform: 'translateX(-50%)',
                  fontFamily: mono,
                  fontSize: 'var(--fs-2xs, 9px)',
                  lineHeight: `${axisH - 4}px`,
                  color: 'var(--text-3)',
                }}
              >
                {t}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className={cn(vizText.xs, 'text-ink3')}>
        ✓ kept · ✗ starts before lastEnd, skipped · ▸ being checked
      </div>
    </VizStage>
  );
}

function Inspector({ frame, selectedNode }: InspectorProps<SchedState>) {
  return (
    <GraphInspector
      frame={frame}
      selectedNode={selectedNode}
      rows={(s) => {
        const curIv =
          s.cur !== null && s.sorted[s.cur] !== undefined
            ? `[${s.sorted[s.cur]![0]},${s.sorted[s.cur]![1]}]`
            : '—';
        return (
          <>
            <InspectorRow k="lastEnd" v={s.lastEnd} />
            <InspectorRow k="accepted count" v={s.acceptedCount} />
            <InspectorRow k="current interval" v={curIv} />
            <InspectorRow k="total intervals" v={s.sorted.length} />
          </>
        );
      }}
    />
  );
}

const goSolution = `import "sort"

func maxNonOverlapping(intervals [][2]int) [][2]int {
	sort.Slice(intervals, func(i, j int) bool {
		if intervals[i][1] != intervals[j][1] {
			return intervals[i][1] < intervals[j][1]
		}
		return intervals[i][0] < intervals[j][0]
	})

	chosen := make([][2]int, 0, len(intervals))
	lastEnd := 0
	if len(intervals) > 0 {
		lastEnd = intervals[0][0]
	}

	for _, iv := range intervals {
		if iv[0] >= lastEnd {
			chosen = append(chosen, iv)
			lastEnd = iv[1]
		}
	}
	return chosen
}
`;

const inputs: SampleInput<SchedInput>[] = [
  {
    id: 'classic',
    label: 'classic · 6 intervals',
    value: {
      intervals: [
        [1, 4],
        [3, 5],
        [0, 6],
        [5, 7],
        [3, 8],
        [8, 9],
      ] as [number, number][],
    },
  },
  {
    id: 'dense',
    label: 'dense overlaps · 5',
    value: {
      intervals: [
        [0, 3],
        [1, 2],
        [2, 5],
        [4, 6],
        [3, 9],
      ] as [number, number][],
    },
  },
  {
    id: 'staircase',
    label: 'staircase · 6',
    value: {
      intervals: [
        [0, 2],
        [1, 4],
        [2, 6],
        [5, 7],
        [6, 10],
        [9, 12],
      ] as [number, number][],
    },
  },
  {
    id: 'shared-end',
    label: 'shared end · zero-length [3,3]',
    hint: 'Returns [[1,3],[3,3],[3,5],[5,6]] — 4 intervals. [3,3] and [1,3] both end at 3; the tie goes to the smaller start, so [1,3] is kept first and [3,3] still fits after it. Taking [3,3] first would block [1,3] and keep only 3.',
    value: {
      intervals: [
        [3, 3],
        [1, 3],
        [3, 5],
        [5, 6],
        [4, 6],
      ] as [number, number][],
    },
  },
];
const verdict = (frames: Frame<SchedState>[]) => {
  const last = frames[frames.length - 1];
  if (!last) return { ok: true, label: '[]' };
  return { ok: true, label: formatChosen(last.state.sorted, last.state.status) };
};
const teaching = wireTeachingStack({
  record,
  View,
  inputs,
  verdict,
  practice: {
    quiz,
    codePieces,
    cases: {
      good: goodCases,
      bad: badCases,
      intro,
      goodLabel: 'greedy picks',
      badLabel: 'greedy traps',
    },
    simulateQuestion: 'Which interval is picked next?',
  },
});

export const intervalSchedulingPlugin = definePlugin<SchedInput, SchedState>({
  meta: {
    id: 'interval-scheduling',
    title: 'Interval Scheduling (Activity Selection)',
    difficulty: 'Medium',
    tags: ['greedy', 'sorting', 'intervals'],
    summary:
      'Sort by finish time, then keep each interval that starts at or after the last kept end.',
    timeComplexity: 'O(n log n)',
    spaceComplexity: 'O(n)',
  },
  inputs,
  record,
  View,
  Inspector,
  verdict,
  code: { text: goSolution, lang: 'go', file: 'solution.go' },
  codePieces,
  quiz,
  tabs: teaching.tabs,
  wires: teaching.wires,
});
