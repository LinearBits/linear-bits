import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas, Cell, Cells, Hopper, Track } from './array-canvas';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';

interface TaskSchedulerInput {
  tasks: string[];
  n: number;
}

interface TaskSchedulerState {
  tasks: string[];
  n: number;
  i: number | null; // index currently being counted
  freq: [string, number][]; // value -> running frequency
  maxF: number; // highest frequency seen so far
  cntMax: number | null; // how many tasks tie at maxF
  frame: number | null; // (maxF-1)*(n+1) + cntMax
  result: number | null; // final answer
  done: boolean;
}

function record({ tasks, n }: TaskSchedulerInput): Frame<TaskSchedulerState>[] {
  const freq = new Map<string, number>();
  let maxF = 0;

  const { emit, frames } = createPrepRecorder<TaskSchedulerState>(() => ({
    tasks,
    n,
    i: null,
    freq: [...freq.entries()],
    maxF,
    cntMax: null,
    frame: null,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `n=${n}`,
    `Identical tasks need a cooldown of ${n} slots between them. Instead of simulating the schedule, count frequencies (starting from an empty map): the busiest task forces a frame of gaps every other task slots into.`,
    {},
  );

  // Phase 1: count frequencies, track the running max.
  for (let i = 0; i < tasks.length; i++) {
    const t = tasks[i]!;
    freq.set(t!, (freq.get(t!) ?? 0) + 1);
    const f = freq.get(t!)!;
    if (f > maxF) maxF = f;
    emit(
      'COUNT',
      `freq[${t}]=${f}`,
      `Count task '${t}' at index ${i}: its frequency is now ${f}. The highest frequency seen so far is maxF = ${maxF}.`,
      { i, maxF },
    );
  }

  // Phase 2: count how many tasks tie at the maximum frequency.
  let cntMax = 0;
  for (const f of freq.values()) {
    if (f === maxF) cntMax++;
  }
  emit(
    'TIES',
    `cntMax=${cntMax}`,
    `The maximum frequency is ${maxF}. ${cntMax} distinct task${cntMax === 1 ? '' : 's'} occur${cntMax === 1 ? 's' : ''} that many times — these all share the last row of the schedule, so they extend the final block by cntMax = ${cntMax}.`,
    { maxF, cntMax },
  );

  // Phase 3: the cooldown-grid formula.
  const frame = (maxF - 1) * (n + 1) + cntMax;
  emit(
    'FORMULA',
    `frame=${frame}`,
    `Lay the busiest task (${maxF} copies) as ${maxF - 1} full rows of width n+1, then the tied tasks on the last row. That frame length is idle = (maxF−1)·(n+1) + cntMax = (${maxF}−1)·(${n}+1) + ${cntMax} = ${frame}.`,
    { maxF, cntMax, frame },
  );

  // Phase 4: compare against the raw task count (no forced gaps when dense enough).
  const answer = frame < tasks.length ? tasks.length : frame;
  if (frame < tasks.length) {
    emit(
      'PICK',
      `len=${tasks.length}`,
      `idle (${frame}) < len(tasks) (${tasks.length}): enough distinct tasks fill every cooldown gap and spill past the frame, so return len(tasks) = ${tasks.length}.`,
      { maxF, cntMax, frame, result: answer, done: true },
      'good',
    );
  } else {
    const idle = frame - tasks.length;
    emit(
      'PICK',
      `frame=${frame}`,
      idle > 0
        ? `idle (${frame}) is not < len(tasks) (${tasks.length}): the cooldown forces ${idle} empty slot${idle === 1 ? '' : 's'} into the frame, so return idle = ${frame}.`
        : `idle (${frame}) equals len(tasks) (${tasks.length}): the tasks fill the frame exactly with no empty slot, so return idle = ${frame}.`,
      { maxF, cntMax, frame, result: answer, done: true },
      'good',
    );
  }

  return frames;
}

const TASK_STEPS = [
  { id: 'count', label: 'Count' },
  { id: 'frame', label: 'Frame' },
  { id: 'slots', label: 'Slots' },
] as const;

function scheduleSlots(
  tasks: string[],
  n: number,
  freq: [string, number][],
  maxF: number,
  cntMax: number,
): string[] {
  const tied = freq
    .filter(([, count]) => count === maxF)
    .map(([name]) => name)
    .slice(0, cntMax);
  if (tied.length === 0 || maxF <= 0) return [];
  const width = n + 1;
  const slots: string[] = [];
  for (let row = 0; row < maxF; row++) {
    const last = row === maxF - 1;
    const rowSlots = last ? tied : [...tied, ...Array(Math.max(0, width - tied.length)).fill('·')];
    slots.push(...rowSlots.slice(0, last ? tied.length : width));
  }
  return slots.length ? slots : tasks;
}

function View({ frame }: PluginViewProps<TaskSchedulerState>) {
  const s = frame.state;
  const step = s.result !== null ? 2 : s.frame !== null || s.cntMax !== null ? 1 : 0;
  const slots =
    s.frame !== null && s.cntMax !== null
      ? scheduleSlots(s.tasks, s.n, s.freq, s.maxF, s.cntMax)
      : [];
  const reading = s.i;
  const story =
    s.result !== null
      ? `${s.result} slots`
      : s.frame !== null
        ? `frame ${s.frame}`
        : reading === null
          ? `cooldown ${s.n}`
          : `${s.tasks[reading]} × ${s.freq.find(([name]) => name === s.tasks[reading])?.[1] ?? 1}`;
  return (
    <ArrayCanvas
      steps={TASK_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'cooldown', v: String(s.n) },
        { k: 'max', v: String(s.maxF) },
        {
          k: 'answer',
          v: s.result == null ? '…' : String(s.result),
          ...(s.result !== null ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <Track n={s.tasks.length}>
        <Cells n={s.tasks.length}>
          {s.tasks.map((task, index) => (
            <Cell
              key={index}
              i={index}
              value={task}
              tone={index === s.i ? 'is-now' : s.i !== null && index < s.i ? 'is-dim' : ''}
            />
          ))}
        </Cells>
        <Hopper at={s.i} label="i" />
      </Track>
      <div className="ac-chips">
        {(slots.length ? slots : s.freq.map(([name, count]) => `${name}:${count}`)).map(
          (slot, index) => (
            <i key={`${slot}-${index}`} className={slot === '·' ? undefined : 'is-good'}>
              {slot}
            </i>
          ),
        )}
        {slots.length === 0 && s.freq.length === 0 ? <i>no counts yet</i> : null}
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<TaskSchedulerState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="n (cooldown)" v={s.n} />
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="distinct tasks" v={s.freq.length} />
      <VizStatRow k="maxF" v={s.maxF} />
      <VizStatRow k="cntMax" v={s.cntMax ?? '—'} />
      <VizStatRow k="frame" v={s.frame ?? '—'} />
      <VizStatRow k="len(tasks)" v={s.tasks.length} />
      <VizStatRow k="answer" v={s.result ?? (s.done ? 0 : '…')} />
    </VizInspector>
  );
}

export const manifestId = 'prep-arrays-task-scheduler';
export const title = 'Task scheduler';

function computeAnswer(tasks: string[], n: number): number {
  const freq = new Map<string, number>();
  let maxF = 0;
  for (const t of tasks) {
    const f = (freq.get(t) ?? 0) + 1;
    freq.set(t, f);
    if (f > maxF) maxF = f;
  }
  let cntMax = 0;
  for (const f of freq.values()) if (f === maxF) cntMax++;
  const frame = (maxF - 1) * (n + 1) + cntMax;
  return frame < tasks.length ? tasks.length : frame;
}

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-arrays-task-scheduler');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'tsk1',
      label: "['A','A','A','B','B','B'], n=2",
      value: { tasks: ['A', 'A', 'A', 'B', 'B', 'B'], n: 2 },
    },
    {
      id: 'tsk2',
      label: "['A','A','A','B','C','D'], n=2",
      value: { tasks: ['A', 'A', 'A', 'B', 'C', 'D'], n: 2 },
    },
    {
      id: 'tsk3',
      label: "['A','A','A','B','B','B','C','C','D','D'], n=2",
      value: { tasks: ['A', 'A', 'A', 'B', 'B', 'B', 'C', 'C', 'D', 'D'], n: 2 },
      hint: 'Expected 10. The busiest-task frame is (3−1)·(2+1) + 2 = 8 slots, but there are 10 tasks: C and D fill every gap (A B C A B D A B C D), so no slot is idle and the answer is the task count.',
    },
  ] satisfies SampleInput<TaskSchedulerInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as TaskSchedulerState | undefined;
    const answer = s ? computeAnswer(s.tasks, s.n) : 0;
    return { ok: true, label: `${answer} intervals` };
  },
};
