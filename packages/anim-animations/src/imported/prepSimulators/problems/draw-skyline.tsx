import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface SkylineInput {
  // Each building is [left, right, height].
  buildings: number[][];
}

interface SkyEvent {
  x: number;
  // signedHeight: start = -height, end = +height (matches the Go sort key).
  signedHeight: number;
}

interface SkylineState {
  events: SkyEvent[];
  cur: number | null; // index of the event being processed
  heights: [number, number][]; // active multiset: height -> count
  currMax: number; // skyline height before this event
  newMax: number | null; // recomputed max after this event
  result: [number, number][]; // emitted skyline key-points [x, height]
  done: boolean;
}

function record({ buildings }: SkylineInput): Frame<SkylineState>[] {
  // Build start/end events: start=-h, end=+h (so within an x, starts sort first).
  const events: SkyEvent[] = [];
  for (const b of buildings) {
    events.push({ x: b[0]!, signedHeight: -b[2]! });
    events.push({ x: b[1]!, signedHeight: b[2]! });
  }
  events.sort((a, c) => (a.x !== c.x ? a.x - c.x : a.signedHeight - c.signedHeight));

  const heights = new Map<number, number>([[0, 1]]);
  let currMax = 0;
  const result: [number, number][] = [];

  const snapHeights = (): [number, number][] =>
    [...heights.entries()].sort((a, c) => c[0]! - a[0]!);

  const { emit, frames } = createPrepRecorder<SkylineState>(() => ({
    events,
    cur: null,
    heights: snapHeights(),
    currMax,
    newMax: null,
    result: result.map((p) => [p[0]!, p[1]!]),
    done: false,
  }));

  emit(
    'INIT',
    `${events.length} events`,
    'A start adds a height and an end removes one. Emit a point only when the tallest active height changes.',
    {},
  );

  for (let k = 0; k < events.length; k++) {
    const ev = events[k]!;
    const h = Math.abs(ev!.signedHeight);
    if (ev!.signedHeight < 0) {
      heights.set(h, (heights.get(h) ?? 0) + 1);
      emit(
        'ENTER',
        `+${h} @x=${ev!.x}`,
        `Event at x=${ev!.x} is a building START of height ${h} (signed −${h}). Add ${h} to the active multiset, so the count of height ${h} becomes ${heights.get(h)}.`,
        { cur: k },
      );
    } else {
      const c = (heights.get(h) ?? 0) - 1;
      if (c <= 0) heights.delete(h);
      else heights.set(h, c);
      emit(
        'LEAVE',
        `-${h} @x=${ev!.x}`,
        `Event at x=${ev!.x} is a building END of height ${h} (signed +${h}). Remove one ${h} from the active multiset${c <= 0 ? `, dropping height ${h} entirely` : `, leaving count ${c}`}.`,
        { cur: k },
      );
    }

    // Recompute the tallest active height (O(n) scan — the O(n^2) part).
    let newMax = 0;
    for (const hv of heights.keys()) if (hv > newMax) newMax = hv;

    if (newMax !== currMax) {
      result.push([ev!.x, newMax]);
      const prev = currMax;
      currMax = newMax;
      emit(
        'EMIT',
        `(${ev!.x},${newMax})`,
        `The tallest active height changed from ${prev} to ${newMax}, so the skyline turns here: emit key-point (${ev!.x}, ${newMax}). This marks where the visible roofline steps up or down.`,
        { cur: k, newMax, currMax },
        'good',
      );
    } else {
      emit(
        'SAME',
        `max stays ${newMax}`,
        `After updating the multiset the tallest active height is still ${newMax} — the visible roofline did not change at x=${ev!.x}, so no key-point is emitted.`,
        { cur: k, newMax },
      );
    }
  }

  emit(
    'DONE',
    `${result.length} points`,
    `All events processed. The skyline is the ${result.length} emitted key-points: ${result.map((p) => `(${p[0]!},${p[1]!})`).join(' ')}. Time O(n^2) — a full max-scan of the active set per event; Space O(n) for the events and multiset.`,
    { done: true, newMax: currMax },
    'good',
  );
  return frames;
}

function eventLabel(ev: SkyEvent): string {
  const h = Math.abs(ev.signedHeight);
  return ev.signedHeight < 0 ? `${ev.x}↑${h}` : `${ev.x}↓${h}`;
}

