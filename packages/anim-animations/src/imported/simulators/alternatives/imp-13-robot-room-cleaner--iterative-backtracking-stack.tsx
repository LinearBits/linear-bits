import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStack,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../types';
import { ARROW, DIRS, type RobotInput } from '../problems/robot-room-cleaner';

/** One explicit stack frame: a cleaned cell (offset from the start), its entry heading, next branch. */
interface CleaningFrame {
  row: number;
  column: number;
  direction: number;
  nextBranch: number;
}

interface StackRobotState {
  room: number[][];
  cleaned: boolean[][];
  pos: [number, number];
  offset: [number, number];
  dir: number;
  count: number;
  visited: number;
  stack: CleaningFrame[];
  done: boolean;
}

function record({ room, start }: RobotInput): Frame<StackRobotState>[] {
  const m = room.length;
  const n = room[0]!.length;
  const cleaned = Array.from({ length: m }, () => new Array<boolean>(n).fill(false));
  // The robot's true cell and heading — the algorithm only ever sees relative moves.
  let pos: [number, number] = [start[0], start[1]];
  let dir = 0;
  let count = 0;
  let offset: [number, number] = [0, 0];
  const visited = new Set<string>();
  const stack: CleaningFrame[] = [];

  const { emit, frames } = createRecorder<StackRobotState>(() => ({
    room,
    cleaned: cleaned.map((row) => row.slice()),
    pos: [pos[0], pos[1]],
    offset: [offset[0], offset[1]],
    dir,
    count,
    visited: visited.size,
    stack: stack.map((frame) => ({ ...frame })),
    done: false,
  }));

  const turnRight = () => {
    dir = (dir + 1) % 4;
  };
  const move = (): boolean => {
    const nr = pos[0] + DIRS[dir]![0];
    const nc = pos[1] + DIRS[dir]![1];
    if (nr < 0 || nr >= m || nc < 0 || nc >= n || room[nr]![nc] === 0) return false;
    pos = [nr, nc];
    return true;
  };
  const clean = () => {
    cleaned[pos[0]]![pos[1]] = true;
    count += 1;
  };
  const cell = (r: number, c: number) => `(${start[0] + r}, ${start[1] + c})`;

  visited.add('0,0');
  emit(
    'INIT',
    `${m}×${n} room`,
    `No recursion: an explicit stack of frames replaces the call stack. visited starts holding the start offset (0, 0); the robot faces ↑ and never sees this map.`,
  );

  stack.push({ row: 0, column: 0, direction: 0, nextBranch: 0 });
  emit(
    'STACK',
    'push (0,0)',
    `The stack starts with one frame for the start: offset (0, 0), entry heading ↑, next branch 0. Each frame remembers which of its 4 headings to try next.`,
  );

  clean();
  emit(
    'CLEAN',
    'clean (0,0)',
    `Clean the start cell, map cell ${cell(0, 0)}. Cells cleaned so far: 1.`,
  );

  while (stack.length > 0) {
    const current = stack[stack.length - 1]!;
    offset = [current.row, current.column];
    if (current.nextBranch === 4) {
      stack.pop();
      if (stack.length > 0) {
        const parent = stack[stack.length - 1]!;
        turnRight();
        turnRight();
        move();
        turnRight();
        turnRight();
        turnRight();
        offset = [parent.row, parent.column];
        emit(
          'POP',
          `pop (${current.row},${current.column})`,
          `All 4 headings of offset (${current.row}, ${current.column}) are tried: pop its frame. Turn around, step back to (${parent.row}, ${parent.column}), and turn right 3 times to face ${ARROW[dir]}, the parent's next heading.`,
        );
      } else {
        emit(
          'POP',
          'pop (0,0)',
          `All 4 headings of the start are tried: pop its frame. The stack is now empty, so there is no cell to walk back to.`,
        );
      }
      continue;
    }

    const branch = current.nextBranch;
    current.nextBranch += 1;
    const direction = (current.direction + branch) % 4;
    const nextRow = current.row + DIRS[direction]![0];
    const nextColumn = current.column + DIRS[direction]![1];
    const key = `${nextRow},${nextColumn}`;
    if (visited.has(key)) {
      emit(
        'SKIP',
        `skip ${ARROW[direction]}`,
        `Branch ${branch} of (${current.row}, ${current.column}): heading ${ARROW[direction]} leads to offset (${nextRow}, ${nextColumn}), already visited. Turn right without moving.`,
      );
      turnRight();
      continue;
    }
    if (!move()) {
      emit(
        'WALL',
        `wall ${ARROW[direction]}`,
        `Branch ${branch} of (${current.row}, ${current.column}): facing ${ARROW[direction]}, move() returns false (a wall or the room edge). Turn right and try the next heading.`,
      );
      turnRight();
      continue;
    }
    offset = [nextRow, nextColumn];
    emit(
      'MOVE',
      `move ${ARROW[direction]}`,
      `Branch ${branch} of (${current.row}, ${current.column}): facing ${ARROW[direction]}, move() succeeds. The robot now stands on offset (${nextRow}, ${nextColumn}), map cell ${cell(nextRow, nextColumn)}.`,
    );
    visited.add(key);
    clean();
    emit(
      'CLEAN',
      `clean (${nextRow},${nextColumn})`,
      `Mark offset (${nextRow}, ${nextColumn}) visited and clean map cell ${cell(nextRow, nextColumn)}. Cells cleaned so far: ${count}.`,
    );
    stack.push({ row: nextRow, column: nextColumn, direction, nextBranch: 0 });
    emit(
      'PUSH',
      `push (${nextRow},${nextColumn})`,
      `Push a frame for (${nextRow}, ${nextColumn}) with entry heading ${ARROW[direction]} and next branch 0. The stack is ${stack.length} deep; the parent waits at branch ${current.nextBranch}.`,
    );
  }

  emit(
    'DONE',
    `${count} cells cleaned`,
    `The stack is empty, so the loop ends: every reachable open cell has been visited and cleaned. Total cells cleaned = ${count}.`,
    { done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<StackRobotState>) {
  const s = frame.state;
  const cellTone = (r: number, c: number) => {
    if (s.pos[0] === r && s.pos[1] === c) return 'active';
    if (s.room[r]![c] === 0) return 'water';
    if (s.cleaned[r]![c]) return 'visited';
    return 'land';
  };
  const label = (r: number, c: number) => {
    if (s.pos[0] === r && s.pos[1] === c) return ARROW[s.dir] ?? '';
    if (s.room[r]![c] === 0) return '▧';
    return s.cleaned[r]![c] ? '·' : '';
  };
  const rail = (
    <>
      <RailGroup label="robot">
        <RailStat k="pos" v={`(${s.pos[0]},${s.pos[1]})`} />
        <RailStat k="offset" v={`(${s.offset[0]},${s.offset[1]})`} />
        <RailStat k="facing" v={ARROW[s.dir]} tone="accent" />
        <RailStat k="cleaned" v={s.count} tone={s.count > 0 ? 'good' : undefined} />
      </RailGroup>
      <RailStack
        label="stack"
        items={s.stack.map((f) => `(${f.row},${f.column}) ${ARROW[f.direction]} b${f.nextBranch}`)}
        topLabel="top"
      />
      {s.done && <RailResult label="total" value={s.count} tone="good" />}
    </>
  );
  return (
    <VizStage rail={rail}>
      <GridBoard grid={s.room} cellTone={cellTone} label={label} active={s.pos} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<StackRobotState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const top = s.stack[s.stack.length - 1];
  return (
    <VizInspector>
      <VizStatRow k="position" v={`(${s.pos[0]}, ${s.pos[1]})`} />
      <VizStatRow k="facing" v={ARROW[s.dir]} />
      <VizStatRow k="stack depth" v={s.stack.length} />
      <VizStatRow
        k="top frame"
        v={top ? `(${top.row}, ${top.column}) next ${top.nextBranch}` : '—'}
      />
      <VizStatRow k="visited offsets" v={s.visited} />
      <VizStatRow k="cells cleaned" v={s.count} />
    </VizInspector>
  );
}

export const manifestId = 'imp-13-robot-room-cleaner';
export const approachId = 'iterative-backtracking-stack';

export const simulator: AlternativeSimulator = {
  time: 'O(C)',
  space: 'O(C)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as StackRobotState | undefined;
    return { ok: true, label: `${s ? s.count : 0} cells cleaned` };
  },
};
