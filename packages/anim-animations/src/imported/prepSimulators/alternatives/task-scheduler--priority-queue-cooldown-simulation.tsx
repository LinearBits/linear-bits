import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas, Cell, Cells, Hopper, Lane, Track } from '../problems/array-canvas';
import type { AlternativeSimulator } from '../types';

interface TaskSchedulerInput {
  tasks: string[];
  n: number;
}

interface CoolingTask {
  remaining: number;
  readyAt: number;
}

interface SimState {
  tasks: string[];
  n: number;
  counts: [string, number][];
  /** Max-heap of remaining counts, shown largest first. */
  heap: number[];
  heaped: boolean;
  cooling: CoolingTask[];
  time: number;
  /** One entry per finished time slot: the count that ran (before → after), or null for idle. */
  slots: ({ from: number; to: number } | null)[];
  idle: number;
  /** Slot index touched this frame. */
  at: number | null;
  /** Count released from cooling this frame. */
  released: number | null;
  phase: 'count' | 'heap' | 'run' | 'done';
  done: boolean;
}

function record({ tasks, n }: TaskSchedulerInput): Frame<SimState>[] {
  const frequencies = new Map<string, number>();
  let available: number[] = [];
  let heaped = false;
  let cooling: CoolingTask[] = [];
  let time = 0;
  let idle = 0;
  const slots: SimState['slots'] = [];
  const sortedHeap = () => available.slice().sort((x, y) => y - x);

  const { emit, frames } = createPrepRecorder<SimState>(() => ({
    tasks,
    n,
    counts: [...frequencies.entries()],
    heap: sortedHeap(),
    heaped,
    cooling: cooling.map((c) => ({ ...c })),
    time,
    slots: slots.slice(),
    idle,
    at: null,
    released: null,
    phase: 'run',
    done: false,
  }));

  emit(
    'INIT',
    `n=${n}`,
    `Simulate the schedule slot by slot: each tick runs the task with the most copies left, and a task that just ran waits ${n} slot${n === 1 ? '' : 's'} in a cooling queue. First, count each task.`,
    { phase: 'count' },
  );

  for (const task of tasks) frequencies.set(task, (frequencies.get(task) ?? 0) + 1);
  emit(
    'COUNT',
    `${frequencies.size} kinds`,
    `Counted ${tasks.length} tasks: ${[...frequencies.entries()].map(([k, v]) => `${k}×${v}`).join(', ')}. From here on only the counts matter — the heap never needs the task names.`,
    { phase: 'count' },
  );

  available = [...frequencies.values()];
  heaped = true;
  emit(
    'HEAP',
    `heap [${sortedHeap().join(',')}]`,
    `Build a max-heap of the counts [${sortedHeap().join(', ')}]. The cooling queue starts empty and time = 0.`,
    { phase: 'heap' },
  );

  while (available.length > 0 || cooling.length > 0) {
    time++;
    emit(
      'TICK',
      `time=${time}`,
      `${available.length ? `${available.length} count${available.length === 1 ? '' : 's'} ready` : 'Nothing ready'}${cooling.length ? `, ${cooling.length} cooling` : ''} — work remains, so open slot ${time}: time = ${time}.`,
      { at: time - 1 },
    );
    if (available.length > 0) {
      const top = Math.max(...available);
      available.splice(available.indexOf(top), 1);
      const remaining = top - 1;
      slots.push({ from: top, to: remaining });
      emit(
        'RUN',
        `${top}→${remaining}`,
        remaining > 0
          ? `Pop the largest count, ${top}, and run one copy in slot ${time}: ${remaining} left.`
          : `Pop the largest count, ${top}, and run its last copy in slot ${time}: 0 left, so it is finished and not queued.`,
        { at: time - 1 },
        remaining > 0 ? undefined : 'good',
      );
      if (remaining > 0) {
        cooling.push({ remaining, readyAt: time + n });
        emit(
          'COOL',
          `ready@${time + n}`,
          `${remaining} > 0, so it joins the back of the cooling queue with readyAt = ${time} + ${n} = ${time + n}; it can run again in slot ${time + n + 1}.`,
          { at: time - 1 },
        );
      }
    } else {
      slots.push(null);
      idle++;
      emit(
        'IDLE',
        `idle@${time}`,
        `The heap is empty — every remaining task is cooling — so slot ${time} is idle (${idle} idle so far).`,
        { at: time - 1 },
        'bad',
      );
    }
    while (cooling.length > 0 && cooling[0]!.readyAt <= time) {
      const back = cooling[0]!;
      available.push(back.remaining);
      cooling = cooling.slice(1);
      emit(
        'RELEASE',
        `release ${back.remaining}`,
        `The front of the cooling queue has readyAt = ${back.readyAt} ≤ time ${time}: push its count ${back.remaining} back onto the heap for slot ${time + 1}.`,
        { at: time - 1, released: back.remaining },
      );
    }
  }

  emit(
    'DONE',
    `${time} intervals`,
    `Heap and cooling queue are both empty, so the loop ends. Return time = ${time}: ${tasks.length} task slot${tasks.length === 1 ? '' : 's'} + ${idle} idle, after ${time} simulated ticks.`,
    { phase: 'done', done: true },
    'good',
  );
  return frames;
}

