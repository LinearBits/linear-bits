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
  RailStack,
  RailResult,
} from '@linear-anim/runtime';

interface WordSearchIIInput {
  board: string[][];
  words: string[];
}

interface WordSearchIIState {
  board: string[][];
  /** Cells currently scarred with '#', in walk order. */
  path: [number, number][];
  cur: [number, number] | null;
  /** Letters spelled by the path: the trie node in hand. */
  prefix: string;
  words: string[];
  /** Words collected so far, in collection order. */
  found: string[];
  done: boolean;
}

interface TrieNode {
  children: Map<string, TrieNode>;
  /** The word ending here; cleared once collected, like the reference. */
  word: string;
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

function record({ board, words }: WordSearchIIInput): Frame<WordSearchIIState>[] {
  const m = board.length;
  const n = board[0]!.length;
  const root: TrieNode = { children: new Map(), word: '' };
  let letterNodes = 0;
  for (const w of words) {
    let node = root;
    for (const ch of w) {
      let next = node.children.get(ch);
      if (!next) {
        next = { children: new Map(), word: '' };
        node.children.set(ch, next);
        letterNodes += 1;
      }
      node = next;
    }
    node.word = w;
  }

  const onPath = new Set<string>();
  const path: [number, number][] = [];
  const found: string[] = [];
  let prefix = '';

  const { emit, frames } = createRecorder<WordSearchIIState>(() => ({
    board,
    path: path.map((p) => [p[0], p[1]] as [number, number]),
    cur: null,
    prefix,
    words,
    found: found.slice(),
    done: false,
  }));

  const list = (xs: string[]) => `[${xs.map((w) => `"${w}"`).join(', ')}]`;

  emit(
    'INIT',
    `${m}×${n} board · ${words.length} words`,
    `Build one trie from ${list(words)} (${letterNodes} letter nodes; a node stores its word where one ends). Then DFS from every cell holding a trie node: enter a cell only if its letter is a child of the node in hand, collect and clear any word stored there, mark the cell '#', try down, up, right and left, and write the letter back.`,
    { cur: null },
  );

  const dfs = (r: number, c: number, node: TrieNode) => {
    if (r < 0 || r >= m || c < 0 || c >= n) {
      emit('MISMATCH', 'off board', `(${r}, ${c}) is off the board — return.`, { cur: null });
      return;
    }
    if (onPath.has(key(r, c))) {
      emit(
        'MISMATCH',
        `(${r},${c}) is #`,
        `(${r}, ${c}) holds '#' — it is already on this path, so return.`,
        { cur: [r, c] },
      );
      return;
    }
    const ch = board[r]![c]!;
    const child = node.children.get(ch);
    const here = prefix === '' ? 'the root' : `node "${prefix}"`;
    if (!child) {
      emit(
        'MISMATCH',
        `no '${ch}' child`,
        `'${ch}' at (${r}, ${c}) is not a child of ${here} — no word continues "${prefix}${ch}", so return.`,
        { cur: [r, c] },
      );
      return;
    }
    prefix += ch;
    onPath.add(key(r, c));
    path.push([r, c]);
    emit(
      'MATCH',
      `node "${prefix}"`,
      `'${ch}' at (${r}, ${c}) is a child of ${here}: step in holding node "${prefix}" and mark the cell '#'.`,
      { cur: [r, c] },
    );
    if (child.word !== '') {
      const w = child.word;
      found.push(w);
      child.word = '';
      emit(
        'FOUND',
        `+"${w}"`,
        `Node "${prefix}" stores "${w}": collect it and clear the node so no other path reports it again (${found.length} found). The walk goes on — a longer word may hang below.`,
        { cur: [r, c] },
        'good',
      );
    } else if (found.includes(prefix)) {
      emit(
        'SKIP',
        `"${prefix}" cleared`,
        `Node "${prefix}" once stored "${prefix}", but it was collected and cleared earlier, so this path adds nothing.`,
        { cur: [r, c] },
      );
    }
    for (const [dr, dc] of DIRS) dfs(r + dr, c + dc, child);
    onPath.delete(key(r, c));
    path.pop();
    prefix = prefix.slice(0, -1);
    emit(
      'BACKTRACK',
      `undo (${r},${c})`,
      `All four neighbours of (${r}, ${c}) tried: write '${ch}' back and return to ${prefix === '' ? 'the scan of starting cells' : `node "${prefix}"`}.`,
      { cur: [r, c] },
    );
  };

  for (let r = 0; r < m; r++) {
    for (let c = 0; c < n; c++) {
      const ch = board[r]![c]!;
      if (!root.children.has(ch)) {
        // The reference still makes this call; it returns at the child lookup.
        emit(
          'SKIP',
          `start (${r},${c})`,
          `Launch at (${r}, ${c}): no word starts with '${ch}' (the root has no '${ch}' child), so this launch returns at once.`,
          { cur: [r, c] },
        );
        continue;
      }
      emit('TRY', `start (${r},${c})`, `Launch the walk at (${r}, ${c}) with the root in hand.`, {
        cur: [r, c],
      });
      dfs(r, c, root);
    }
  }

  const missing = words.filter((w, i) => w !== '' && !found.includes(w) && words.indexOf(w) === i);
  emit(
    'DONE',
    `${found.length} found`,
    `All ${m * n} launches done. Found ${list(found)}${missing.length ? `; ${list(missing)} never completed a path` : ''}.`,
    { cur: null, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<WordSearchIIState>) {
  const s = frame.state;
  const onPath = new Set(s.path.map(([r, c]) => key(r, c)));
  const cellTone = (r: number, c: number) => {
    if (s.cur && s.cur[0] === r && s.cur[1] === c) return 'active';
    if (onPath.has(key(r, c))) return 'path';
    return 'land';
  };
  const rail = (
    <>
      <RailGroup label="walk">
        <RailStat k="node" v={s.prefix ? `"${s.prefix}"` : 'root'} tone="accent" />
        <RailStat k="cell" v={s.cur ? `(${s.cur[0]},${s.cur[1]})` : '—'} />
      </RailGroup>
      <RailStack label="found" items={s.found} />
      {s.done && (
        <RailResult
          label="answer"
          value={`${s.found.length} found`}
          tone={s.found.length > 0 ? 'good' : 'bad'}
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

function Inspector({ frame }: InspectorProps<WordSearchIIState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="words" v={`[${s.words.join(', ')}]`} />
      <VizStatRow k="trie node" v={s.prefix || 'root'} />
      <VizStatRow k="cell" v={s.cur ? `(${s.cur[0]}, ${s.cur[1]})` : '—'} />
      <VizStatRow k="found" v={`[${s.found.join(', ')}]`} />
    </VizInspector>
  );
}

const BOARD: string[][] = [
  ['o', 'a', 'a', 'n'],
  ['e', 't', 'a', 'e'],
  ['i', 'h', 'k', 'r'],
  ['i', 'f', 'l', 'v'],
];

const I1: WordSearchIIInput = { board: BOARD, words: ['oath', 'pea', 'eat', 'rain'] };
const I2: WordSearchIIInput = { board: BOARD, words: ['oat', 'oath', 'at', 'tat'] };

export const manifestId = 'imp-45-word-search-ii';
export const title = 'Word Search II';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'i1', label: '4×4 · 2 of 4 found', value: I1 },
    {
      id: 'i2',
      label: '4×4 · 3 of 4 found',
      value: I2,
      hint: '["oat","oath","at"]: "at" can be spelled from either a beside the t but is reported once, "oath" hangs below "oat" so the walk keeps going after collecting "oat", and "tat" would need the only t twice.',
    },
  ] satisfies SampleInput<WordSearchIIInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as WordSearchIIState | undefined;
    const count = s?.found.length ?? 0;
    return { ok: count > 0, label: `${count} word${count === 1 ? '' : 's'} found` };
  },
};
