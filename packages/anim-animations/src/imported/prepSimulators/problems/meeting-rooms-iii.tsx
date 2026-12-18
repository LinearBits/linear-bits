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
import { Pane } from './hash-family-kit';
import {
  DualHeapScale,
  OpBanner,
  ServerRackGrid,
  dkMeta,
  dkSteps,
  type ServerRackItem,
} from './design-family-kit';

interface MeetInput {
  n: number;
  meetings: [number, number][];
}

interface BusyMeet {
  end: number;
  room: number;
}

interface MeetState {
  n: number;
  avail: number[];
  busy: BusyMeet[];
  cnt: number[];
  meeting: [number, number] | null;
  assigned: number | null;
  op: string;
  winner: number | null;
  done: boolean;
}

function busyLess(a: BusyMeet, b: BusyMeet): boolean {
  if (a.end === b.end) return a.room < b.room;
  return a.end < b.end;
}

function record({ n, meetings }: MeetInput): Frame<MeetState>[] {
  const sorted = [...meetings].sort((a, b) => a[0]! - b[0]!);
  let avail: number[] = [];
  for (let i = 0; i < n; i++) avail.push(i);
  let busy: BusyMeet[] = [];
  const cnt = new Array(n).fill(0);

  const { emit, frames } = createPrepRecorder<MeetState>(() => ({
    n,
    avail: avail.slice(),
    busy: busy.map((b) => ({ ...b })),
    cnt: cnt.slice(),
    meeting: null,
    assigned: null,
    op: '',
    winner: null,
    done: false,
  }));

  emit(
    'INIT',
    `${n} rooms`,
    'Meeting Rooms III: sort meetings by start; free rooms wait in a min-heap by number, busy rooms in a min-heap by (end, room). Take the lowest free room; if none is free, delay the meeting into the room that frees first, keeping its length.',
    {},
  );
  if (sorted.some((m, i) => m !== meetings[i])) {
    emit(
      'SORT',
      'sorted',
      `Sort by start time: ${sorted.map(([a, b]) => `[${a},${b}]`).join(', ')}.`,
      {},
    );
  }

  for (const m of sorted) {
    const [s, e] = m;
    const freed: number[] = [];
    busy = busy.filter((b) => {
      if (b.end <= s) {
        freed.push(b.room);
        return false;
      }
      return true;
    });
    avail = [...avail, ...freed].sort((a, b) => a - b);

    if (avail.length > 0) {
      const r = avail.shift()!;
      cnt[r]!++;
      busy.push({ end: e, room: r });
      busy.sort((a, b) => (busyLess(a, b) ? -1 : 1));
      emit(
        'BOOK',
        `room ${r}`,
        `Meeting [${s},${e}]: ${
          freed.length > 0
            ? `release room${freed.length > 1 ? 's' : ''} ${[...freed].sort((a, b) => a - b).join(', ')} (end ≤ ${s}); `
            : ''
        }lowest free room is ${r} → busy until ${e}. cnt[${r}]=${cnt[r]!}.`,
        {
          meeting: m,
          assigned: r,
          op: `[${s},${e})→R${r}`,
          cnt: cnt.slice(),
          avail: avail.slice(),
          busy: busy.slice(),
        },
        'good',
      );
    } else {
      busy.sort((a, b) => (busyLess(a, b) ? -1 : 1));
      const tie = busy.length > 1 && busy[1]!.end === busy[0]!.end;
      const b = busy.shift()!;
      cnt[b.room]!++;
      const newEnd = b.end + (e - s);
      busy.push({ end: newEnd, room: b.room });
      busy.sort((a, b) => (busyLess(a, b) ? -1 : 1));
      emit(
        'DELAY',
        `room ${b.room}`,
        `Meeting [${s},${e}]: no free room — room ${b.room} frees first at ${b.end}${
          tie ? ' (lowest number among the tied rooms)' : ''
        }, so the meeting runs ${b.end}–${newEnd}, keeping its length ${e - s}. cnt[${b.room}]=${cnt[b.room]!}.`,
        {
          meeting: m,
          assigned: b.room,
          op: `[${s},${e})→R${b.room}`,
          cnt: cnt.slice(),
          busy: busy.slice(),
        },
      );
    }
  }

  let winner = 0;
  for (let i = 1; i < n; i++) if (cnt[i]! > cnt[winner]!) winner = i;
  emit(
    'DONE',
    `room ${winner}`,
    `Done. Room ${winner} held the most meetings (${cnt[winner]!}). Counts: [${cnt.join(', ')}].`,
    { op: 'done', winner, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<MeetState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;

  const isDelay = frame.move.type === 'DELAY';
  const step = s.done ? 3 : isDelay ? 2 : s.assigned !== null ? 1 : 0;
  const maxCnt = Math.max(1, ...s.cnt);

  const busyMap = new Map<number, number>();
  for (const b of s.busy) busyMap.set(b.room, b.end);

  const rackItems: ServerRackItem[] = s.cnt.map((c, room) => {
    const end = busyMap.get(room);
    const isBusy = end !== undefined;
    return {
      id: room,
      title: `Room #${room}`,
      statusLabel: isBusy ? `busy→t${end}` : 'FREE',
      state: isBusy ? 'busy' : 'free',
      count: c,
      maxCount: maxCnt,
      assigned: s.assigned === room,
      winner: s.winner === room,
      detail: `meetings = ${c}${s.winner === room ? ' · ★ WINNER' : ''}`,
    };
  });

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'sort meetings by start; release end <= start',
        'if avail non-empty: pop lowest room id',
        'else delay into earliest-ending room (end + dur)',
        'return room with max meetings (lowest tie)',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'rooms', v: s.n, tone: 'look' },
        { k: 'op', v: s.op || 'init', tone: 'now' },
        ...(s.winner !== null
          ? [{ k: 'winner', v: `room ${s.winner}`, tone: 'good' as const }]
          : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={s.done ? 'DONE' : isDelay ? 'DELAYED' : s.assigned !== null ? 'BOOKED' : 'INIT'}
          sig={
            s.meeting
              ? `meeting [${s.meeting[0]}, ${s.meeting[1]}) → Room ${s.assigned}${isDelay ? ' (delayed)' : ''}`
              : s.done
                ? `Winner: Room ${s.winner} (${s.cnt[s.winner ?? 0]} meetings)`
                : `mostBooked(n = ${s.n})`
          }
          tone={s.done || (!isDelay && s.assigned !== null) ? 'good' : 'now'}
          pills={[
            { label: 'counts', value: `[${s.cnt.join(', ')}]`, tone: 'mem' },
            ...(s.assigned !== null
              ? [{ label: 'assigned', value: `Room ${s.assigned}`, tone: 'now' as const }]
              : []),
            ...(s.winner !== null
              ? [{ label: 'winner', value: `Room ${s.winner}`, tone: 'good' as const }]
              : []),
          ]}
        />

        <Pane
          label={`Conference Room Rack — ${s.n} Rooms (Lowest Room ID Tie-Break)`}
          tag={`${s.avail.length} free · ${s.busy.length} busy`}
          tagTone={s.done ? 'good' : 'now'}
        >
          <ServerRackGrid items={rackItems} />
        </Pane>

        <DualHeapScale
          leftTitle="avail Min-Heap (Free Room IDs)"
          leftBadge={s.avail.length ? `lowest free = R${s.avail[0]}` : 'all busy'}
          leftHighlight={!isDelay && s.assigned !== null}
          leftItems={s.avail.map((r, i) => ({
            id: `av-${r}`,
            label: `Room ${r}`,
            sub: i === 0 ? 'MIN ID' : 'free',
            top: i === 0,
            tone: 'good',
          }))}
          leftEmpty="0 rooms free — next meeting delays"
          rightTitle="busy Min-Heap (Ordered by end, then room)"
          rightBadge={s.busy[0] ? `earliest end = t${s.busy[0].end} (R${s.busy[0].room})` : 'empty'}
          rightHighlight={isDelay}
          rightItems={s.busy.map((b, i) => ({
            id: `bz-${b.room}`,
            label: `R${b.room} → t${b.end}`,
            sub: i === 0 ? 'FREES FIRST' : 'busy',
            top: i === 0,
            tone: i === 0 && isDelay ? 'now' : 'mem',
          }))}
          rightEmpty="no busy rooms"
        />
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<MeetState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="rooms" v={s.n} />
      <VizStatRow k="assigned" v={s.assigned ?? '—'} />
      <VizStatRow k="counts" v={`[${s.cnt.join(', ')}]`} />
      <VizStatRow k="winner" v={s.winner ?? '—'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-meeting-rooms-iii';
export const title = 'Meeting Rooms III';

const practiceQuiz: QuizQuestion[] = designPracticeQuiz('meeting-rooms-iii');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'mr1',
      label: '2 rooms · 4 meetings',
      value: {
        n: 2,
        meetings: [
          [0, 10],
          [1, 5],
          [2, 7],
          [3, 4],
        ],
      },
    },
    {
      id: 'mr2',
      label: 'unsorted · room frees exactly at start',
      value: {
        n: 2,
        meetings: [
          [5, 6],
          [0, 5],
          [1, 3],
        ],
      },
      hint: 'Expected 0: sorted, [0,5] takes room 0 and [1,3] room 1; at time 5 both rooms are free (5 ≤ 5), so [5,6] takes the lower room 0 and the counts are [2, 1]. Skipping the sort or releasing only when end < start answers 1.',
    },
  ] satisfies SampleInput<MeetInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MeetState | undefined;
    return s?.done ? { ok: true, label: `room ${s.winner}` } : { ok: false, label: 'incomplete' };
  },
};