function View({ frame }: PluginViewProps<SkylineState>) {
  const s = frame.state;
  const values = s.events.map(eventLabel);
  const pointers: ArrayPointer[] = [];
  if (s.cur !== null) {
    const ev = s.events[s.cur]!;
    pointers.push({
      i: s.cur,
      label: ev!.signedHeight < 0 ? 'start' : 'end',
      tone: ev!.signedHeight < 0 ? 'good' : 'warn',
      place: 'above',
    });
  }
  const justEmitted = frame.move.type === 'EMIT';
  const tone = (i: number) => (s.cur === i ? (justEmitted ? 'found' : 'match') : '');

  const maxShown = s.newMax ?? s.currMax;

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        sweep events (sorted) · currMax = <span className="font-mono text-ink">{s.currMax}</span>
        {s.newMax !== null && s.newMax !== s.currMax && (
          <>
            {' → '}
            <span className="font-mono text-good">{s.newMax}</span>
          </>
        )}
      </div>
      <ArrayRow values={values} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        active {'{'}
        {s.heights.map(([h, c]) => `${h}:${c}`).join(', ')}
        {'}'} · tallest = <span className="text-ink">{maxShown}</span>
      </div>
      <div
        className={cn('mt-1 font-mono', vizText.sm, s.result.length ? 'text-good' : 'text-ink3')}
      >
        skyline → {s.result.length ? s.result.map((p) => `(${p[0]!},${p[1]!})`).join(' ') : '·'}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<SkylineState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const ev = s.cur !== null ? s.events[s.cur]! : null;
  return (
    <VizInspector>
      <VizStatRow k="events" v={s.events.length} />
      <VizStatRow k="cur event" v={ev ? eventLabel(ev) : '—'} />
      <VizStatRow k="kind" v={ev ? (ev.signedHeight < 0 ? 'start (−h)' : 'end (+h)') : '—'} />
      <VizStatRow k="active heights" v={s.heights.length} />
      <VizStatRow k="currMax" v={s.currMax} />
      <VizStatRow k="newMax" v={s.newMax ?? '—'} />
      <VizStatRow k="key-points" v={s.result.length} />
    </VizInspector>
  );
}

export const manifestId = 'prep-intervals-draw-skyline';
export const title = 'Draw skyline';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The buildings are [1,5,3] and [2,8,4]. What is the skyline?',
    choices: [
      { label: '(1,3) (2,4) (8,0). The end at x=5 leaves height 4 active', correct: true },
      { label: '(1,3) (2,4) (5,3) (8,0). Every edge emits a point' },
      { label: '(1,3) (5,0). The second building is ignored once the first has started' },
      { label: '(1,3) (2,4) (5,0) (8,0). Removing 3 drops the outline to the ground' },
    ],
    explain:
      'Height 4 starts at x=2 and lasts until x=8. Removing 3 at x=5 does not change the tallest height.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '(1,3) has been emitted. Which later events emit a point?',
    choices: [
      { label: 'x=2 emits (2,4). x=5 emits nothing. x=8 emits (8,0)', correct: true },
      { label: 'x=2 emits (2,3). A new building keeps the previous height' },
      { label: 'x=5 emits (5,0). The first building ending clears the outline' },
      { label: 'x=2 emits (2,7). The two heights are added together' },
    ],
    explain:
      'The tallest height changes at the start of 4 and at the end of 4. It does not change when 3 ends underneath 4.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'After (2,4) is emitted and before x=5, which heights are active?',
    choices: [
      { label: '0, 3, and 4. The tallest is 4', correct: true },
      { label: 'Only 4. The earlier building was replaced' },
      { label: 'Only 0. The next event is an end, so the outline is finished' },
      { label: '3 and 4. Ground was removed when the first building started' },
    ],
    explain: 'Both buildings cover x just after 2. Ground stays so the last end can fall to 0.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The buildings are [0,2,3], [0,1,2], [2,5,3], and [2,5,4], and the end at x=2 is processed before the starts. What is missed?',
    choices: [
      {
        label: 'Outline is (0,3),(2,4),(5,0); ending before starting emits a bad (2,0)',
        correct: true,
      },
      { label: 'Nothing. (0,3) (2,0) (2,4) (5,0) is the outline' },
      { label: 'The first point should be (0,2), from the shorter start' },
      { label: 'Every edge should emit, including (1,3) and (5,3)' },
    ],
    explain:
      'Starts sort before ends at the same x. At x=2 the two starts happen before [0,2,3] ends, so the outline never touches 0 there.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each event scans every active height, and the events plus the multiset are stored. What is the cost?',
    choices: [
      { label: 'O(n^2) time and O(n) space', correct: true },
      { label: 'O(n) time and O(1) space — the buildings are scanned once' },
      { label: 'O(n log n) time and O(1) space — update max without storing heights' },
      { label: 'O(n^2) time and O(n^2) space — every edge stores its own point' },
    ],
    explain:
      'There are O(n) events and each one scans the active heights. The stored events and heights are linear.',
  },
];

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'sk1',
      label: '[[2,9,10],[3,7,15],[5,12,12]]',
      value: {
        buildings: [
          [2, 9, 10],
          [3, 7, 15],
          [5, 12, 12],
        ],
      },
    },
    {
      id: 'sk2',
      label: '[[1,5,3],[2,8,4]]',
      value: {
        buildings: [
          [1, 5, 3],
          [2, 8, 4],
        ],
      },
    },
    {
      id: 'sk3',
      label: '[[0,2,3],[0,1,2],[2,5,3],[2,5,4]]',
      value: {
        buildings: [
          [0, 2, 3],
          [0, 1, 2],
          [2, 5, 3],
          [2, 5, 4],
        ],
      },
      hint: 'Shared edges: at x=0 the taller start goes first, at x=2 both starts come before [0,2,3] ends (no dip to 0), and at x=5 the lower end leaves first — so only (0,3) (2,4) (5,0) print.',
    },
  ] satisfies SampleInput<SkylineInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SkylineState | undefined;
    if (!s) return { ok: false, label: 'no result' };
    const pts = s.result.map((p) => `(${p[0]!},${p[1]!})`).join(' ');
    return { ok: s.result.length > 0, label: pts || 'flat' };
  },
};