const SIM_STEPS = [
  { id: 'count', label: 'Count' },
  { id: 'tick', label: 'Tick' },
  { id: 'done', label: 'Total' },
] as const;

function View({ frame }: PluginViewProps<SimState>) {
  const s = frame.state;
  const step = s.done ? 2 : s.phase === 'count' ? 0 : 1;
  const slotCount = Math.max(s.slots.length, 1);
  const current = s.at !== null ? s.slots[s.at] : undefined;
  const story = s.done
    ? `${s.time} slots`
    : s.released !== null
      ? `${s.released} back to heap`
      : s.at !== null
        ? current === undefined
          ? `slot ${s.time}`
          : current === null
            ? `slot ${s.time}: idle`
            : `slot ${s.time}: ${current.from} → ${current.to}`
        : s.heaped
          ? `heap ${s.heap.join(', ')}`
          : `cooldown ${s.n}`;
  return (
    <ArrayCanvas
      steps={SIM_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'time', v: String(s.time), ...(s.done ? { tone: 'yes' as const } : {}) },
        { k: 'heap', v: s.heaped ? String(s.heap.length) : '—' },
        { k: 'cooling', v: String(s.cooling.length) },
        { k: 'idle', v: String(s.idle), ...(s.idle > 0 ? { tone: 'no' as const } : {}) },
      ]}
    >
      <Lane label="tasks">
        <Track n={s.tasks.length}>
          <Cells n={s.tasks.length}>
            {s.tasks.map((task, index) => (
              <Cell
                key={index}
                i={index}
                value={task}
                tone={
                  s.phase === 'count' && s.counts.length > 0 ? 'is-good' : s.heaped ? 'is-dim' : ''
                }
              />
            ))}
          </Cells>
        </Track>
      </Lane>
      <Lane label="heap">
        <div className="ac-chips">
          {s.heaped ? (
            s.heap.length ? (
              s.heap.map((count, index) => (
                <i key={`h${index}`} className={count === s.released ? 'is-good' : undefined}>
                  {count}
                </i>
              ))
            ) : (
              <i>empty</i>
            )
          ) : s.counts.length ? (
            s.counts.map(([name, count]) => <i key={name}>{`${name}:${count}`}</i>)
          ) : (
            <i>no counts yet</i>
          )}
        </div>
      </Lane>
      <Lane label="cooling">
        <div className="ac-chips">
          {s.cooling.length ? (
            s.cooling.map((c, index) => <i key={`c${index}`}>{`${c.remaining} @${c.readyAt}`}</i>)
          ) : (
            <i>empty</i>
          )}
        </div>
      </Lane>
      <Lane label="time">
        <Track n={slotCount}>
          <Cells n={slotCount}>
            {s.slots.length === 0 ? (
              <Cell i={0} value="·" tone="is-dim" />
            ) : (
              s.slots.map((slot, index) => (
                <Cell
                  key={index}
                  i={index + 1}
                  value={slot === null ? 'idle' : `${slot.from}→${slot.to}`}
                  tone={
                    slot === null
                      ? 'is-bad'
                      : s.done
                        ? 'is-good'
                        : index === s.at
                          ? 'is-now'
                          : 'is-good'
                  }
                />
              ))
            )}
          </Cells>
          <Hopper at={!s.done && s.at !== null && s.at < s.slots.length ? s.at : null} label="t" />
        </Track>
      </Lane>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<SimState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="n (cooldown)" v={s.n} />
      <VizStatRow k="time" v={s.time} />
      <VizStatRow k="heap" v={s.heaped ? `[${s.heap.join(', ')}]` : '—'} />
      <VizStatRow
        k="cooling"
        v={s.cooling.length ? s.cooling.map((c) => `${c.remaining}@${c.readyAt}`).join(', ') : '—'}
      />
      <VizStatRow k="idle slots" v={s.idle} />
      <VizStatRow k="answer" v={s.done ? s.time : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-task-scheduler';
export const approachId = 'priority-queue-cooldown-simulation';

export const simulator: AlternativeSimulator = {
  time: 'O(tasks + T log A)',
  space: 'O(A)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SimState | undefined;
    return s?.done ? { ok: true, label: `${s.time} intervals` } : { ok: false, label: 'no result' };
  },
};
