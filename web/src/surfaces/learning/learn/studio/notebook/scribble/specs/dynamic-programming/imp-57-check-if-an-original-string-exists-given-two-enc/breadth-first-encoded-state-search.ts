import type { GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/imp-57-check-if-an-original-string-exists-given-two-enc/breadth-first-encoded-state-searchPart2';

/*
 * Example (same as the reference): s1 = "b12", s2 = "b9c2" → true.
 * The Go variant, run instrumented — situations (i, j, diff) in queue order:
 *   take (0,0,0):   b = b                         → add (1,1,0)
 *   take (1,1,0):   A reads 1, A reads 12, B reads 9 → add (2,1,+1) (3,1,+12) (1,2,−9)
 *   take (2,1,+1):  A reads 2, B reads 9          → add (3,1,+3) (2,2,−8)
 *   take (3,1,+12): B reads 9                     → add (3,2,+3)
 *   take (1,2,−9):  A reads 1 → (2,2,−8) seen; A reads 12 → (3,2,+3) seen
 *   take (3,1,+3):  B reads 9                     → add (3,2,−6)
 *   take (2,2,−8):  A reads 2 → (3,2,−6) seen
 *   take (3,2,+3):  B's c fills a gap             → add (3,3,+2)
 *   take (3,2,−6):  B ahead, A used up            → nothing (dead end)
 *   take (3,3,+2):  B reads 2                     → add (3,4,0)
 *   take (3,4,0):   both used up, diff 0          → true
 * Grid: row = finger i on copy A (b, 1, 2, end), column = finger j on copy B
 * (b, 9, c, 2, end); a box holds the diff of each situation at those spots.
 */

const _ = '';

type Spot = [number, number, string];

/** The finger-spot map with these situations written in. */
const map = (...spots: Spot[]): SpecCell[][] => {
  const cells: SpecCell[][] = Array.from({ length: 4 }, () => [_, _, _, _, _]);
  for (const [r, c, v] of spots) cells[r]![c] = v;
  return cells;
};

const s00: Spot = [0, 0, '0'];
const s11: Spot = [1, 1, '0'];
const s21: Spot = [2, 1, '+1'];
const s12: Spot = [1, 2, '−9'];
const s22: Spot = [2, 2, '−8'];
const s33: Spot = [3, 3, '+2'];
const s34: Spot = [3, 4, '0'];

const fingers: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels'> = {
  kind: 'grid',
  rowLabels: ['b', '1', '2', 'end'],
  colLabels: ['b', '9', 'c', '2', 'end'],
};

const afterRound = map(s00, s11, s21, [3, 1, '12,3'], s12, s22, [3, 2, '+3']);
const final = map(s00, s11, s21, [3, 1, '12,3'], s12, s22, [3, 2, '3,−6'], s33, s34);

/** Ticks for situations already taken from the queue. */
const ticked = (...cells: [number, number][]) =>
  cells.map(([r, c]) => ({ r, c, tone: 'green' as const, style: 'done' as const }));

const take = (value: string) => ({ label: 'take', value, tone: 'orange' as const });
const waiting = (value: string) => ({ label: 'waiting', value, tone: 'blue' as const });

