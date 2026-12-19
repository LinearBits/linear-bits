import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';

interface CrosswordInput {
  // Each row is a string; ' ' = empty cell (wildcard), '#' = blocked, letters = fixed.
  board: string[];
  word: string;
}

interface Cell {
  r: number;
  c: number;
}

interface CrosswordState {
  board: string[][];
  word: string;
  // Cells currently collected into the active segment.
  seg: Cell[];
  // Cell the scan head is on right now (or null).
  active: [number, number] | null;
  // Orientation being scanned.
  axis: 'row' | 'col' | null;
  // Per-letter result of the match attempt being explained (parallel to seg).
  fwdOk: boolean | null;
  bwdOk: boolean | null;
  // Cells of the winning placement, once found.
  placed: Cell[];
  result: boolean | null;
  done: boolean;
}

function record({ board: rows, word }: CrosswordInput): Frame<CrosswordState>[] {
  const board: string[][] = rows.map((row) => row.split(''));
  const m = board.length;
  const n = board[0]?.length ?? 0;
  const wLen = word.length;
  const { emit, frames } = createPrepRecorder<CrosswordState>(() => ({
    board,
    word,
    seg: [],
    active: null,
    axis: null,
    fwdOk: null,
    bwdOk: null,
    placed: [],
    result: null,
    done: false,
  }));

  // Tries a collected segment against `word`; returns the matching orientation or null.
  const tryMatch = (seg: Cell[], axis: 'row' | 'col'): 'fwd' | 'bwd' | null => {
    if (seg.length !== wLen) {
      if (seg.length > 0) {
        emit(
          'REJECT',
          `len ${seg.length}≠${wLen}`,
          `This run of open cells has length ${seg.length}, but the word "${word}" needs exactly ${wLen}. A word must fill a whole slot wall-to-wall, so skip this segment.`,
          { seg: seg.slice(), axis, active: null },
        );
      }
      return null;
    }
    let fwd = true;
    let bwd = true;
    for (let i = 0; i < wLen; i++) {
      const ch = board[seg[i]!.r]![seg[i]!.c];
      if (ch !== ' ' && ch !== word[i]!) fwd = false;
      if (ch !== ' ' && ch !== word[wLen - 1 - i]!) bwd = false;
    }
    emit(
      'TEST',
      `${fwd ? 'fwd' : '—'}/${bwd ? 'bwd' : '—'}`,
      `Found a slot of length ${wLen}. Try the word both ways: forward "${word}" ${fwd ? 'fits' : 'clashes'}, reversed "${word.split('').reverse().join('')}" ${bwd ? 'fits' : 'clashes'} (a blank ' ' matches anything, a letter must match exactly).`,
      { seg: seg.slice(), axis, fwdOk: fwd, bwdOk: bwd, active: null },
      fwd || bwd ? 'good' : undefined,
    );
    if (fwd) return 'fwd';
    if (bwd) return 'bwd';
    return null;
  };

  emit(
    'INIT',
    `word=${word}`,
    'A slot is the open cells between walls. It fits only when its length equals the word and every cell is blank or the matching letter, forward or backward.',
    {},
  );

  // --- Rows ---
  for (let i = 0; i < m; i++) {
    let seg: Cell[] = [];
    for (let j = 0; j <= n; j++) {
      if (j < n && board[i]![j] !== '#') {
        seg.push({ r: i, c: j });
        emit(
          'EXTEND',
          `row ${i} +(${i},${j})`,
          `Scanning row ${i}: cell (${i},${j}) ${board[i]![j] === ' ' ? 'is blank' : `holds '${board[i]![j]}'`} (not a wall), so it joins the current open segment, now length ${seg.length}.`,
          { seg: seg.slice(), axis: 'row', active: [i, j] },
        );
      } else {
        const hit = tryMatch(seg, 'row');
        if (hit) {
          const placed = seg.slice();
          emit(
            'PLACE',
            `row ${i} ${hit}`,
            `"${word}" fits this horizontal slot in row ${i} (${hit === 'bwd' ? 'reading right-to-left' : 'left-to-right'}). The word can be placed — return true.`,
            { seg: placed, placed, axis: 'row', result: true, done: true },
            'good',
          );
          return frames;
        }
        seg = [];
      }
    }
  }

  // --- Columns ---
  for (let j = 0; j < n; j++) {
    let seg: Cell[] = [];
    for (let i = 0; i <= m; i++) {
      if (i < m && board[i]![j] !== '#') {
        seg.push({ r: i, c: j });
        emit(
          'EXTEND',
          `col ${j} +(${i},${j})`,
          `Scanning column ${j}: cell (${i},${j}) ${board[i]![j] === ' ' ? 'is blank' : `holds '${board[i]![j]}'`} (not a wall), so it joins the current vertical segment, now length ${seg.length}.`,
          { seg: seg.slice(), axis: 'col', active: [i, j] },
        );
      } else {
        const hit = tryMatch(seg, 'col');
        if (hit) {
          const placed = seg.slice();
          emit(
            'PLACE',
            `col ${j} ${hit}`,
            `"${word}" fits this vertical slot in column ${j} (${hit === 'bwd' ? 'reading bottom-to-top' : 'top-to-bottom'}). The word can be placed — return true.`,
            { seg: placed, placed, axis: 'col', result: true, done: true },
            'good',
          );
          return frames;
        }
        seg = [];
      }
    }
  }

  emit(
    'DONE',
    'no fit',
    `Every horizontal and vertical slot was tried — none accept "${word}" in either direction. The word cannot be placed, so return false.`,
    { result: false, done: true },
    'bad',
  );
  return frames;
}

