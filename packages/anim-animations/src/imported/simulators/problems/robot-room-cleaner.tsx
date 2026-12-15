import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';

export interface RobotInput {
  // 1 = open, 0 = wall. The robot starts at `start` facing up (dir 0).
  room: number[][];
  start: [number, number];
}

interface RobotState {
  room: number[][];
  cleaned: boolean[][]; // cells the robot has cleaned (visited)
  pos: [number, number]; // current robot cell
  offset: [number, number]; // the robot's own coordinates: its offset from the start cell
  dir: number; // 0=up,1=right,2=down,3=left
  count: number; // cells cleaned so far
  done: boolean;
}

// Facing order matches the reference Go solution: {-1,0},{0,1},{1,0},{0,-1}
export const DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0], // up
  [0, 1], // right
  [1, 0], // down
  [0, -1], // left
];
export const ARROW = ['↑', '→', '↓', '←'];

function record({ room, start }: RobotInput): Frame<RobotState>[] {
  const m = room.length;
  const n = room[0]!.length;
  const cleaned = Array.from({ length: m }, () => new Array<boolean>(n).fill(false));
  // Robot's true position/facing in the room — the algorithm only knows relative moves.
  let pos: [number, number] = [start[0], start[1]];
  let dir = 0;
  let count = 0;
  // What the algorithm itself knows: the offset of the current cell from the start.
  let offset: [number, number] = [0, 0];

  const { emit, frames } = createRecorder<RobotState>(() => ({
    room: room,
    cleaned: cleaned.map((r) => r.slice()),
    pos: [pos[0], pos[1]],
    offset: [offset[0], offset[1]],
    dir: dir,
    count: count,
    done: false,
  }));

  // Robot primitives the algorithm is allowed to use.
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

  emit(
    'INIT',
    `${m}×${n} room`,
    `Robot Room Cleaner: the robot starts facing up and can only move forward, turn, and clean — it never sees this map. DFS with backtracking enters every reachable open cell exactly once, calling its start cell (0, 0) and remembering visited cells as offsets from there.`,
    {},
  );

  // Visited set keyed by offsets from the start, exactly like the reference solution.
  const vis = new Set<string>();
  const cell = (r: number, c: number) => `(${start[0] + r}, ${start[1] + c})`;

  const dfs = (r: number, c: number, d: number) => {
    vis.add(`${r},${c}`);
    cleaned[start[0] + r]![start[1] + c] = true;
    count++;
    offset = [r, c];
    emit(
      'CLEAN',
      `clean offset (${r},${c})`,
      `Clean map cell ${cell(r, c)}, which the robot knows only as offset (${r}, ${c}) from its start, and add that offset to the visited set. Cells cleaned so far: ${count}. Now try the four headings, starting with the one it faces.`,
      {},
    );

    for (let i = 0; i < 4; i++) {
      const nd = (d + i) % 4;
      const nr = r + DIRS[nd]![0];
      const nc = c + DIRS[nd]![1];
      const key = `${nr},${nc}`;
      if (!vis.has(key)) {
        // The robot already faces nd: every earlier heading ended with one right turn.
        while (dir !== nd) turnRight();
        if (move()) {
          offset = [nr, nc];
          emit(
            'MOVE',
            `move ${ARROW[nd]}`,
            `Facing ${ARROW[nd]} from offset (${r}, ${c}), move() succeeds: the robot now stands on offset (${nr}, ${nc}), map cell ${cell(nr, nc)}, so recurse there.`,
            {},
          );
          dfs(nr, nc, nd);
          // Backtrack: turn around, step back to (r,c), restore facing.
          turnRight();
          turnRight();
          move();
          turnRight();
          turnRight();
          offset = [r, c];
          emit(
            'BACKTRACK',
            `back to offset (${r},${c})`,
            `Offset (${nr}, ${nc}) is finished: turn around, step back to offset (${r}, ${c}), and turn around again so the robot faces ${ARROW[nd]} exactly as before the call.`,
            {},
          );
        } else {
          emit(
            'WALL',
            `wall ${ARROW[nd]}`,
            `Facing ${ARROW[nd]} from offset (${r}, ${c}), move() returns false (a wall or the room edge), so the robot never left its cell.`,
            {},
          );
        }
      } else {
        emit(
          'SKIP',
          `skip ${ARROW[nd]}`,
          `Offset (${nr}, ${nc}), one step ${ARROW[nd]} from offset (${r}, ${c}), is already in the visited set, so the robot turns past it without calling move().`,
          {},
        );
      }
      // Rotate to scan the next relative direction.
      turnRight();
    }
  };

  dfs(0, 0, 0);

  emit(
    'DONE',
    `${count} cells cleaned`,
    `Every reachable open cell has been visited and cleaned. Total cells cleaned = ${count}.`,
    { done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<RobotState>) {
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
      {s.done && <RailResult label="total" value={s.count} tone="good" />}
    </>
  );
  return (
    <VizStage rail={rail}>
      <GridBoard grid={s.room} cellTone={cellTone} label={label!} active={s.pos} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<RobotState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="position" v={`(${s.pos[0]}, ${s.pos[1]})`} />
      <VizStatRow k="offset from start" v={`(${s.offset[0]}, ${s.offset[1]})`} />
      <VizStatRow k="facing" v={ARROW[s.dir]} />
      <VizStatRow k="cells cleaned" v={s.count} />
    </VizInspector>
  );
}

// Tiny known rooms (1 = open, 0 = wall). The robot starts at `start` facing up.
const R1: RobotInput = {
  room: [
    [1, 1, 1],
    [1, 0, 1],
    [1, 1, 1],
  ],
  start: [1, 0],
};
const R2: RobotInput = {
  room: [
    [1, 1, 0, 1],
    [1, 0, 0, 1],
    [1, 1, 1, 1],
  ],
  start: [2, 0],
};

export const manifestId = 'imp-13-robot-room-cleaner';
export const title = 'Robot Room Cleaner';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'r1', label: '3×3 ring · 8 open cells', value: R1 },
    { id: 'r2', label: '3×4 room · 9 open cells', value: R2 },
  ] satisfies SampleInput<RobotInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as RobotState | undefined;
    return { ok: true, label: `${s ? s.count : 0} cells cleaned` };
  },
};