const spec: ScribbleSpec = {
  itemId: 'imp-57-check-if-an-original-string-exists-given-two-enc',
  solution: {
    approachId: 'breadth-first-encoded-state-search',
    label: 'Breadth-first encoded-state search',
    file: 'variants/breadth-first-encoded-state-search.go',
  },
  title: 'Two copies, checked with a queue',
  kicker: 'Try every reading side by side, with a queue and a list of what’s been seen',
  steps: [
    {
      id: 'story',
      label: 'Two lazy copies',
      title: 'Same word or not?',
      tone: 'teal',
      body: [
        'Two friends copied the same secret word, but both got lazy. Wherever they skipped letters, they wrote down **how many** they skipped.',
        'Copy A says [[blue|b12]]. Copy B says [[orange|b9c2]]. Could both be copies of the **same** word?',
      ],
      note: 'A number means “this many letters, I won’t say which”. Letters are real letters.',
      scene: {
        kind: 'story',
        headline: 'Could these be the same word?',
        props: [
          { icon: 'letters', label: 'Copy A', sub: 'b12', tone: 'blue' },
          { icon: 'letters', label: 'Copy B', sub: 'b9c2', tone: 'orange' },
          { icon: 'magnifier', label: 'Same word?', sub: 'true or false', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: try every reading side by side, using a queue.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One guess deep, or all side by side?',
      tone: 'pink',
      body: [
        'The main way follows **one** reading as far as it goes — like “1, then 2” — and backs up at a dead end, with a notebook of answered questions.',
        'This way never backs up. It keeps a [[green|queue]] of situations: take the oldest, try [[purple|every]] allowed move from it, and put each new situation at the back. A [[orange|seen list]] skips situations met before.',
      ],
      note: 'Both can end up visiting every (i, j, diff) — the same worst case. The queue just meets them in rounds.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to explore the readings',
        cards: [
          {
            title: 'Deep guess',
            lines: ['follow one reading deep', 'dead end? back up', 'notebook of answers'],
            value: 'one by one',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Queue of cases',
            lines: [
              'every move, all at once',
              'queue: first in, first out',
              'seen list: never twice',
            ],
            value: 'side by side',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
        footer: 'Here we follow the queue (a breadth-first search).',
      },
    },
    {
      id: 'situation',
      label: 'A situation',
      title: 'A situation is three numbers',
      tone: 'orange',
      body: [
        'Put finger [[blue|i]] on copy A and finger [[orange|j]] on copy B. [[purple|diff]] says how many hidden letters A is **ahead** of B. Those three numbers are one situation.',
        'A number pushes diff up (on A) or down (on B). A real letter fills one gap on the other side. When diff is 0, two real letters must match.',
      ],
      note: 'From one situation, every move that is allowed becomes a new situation — all of them, not just one.',
      scene: {
        kind: 'array',
        headline: 'diff = how far A is ahead',
        rows: [
          { label: 'copy A', values: ['b', '1', '2'] },
          { label: 'copy B', values: ['b', '9', 'c', '2'] },
        ],
        frames: [
          {
            hint: 'After matching b = b: finger i on the 1, finger j on the 9, diff 0. Situation (1, 1, 0).',
            pointers: [
              { at: 1, label: 'i', tone: 'blue' },
              { row: 1, at: 1, label: 'j', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'i', value: '1', tone: 'blue' },
              { label: 'j', value: '1', tone: 'orange' },
              { label: 'diff', value: '0', tone: 'purple' },
            ],
          },
          {
            hint: 'Three moves are allowed: A reads 1, A reads 12, or B reads 9. Each makes a new situation.',
            pointers: [
              { at: 1, label: 'i', tone: 'blue' },
              { row: 1, at: 1, label: 'j', tone: 'orange' },
            ],
            marks: [
              { from: 1, to: 2, tone: 'purple', style: 'bracket' },
              { from: 1, tone: 'purple', style: 'fill' },
              { row: 1, from: 1, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'read 1', value: '(2,1,+1)', tone: 'purple' },
              { label: 'read 12', value: '(3,1,+12)', tone: 'purple' },
              { label: 'B reads 9', value: '(1,2,−9)', tone: 'orange' },
            ],
            say: { text: 'all three join the queue', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk-1',
      label: 'First rounds',
      title: 'Take the oldest, add the new',
      tone: 'green',
      body: [
        'A map of finger spots: the **row** is where finger i is on copy A, the **column** is where finger j is on copy B. The number in a box is that situation’s [[purple|diff]].',
        'Each frame takes the [[orange|oldest]] waiting situation (shaded) and adds its new ones. Ringed boxes still wait in the queue; ticked boxes are done.',
      ],
      note: 'Two situations can share a box: same finger spots, different diff. “12,3” means +12 and +3.',
      scene: {
        ...fingers,
        headline: 'Row = finger i · column = finger j',
        cells: map(s00),
        frames: [
          {
            hint: 'Start: both fingers on the first b, diff 0. That one situation waits in the queue.',
            marks: [{ r: 0, c: 0, tone: 'blue', style: 'ring' }],
            board: [waiting('(0, 0, 0)')],
          },
          {
            hint: 'Take (0, 0, 0): diff is 0 and b = b, so both fingers step on. Add (1, 1, 0).',
            values: map(s00, s11),
            marks: [
              { r: 0, c: 0, tone: 'orange', style: 'fill' },
              { r: 1, c: 1, tone: 'blue', style: 'ring' },
            ],
            arrows: [{ from: [0, 0], to: [1, 1], tone: 'green', label: 'b = b' }],
            board: [take('(0, 0, 0)'), { label: 'adds', value: '1' }, waiting('1')],
          },
          {
            hint: 'Take (1, 1, 0): A reads 1 or 12, B reads 9. Three new situations join the back.',
            values: map(s00, s11, s21, [3, 1, '+12'], s12),
            marks: [
              ...ticked([0, 0]),
              { r: 1, c: 1, tone: 'orange', style: 'fill' },
              { r: 2, c: 1, tone: 'blue', style: 'ring' },
              { r: 3, c: 1, tone: 'blue', style: 'ring' },
              { r: 1, c: 2, tone: 'blue', style: 'ring' },
            ],
            arrows: [
              { from: [1, 1], to: [2, 1], tone: 'purple', label: 'read 1' },
              { from: [1, 1], to: [3, 1], tone: 'purple', label: 'read 12' },
              { from: [1, 1], to: [1, 2], tone: 'orange', label: 'read 9' },
            ],
            board: [take('(1, 1, 0)'), { label: 'adds', value: '3' }, waiting('3')],
          },
          {
            hint: 'Take (2, 1, +1): A reads 2 → (3, 1, +3); B reads 9 → (2, 2, −8).',
            values: map(s00, s11, s21, [3, 1, '12,3'], s12, s22),
            fresh: true,
            marks: [
              ...ticked([0, 0], [1, 1]),
              { r: 2, c: 1, tone: 'orange', style: 'fill' },
              { r: 3, c: 1, tone: 'blue', style: 'ring' },
              { r: 1, c: 2, tone: 'blue', style: 'ring' },
              { r: 2, c: 2, tone: 'blue', style: 'ring' },
            ],
            arrows: [
              { from: [2, 1], to: [3, 1], tone: 'purple', label: 'read 2' },
              { from: [2, 1], to: [2, 2], tone: 'orange', label: 'read 9' },
            ],
            board: [take('(2, 1, +1)'), { label: 'adds', value: '2' }, waiting('4')],
            say: { text: 'the box at end · 9 now holds +12 and +3', tone: 'faint' },
          },
          {
            hint: 'Take (3, 1, +12): copy A is used up; B reads 9 → diff 12 − 9 = 3. Add (3, 2, +3).',
            values: afterRound,
            marks: [
              ...ticked([0, 0], [1, 1], [2, 1]),
              { r: 3, c: 1, tone: 'orange', style: 'fill' },
              { r: 3, c: 1, tone: 'blue', style: 'ring' },
              { r: 1, c: 2, tone: 'blue', style: 'ring' },
              { r: 2, c: 2, tone: 'blue', style: 'ring' },
              { r: 3, c: 2, tone: 'blue', style: 'ring' },
            ],
            arrows: [{ from: [3, 1], to: [3, 2], tone: 'orange', label: 'read 9' }],
            board: [take('(3, 1, +12)'), { label: 'adds', value: '1' }, waiting('4')],
          },
          {
            hint: 'Take (1, 2, −9): A reads 1 → (2, 2, −8), A reads 12 → (3, 2, +3). Both seen: skip.',
            marks: [
              ...ticked([0, 0], [1, 1], [2, 1]),
              { r: 1, c: 2, tone: 'orange', style: 'fill' },
              { r: 3, c: 1, tone: 'blue', style: 'ring' },
              { r: 2, c: 2, tone: 'blue', style: 'ring' },
              { r: 3, c: 2, tone: 'blue', style: 'ring' },
            ],
            arrows: [
              { from: [1, 2], to: [2, 2], tone: 'red', label: 'seen' },
              { from: [1, 2], to: [3, 2], tone: 'red', label: 'seen' },
            ],
            board: [take('(1, 2, −9)'), { label: 'adds', value: '0', tone: 'red' }, waiting('3')],
            say: { text: 'already on the seen list: never twice', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'walk-2',
      label: 'To the corner',
      title: 'A dead end, then the corner',
      tone: 'purple',
      body: [
        'Three situations wait: (3, 1, +3), (2, 2, −8) and (3, 2, +3). Watch one reach a [[red|dead end]] — B is ahead, but copy A has nothing left to give.',
        'The goal is the bottom-right box: both copies used up. Only diff [[pink|0]] there means the same word.',
      ],
      note: 'A real c on copy B can only fill a gap A is owed — so it needs diff above 0.',
      scene: {
        ...fingers,
        headline: 'Row = finger i · column = finger j',
        cells: afterRound,
        frames: [
          {
            hint: 'Where we left off: five situations taken, three waiting (ringed).',
            marks: [
              ...ticked([0, 0], [1, 1], [2, 1], [1, 2]),
              { r: 3, c: 1, tone: 'blue', style: 'ring' },
              { r: 2, c: 2, tone: 'blue', style: 'ring' },
              { r: 3, c: 2, tone: 'blue', style: 'ring' },
            ],
            board: [waiting('3')],
          },
          {
            hint: 'Take (3, 1, +3): A is used up; B reads 9 → diff 3 − 9 = −6. Add (3, 2, −6).',
            values: map(s00, s11, s21, [3, 1, '12,3'], s12, s22, [3, 2, '3,−6']),
            fresh: true,
            marks: [
              ...ticked([0, 0], [1, 1], [2, 1], [1, 2]),
              { r: 3, c: 1, tone: 'orange', style: 'fill' },
              { r: 2, c: 2, tone: 'blue', style: 'ring' },
              { r: 3, c: 2, tone: 'blue', style: 'ring' },
            ],
            arrows: [{ from: [3, 1], to: [3, 2], tone: 'orange', label: 'read 9' }],
            board: [take('(3, 1, +3)'), { label: 'adds', value: '1' }, waiting('3')],
          },
          {
            hint: 'Take (2, 2, −8): A reads 2 → (3, 2, −6), already seen. c can’t help: B is ahead.',
            marks: [
              ...ticked([0, 0], [1, 1], [2, 1], [1, 2], [3, 1]),
              { r: 2, c: 2, tone: 'orange', style: 'fill' },
              { r: 3, c: 2, tone: 'blue', style: 'ring' },
            ],
            arrows: [{ from: [2, 2], to: [3, 2], tone: 'red', label: 'seen' }],
            board: [take('(2, 2, −8)'), { label: 'adds', value: '0', tone: 'red' }, waiting('2')],
          },
          {
            hint: 'Take (3, 2, +3): A is 3 ahead and B shows a real c. c fills one gap: add (3, 3, +2).',
            values: map(s00, s11, s21, [3, 1, '12,3'], s12, s22, [3, 2, '3,−6'], s33),
            marks: [
              ...ticked([0, 0], [1, 1], [2, 1], [1, 2], [3, 1], [2, 2]),
              { r: 3, c: 2, tone: 'orange', style: 'fill' },
              { r: 3, c: 2, tone: 'blue', style: 'ring' },
              { r: 3, c: 3, tone: 'blue', style: 'ring' },
            ],
            arrows: [{ from: [3, 2], to: [3, 3], tone: 'green', label: 'c fills' }],
            board: [take('(3, 2, +3)'), { label: 'adds', value: '1' }, waiting('2')],
          },
          {
            hint: 'Take (3, 2, −6): B is 6 ahead, but copy A is used up. Nothing can fill. Dead end.',
            marks: [
              ...ticked([0, 0], [1, 1], [2, 1], [1, 2], [3, 1], [2, 2]),
              { r: 3, c: 2, tone: 'red', style: 'fill' },
              { r: 3, c: 3, tone: 'blue', style: 'ring' },
            ],
            board: [take('(3, 2, −6)'), { label: 'adds', value: '0', tone: 'red' }, waiting('1')],
            say: { text: 'dead end: nothing on A to match B’s 6 letters', tone: 'red' },
          },
          {
            hint: 'Take (3, 3, +2): B reads 2 → diff 2 − 2 = 0. Add (3, 4, 0): both copies used up!',
            values: final,
            marks: [
              ...ticked([0, 0], [1, 1], [2, 1], [1, 2], [3, 1], [2, 2], [3, 2]),
              { r: 3, c: 3, tone: 'orange', style: 'fill' },
              { r: 3, c: 4, tone: 'blue', style: 'ring' },
            ],
            arrows: [{ from: [3, 3], to: [3, 4], tone: 'orange', label: 'read 2' }],
            board: [take('(3, 3, +2)'), { label: 'adds', value: '1' }, waiting('1')],
          },
          {
            hint: 'Take (3, 4, 0): both fingers at the end and diff is 0. Same word — return true!',
            marks: [
              ...ticked([0, 0], [1, 1], [2, 1], [1, 2], [3, 1], [2, 2], [3, 2], [3, 3]),
              { r: 3, c: 4, tone: 'pink', style: 'fill' },
              { r: 3, c: 4, tone: 'pink', style: 'ring' },
            ],
            board: [take('(3, 4, 0)'), { label: 'result', value: 'true', tone: 'pink' }],
            say: { text: 'return true', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'The queue reached [[pink|both ends with diff 0]], so the answer is **true**: a 13-letter word starting with b, with c as its 11th letter, fits both copies.',
        'The “1, then 2” reading only led to dead ends — but nothing had to back up. The “12” reading was being tried at the same time.',
      ],
      note: 'Answer: true. 11 situations taken from the queue; 3 repeats skipped by the seen list.',
      scene: {
        ...fingers,
        headline: 'The chain of situations that worked',
        cells: final,
        frames: [
          {
            hint: 'b = b, A reads 12 (+12), B reads 9 (+3), c fills a gap (+2), B reads 2 (0).',
            path: {
              cells: [
                [0, 0],
                [1, 1],
                [3, 1],
                [3, 2],
                [3, 3],
                [3, 4],
              ],
              tone: 'teal',
            },
            marks: [{ r: 3, c: 4, tone: 'pink', style: 'ring' }],
            board: [{ label: 'answer', value: 'true', tone: 'pink' }],
            say: { text: 'b + 12 hidden = b + 9 hidden + c + 2 hidden', tone: 'green' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
