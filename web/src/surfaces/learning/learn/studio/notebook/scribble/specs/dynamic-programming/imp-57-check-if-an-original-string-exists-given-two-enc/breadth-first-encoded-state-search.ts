import type { GridScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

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
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'An encodedState is one situation. queue is the waiting line, read with head instead of removing from the front; seen is the seen list.',
      ],
      note: 'Unlike the main way, every “if” here can fire for the same situation: all moves are tried.',
      scene: {
        kind: 'code',
        code: "type encodedState struct {\n\tfirstIndex  int\n\tsecondIndex int\n\tdifference  int\n}\n\nfunc possiblyEquals(s1 string, s2 string) bool {\n\tqueue := []encodedState{{}}\n\tseen := map[encodedState]bool{{}: true}\n\tenqueue := func(state encodedState) {\n\t\tif !seen[state] {\n\t\t\tseen[state] = true\n\t\t\tqueue = append(queue, state)\n\t\t}\n\t}\n\tfor head := 0; head < len(queue); head++ {\n\t\tstate := queue[head]\n\t\tif state.firstIndex == len(s1) && state.secondIndex == len(s2) {\n\t\t\tif state.difference == 0 {\n\t\t\t\treturn true\n\t\t\t}\n\t\t\tcontinue\n\t\t}\n\t\tif state.firstIndex < len(s1) && s1[state.firstIndex] >= '0' && s1[state.firstIndex] <= '9' {\n\t\t\tvalue := 0\n\t\t\tfor index := state.firstIndex; index < len(s1) && s1[index] >= '0' && s1[index] <= '9'; index++ {\n\t\t\t\tvalue = value*10 + int(s1[index]-'0')\n\t\t\t\tenqueue(encodedState{index + 1, state.secondIndex, state.difference + value})\n\t\t\t}\n\t\t}\n\t\tif state.secondIndex < len(s2) && s2[state.secondIndex] >= '0' && s2[state.secondIndex] <= '9' {\n\t\t\tvalue := 0\n\t\t\tfor index := state.secondIndex; index < len(s2) && s2[index] >= '0' && s2[index] <= '9'; index++ {\n\t\t\t\tvalue = value*10 + int(s2[index]-'0')\n\t\t\t\tenqueue(encodedState{state.firstIndex, index + 1, state.difference - value})\n\t\t\t}\n\t\t}\n\t\tif state.difference > 0 && state.secondIndex < len(s2) && s2[state.secondIndex] >= 'a' && s2[state.secondIndex] <= 'z' {\n\t\t\tenqueue(encodedState{state.firstIndex, state.secondIndex + 1, state.difference - 1})\n\t\t}\n\t\tif state.difference < 0 && state.firstIndex < len(s1) && s1[state.firstIndex] >= 'a' && s1[state.firstIndex] <= 'z' {\n\t\t\tenqueue(encodedState{state.firstIndex + 1, state.secondIndex, state.difference + 1})\n\t\t}\n\t\tif state.difference == 0 && state.firstIndex < len(s1) && state.secondIndex < len(s2) &&\n\t\t\ts1[state.firstIndex] >= 'a' && s1[state.firstIndex] <= 'z' &&\n\t\t\ts2[state.secondIndex] >= 'a' && s2[state.secondIndex] <= 'z' &&\n\t\t\ts1[state.firstIndex] == s2[state.secondIndex] {\n\t\t\tenqueue(encodedState{state.firstIndex + 1, state.secondIndex + 1, 0})\n\t\t}\n\t}\n\treturn false\n}\n",
        notes: [
          {
            match: 'type encodedState struct',
            note: 'a situation: finger i, finger j, diff',
            tone: 'purple',
            role: 'setup',
            why: 'Three numbers say everything about where we are, so a whole reading-in-progress fits in one small struct the map can key on.',
          },
          {
            match: 'queue := []encodedState{{}}',
            note: 'the queue starts with (0, 0, 0)',
            tone: 'blue',
            role: 'setup',
            why: 'Both fingers on the first character, nobody ahead: the one situation we know is real before reading anything.',
          },
          {
            match: 'seen := map[encodedState]bool{{}: true}',
            note: 'the seen list',
            tone: 'orange',
            role: 'setup',
            why: 'Different cuts reach the same situation — (2,2,−8) is reached twice — so the list stops us exploring it again.',
          },
          {
            match: 'enqueue := func(state encodedState)',
            note: 'one helper for every new situation',
            tone: 'orange',
            role: 'setup',
            why: 'Five different moves add situations; one helper makes sure each goes through the seen check the same way.',
          },
          {
            match: 'if !seen[state]',
            note: 'new? put it on the list and queue it',
            tone: 'orange',
            role: 'compare',
            why: 'Only a never-seen situation is worth a queue slot; a repeat would redo work already waiting in line.',
          },
          {
            match: 'seen[state] = true',
            note: 'tick it off now',
            tone: 'orange',
            role: 'store',
            why: 'Marking at add time, not at take time, means a situation can never sit in the queue twice.',
          },
          {
            match: 'queue = append(queue, state)',
            note: 'join the back of the line',
            tone: 'blue',
            role: 'push',
            why: 'New situations wait behind older ones, so the search spreads out one step at a time.',
          },
          {
            match: 'for head := 0; head < len(queue); head++',
            note: 'take situations oldest first',
            tone: 'blue',
            role: 'loop',
            why: 'A moving head index is the queue front — cheaper than slicing, and the loop ends by itself once nothing new is added.',
          },
          {
            match: 'state := queue[head]',
            note: 'the situation we look at now',
            tone: 'blue',
            role: 'pop',
            why: 'Reading the slot at head is "take from the front"; the slice keeps it so the seen map stays the only memory.',
          },
          {
            match: 'if state.firstIndex == len(s1) && state.secondIndex == len(s2)',
            note: 'both copies used up…',
            tone: 'pink',
            role: 'guard',
            why: 'With both fingers at the end there is nothing left to read, so this situation either wins or is a dead end.',
          },
          {
            match: 'if state.difference == 0',
            note: '…and level: same word!',
            tone: 'pink',
            role: 'compare',
            why: 'Diff 0 means neither copy still owes letters — like (3,4,0) on b12 / b9c2 — so one original word fits both.',
          },
          {
            match: 'return true',
            note: 'both copies read the same word',
            tone: 'pink',
            role: 'result',
            why: 'Situation (3,4,0) on b12 / b9c2: both copies used up and nobody owes letters, so one original word fits both — [[pink|true]].',
          },
          {
            match: 'continue',
            note: 'used up but not level: dead end',
            tone: 'red',
            role: 'guard',
            why: 'Nothing is left to read but one copy still owes letters, so no move from here can fix it.',
          },
          {
            match: "if state.firstIndex < len(s1) && s1[state.firstIndex] >= '0'",
            note: 'A shows digits: try every cut',
            tone: 'purple',
            role: 'branch',
            why: 'A run like "12" can mean 1 then 2, or twelve — every cut is a different reading, so each becomes its own situation.',
          },
          {
            match: 'value := 0',
            note: 'the number being built from A',
            tone: 'purple',
            role: 'setup',
            why: 'Each cut reads one more digit than the last, so the number grows from 0 as the index moves right.',
          },
          {
            match: 'for index := state.firstIndex;',
            note: 'stretch the cut one digit at a time',
            tone: 'purple',
            role: 'loop',
            why: 'The loop stops at the first letter: a digit run is all the cuts there are to try.',
          },
          {
            match: "value = value*10 + int(s1[index]-'0')",
            note: 'one more digit: 1, then 12',
            tone: 'purple',
            role: 'update',
            why: 'Times ten and add is how a written number grows: 1 becomes 12 when the 2 joins.',
          },
          {
            match: 'enqueue(encodedState{index + 1, state.secondIndex, state.difference + value})',
            note: 'A jumps ahead: diff + number',
            tone: 'purple',
            role: 'push',
            why: 'A skips that many letters, so it is now ahead of B by the number — the diff remembers it instead of spelling letters out.',
          },
          {
            match: "if state.secondIndex < len(s2) && s2[state.secondIndex] >= '0'",
            note: 'B shows digits too: try those cuts',
            tone: 'orange',
            role: 'branch',
            why: 'Copy B can skip letters too, like the 9 in b9c2; both copies are tried from the same situation.',
          },
          {
            match: 'value := 0',
            note: 'the number being built from B',
            tone: 'orange',
            role: 'setup',
            why: 'A fresh number for B’s run, independent of whatever A read.',
          },
          {
            match: 'for index := state.secondIndex;',
            note: 'stretch B’s cut digit by digit',
            tone: 'orange',
            role: 'loop',
            why: 'Same as for A: every prefix of B’s digit run is a possible number.',
          },
          {
            match: "value = value*10 + int(s2[index]-'0')",
            note: 'one more digit of B’s number',
            tone: 'orange',
            role: 'update',
            why: 'Builds B’s number the same way, digit by digit.',
          },
          {
            match: 'enqueue(encodedState{state.firstIndex, index + 1, state.difference - value})',
            note: 'B jumps ahead: diff − number',
            tone: 'orange',
            role: 'push',
            why: 'B moving ahead is the opposite direction, so it subtracts — after b9 the diff becomes −9.',
          },
          {
            match: 'if state.difference > 0 && state.secondIndex < len(s2)',
            note: 'A is ahead and B shows a letter',
            tone: 'green',
            role: 'branch',
            why: 'A owes letters it skipped; a real letter in B can be one of those skipped letters.',
          },
          {
            match:
              'enqueue(encodedState{state.firstIndex, state.secondIndex + 1, state.difference - 1})',
            note: 'B’s letter fills one of A’s gaps',
            tone: 'green',
            role: 'push',
            why: 'Like the c in b9c2 at (3,2,+3): B reads one letter and A owes one fewer.',
          },
          {
            match: 'if state.difference < 0 && state.firstIndex < len(s1)',
            note: 'B is ahead and A shows a letter',
            tone: 'green',
            role: 'branch',
            why: 'The mirror case: B skipped letters, so a real letter in A can fill one of them.',
          },
          {
            match:
              'enqueue(encodedState{state.firstIndex + 1, state.secondIndex, state.difference + 1})',
            note: 'A’s letter fills one of B’s gaps',
            tone: 'green',
            role: 'push',
            why: 'A reads one letter and the diff moves one step back toward level.',
          },
          {
            match: 'if state.difference == 0 && state.firstIndex < len(s1)',
            note: 'level, both show something',
            tone: 'green',
            role: 'branch',
            why: 'Nobody owes letters, so the next real letters of both copies must be the same letter of the word.',
          },
          {
            match: "s1[state.firstIndex] >= 'a' && s1[state.firstIndex] <= 'z' &&",
            note: 'A’s next is a real letter…',
            tone: 'green',
            role: 'compare',
            why: 'Digits were handled above; this move is only for two letters facing each other.',
          },
          {
            match: "s2[state.secondIndex] >= 'a' && s2[state.secondIndex] <= 'z' &&",
            note: '…and so is B’s',
            tone: 'green',
            role: 'compare',
            why: 'Both sides must be letters before we can compare them.',
          },
          {
            match: 's1[state.firstIndex] == s2[state.secondIndex]',
            note: 'level: two real letters must match',
            tone: 'green',
            role: 'compare',
            why: 'The b of b12 and the b of b9c2 agree, so both fingers can step together.',
          },
          {
            match: 'enqueue(encodedState{state.firstIndex + 1, state.secondIndex + 1, 0})',
            note: 'both step on, still level',
            tone: 'green',
            role: 'push',
            why: 'One shared letter is read from each copy, so the diff stays 0 — this is how (0,0,0) leads to (1,1,0).',
          },
          {
            match: 'return false',
            note: 'queue empty: no reading works',
            tone: 'red',
            role: 'result',
            why: 'Breadth-first tried every reachable situation; none ended level, so no original word explains both copies.',
          },
        ],
        cost: {
          time: 'each situation taken once, digit runs read → O(N·M·D·L)',
          space: 'every situation met stays in seen → O(N·M·D)',
        },
      },
    },
  ],
};

export default spec;
