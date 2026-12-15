import type { ArrayFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: start = "RXXLRXRXL", target = "XRLXXRRLX" → true (the classic example).
 * Trace from the catalog solution (both fingers skip X first, then compare):
 *   i=0 R, j=1 R → R moves right 0→1: ok
 *   i=3 L, j=2 L → L moves left 3→2: ok
 *   i=4 R, j=5 R → right 4→5: ok
 *   i=6 R, j=6 R → stays: ok
 *   i=8 L, j=7 L → left 8→7: ok
 *   i=9, j=9 → both ran out together → true.
 * Robots without X: R L R R L in both strings.
 * Also run: "LX"→"XL" false, "XR"→"RX" false, "RL"→"LR" false; "XL"→"LX" and "RX"→"XR" true.
 */

const start = ['R', 'X', 'X', 'L', 'R', 'X', 'R', 'X', 'L'];
const target = ['X', 'R', 'L', 'X', 'X', 'R', 'R', 'L', 'X'];
const pairs: [number, number][] = [
  [0, 1],
  [3, 2],
  [4, 5],
  [6, 6],
  [8, 7],
];

/** Pairs already checked: ticked in both rows. */
function settled(count: number): NonNullable<ArrayFrame['marks']> {
  return pairs.slice(0, count).flatMap(([i, j]) => [
    { row: 0, from: i, tone: 'green' as const, style: 'done' as const },
    { row: 1, from: j, tone: 'green' as const, style: 'done' as const },
  ]);
}

const spec: ScribbleSpec = {
  itemId: 'prep-strings-swap-adjacent-in-lr-string',
  title: 'How Swap Adjacent in LR String works',
  kicker: 'A hallway of tiles, robots that roll only one way, and a picture to match',
  steps: [
    {
      id: 'story',
      label: 'The robot hallway',
      title: 'Can the robots roll into place?',
      tone: 'teal',
      body: [
        'A hallway has 9 tiles. [[red|R]] robots can only roll **right**, [[green|L]] robots only roll **left**, one step at a time, and only into an empty tile [[blue|X]].',
        'Start: **RXXLRXRXL**. Can the robots roll until the hallway looks like **XRLXXRRLX**?',
      ],
      note: 'A move “XL → LX” is an L rolling left into an empty tile. “RX → XR” is an R rolling right.',
      scene: {
        kind: 'story',
        headline: 'RXXLRXRXL → XRLXXRRLX ?',
        props: [
          { icon: 'robot', label: 'R robots', sub: 'roll right only', tone: 'red' },
          { icon: 'robot', label: 'L robots', sub: 'roll left only', tone: 'green' },
          { icon: 'door', label: 'X tiles', sub: 'empty space', tone: 'blue' },
          { icon: 'flag', label: 'Match target?', sub: 'true or false', tone: 'pink' },
        ],
        footer: 'Robots never jump over each other.',
      },
    },
    {
      id: 'try-moves',
      label: 'Try every move?',
      title: 'Trying moves gets lost fast',
      tone: 'pink',
      body: [
        'One idea: try every legal move, then every move after that, and see if the target ever shows up. The number of hallway pictures to try grows huge as the hallway gets longer.',
        'Instead, look at which robot must end up where. Robots can’t pass each other, so the [[blue|first robot]] in start must become the first robot in target, and so on.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to decide',
        cards: [
          {
            title: 'Try moves',
            lines: ['roll, roll, roll…', 'many pictures to try', 'hard to know when to stop'],
            value: 'slow',
            tone: 'red',
            icon: 'dice',
          },
          {
            title: 'Pair the robots',
            lines: ['skip the empty tiles', 'match robot to robot', 'check each direction'],
            value: 'one pass',
            tone: 'green',
            icon: 'robot',
            wins: true,
          },
        ],
        footer: 'Three rules decide it, with no moves tried at all.',
      },
    },
    {
      id: 'rules',
      label: 'Three rules',
      title: 'Hide the X tiles: the order must match',
      tone: 'purple',
      body: [
        'Rub out the empty tiles. Start leaves **R L R R L**, and target leaves **R L R R L**: the same robots in the same order. That is rule 1.',
        'Rule 2: an [[green|L]] may only end up at the same tile or further **left**. Rule 3: an [[red|R]] may only end up at the same tile or further **right**.',
      ],
      note: 'If all three rules hold, the robots really can roll there one step at a time.',
      scene: {
        kind: 'array',
        headline: 'Robots without the empty tiles',
        rows: [
          { label: 'start', values: start },
          { label: 'target', values: target },
        ],
        frames: [
          {
            hint: 'Both hallways, with empty tiles X.',
          },
          {
            hint: 'Fade the X tiles. Both rows read R L R R L, in that order.',
            marks: [
              { row: 0, from: 1, to: 2, tone: 'faint', style: 'fill' },
              { row: 0, from: 5, tone: 'faint', style: 'fill' },
              { row: 0, from: 7, tone: 'faint', style: 'fill' },
              { row: 1, from: 0, tone: 'faint', style: 'fill' },
              { row: 1, from: 3, to: 4, tone: 'faint', style: 'fill' },
              { row: 1, from: 8, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'start', value: 'R L R R L' },
              { label: 'target', value: 'R L R R L' },
            ],
            say: { text: 'rule 1 holds: same robots, same order', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Pair them up',
      title: 'Two fingers pair robot with robot',
      tone: 'blue',
      body: [
        'Finger [[blue|i]] walks start, finger [[pink|j]] walks target. Each one hops over X tiles to the next robot. Then check: same letter? And did it roll the allowed way?',
      ],
      note: 'A link joins a robot in start to the tile it must reach in target.',
      scene: {
        kind: 'array',
        headline: 'start on top, target below',
        rows: [
          { label: 'start', values: start },
          { label: 'target', values: target },
        ],
        frames: [
          {
            hint: 'Start: i and j both at tile 0.',
            pointers: [
              { row: 0, at: 0, label: 'i', tone: 'blue' },
              { row: 1, at: 0, label: 'j', tone: 'pink' },
            ],
          },
          {
            hint: 'i is on R at tile 0. j hops X to R at tile 1. R rolls right 0 → 1: allowed.',
            pointers: [
              { row: 0, at: 0, label: 'i', tone: 'blue' },
              { row: 1, at: 1, label: 'j', tone: 'pink' },
            ],
            links: [{ from: [0, 0], to: [1, 1], tone: 'red', label: 'right' }],
            board: [
              { label: 'robot', value: 'R', tone: 'red' },
              { label: 'tiles', value: '0 → 1' },
              { label: 'ok', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'i hops two X to L at tile 3. j finds L at tile 2. L rolls left 3 → 2: allowed.',
            pointers: [
              { row: 0, at: 3, label: 'i', tone: 'blue' },
              { row: 1, at: 2, label: 'j', tone: 'pink' },
            ],
            marks: settled(1),
            links: [{ from: [0, 3], to: [1, 2], tone: 'green', label: 'left' }],
            board: [
              { label: 'robot', value: 'L', tone: 'green' },
              { label: 'tiles', value: '3 → 2' },
              { label: 'ok', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'i finds R at tile 4. j hops two X to R at tile 5. R rolls right 4 → 5: allowed.',
            pointers: [
              { row: 0, at: 4, label: 'i', tone: 'blue' },
              { row: 1, at: 5, label: 'j', tone: 'pink' },
            ],
            marks: settled(2),
            links: [{ from: [0, 4], to: [1, 5], tone: 'red', label: 'right' }],
            board: [
              { label: 'robot', value: 'R', tone: 'red' },
              { label: 'tiles', value: '4 → 5' },
              { label: 'ok', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'i hops X to R at tile 6. j finds R at tile 6. It stays put: allowed.',
            pointers: [
              { row: 0, at: 6, label: 'i', tone: 'blue' },
              { row: 1, at: 6, label: 'j', tone: 'pink' },
            ],
            marks: settled(3),
            links: [{ from: [0, 6], to: [1, 6], tone: 'red', label: 'stays' }],
            board: [
              { label: 'robot', value: 'R', tone: 'red' },
              { label: 'tiles', value: '6 → 6' },
              { label: 'ok', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'i hops X to L at tile 8. j finds L at tile 7. L rolls left 8 → 7: allowed.',
            pointers: [
              { row: 0, at: 8, label: 'i', tone: 'blue' },
              { row: 1, at: 7, label: 'j', tone: 'pink' },
            ],
            marks: settled(4),
            links: [{ from: [0, 8], to: [1, 7], tone: 'green', label: 'left' }],
            board: [
              { label: 'robot', value: 'L', tone: 'green' },
              { label: 'tiles', value: '8 → 7' },
              { label: 'ok', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'Both fingers run off the end together: no robot left over. Every check passed.',
            pointers: [
              { row: 0, at: 9, label: 'i', tone: 'blue' },
              { row: 1, at: 9, label: 'j', tone: 'pink' },
            ],
            marks: settled(5),
            board: [
              { label: 'pairs', value: '5 of 5', tone: 'green' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
            say: { text: 'j hopped the last X on its way off the end', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Yes, the robots can get there',
      tone: 'pink',
      body: [
        'Five robots, five pairs, and each one rolled the way it is allowed to: the two L robots went left, two R robots went right, and one R stayed put.',
      ],
      note: 'Answer: true.',
      scene: {
        kind: 'array',
        headline: 'Every robot paired and allowed',
        rows: [
          { label: 'start', values: start },
          { label: 'target', values: target },
        ],
        frames: [
          {
            hint: 'Red links: R robots (right or stay). Green links: L robots (left).',
            marks: settled(5),
            links: [
              { from: [0, 0], to: [1, 1], tone: 'red' },
              { from: [0, 3], to: [1, 2], tone: 'green' },
              { from: [0, 4], to: [1, 5], tone: 'red' },
              { from: [0, 6], to: [1, 6], tone: 'red' },
              { from: [0, 8], to: [1, 7], tone: 'green' },
            ],
            board: [{ label: 'answer', value: 'true', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'fails',
      label: 'Ways to fail',
      title: 'Three tiny hallways that say false',
      tone: 'red',
      body: [
        'Each rule can break on its own. An L that would need to roll **right**, an R that would need to roll **left**, or two robots that would need to **swap** places.',
      ],
      note: 'Each one was run through the solution: all three return false.',
      scene: {
        kind: 'cards',
        headline: 'Each one breaks one rule',
        cards: [
          {
            title: 'LX → XL',
            lines: ['L must go right', 'L only goes left'],
            value: 'false',
            tone: 'green',
          },
          {
            title: 'XR → RX',
            lines: ['R must go left', 'R only goes right'],
            value: 'false',
            tone: 'red',
          },
          {
            title: 'RL → LR',
            lines: ['order changed', 'robots can’t pass'],
            value: 'false',
            tone: 'purple',
          },
        ],
        footer: 'The legal moves XL → LX and RX → XR both return true.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The two small loops hop i and j over X tiles. Then four checks: someone ran out alone, the letters differ, an L went right, an R went left.',
      ],
      scene: {
        kind: 'code',
        code: "func canTransform(start string, target string) bool {\n\tn := len(start)\n\ti, j := 0, 0\n\tfor i < n || j < n {\n\t\tfor i < n && start[i] == 'X' {\n\t\t\ti++\n\t\t}\n\t\tfor j < n && target[j] == 'X' {\n\t\t\tj++\n\t\t}\n\t\tif (i == n) != (j == n) {\n\t\t\treturn false\n\t\t}\n\t\tif i == n {\n\t\t\tbreak\n\t\t}\n\t\tif start[i] != target[j] {\n\t\t\treturn false\n\t\t}\n\t\tif start[i] == 'L' && i < j {\n\t\t\treturn false\n\t\t}\n\t\tif start[i] == 'R' && i > j {\n\t\t\treturn false\n\t\t}\n\t\ti++\n\t\tj++\n\t}\n\treturn true\n}\n",
        notes: [
          {
            match: 'n := len(start)',
            note: '9 tiles in the hallway',
            tone: 'blue',
            role: 'setup',
            why: 'Both hallways have n tiles, so n is where both fingers run out.',
          },
          {
            match: 'i, j := 0, 0',
            note: 'fingers at the left end of both',
            tone: 'blue',
            role: 'setup',
            why: '[[blue|i]] walks start, [[pink|j]] walks target, pairing robot with robot.',
          },
          {
            match: 'for i < n || j < n {',
            note: 'until both hallways are walked',
            tone: 'blue',
            role: 'loop',
            why: 'We keep pairing while either finger still has tiles to read.',
          },
          {
            match: "for i < n && start[i] == 'X' {",
            note: 'i hops over empty tiles',
            tone: 'blue',
            role: 'loop',
            why: 'Empty tiles do not matter for the order, so i skips to the next robot.',
          },
          {
            match: 'i++',
            note: 'step past an X',
            tone: 'blue',
            role: 'move',
            why: 'In RXXLRXRXL, i jumps from 1 to 3 to reach the L.',
          },
          {
            match: "for j < n && target[j] == 'X' {",
            note: 'j hops over empty tiles',
            tone: 'pink',
            role: 'loop',
            why: 'j does the same in the target so both fingers land on robots.',
          },
          {
            match: 'j++',
            note: 'step past an X',
            tone: 'pink',
            role: 'move',
            why: 'In XRLXXRRLX, j skips tile 0 to land on the first R.',
          },
          {
            match: 'if (i == n) != (j == n) {',
            note: 'a robot with no partner',
            tone: 'red',
            role: 'guard',
            why: 'If one hallway has more robots, some robot cannot be paired.',
          },
          {
            match: 'return false',
            note: 'robot counts differ: false',
            tone: 'red',
            role: 'result',
            why: 'Robots never appear or vanish, so the pictures cannot match.',
          },
          {
            match: 'if i == n {',
            note: 'both ran out together: done',
            tone: 'green',
            role: 'guard',
            why: 'Both fingers reached tile 9 at once: all five robots were paired.',
          },
          {
            match: 'break',
            note: 'stop pairing',
            tone: 'green',
            role: 'guard',
            why: 'Nothing is left to check, so we leave the loop and say true.',
          },
          {
            match: 'if start[i] != target[j] {',
            note: 'rule 1: same robot, same order',
            tone: 'purple',
            role: 'compare',
            why: 'Robots cannot pass each other, so R L R R L must match R L R R L.',
          },
          {
            match: 'return false',
            note: 'wrong robot here: false',
            tone: 'purple',
            role: 'result',
            why: 'RL → LR fails here: the robots would need to swap.',
          },
          {
            match: "if start[i] == 'L' && i < j {",
            note: 'rule 2: L can’t go right',
            tone: 'green',
            role: 'compare',
            why: "An L only rolls left; LX → XL fails here. Our L's go 3→2 and 8→7.",
          },
          {
            match: 'return false',
            note: 'L would move right: false',
            tone: 'green',
            role: 'result',
            why: 'No sequence of left rolls can move an L to the right.',
          },
          {
            match: "if start[i] == 'R' && i > j {",
            note: 'rule 3: R can’t go left',
            tone: 'red',
            role: 'compare',
            why: 'An R only rolls right; XR → RX fails here. Ours go 0→1, 4→5 and 6→6.',
          },
          {
            match: 'return false',
            note: 'R would move left: false',
            tone: 'red',
            role: 'result',
            why: 'No sequence of right rolls can move an R to the left.',
          },
          {
            match: 'i++',
            note: 'this pair is fine: next robots',
            tone: 'blue',
            role: 'move',
            why: 'The pair passed all rules, so both fingers move past it.',
          },
          {
            match: 'j++',
            note: 'and the next target robot',
            tone: 'pink',
            role: 'move',
            why: 'j moves in step with i, keeping the robots paired in order.',
          },
          {
            match: 'return true',
            note: 'every robot can roll into place',
            tone: 'pink',
            role: 'result',
            why: 'All five pairs kept order and rolled the allowed way: true.',
          },
        ],
        cost: {
          time: 'i and j each cross the hallway once → O(n)',
          space: 'two fingers → O(1)',
        },
      },
    },
  ],
};

export default spec;