function inSeg(seg: { r: number; c: number }[], r: number, c: number) {
  return seg.some((cell) => cell.r === r && cell.c === c);
}

function View({ frame }: PluginViewProps<CrosswordState>) {
  const s = frame.state;
  const display: string[][] = s.board.map((row) => row.map((ch) => (ch === ' ' ? '·' : ch)));
  const tone = (r: number, c: number) => {
    if (inSeg(s.placed, r, c)) return 'path';
    if (s.board[r]![c] === '#') return 'water';
    if (inSeg(s.seg, r, c)) return 'fill';
    return 'land';
  };
  const reversed = s.word.split('').reverse().join('');
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        word = <span className="font-mono text-ink">{s.word}</span>
        {s.axis && !s.done && (
          <>
            {' · scanning '}
            <span className="font-mono text-ink">{s.axis === 'row' ? 'rows →' : 'cols ↓'}</span>
          </>
        )}
      </div>
      <GridBoard grid={display} cellTone={tone} active={s.active} />
      {(s.fwdOk !== null || s.bwdOk !== null) && !s.done && (
        <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
          fwd "{s.word}" {s.fwdOk ? '✓' : '✗'} · bwd "{reversed}" {s.bwdOk ? '✓' : '✗'}
        </div>
      )}
      {s.result !== null && (
        <div className={cn('mt-1 font-mono', vizText.base, s.result ? 'text-good' : 'text-ink2')}>
          → {s.result ? 'true (placeable)' : 'false (no fit)'}
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<CrosswordState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="word" v={s.word} />
      <VizStatRow k="|word|" v={s.word.length} />
      <VizStatRow k="axis" v={s.axis ?? '—'} />
      <VizStatRow k="head" v={s.active ? `(${s.active[0]!},${s.active[1]!})` : '—'} />
      <VizStatRow k="segment len" v={s.seg.length} />
      <VizStatRow
        k="fwd / bwd"
        v={s.fwdOk === null ? '—' : `${s.fwdOk ? '✓' : '✗'} / ${s.bwdOk ? '✓' : '✗'}`}
      />
      <VizStatRow k="result" v={s.result === null ? '…' : s.result ? 'true' : 'false'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-matrices-check-if-word-can-be-placed-in-crossword';
export const title = 'Check if Word Can Be Placed In Crossword';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The board is "#  " / "  c" / "  #" and the word is "abc". Can the word be placed?',
    choices: [
      { label: 'Yes. Row 1 is "  c", which matches "abc" left to right', correct: true },
      { label: 'No. Row 0 is only two open cells' },
      { label: 'No. The letter c blocks the slot' },
      { label: 'Yes, on row 0, because blanks match any letter' },
    ],
    explain:
      'A word must fill a whole slot. Row 0 is length 2. Row 1 is length 3, and the fixed c matches the last letter.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'Row 0 of that board was rejected for "abc". What is tested next?',
    choices: [
      { label: 'Row 1: blank, blank, c matches "abc" left to right', correct: true },
      { label: 'Stop and return false' },
      { label: 'Column 0, before the remaining rows' },
      { label: 'Row 1 right to left, which rejects the c' },
    ],
    explain:
      'Rows are scanned before columns. The first exact-length slot that matches either direction returns true.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt:
      'The board is "#t#" / "# #" / "#c#" and the word is "cat". Column 1 reads t, blank, c. What fits?',
    choices: [
      { label: 'The reverse "tac". Forward "cat" clashes, so the answer is true', correct: true },
      { label: 'Nothing. Every row slot has length 1, so the answer is false' },
      { label: 'Nothing. t does not start "cat"' },
      { label: '"cat" across the walls in row 0' },
    ],
    explain:
      'A slot is tried forward and backward. Down the column, "tac" matches t, the blank, and c.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The only slot is "t a" and the word is "cat". Fixed letters are treated as blanks. What is missed?',
    choices: [
      {
        label: 'Both directions clash: "cat" fails on t, and "tac" fails on the final a',
        correct: true,
      },
      { label: 'Nothing. The answer is true because the middle cell is blank' },
      { label: 'The reverse "tac" fits, so the answer is true' },
      { label: 'The slot is too short, so the answer is false for that reason' },
    ],
    explain: 'A fixed letter must match that position. Forward, t is not c. Backward, a is not c.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Every row and column is split at walls, and one line is kept at a time. What is the cost?',
    choices: [
      { label: 'O(m·n) time and O(max(m,n)) space', correct: true },
      { label: 'Exponential time — every subset of cells is tried' },
      { label: 'O(m·n) time and O(m·n) extra space — the board is copied' },
      { label: 'O(m + n) time — only the borders are scanned' },
    ],
    explain:
      'Each cell is visited a constant number of times. The open segment is at most one row or one column long.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'cw1',
      label: '"abc" fits row 1 left to right',
      value: { board: ['#  ', '  c', '  #'], word: 'abc' },
    },
    {
      id: 'cw2',
      label: '"ac" finds no two-cell slot',
      value: { board: ['# #', '   ', '# #'], word: 'ac' },
    },
    {
      id: 'cw3',
      label: '"cat" fits column 1 bottom to top',
      value: { board: ['#t#', '# #', '#c#'], word: 'cat' },
      hint: 'Expected true: every row slot has length 1, and column 1 reads t, blank, c from the top, which clashes with "cat" but matches the reversed word "tac". Checking only rows, or only the forward direction, wrongly returns false.',
    },
    {
      id: 'cw4',
      label: '"cat" clashes with the letters in "t a"',
      value: { board: ['t a'], word: 'cat' },
      hint: 'Expected false: the only three-cell slot is row 0. Forward, t clashes with c; reversed ("tac"), t fits but a clashes with c. Treating pre-filled letters as blanks would wrongly return true.',
    },
  ] satisfies SampleInput<CrosswordInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CrosswordState | undefined;
    const ok = s?.result === true;
    return { ok, label: ok ? 'true (placeable)' : 'false (no fit)' };
  },
};
