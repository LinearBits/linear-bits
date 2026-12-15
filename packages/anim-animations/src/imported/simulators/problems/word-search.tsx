import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { createRecorder } from '@linear-anim/runtime';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailGroup,
  RailStat,
  RailStack,
  RailResult,
} from '@linear-anim/runtime';

interface WordSearchInput {
  board: string[][];
  word: string;
}

interface WordSearchState {
  board: string[][];
  /** Cells currently on the DFS path, in match order. */
  path: [number, number][];
  /** Cell the algorithm is looking at right now. */
  cur: [number, number] | null;
  /** How many characters of `word` are matched along the current path. */
  matched: number;
  word: string;
  found: boolean;
  done: boolean;
}

const DIRS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function key(r: number, c: number): string {
  return `${r},${c}`;
}

function record({ board, word }: WordSearchInput): Frame<WordSearchState>[] {
  const m = board.length;
  const n = board[0]!.length;
  const onPath = new Set<string>();
  const path: [number, number][] = [];
  let found = false;

  const { emit, frames } = createRecorder<WordSearchState>(() => ({
    board,
    path: path.map((p) => [p[0], p[1]] as [number, number]),
    cur: null,
    matched: path.length,
    word,
    found,
    done: false,
  }));

  const snap = (
    type: string,
    note: string,
    caption: string,
    cur: [number, number] | null,
    done = false,
    tone?: 'good' | 'bad',
  ) => emit(type, note, caption, { cur, done }, tone);

  snap(
    'INIT',
    `${m}×${n} board · "${word}"`,
    `Look for "${word}" by stepping cell to cell (up/down/left/right) without reusing a cell. DFS from every starting cell: a call whose index has reached len(word) succeeds at once; otherwise, if board[r][c] equals word[idx], mark it '#', recurse down, up, right and left, then write the letter back.`,
    null,
  );

  const dfs = (r: number, c: number, idx: number): boolean => {
    // Same order as the reference: the success test runs before the bounds test.
    if (idx === word.length) {
      found = true;
      const last = path[path.length - 1] ?? null;
      snap(
        'FOUND',
        'word complete',
        `idx = ${idx} = len(word): all ${word.length} letter${word.length === 1 ? '' : 's'} of "${word}" matched along this path, so this call returns true before it even checks (${r}, ${c}).`,
        last ? [last[0], last[1]] : null,
        false,
        'good',
      );
      return true;
    }
    if (r < 0 || r >= m || c < 0 || c >= n) {
      snap(
        'MISMATCH',
        'off board',
        `Step off the board (${r}, ${c}) — out of bounds, so this path fails.`,
        null,
      );
      return false;
    }
    if (onPath.has(key(r, c))) {
      snap(
        'MISMATCH',
        `(${r},${c}) reused`,
        `Cell (${r}, ${c}) is already on the current path — it holds the '#' mark, so it cannot match '${word[idx]}' and this path fails.`,
        [r, c],
      );
      return false;
    }
    const ch = board[r]![c];
    const need = word[idx];
    if (ch !== need) {
      snap(
        'MISMATCH',
        `'${ch}' ≠ '${need}'`,
        `At (${r}, ${c}) the letter is '${ch}', but we need '${need}' (position ${idx}). Mismatch — prune this branch.`,
        [r, c],
      );
      return false;
    }

    onPath.add(key(r, c));
    path.push([r, c]);
    snap(
      'MATCH',
      `'${ch}' == '${need}'`,
      `At (${r}, ${c}) the letter '${ch}' matches '${need}' (position ${idx}). Mark it '#' and try its neighbours for position ${idx + 1} — ${idx + 1}/${word.length} letters matched.`,
      [r, c],
    );

    for (const [dr, dc] of DIRS) {
      if (dfs(r + dr, c + dc, idx + 1)) {
        return true;
      }
    }

    onPath.delete(key(r, c));
    path.pop();
    snap(
      'BACKTRACK',
      `undo (${r},${c})`,
      `No neighbour of (${r}, ${c}) continued "${word}" past '${ch}'. Backtrack: write '${ch}' back into (${r}, ${c}) and return to ${idx === 0 ? 'the scan for the next starting cell' : `the cell that matched position ${idx - 1}`}.`,
      [r, c],
    );
    return false;
  };

  let answer = false;
  outer: for (let r = 0; r < m; r++) {
    for (let c = 0; c < n; c++) {
      if (board[r]![c] === word[0]) {
        snap(
          'TRY',
          `start (${r},${c})`,
          `Try starting the search at (${r}, ${c}) — its letter '${board[r]![c]}' matches the first letter '${word[0]}'.`,
          [r, c],
        );
      }
      if (dfs(r, c, 0)) {
        answer = true;
        break outer;
      }
    }
  }

  snap(
    'DONE',
    answer ? 'found' : 'not found',
    answer
      ? `Search complete — "${word}" is present in the board (each '#' is written back as the calls return). Answer = true.`
      : `Every starting cell exhausted without spelling "${word}". Answer = false.`,
    null,
    true,
    answer ? 'good' : 'bad',
  );
  return frames;
}

