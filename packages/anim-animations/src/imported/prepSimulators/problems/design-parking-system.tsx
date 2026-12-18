import practiceQuiz from '@linearbits/course-design/problem-quizzes/design-parking-system' with { type: 'json' };
import {
  type QuizQuestion,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { OutputPill, type OutputItem, Pane } from './hash-family-kit';
import {
  OpBanner,
  ServerRackGrid,
  dkMeta,
  dkSteps,
  type ServerRackItem,
} from './design-family-kit';

interface ParkingInput {
  big: number;
  medium: number;
  small: number;
  cars: number[];
}

interface ParkingState {
  slots: [number, number, number, number];
  op: string;
  carType: number | null;
  allowed: boolean | null;
  /** Every addCar answer so far, in call order — the transcript's output. */
  answers: boolean[];
  done: boolean;
}

const TYPE_LABELS = ['', 'big', 'medium', 'small'];

function record({ big, medium, small, cars }: ParkingInput): Frame<ParkingState>[] {
  const slots: [number, number, number, number] = [0, big, medium, small];
  const answers: boolean[] = [];

  const { emit, frames } = createPrepRecorder<ParkingState>(() => ({
    slots: [...slots] as [number, number, number, number],
    op: '',
    carType: null,
    allowed: null,
    answers: [...answers],
    done: false,
  }));

  emit(
    'INIT',
    `big=${big} med=${medium} sm=${small}`,
    'A car parks only when its own size still has a free space, and that call decrements only that size.',
    {},
  );

  for (const carType of cars) {
    const label = TYPE_LABELS[carType]! ?? `type${carType}`;
    if (slots[carType]! > 0) {
      slots[carType]!--;
      answers.push(true);
      emit(
        'ADD',
        `${label} ok`,
        `AddCar(${carType}=${label}): slot available (${slots[carType]! + 1} → ${slots[carType]!}) → return true.`,
        { op: `AddCar(${label})`, carType, allowed: true },
        'good',
      );
    } else {
      answers.push(false);
      emit(
        'REJECT',
        `${label} full`,
        `AddCar(${carType}=${label}): slots[${carType}] is 0, so no ${label} space is free → return false and change nothing.`,
        { op: `AddCar(${label})`, carType, allowed: false },
        'bad',
      );
    }
  }

  emit(
    'DONE',
    `left ${slots[1]!}/${slots[2]!}/${slots[3]!}`,
    `Done. addCar returned [${answers.join(', ')}]; free spaces left: big=${slots[1]!}, medium=${slots[2]!}, small=${slots[3]!}.`,
    { op: 'done', done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<ParkingState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const step = s.done ? 3 : s.allowed === false ? 2 : s.allowed === true ? 1 : 0;
  const tone = s.allowed === false ? 'bad' : s.allowed === true || s.done ? 'good' : 'now';

  const maxSlots = Math.max(1, s.slots[1], s.slots[2], s.slots[3], 3);
  const bayItems: ServerRackItem[] = ([1, 2, 3] as const).map((typeId) => {
    const label = TYPE_LABELS[typeId]!;
    const left = s.slots[typeId]!;
    const prevLeft = prev?.slots[typeId] ?? left;
    const isTarget = s.carType === typeId;
    return {
      id: typeId,
      title: `${label.toUpperCase()} (type ${typeId})`,
      statusLabel: left > 0 ? `${left} FREE` : 'FULL (0)',
      state: left > 0 ? 'free' : 'busy',
      count: left,
      maxCount: maxSlots,
      assigned: isTarget,
      winner: isTarget && s.allowed === true,
      detail:
        isTarget && s.allowed === true
          ? `parked (${prevLeft} → ${left})`
          : isTarget && s.allowed === false
            ? 'REJECTED (0 slots)'
            : `slots[${typeId}] = ${left}`,
    };
  });

  const outItems: OutputItem[] = s.answers.map((ans, i) => ({
    text: String(ans),
    fresh: i === s.answers.length - 1 && prev?.answers.length !== s.answers.length,
    tag: ans ? 'parked' : 'full',
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'index slots[carType] directly',
        'if slots[carType] > 0: decrement & return true',
        'else: return false (never borrow across sizes)',
        'O(1) time & space',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'big (1)', v: s.slots[1], tone: 'look' },
        { k: 'medium (2)', v: s.slots[2], tone: 'mem' },
        { k: 'small (3)', v: s.slots[3], tone: 'now' },
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={
            s.done ? 'DONE' : s.allowed === false ? 'FULL' : s.allowed === true ? 'PARKED' : 'INIT'
          }
          sig={
            s.op
              ? `${s.op} → ${s.allowed}`
              : `ParkingSystem(${s.slots[1]}, ${s.slots[2]}, ${s.slots[3]})`
          }
          tone={tone}
          pills={[
            { label: 'big', value: s.slots[1], tone: 'look' },
            { label: 'med', value: s.slots[2], tone: 'mem' },
            { label: 'small', value: s.slots[3], tone: 'now' },
            ...(s.allowed !== null
              ? [
                  {
                    label: 'return',
                    value: String(s.allowed),
                    tone: (s.allowed ? 'good' : 'bad') as 'good' | 'bad',
                  },
                ]
              : []),
          ]}
        />

        <Pane
          label="Dedicated Size Bays — Independent Counters slots[1..3] (No Cross-Size Borrowing)"
          tag={`total free = ${s.slots[1] + s.slots[2] + s.slots[3]}`}
          tagTone={s.allowed === false ? 'bad' : 'good'}
        >
          <ServerRackGrid items={bayItems} />
        </Pane>

        <OutputPill
          label="addCar(carType) Return Stream"
          items={outItems}
          tone={s.allowed === false ? 'bad' : 'good'}
          emptyText="no cars arrived yet"
        />
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<ParkingState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="op" v={s.op || '—'} />
      <VizStatRow k="big left" v={s.slots[1]!} />
      <VizStatRow k="medium left" v={s.slots[2]!} />
      <VizStatRow k="small left" v={s.slots[3]!} />
      <VizStatRow k="result" v={s.allowed === null ? '—' : s.allowed ? 'true' : 'false'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-design-parking-system';
export const title = 'Design Parking System';

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz as QuizQuestion[] },
  inputs: [
    {
      id: 'park1',
      label: '1,1,0 · big,medium,big,small',
      value: { big: 1, medium: 1, small: 0, cars: [1, 2, 1, 3] },
    },
    {
      id: 'park2',
      label: '1,0,2 · small,big,big,medium,small,small',
      hint: 'Returns [true, true, false, false, true, false]. Each size has its own counter: the second big car is refused while a small space is still free, and the second small car still fits. One shared counter of 3 free spaces would accept the second big car.',
      value: { big: 1, medium: 0, small: 2, cars: [3, 1, 1, 2, 3, 3] },
    },
  ] satisfies SampleInput<ParkingInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ParkingState | undefined;
    return s?.done
      ? { ok: true, label: `[${s.answers.join(', ')}]` }
      : { ok: false, label: 'incomplete' };
  },
};
