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
import { KVMap, type KVSpec, OutputPill, type OutputItem, Pane } from './hash-family-kit';
import { IntervalTrack, OpBanner, dkMeta, dkSteps } from './design-family-kit';

interface CalInput {
  books: [number, number][];
}

interface CalState {
  events: [number, number][];
  op: string;
  start: number | null;
  end: number | null;
  allowed: boolean | null;
  /** Return value of every book call so far. */
  results: boolean[];
  done: boolean;
}

function record({ books }: CalInput): Frame<CalState>[] {
  const events: [number, number][] = [];
  const results: boolean[] = [];

  const { emit, frames } = createPrepRecorder<CalState>(() => ({
    events: events.map((e) => [...e] as [number, number]),
    op: '',
    start: null,
    end: null,
    allowed: null,
    results: results.slice(),
    done: false,
  }));

  emit(
    'INIT',
    'empty calendar',
    'My Calendar I: keep accepted [start, end) bookings; book(start, end) scans them all and refuses when start < e.end && e.start < end for any booking e — touching ends do not overlap.',
    {},
  );

  for (const [start, end] of books) {
    let clash = false;
    for (const e of events) {
      if (start < e[1]! && end > e[0]!) {
        clash = true;
        results.push(false);
        emit(
          'REJECT',
          `clash [${e[0]!},${e[1]!})`,
          `book(${start},${end}): ${start} < ${e[1]!} and ${e[0]!} < ${end}, so it overlaps [${e[0]!},${e[1]!}) → return false and keep the calendar unchanged.`,
          {
            op: `book [${start},${end})`,
            start,
            end,
            allowed: false,
            events: events.map((x) => [...x] as [number, number]),
          },
          'bad',
        );
        break;
      }
    }
    if (!clash) {
      events.push([start, end]);
      results.push(true);
      emit(
        'BOOK',
        `ok [${start},${end})`,
        `book(${start},${end}): no stored booking overlaps → append it and return true. Calendar has ${events.length} booking(s).`,
        {
          op: `book [${start},${end})`,
          start,
          end,
          allowed: true,
          events: events.map((x) => [...x] as [number, number]),
        },
        'good',
      );
    }
  }

  emit(
    'DONE',
    `${events.length} events`,
    `Done. Calls returned [${results.join(', ')}]; ${events.length} booking(s) on the calendar.`,
    { op: 'done', done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<CalState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const coords = [
    ...s.events.flat(),
    ...(s.start !== null && s.end !== null ? [s.start, s.end] : []),
  ];
  const minT = coords.length ? Math.min(0, ...coords) : 0;
  const maxT = coords.length ? Math.max(30, ...coords) : 30;

  const step = s.done ? 3 : s.allowed === false ? 2 : s.allowed === true ? 1 : 0;
  const tone = s.allowed === false ? 'bad' : s.allowed === true || s.done ? 'good' : 'now';

  const eventEntries: KVSpec[] = s.events.map(([a, b], i) => {
    const isFresh = s.allowed === true && a === s.start && b === s.end;
    const isClash =
      s.allowed === false && s.start !== null && s.end !== null && s.start < b && s.end > a;
    return {
      k: `event #${i + 1}`,
      v: `[${a}, ${b})`,
      state: isFresh ? 'fresh' : isClash ? 'bumped' : 'idle',
    };
  });

  const outItems: OutputItem[] = s.results.map((r, i) => ({
    text: String(r),
    fresh: i === s.results.length - 1 && prev?.results.length !== s.results.length,
    tag: r ? 'ok' : 'clash',
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'propose [start, end)',
        'test start < e.end && e.start < end',
        'accept (no overlap) or reject (clash)',
        'return boolean',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'bookings', v: s.events.length, tone: 'mem' },
        { k: 'op', v: s.op || 'init', tone: 'now' },
        ...(s.allowed !== null
          ? [
              {
                k: 'book()',
                v: String(s.allowed),
                tone: (s.allowed ? 'good' : 'bad') as 'good' | 'bad',
              },
            ]
          : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={
            s.done ? 'DONE' : s.allowed === false ? 'CLASH' : s.allowed === true ? 'BOOKED' : 'INIT'
          }
          sig={s.op ? `${s.op} → ${s.allowed}` : 'MyCalendar()'}
          tone={tone}
          pills={[
            { label: 'accepted', value: s.events.length, tone: 'mem' },
            ...(s.start !== null && s.end !== null
              ? [
                  {
                    label: 'interval',
                    value: `[${s.start}, ${s.end})`,
                    tone: (s.allowed ? 'good' : 'bad') as 'good' | 'bad',
                  },
                ]
              : []),
          ]}
        />

        <Pane
          label={`Half-Open Timeline — [0 .. ${maxT}) (Touching Ends Allowed)`}
          tag={
            s.allowed === false && s.start !== null && s.end !== null
              ? `rejected [${s.start}, ${s.end})`
              : `${s.events.length} active`
          }
          tagTone={s.allowed === false ? 'bad' : 'good'}
        >
          <IntervalTrack
            minCoord={minT}
            maxCoord={maxT}
            segments={s.events.map(([a, b]) => ({
              start: a,
              end: b,
              label: `[${a},${b})`,
              tone: s.allowed === true && a === s.start && b === s.end ? 'now' : 'good',
            }))}
            probe={
              s.allowed === false && s.start !== null && s.end !== null
                ? {
                    start: s.start,
                    end: s.end,
                    label: `✕ [${s.start},${s.end})`,
                    tone: 'bad',
                  }
                : null
            }
          />
        </Pane>

        <div className="hk-row">
          <Pane
            label="Accepted Bookings — Disjoint Half-Open [start, end)"
            tag="no double booking"
            tagTone="look"
          >
            <KVMap entries={eventEntries} emptyText="calendar empty — awaiting book(start, end)" />
          </Pane>
          <OutputPill
            label="book(start, end) Return Stream"
            items={outItems}
            tone={s.allowed === false ? 'bad' : 'good'}
            emptyText="no book() calls yet"
          />
        </div>
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<CalState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="op" v={s.op || '—'} />
      <VizStatRow k="bookings" v={s.events.length} />
      <VizStatRow k="result" v={s.allowed === null ? '—' : s.allowed ? 'true' : 'false'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-my-calendar-i';
export const title = 'My Calendar I';

const practiceQuiz: QuizQuestion[] = designPracticeQuiz('my-calendar-i');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'cal1',
      label: '10–20, 15–25 reject, 20–30 ok',
      value: {
        books: [
          [10, 20],
          [15, 25],
          [20, 30],
        ],
      },
    },
    {
      id: 'cal2',
      label: 'containment both ways · exact gap fill',
      value: {
        books: [
          [10, 20],
          [30, 40],
          [5, 25],
          [12, 15],
          [20, 30],
          [25, 35],
        ],
      },
      hint: 'Expected [true, true, false, false, true, false]: [5,25) swallows [10,20) and [12,15) sits inside it, so both are refused; [20,30) exactly fills the gap between the two bookings; [25,35) overlaps both [20,30) and [30,40).',
    },
  ] satisfies SampleInput<CalInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CalState | undefined;
    return s?.done ? { ok: true, label: s.results.join(', ') } : { ok: false, label: 'incomplete' };
  },
};
