import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { designPracticeQuiz } from '../designPracticeQuizzes';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { KVMap, type KVSpec, Pane } from './hash-family-kit';
import {
  OpBanner,
  ServerRackGrid,
  dkMeta,
  dkSteps,
  type ServerRackItem,
} from './design-family-kit';

interface LogInput {
  lines: string[];
}

interface LogState {
  total: number;
  byLevel: Record<string, number>;
  lastLine: string;
  op: string;
  done: boolean;
}

function parseLevel(line: string): string | null {
  const fields = line.trim().split(/\s+/);
  if (fields[0] === undefined || fields[0] === '') return null;
  let level = fields[0]!.toUpperCase();
  if (level.endsWith(':')) level = level.slice(0, -1);
  return level;
}

function record({ lines }: LogInput): Frame<LogState>[] {
  let total = 0;
  const byLevel: Record<string, number> = {};

  const { emit, frames } = createPrepRecorder<LogState>(() => ({
    total,
    byLevel: { ...byLevel },
    lastLine: '',
    op: '',
    done: false,
  }));

  emit(
    'INIT',
    `${lines.length} lines`,
    'Log Analyzer: ingest() counts every line in TOTAL, upper-cases its first whitespace-separated token, drops one trailing colon and bumps that level. report() returns TOTAL plus the per-level counts.',
    {},
  );

  for (const line of lines) {
    total++;
    const level = parseLevel(line);
    if (level) byLevel[level]! = (byLevel[level]! ?? 0) + 1;
    emit(
      'INGEST',
      level ?? 'unknown',
      level === null
        ? `ingest("${line}"): no token, so no level is bumped; total=${total}.`
        : `ingest("${line.slice(0, 40)}${line.length > 40 ? '…' : ''}"): level=${level} → ${level}=${byLevel[level]!}, total=${total}.`,
      { lastLine: line, op: line.slice(0, 30), byLevel: { ...byLevel }, total },
    );
  }

  emit(
    'REPORT',
    `${total} total`,
    `report(): TOTAL=${total}, levels: ${Object.entries(byLevel)
      .map(([k, v]) => `${k}=${v}`)
      .join(', ')}.`,
    { op: 'report', done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<LogState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const curLevel =
    s.lastLine !== '' || s.total > (prev?.total ?? 0) ? parseLevel(s.lastLine) : null;
  const step = s.done ? 3 : s.total > 0 && curLevel === null ? 2 : s.total > 0 ? 1 : 0;

  const entries = Object.entries(s.byLevel);
  const maxCnt = Math.max(1, s.total);

  const rackItems: ServerRackItem[] = [
    {
      id: 'TOTAL',
      title: 'TOTAL LINES',
      statusLabel: `${s.total} lines`,
      state: 'free',
      count: s.total,
      maxCount: maxCnt,
      assigned: s.total > (prev?.total ?? 0),
      winner: s.done,
      detail: 'counts blank & non-blank lines',
    },
    ...entries.map(([lvl, cnt]) => {
      const prevCnt = prev?.byLevel[lvl] ?? 0;
      const bumped = cnt > prevCnt;
      return {
        id: lvl,
        title: `LEVEL ${lvl}`,
        statusLabel: `${cnt} hit(s)`,
        state: 'free' as const,
        count: cnt,
        maxCount: maxCnt,
        assigned: bumped,
        winner: s.done,
        detail: bumped ? `+1 from "${s.lastLine.slice(0, 18)}"` : `byLevel["${lvl}"] = ${cnt}`,
      };
    }),
  ];

  const reportEntries: KVSpec[] = [
    { k: 'TOTAL', v: s.total, state: s.done ? 'hit' : 'idle' },
    ...entries.map(([k, v]) => ({
      k,
      v,
      state: (s.done ? 'hit' : (prev?.byLevel[k] ?? 0) < v ? 'bumped' : 'idle') as KVSpec['state'],
    })),
  ];

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'increment TOTAL on every line',
        'trim & split first whitespace token',
        'uppercase & strip trailing ":" → bump byLevel[lvl]',
        'report() returns TOTAL + level counts',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'TOTAL', v: s.total, tone: 'now' },
        { k: 'levels', v: entries.length, tone: 'mem' },
        ...(curLevel ? [{ k: 'parsed', v: curLevel, tone: 'good' as const }] : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={s.done ? 'REPORT' : s.total > 0 ? 'INGEST' : 'INIT'}
          sig={
            s.done
              ? `report() → TOTAL=${s.total}, ${entries.map(([k, v]) => `${k}=${v}`).join(', ')}`
              : s.total > 0
                ? `ingest("${s.lastLine}") → ${curLevel ?? 'blank (no level)'}`
                : 'LogAnalyzer()'
          }
          tone={s.done || curLevel ? 'good' : 'now'}
          pills={[
            { label: 'TOTAL', value: s.total, tone: 'now' },
            ...(s.total > 0 && !s.done
              ? [
                  {
                    label: 'parsed level',
                    value: curLevel ?? 'none (blank)',
                    tone: (curLevel ? 'good' : 'bad') as 'good' | 'bad',
                  },
                ]
              : []),
          ]}
        />

        <Pane
          label="Streaming Severity Counters — Normalized Upper-Case Level Buckets"
          tag={`${entries.length} distinct level(s)`}
          tagTone="good"
        >
          <ServerRackGrid items={rackItems} />
        </Pane>

        <Pane
          label="report() Snapshot Map — { TOTAL, ...byLevel }"
          tag={s.done ? 'final report' : 'live aggregation'}
          tagTone="mem"
        >
          <KVMap entries={reportEntries} />
        </Pane>
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<LogState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="total" v={s.total} />
      <VizStatRow k="levels" v={Object.keys(s.byLevel).length} />
      <VizStatRow k="done" v={s.done ? 'yes' : 'no'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-log-analyzer';
export const title = 'Log analyzer';

const practiceQuiz: QuizQuestion[] = designPracticeQuiz('log-analyzer');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'log1',
      label: 'INFO/WARN/ERROR mix',
      value: {
        lines: ['INFO: started', 'WARN: slow query', 'ERROR: timeout', 'INFO: retry ok'],
      },
    },
    {
      id: 'log2',
      label: 'mixed case, blank line, no colon',
      value: {
        lines: ['warn: disk at 91', '', 'INFO retry ok', 'Warn: disk at 95', 'ERROR: db: timeout'],
      },
      hint: 'Report {TOTAL: 5, WARN: 2, INFO: 1, ERROR: 1}: the blank line counts toward TOTAL but has no level, warn and Warn both become WARN, and the first token decides the level with or without a colon.',
    },
  ] satisfies SampleInput<LogInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as LogState | undefined;
    return s?.done
      ? {
          ok: true,
          label: [
            `TOTAL=${s.total}`,
            ...Object.entries(s.byLevel).map(([k, v]) => `${k}=${v}`),
          ].join(', '),
        }
      : { ok: false, label: 'incomplete' };
  },
};