function View({ frame }: PluginViewProps<WordSearchState>) {
  const s = frame.state;
  const onPath = new Set(s.path.map(([r, c]) => key(r, c)));
  const cellTone = (r: number, c: number) => {
    if (s.cur && s.cur[0] === r && s.cur[1] === c) return 'active';
    if (onPath.has(key(r, c))) return 'path';
    return 'land';
  };
  const pathItems = s.path.map(([r, c]) => `(${r},${c})`);
  const rail = (
    <>
      <RailGroup label="scan">
        <RailStat k="word" v={s.word} />
        <RailStat k="matched" v={`${s.matched}/${s.word.length}`} tone="accent" />
        <RailStat k="cell" v={s.cur ? `(${s.cur[0]},${s.cur[1]})` : '—'} />
      </RailGroup>
      <RailStack label="path" items={pathItems} />
      {s.done && (
        <RailResult
          label="found"
          value={s.found ? 'true' : 'false'}
          tone={s.found ? 'good' : 'bad'}
        />
      )}
    </>
  );
  return (
    <VizStage rail={rail}>
      <GridBoard grid={s.board} cellTone={cellTone} active={s.cur} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<WordSearchState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="cell" v={s.cur ? `(${s.cur[0]}, ${s.cur[1]})` : '—'} />
      <VizStatRow k="matched" v={`${s.matched}/${s.word.length}`} />
      <VizStatRow k="path" v={s.path.map(([r, c]) => `(${r},${c})`).join(' → ') || '—'} />
      <VizStatRow k="found" v={s.found ? 'true' : 'false'} />
    </VizInspector>
  );
}

const BOARD: string[][] = [
  ['A', 'B', 'C', 'E'],
  ['S', 'F', 'C', 'S'],
  ['A', 'D', 'E', 'E'],
];

const W1: WordSearchInput = { board: BOARD, word: 'ABCCED' };
const W2: WordSearchInput = { board: BOARD, word: 'ABCB' };
const W3: WordSearchInput = {
  board: [
    ['A', 'B'],
    ['A', 'A'],
  ],
  word: 'AAB',
};
const W4: WordSearchInput = { board: [['A']], word: 'A' };

export const manifestId = 'imp-44-word-search';
export const title = 'Word Search';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'w1', label: '"ABCCED" · true', value: W1 },
    { id: 'w2', label: '"ABCB" · false', value: W2 },
    {
      id: 'w3',
      label: '"AAB" on [[A,B],[A,A]] · true',
      value: W3,
      hint: 'true: (1,0) → (0,0) → (0,1) spells AAB. The first launch at (0,0) fails after marking (0,0) and (1,0), so a search that never writes the letters back answers false here.',
    },
    {
      id: 'w4',
      label: '"A" on [[A]] · true',
      value: W4,
      hint: 'true: the only cell matches, and every neighbour is off the board, so the idx == len(word) test must run before the bounds test.',
    },
  ] satisfies SampleInput<WordSearchInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as WordSearchState | undefined;
    const ok = !!s?.found;
    return { ok, label: ok ? 'word found' : 'not found' };
  },
};
