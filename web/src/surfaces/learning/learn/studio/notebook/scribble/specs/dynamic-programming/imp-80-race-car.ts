import type { GridScene, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/* Example: target = 6 → 5 presses (A A A R A). Grid column = presses, box = "position,speed". */

const e = '';
const track = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

const r0: SpecCell[] = ['0,+1', e, e, e];
const r1: SpecCell[] = ['1,+2', '0,−1', e, e];
const r2: SpecCell[] = ['3,+4', '1,−1', e, e];
const r3a: SpecCell[] = ['7,+8', '3,−1', e, e];
const r3: SpecCell[] = ['7,+8', '3,−1', '1,+1', e];
const r4a: SpecCell[] = ['7,−1', e, e, e];
const r4b: SpecCell[] = ['7,−1', '2,−2', '3,+1', e];
const r4: SpecCell[] = ['7,−1', '2,−2', '3,+1', '2,+2'];
const r5: SpecCell[] = ['6,−2', e, e, e];
const none: SpecCell[] = [e, e, e, e];

/** Turn press lists into grid rows: column = presses so far, row = slot. */
const byPress = (...presses: SpecCell[][]): SpecCell[][] =>
  [0, 1, 2, 3].map((slot) => presses.map((states) => states[slot] ?? e));

const levels: Omit<GridScene, 'frames' | 'headline' | 'cells'> = {
  kind: 'grid',
  colLabels: ['0', '1', '2', '3', '4', '5'],
};

const spec: ScribbleSpec = {
  itemId: 'imp-80-race-car',
  title: 'How Race Car works',
  kicker: 'A toy car, a gas pedal that doubles the speed, and a reverse button',
  steps: [
    {
      id: 'story',
      label: 'The toy car',
      title: 'Park the car on 6',
      tone: 'teal',
      body: [
        'A toy car sits at [[teal|position 0]] on a long straight track, speed +1. Button [[orange|A]] moves it by its speed, then **doubles** the speed. Button [[purple|R]] turns it around: speed becomes −1 (or +1 if it was going backwards).',
        'What is the shortest list of presses that stops the car exactly at [[pink|position 6]]?',
      ],
      note: 'R never moves the car. It only flips the direction and resets the speed to 1.',
      scene: {
        kind: 'story',
        headline: 'Fewest presses to reach 6',
        props: [
          { icon: 'car', label: 'Race car', sub: 'at 0, speed +1', tone: 'teal' },
          { icon: 'rocket', label: 'A = go', sub: 'move, speed × 2', tone: 'orange' },
          { icon: 'stairs', label: 'R = reverse', sub: 'flip, speed 1', tone: 'purple' },
          { icon: 'flag', label: 'Finish', sub: 'position 6', tone: 'pink' },
        ],
        arrows: [{ from: 0, to: 3, tone: 'faint', dashed: true }],
        footer: 'Count the presses, A and R both.',
      },
    },
    {
      id: 'three-ways',
      label: 'Three ways to try',
      title: 'Floor it, try all, or ripple?',
      tone: 'pink',
      body: [
        'Flooring it — A, A, A — goes 1, 3, 7 and flies past 6. Trying every list of presses works, but there are 2 lists of 1 press, 4 of 2, 8 of 3… it doubles every press.',
        'Better: find **every state reachable in 1 press**, then every state in 2 presses, and so on. The first time we hit 6, no shorter list exists.',
      ],
      note: 'This is breadth-first search (BFS): ripple out one press at a time.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to search',
        cards: [
          {
            title: 'Floor it',
            lines: ['A A A: 1, 3, 7', 'overshoots 6!', 'then what?'],
            value: '7 ≠ 6',
            tone: 'red',
            icon: 'car',
          },
          {
            title: 'Every list',
            lines: ['1 press: 2 lists', '2 presses: 4', '10 presses: 1,024'],
            value: '2^k',
            tone: 'orange',
            icon: 'cards',
          },
          {
            title: 'Ripple out',
            lines: ['all 1-press spots', 'then 2 presses…', 'skip repeats'],
            value: 'BFS',
            tone: 'green',
            icon: 'water',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'track',
      label: 'One way to 6',
      title: 'One way to get there',
      tone: 'orange',
      body: [
        'Here is one list that works: floor it to 7, turn around, and roll back one step. That is [[orange|A A A R A]] — 5 presses.',
        'But is there a shorter one? Guessing can’t prove it. The search on the next pages can.',
      ],
      note: 'Speed doubles each A: 1, 2, 4, 8… R resets it to 1.',
      scene: {
        kind: 'array',
        headline: 'The track, positions 0 to 11',
        showIndex: false,
        rows: [{ label: 'track', values: track }],
        frames: [
          {
            hint: 'Start: at 0, speed +1.',
            pointers: [{ at: 0, label: 'car', tone: 'teal' }],
            marks: [{ from: 6, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'speed', value: '+1', tone: 'teal' },
              { label: 'presses', value: '0' },
            ],
          },
          {
            hint: 'A: move 1 → position 1. Speed doubles to +2.',
            pointers: [{ at: 1, label: 'car', tone: 'teal' }],
            marks: [{ from: 6, tone: 'pink', style: 'ring' }],
            hops: [{ from: 0, to: 1, tone: 'orange', label: 'A +1' }],
            board: [
              { label: 'speed', value: '+2', tone: 'teal' },
              { label: 'presses', value: '1' },
            ],
          },
          {
            hint: 'A: move 2 → position 3. Speed +4.',
            pointers: [{ at: 3, label: 'car', tone: 'teal' }],
            marks: [{ from: 6, tone: 'pink', style: 'ring' }],
            hops: [{ from: 1, to: 3, tone: 'orange', label: 'A +2' }],
            board: [
              { label: 'speed', value: '+4', tone: 'teal' },
              { label: 'presses', value: '2' },
            ],
          },
          {
            hint: 'A: move 4 → position 7. Speed +8. Oops — past 6!',
            pointers: [{ at: 7, label: 'car', tone: 'teal' }],
            marks: [
              { from: 6, tone: 'pink', style: 'ring' },
              { from: 7, tone: 'red', style: 'fill' },
            ],
            hops: [{ from: 3, to: 7, tone: 'orange', label: 'A +4' }],
            board: [
              { label: 'speed', value: '+8', tone: 'teal' },
              { label: 'presses', value: '3' },
            ],
          },
          {
            hint: 'R: turn around. Still at 7, but now speed −1.',
            pointers: [{ at: 7, label: 'car', tone: 'purple' }],
            marks: [{ from: 6, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'speed', value: '−1', tone: 'purple' },
              { label: 'presses', value: '4' },
            ],
            say: { text: 'R doesn’t move the car', tone: 'purple' },
          },
          {
            hint: 'A: move −1 → position 6. Made it: A A A R A, 5 presses.',
            pointers: [{ at: 6, label: 'car', tone: 'teal' }],
            marks: [
              { from: 6, tone: 'pink', style: 'fill' },
              { from: 6, tone: 'pink', style: 'ring' },
            ],
            hops: [{ from: 7, to: 6, tone: 'orange', label: 'A −1' }],
            board: [
              { label: 'speed', value: '−2', tone: 'teal' },
              { label: 'presses', value: '5', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'state',
      label: 'Position + speed',
      title: 'A state is position + speed',
      tone: 'purple',
      body: [
        'What happens next depends only on **where the car is** and **how fast it is going**. Write a state as [[purple|3,+4]]: at 3, speed +4.',
        'Two rules keep the search small. First, an A move must land between 1 and 11 (less than 2 × 6). Second, a state we have already reached is skipped — we got there at least as fast before.',
      ],
      note: 'A press list that leaves the track zone or repeats a state can never be the shortest.',
      scene: {
        kind: 'cards',
        headline: 'What the search remembers',
        cards: [
          {
            title: 'A state',
            lines: ['position + speed', 'like 3,+4', 'is all we need'],
            value: '3,+4',
            tone: 'purple',
          },
          {
            title: 'Stay close',
            lines: ['A must land on', '1 to 11 (< 2 × 6)', 'or we skip it'],
            value: '1–11',
            tone: 'orange',
          },
          {
            title: 'No repeats',
            lines: ['seen it before?', 'skip it: we got', 'there sooner'],
            value: 'seen',
            tone: 'green',
          },
        ],
      },
    },
    {
      id: 'ripple',
      label: 'Ripple by presses',
      title: 'Ripple out, one press at a time',
      tone: 'green',
      body: [
        'A [[yellow|queue]] under the grid holds states waiting their turn. Take the front state ([[teal|ringed]]) and try both buttons. New states join the back of the queue and the next column, shaded by the button that made them: [[orange|A]] or [[purple|R]].',
        'Column number = presses so far. The first time A lands on 6, we stop.',
      ],
      note: 'Each column is one ripple: every state reachable with that many presses.',
      scene: {
        ...levels,
        headline: 'Column = presses · box = position, speed',
        cells: byPress(r0, none, none, none, none, none),
        frames: [
          {
            hint: 'Start: at 0 with speed +1. The only state with 0 presses.',
            marks: [{ r: 0, c: 0, tone: 'teal', style: 'ring' }],
            strip: { label: 'queue', items: ['0,+1'] },
          },
          {
            hint: 'Take 0,+1. A → 1,+2. R → 0,−1. Both are new: queue them.',
            values: byPress(r0, r1, none, none, none, none),
            marks: [
              { r: 0, c: 0, tone: 'teal', style: 'ring' },
              { r: 0, c: 1, tone: 'orange', style: 'fill' },
              { r: 1, c: 1, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'queue', items: ['1,+2', '0,−1'] },
            board: [{ label: 'steps', value: '1' }],
          },
          {
            hint: 'Take 1,+2. A → 3,+4. R → 1,−1.',
            values: byPress(r0, r1, r2, none, none, none),
            marks: [
              { r: 0, c: 0, tone: 'faint', style: 'done' },
              { r: 0, c: 1, tone: 'teal', style: 'ring' },
              { r: 0, c: 2, tone: 'orange', style: 'fill' },
              { r: 1, c: 2, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'queue', items: ['0,−1', '3,+4', '1,−1'] },
            board: [{ label: 'steps', value: '2' }],
          },
          {
            hint: 'Take 0,−1. A → −1 is behind the start: skip. R → 0,+1 was seen: skip.',
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'faint', style: 'done' },
              { r: 1, c: 1, tone: 'teal', style: 'ring' },
              { r: 0, c: 0, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'queue', items: ['3,+4', '1,−1'] },
            board: [{ label: 'steps', value: '2' }],
            say: { text: 'Nothing new from 0,−1', tone: 'red' },
          },
          {
            hint: 'Take 3,+4. A → 7,+8 (7 is under 12, fine). R → 3,−1.',
            values: byPress(r0, r1, r2, r3a, none, none),
            marks: [
              { r: 0, c: 0, c2: 1, tone: 'faint', style: 'done' },
              { r: 1, c: 1, tone: 'faint', style: 'done' },
              { r: 0, c: 2, tone: 'teal', style: 'ring' },
              { r: 0, c: 3, tone: 'orange', style: 'fill' },
              { r: 1, c: 3, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'queue', items: ['1,−1', '7,+8', '3,−1'] },
            board: [{ label: 'steps', value: '3' }],
          },
          {
            hint: 'Take 1,−1. A → 0 is not between 1 and 11: skip. R → 1,+1 is new.',
            values: byPress(r0, r1, r2, r3, none, none),
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'faint', style: 'done' },
              { r: 1, c: 1, tone: 'faint', style: 'done' },
              { r: 1, c: 2, tone: 'teal', style: 'ring' },
              { r: 2, c: 3, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'queue', items: ['7,+8', '3,−1', '1,+1'] },
            board: [{ label: 'steps', value: '3' }],
          },
          {
            hint: 'Take 7,+8. A → 15 is way past 12: skip. R → 7,−1.',
            values: byPress(r0, r1, r2, r3, r4a, none),
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'faint', style: 'done' },
              { r: 1, c: 1, c2: 2, tone: 'faint', style: 'done' },
              { r: 0, c: 3, tone: 'teal', style: 'ring' },
              { r: 0, c: 4, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'queue', items: ['3,−1', '1,+1', '7,−1'] },
            board: [{ label: 'steps', value: '4' }],
          },
          {
            hint: 'Take 3,−1. A → 2,−2. R → 3,+1.',
            values: byPress(r0, r1, r2, r3, r4b, none),
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'faint', style: 'done' },
              { r: 1, c: 1, c2: 2, tone: 'faint', style: 'done' },
              { r: 1, c: 3, tone: 'teal', style: 'ring' },
              { r: 1, c: 4, tone: 'orange', style: 'fill' },
              { r: 2, c: 4, tone: 'purple', style: 'fill' },
            ],
            strip: { label: 'queue', items: ['1,+1', '7,−1', '2,−2', '3,+1'] },
            board: [{ label: 'steps', value: '4' }],
          },
          {
            hint: 'Take 1,+1. A → 2,+2 is new. R → 1,−1 was seen: skip.',
            values: byPress(r0, r1, r2, r3, r4, none),
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'faint', style: 'done' },
              { r: 1, c: 1, c2: 3, tone: 'faint', style: 'done' },
              { r: 2, c: 3, tone: 'teal', style: 'ring' },
              { r: 3, c: 4, tone: 'orange', style: 'fill' },
              { r: 1, c: 2, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'queue', items: ['7,−1', '2,−2', '3,+1', '2,+2'] },
            board: [{ label: 'steps', value: '4' }],
          },
          {
            hint: 'Take 7,−1. A → 6 — the target! Return steps = 5.',
            values: byPress(r0, r1, r2, r3, r4, r5),
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'faint', style: 'done' },
              { r: 1, c: 1, c2: 3, tone: 'faint', style: 'done' },
              { r: 2, c: 3, tone: 'faint', style: 'done' },
              { r: 0, c: 4, tone: 'teal', style: 'ring' },
              { r: 0, c: 5, tone: 'pink', style: 'fill' },
              { r: 0, c: 5, tone: 'pink', style: 'ring' },
            ],
            strip: { label: 'queue', items: ['2,−2', '3,+1', '2,+2'] },
            board: [{ label: 'steps', value: '5', tone: 'pink' }],
            say: { text: 'return 5', tone: 'pink' },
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
        'The car first reaches 6 in column [[pink|5]], so no list of 4 or fewer presses can do it.',
        'Reading along the top row: 0,+1 → 1,+2 → 3,+4 → 7,+8 → 7,−1 → 6. That is A A A R A.',
      ],
      note: 'Answer: 5. The code only counts the presses; we traced the list by hand.',
      scene: {
        ...levels,
        headline: 'A, A, A, R, A',
        cells: byPress(r0, r1, r2, r3, r4, r5),
        frames: [
          {
            hint: 'Straight along the top row: A A A R A, 5 presses.',
            marks: [
              { r: 0, c: 0, c2: 5, tone: 'teal', style: 'fill' },
              { r: 0, c: 5, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'answer', value: '5', tone: 'pink' },
              { label: 'presses', value: 'A A A R A', tone: 'teal' },
            ],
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
        'The code is the ripple you just played: a queue of (position, speed) states, a seen set, and a counter that goes up once per column.',
      ],
      note: 'Each R resets the speed to ±1, so speeds stay powers of 2 — that keeps the states few.',
      scene: {
        kind: 'code',
        code: 'func racecar(target int) int {\n\tvis := map[[2]int]bool{{0, 1}: true}\n\tq := [][2]int{{0, 1}}\n\tsteps := 0\n\tfor len(q) > 0 {\n\t\tsteps++\n\t\tsz := len(q)\n\t\tfor i := 0; i < sz; i++ {\n\t\t\tpos, speed := q[0][0], q[0][1]\n\t\t\tq = q[1:]\n\t\t\tnp, ns := pos+speed, speed*2\n\t\t\tif np == target {\n\t\t\t\treturn steps\n\t\t\t}\n\t\t\tif np > 0 && np < 2*target && !vis[[2]int{np, ns}] {\n\t\t\t\tvis[[2]int{np, ns}] = true\n\t\t\t\tq = append(q, [2]int{np, ns})\n\t\t\t}\n\t\t\trs := -1\n\t\t\tif speed < 0 {\n\t\t\t\trs = 1\n\t\t\t}\n\t\t\tif !vis[[2]int{pos, rs}] {\n\t\t\t\tvis[[2]int{pos, rs}] = true\n\t\t\t\tq = append(q, [2]int{pos, rs})\n\t\t\t}\n\t\t}\n\t}\n\treturn -1\n}\n',
        notes: [
          {
            match: 'vis := map',
            note: 'states already reached',
            tone: 'green',
            role: 'setup',
            why: 'Reaching a state again can never be faster than the first time, so we mark each one as seen.',
          },
          {
            match: 'q := [][2]int',
            note: 'the queue starts at 0, speed +1',
            tone: 'yellow',
            role: 'setup',
            why: 'The search ripples out from the start state 0,+1, one press at a time.',
          },
          {
            match: 'steps := 0',
            note: 'presses so far',
            tone: 'blue',
            role: 'setup',
            why: 'Each column of the ripple is one more press.',
          },
          {
            match: 'for len(q) > 0',
            note: 'while states wait in the queue',
            tone: 'yellow',
            role: 'loop',
            why: 'Keep rippling outward until the car lands on 6.',
          },
          {
            match: 'steps++',
            note: 'one more press for this whole column',
            tone: 'blue',
            role: 'update',
            why: 'Every state made from this column needs one more press than the column itself.',
          },
          {
            match: 'sz := len(q)',
            note: 'only the states in the current column',
            tone: 'blue',
            role: 'setup',
            why: 'New states join the back; counting first keeps them for the next column.',
          },
          {
            match: 'for i := 0; i < sz; i++',
            note: 'take each state of this column',
            tone: 'yellow',
            role: 'loop',
            why: 'Every state reachable in the same number of presses gets its turn before any later one.',
          },
          {
            match: 'pos, speed := q[0][0]',
            note: 'the front state: where and how fast',
            tone: 'teal',
            role: 'lookup',
            why: 'What happens next depends only on position and speed.',
          },
          {
            match: 'q = q[1:]',
            note: 'take it off the front',
            tone: 'yellow',
            role: 'pop',
            why: 'The queue serves states in the order they were found — fewest presses first.',
          },
          {
            match: 'np, ns := pos+speed, speed*2',
            note: 'press A: move, then double',
            tone: 'orange',
            role: 'update',
            why: 'Button A moves by the speed, then doubles it: 3,+4 becomes 7,+8.',
          },
          {
            match: 'if np == target',
            note: 'landed on the target: done!',
            tone: 'pink',
            role: 'guard',
            why: 'The ripple reaches states in press order, so the first landing on 6 is the shortest list.',
          },
          {
            match: 'return steps',
            note: 'the fewest presses',
            tone: 'pink',
            role: 'result',
            why: 'The car first reaches 6 in column [[pink|5]]: A A A R A.',
          },
          {
            match: 'if np > 0 && np < 2*target',
            note: 'stay between 0 and 2 × target, unseen',
            tone: 'green',
            role: 'guard',
            why: 'Flying far past 6 or behind the start never helps, and seen states are already queued.',
          },
          {
            match: 'vis[[2]int{np, ns}] = true',
            note: 'mark it as seen',
            tone: 'green',
            role: 'store',
            why: 'Marking now stops the same state from joining the queue twice.',
          },
          {
            match: 'q = append(q, [2]int{np, ns})',
            note: 'join the back of the queue',
            tone: 'orange',
            role: 'push',
            why: 'It waits for the next column, one press further away.',
          },
          {
            match: 'rs := -1',
            note: 'press R: speed flips to −1…',
            tone: 'purple',
            role: 'setup',
            why: 'R turns the car around and resets the speed to 1 in the other direction.',
          },
          {
            match: 'if speed < 0',
            note: 'going backwards right now?',
            tone: 'purple',
            role: 'compare',
            why: 'Turning around from backwards means going forwards again.',
          },
          {
            match: 'rs = 1',
            note: '…or to +1 if it was going backwards',
            tone: 'purple',
            role: 'update',
            why: 'The car stays in place but now faces forward.',
          },
          {
            match: 'if !vis[[2]int{pos, rs}]',
            note: 'unseen? queue it',
            tone: 'green',
            role: 'guard',
            why: 'A turned-around state seen before is already in the search.',
          },
          {
            match: 'vis[[2]int{pos, rs}] = true',
            note: 'mark it as seen',
            tone: 'green',
            role: 'store',
            why: 'Like 7,−1: marked so it is queued only once.',
          },
          {
            match: 'q = append(q, [2]int{pos, rs})',
            note: 'join the back of the queue',
            tone: 'purple',
            role: 'push',
            why: 'From 7,−1 the next A lands on 6.',
          },
          {
            match: 'return -1',
            note: 'no list found (never happens)',
            tone: 'red',
            role: 'result',
            why: 'Every target can be reached, so this line is just a safety net.',
          },
        ],
        cost: {
          time: 'about T · log T states, each once → O(T log T)',
          space: 'the queue and the seen set → O(T log T)',
        },
      },
    },
  ],
};

export default spec;
