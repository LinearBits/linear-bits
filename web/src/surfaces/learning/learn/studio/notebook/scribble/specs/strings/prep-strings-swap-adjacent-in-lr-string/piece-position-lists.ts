import type { ArrayFrame, ScribbleSpec, SpecTone } from '../../../spec/scribbleSpec';

/*
 * Example: start = "RXXLRXRXL", target = "XRLXXRRLX" → true (same as the main explainer).
 * Instrumented trace of the Go alternate (both lists grow in one sweep over the tiles):
 *   index 0: start R → R0 | 1: target R → R1 | 2: target L → L2 | 3: start L → L3
 *   index 4: start R → R4 | 5: target R → R5 | 6: both R → R6, R6 | 7: target L → L7
 *   index 8: start L → L8
 *   start list  R0 L3 R4 R6 L8, target list R1 L2 R5 R6 L7 → 5 = 5 robots
 *   pairs: R0/R1 right ok, L3/L2 left ok, R4/R5 right ok, R6/R6 stays, L8/L7 left ok → true
 * Also run: "LX"→"XL" false (L0 vs L1), "XR"→"RX" false (R1 vs R0), "RL"→"LR" false
 * (R0 vs L0), "RX"→"XX" false (1 vs 0 robots); "XL"→"LX" and "RX"→"XR" true.
 */

const start = ['R', 'X', 'X', 'L', 'R', 'X', 'R', 'X', 'L'];
const target = ['X', 'R', 'L', 'X', 'X', 'R', 'R', 'L', 'X'];
const startList = ['R0', 'L3', 'R4', 'R6', 'L8'];
const targetList = ['R1', 'L2', 'R5', 'R6', 'L7'];
const pairs: [number, number][] = [
  [0, 1],
  [3, 2],
  [4, 5],
  [6, 6],
  [8, 7],
];
const toneOf = (letter: string | undefined): SpecTone => (letter === 'L' ? 'green' : 'red');

/** Tiles listed so far (index < upTo) get a tick; tile `at` is the one being read now. */
function listed(at: number): NonNullable<ArrayFrame['marks']> {
  const marks: NonNullable<ArrayFrame['marks']> = [];
  [start, target].forEach((row, r) => {
    row.forEach((letter, i) => {
      if (letter === 'X' || i > at) return;
      marks.push(
        i === at
          ? { row: r, from: i, tone: toneOf(letter), style: 'fill' }
          : { row: r, from: i, tone: 'green', style: 'done' },
      );
    });
  });
  return marks;
}

function grown(at: number): string[][] {
  const pick = (row: string[]) =>
    row.flatMap((letter, i) => (letter !== 'X' && i <= at ? [`${letter}${i}`] : []));
  return [pick(start), pick(target)];
}

function sweep(at: number, hint: string): ArrayFrame {
  const [s, t] = grown(at);
  return {
    hint,
    pointers: [
      { row: 0, at, label: 'index', tone: 'blue' },
      { row: 1, at, label: 'index', tone: 'blue' },
    ],
    marks: listed(at),
    board: [
      { label: 'start list', value: s?.length ? s.join(' ') : 'empty', tone: 'blue' },
      { label: 'target list', value: t?.length ? t.join(' ') : 'empty', tone: 'pink' },
    ],
  };
}

/** List entries already paired: ticked in both rows. */
function paired(count: number): NonNullable<ArrayFrame['marks']> {
  return Array.from({ length: count }, (_, k) => [
    { row: 0, from: k, tone: 'green' as const, style: 'done' as const },
    { row: 1, from: k, tone: 'green' as const, style: 'done' as const },
  ]).flat();
}

const spec: ScribbleSpec = {
  itemId: 'prep-strings-swap-adjacent-in-lr-string',
  solution: {
    approachId: 'piece-position-lists',
    label: 'Piece position lists',
    file: 'variants/piece-position-lists.go',
  },
  title: 'LR String with two robot lists',
  kicker: 'List every robot and its tile, then pair the two lists entry by entry',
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
        footer: 'This time: write each robot’s tile on a list first.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two fingers, or two lists?',
      tone: 'pink',
      body: [
        'The main way walks two fingers along both hallways at once, hopping over X tiles and pairing robot with robot as it goes.',
        'This way first [[orange|writes two lists]]: every robot’s letter and tile, one list for start and one for target. Then it pairs the lists entry by entry and checks the same rules.',
      ],
      note: 'Same checks, same answer. The lists cost extra memory: one entry per robot.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to pair the robots',
        cards: [
          {
            title: 'Two fingers',
            lines: ['hop over X tiles', 'pair robots as you go', 'the main way'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'person',
          },
          {
            title: 'Two lists',
            lines: ['list robots with tiles', 'pair list entries', 'check each pair'],
            value: 'O(n) space',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Both look at each tile once: O(n) time. We follow the lists.',
      },
    },
    {
      id: 'in-order',
      label: 'Pair in order',
      title: 'Robots can’t pass: pair them in order',
      tone: 'purple',
      body: [
        'Robots never jump over each other, so the [[blue|first robot]] in start must end up as the first robot in target, the second as the second, and so on.',
        'So each robot needs just two facts: its **letter** and its **tile**. R on tile 0 is written [[red|R0]].',
      ],
      note: 'Then the three rules: same letter, an L never ends further right, an R never ends further left.',
      scene: {
        kind: 'array',
        headline: 'The k-th robot pairs with the k-th robot',
        rows: [
          { label: 'start', values: start },
          { label: 'target', values: target },
        ],
        frames: [
          {
            hint: 'Both hallways, with empty tiles X.',
          },
          {
            hint: 'Skip the X tiles: robot 1 pairs with robot 1, robot 2 with robot 2, up to robot 5.',
            marks: [
              { row: 0, from: 1, to: 2, tone: 'faint', style: 'fill' },
              { row: 0, from: 5, tone: 'faint', style: 'fill' },
              { row: 0, from: 7, tone: 'faint', style: 'fill' },
              { row: 1, from: 0, tone: 'faint', style: 'fill' },
              { row: 1, from: 3, to: 4, tone: 'faint', style: 'fill' },
              { row: 1, from: 8, tone: 'faint', style: 'fill' },
            ],
            links: pairs.map(([i, j]) => ({
              from: [0, i] as [number, number],
              to: [1, j] as [number, number],
              tone: toneOf(start[i]),
            })),
            board: [
              { label: 'start', value: 'R0 L3 R4 R6 L8' },
              { label: 'target', value: 'R1 L2 R5 R6 L7' },
            ],
            say: { text: 'letter + tile is all we need per robot', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'lists',
      label: 'Write the lists',
      title: 'One sweep writes both lists',
      tone: 'blue',
      body: [
        'One loop walks [[blue|index]] over the tiles 0 to 8. If start has a robot there, it goes on the start list; if target has one, it goes on the target list.',
        'A tick means that robot is already written down.',
      ],
      note: 'X tiles are skipped: they never reach a list.',
      scene: {
        kind: 'array',
        headline: 'start on top, target below',
        rows: [
          { label: 'start', values: start },
          { label: 'target', values: target },
        ],
        frames: [
          {
            hint: 'Both lists start empty. index will walk the tiles 0 to 8.',
            board: [
              { label: 'start list', value: 'empty', tone: 'blue' },
              { label: 'target list', value: 'empty', tone: 'pink' },
            ],
          },
          sweep(0, 'index 0: start has R → write R0. target has X → nothing.'),
          sweep(1, 'index 1: start has X → nothing. target has R → write R1.'),
          sweep(2, 'index 2: start has X. target has L → write L2.'),
          sweep(3, 'index 3: start has L → write L3. target has X.'),
          sweep(4, 'index 4: start has R → write R4. target has X.'),
          sweep(5, 'index 5: start has X. target has R → write R5.'),
          sweep(6, 'index 6: both have R → R6 goes on both lists.'),
          sweep(7, 'index 7: start has X. target has L → write L7.'),
          {
            ...sweep(8, 'index 8: start has L → write L8. target has X. The sweep is done.'),
            say: { text: 'both lists hold 5 robots', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'pairs',
      label: 'Check the pairs',
      title: 'Pair the lists entry by entry',
      tone: 'green',
      body: [
        'First, the lists must be the [[purple|same length]] — a robot can’t appear or vanish. Then entry k of start meets entry k of target.',
        'Same letter? An [[green|L]] whose tile number grew went right ✗. An [[red|R]] whose tile number shrank went left ✗.',
      ],
      note: 'Read “R0 → R1” as: the R on tile 0 must reach tile 1.',
      scene: {
        kind: 'array',
        headline: 'The two lists, entry by entry',
        rows: [
          { label: 'start', values: startList },
          { label: 'target', values: targetList },
        ],
        frames: [
          {
            hint: 'Both lists hold 5 robots, so the counts match. Now pair them up.',
            board: [{ label: 'robots', value: '5 = 5', tone: 'green' }],
          },
          {
            hint: 'Entry 0: R0 and R1. Same letter; R goes right 0 → 1: allowed.',
            pointers: [{ row: 1, at: 0, label: 'index', tone: 'pink' }],
            links: [{ from: [0, 0], to: [1, 0], tone: 'red', label: 'right' }],
            board: [
              { label: 'letters', value: 'R = R', tone: 'red' },
              { label: 'tiles', value: '0 → 1' },
              { label: 'ok', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'Entry 1: L3 and L2. Same letter; L goes left 3 → 2: allowed.',
            pointers: [{ row: 1, at: 1, label: 'index', tone: 'pink' }],
            marks: paired(1),
            links: [{ from: [0, 1], to: [1, 1], tone: 'green', label: 'left' }],
            board: [
              { label: 'letters', value: 'L = L', tone: 'green' },
              { label: 'tiles', value: '3 → 2' },
              { label: 'ok', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'Entry 2: R4 and R5. Same letter; R goes right 4 → 5: allowed.',
            pointers: [{ row: 1, at: 2, label: 'index', tone: 'pink' }],
            marks: paired(2),
            links: [{ from: [0, 2], to: [1, 2], tone: 'red', label: 'right' }],
            board: [
              { label: 'letters', value: 'R = R', tone: 'red' },
              { label: 'tiles', value: '4 → 5' },
              { label: 'ok', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'Entry 3: R6 and R6. Same letter; it stays on tile 6: allowed.',
            pointers: [{ row: 1, at: 3, label: 'index', tone: 'pink' }],
            marks: paired(3),
            links: [{ from: [0, 3], to: [1, 3], tone: 'red', label: 'stays' }],
            board: [
              { label: 'letters', value: 'R = R', tone: 'red' },
              { label: 'tiles', value: '6 → 6' },
              { label: 'ok', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'Entry 4: L8 and L7. Same letter; L goes left 8 → 7: allowed.',
            pointers: [{ row: 1, at: 4, label: 'index', tone: 'pink' }],
            marks: paired(4),
            links: [{ from: [0, 4], to: [1, 4], tone: 'green', label: 'left' }],
            board: [
              { label: 'letters', value: 'L = L', tone: 'green' },
              { label: 'tiles', value: '8 → 7' },
              { label: 'ok', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'All five pairs passed every rule. The loop ends and returns true.',
            marks: paired(5),
            board: [
              { label: 'pairs', value: '5 of 5', tone: 'green' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
            say: { text: 'no rule broken → true', tone: 'green' },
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
            marks: pairs.flatMap(([i, j]) => [
              { row: 0, from: i, tone: 'green' as const, style: 'done' as const },
              { row: 1, from: j, tone: 'green' as const, style: 'done' as const },
            ]),
            links: pairs.map(([i, j]) => ({
              from: [0, i] as [number, number],
              to: [1, j] as [number, number],
              tone: toneOf(start[i]),
            })),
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
        'Each rule can break on its own. Here are the lists each tiny hallway writes, and the check that catches it.',
      ],
      note: 'Each one was run through this solution: all three return false.',
      scene: {
        kind: 'cards',
        headline: 'Each one breaks one rule',
        cards: [
          {
            title: 'LX → XL',
            lines: ['lists: L0 vs L1', 'L would go right'],
            value: 'false',
            tone: 'green',
          },
          {
            title: 'XR → RX',
            lines: ['lists: R1 vs R0', 'R would go left'],
            value: 'false',
            tone: 'red',
          },
          {
            title: 'RL → LR',
            lines: ['lists: R0 vs L0', 'letters differ'],
            value: 'false',
            tone: 'purple',
          },
        ],
        footer: 'RX → XX lists 1 robot vs 0: false before any pairing.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'A piece is one list entry: a letter and a tile. The first loop writes both lists in one sweep; the second loop pairs entry with entry and runs the three rules.',
      ],
      scene: {
        kind: 'code',
        code: "func canTransform(start string, target string) bool {\n\tif len(start) != len(target) {\n\t\treturn false\n\t}\n\ttype piece struct {\n\t\tsymbol   byte\n\t\tposition int\n\t}\n\tsourcePieces := make([]piece, 0)\n\ttargetPieces := make([]piece, 0)\n\tfor index := 0; index < len(start); index++ {\n\t\tif start[index] != 'X' {\n\t\t\tsourcePieces = append(sourcePieces, piece{start[index], index})\n\t\t}\n\t\tif target[index] != 'X' {\n\t\t\ttargetPieces = append(targetPieces, piece{target[index], index})\n\t\t}\n\t}\n\tif len(sourcePieces) != len(targetPieces) {\n\t\treturn false\n\t}\n\tfor index := range sourcePieces {\n\t\tsourcePiece := sourcePieces[index]\n\t\ttargetPiece := targetPieces[index]\n\t\tif sourcePiece.symbol != targetPiece.symbol {\n\t\t\treturn false\n\t\t}\n\t\tif sourcePiece.symbol == 'L' && sourcePiece.position < targetPiece.position {\n\t\t\treturn false\n\t\t}\n\t\tif sourcePiece.symbol == 'R' && sourcePiece.position > targetPiece.position {\n\t\t\treturn false\n\t\t}\n\t}\n\treturn true\n}\n",
        notes: [
          {
            match: 'if len(start) != len(target)',
            note: 'hallways of different length',
            tone: 'red',
            role: 'guard',
            why: 'Moves only swap neighbours, so the hallway length never changes.',
          },
          {
            match: 'return false',
            note: 'cannot match',
            tone: 'red',
            role: 'result',
            why: 'No moves can fix a length difference.',
          },
          {
            match: 'type piece struct',
            note: 'a robot: its letter and its tile',
            tone: 'purple',
            role: 'setup',
            why: 'Each robot is written down with where it stands, so the lists can be compared later.',
          },
          {
            match: 'sourcePieces := make([]piece, 0)',
            note: 'the start list',
            tone: 'blue',
            role: 'setup',
            why: 'Building lists costs extra memory, where two pointers could skip X tiles in place. In return the rules read simply.',
          },
          {
            match: 'targetPieces := make([]piece, 0)',
            note: 'the target list',
            tone: 'pink',
            role: 'setup',
            why: 'The same list for the target hallway.',
          },
          {
            match: 'for index := 0; index < len(start); index++',
            note: 'one sweep over both hallways',
            tone: 'teal',
            role: 'loop',
            why: 'Both lists grow together, tile by tile.',
          },
          {
            match: "if start[index] != 'X'",
            note: 'a robot in start: list it',
            tone: 'blue',
            role: 'compare',
            why: 'Empty tiles (X) do not matter; only robots and their order do.',
          },
          {
            match: 'sourcePieces = append(sourcePieces, piece{start[index], index})',
            note: 'R0, L3, R4, R6, L8',
            tone: 'blue',
            role: 'push',
            why: 'Robots are listed left to right, in hallway order.',
          },
          {
            match: "if target[index] != 'X'",
            note: 'a robot in target: list it',
            tone: 'pink',
            role: 'compare',
            why: 'Same for the target hallway.',
          },
          {
            match: 'targetPieces = append(targetPieces, piece{target[index], index})',
            note: 'R1, L2, R5, R6, L7',
            tone: 'pink',
            role: 'push',
            why: 'Paired with the start list by position in the list.',
          },
          {
            match: 'if len(sourcePieces) != len(targetPieces)',
            note: 'robot counts differ: false',
            tone: 'red',
            role: 'guard',
            why: 'Robots are never made or removed: RX → XX fails here.',
          },
          {
            match: 'return false',
            note: 'a robot is missing',
            tone: 'red',
            role: 'result',
            why: 'Different robot counts can never match.',
          },
          {
            match: 'for index := range sourcePieces',
            note: 'pair robots up in order',
            tone: 'purple',
            role: 'loop',
            why: 'Robots cannot pass each other, so the k-th robot in start must become the k-th in target.',
          },
          {
            match: 'sourcePiece := sourcePieces[index]',
            note: 'robot k in start',
            tone: 'blue',
            role: 'lookup',
            why: 'One side of the pair.',
          },
          {
            match: 'targetPiece := targetPieces[index]',
            note: 'robot k in target',
            tone: 'pink',
            role: 'lookup',
            why: 'The other side.',
          },
          {
            match: 'if sourcePiece.symbol != targetPiece.symbol',
            note: 'rule 1: same robot, same order',
            tone: 'purple',
            role: 'compare',
            why: 'An L can never turn into an R: RL → LR fails (R0 vs L0).',
          },
          {
            match: 'return false',
            note: 'wrong robot',
            tone: 'purple',
            role: 'result',
            why: 'The order of robots differs.',
          },
          {
            match: "if sourcePiece.symbol == 'L' && sourcePiece.position < targetPiece.position",
            note: 'rule 2: L can’t go right',
            tone: 'green',
            role: 'compare',
            why: 'L only moves left: L3 to L2 is fine, but LX → XL needs L0 to reach 1.',
          },
          {
            match: 'return false',
            note: 'an L would go right',
            tone: 'green',
            role: 'result',
            why: 'That move does not exist.',
          },
          {
            match: "if sourcePiece.symbol == 'R' && sourcePiece.position > targetPiece.position",
            note: 'rule 3: R can’t go left',
            tone: 'red',
            role: 'compare',
            why: 'R only moves right: R0 to R1 is fine, but XR → RX needs R1 to reach 0.',
          },
          {
            match: 'return false',
            note: 'an R would go left',
            tone: 'red',
            role: 'result',
            why: 'That move does not exist either.',
          },
          {
            match: 'return true',
            note: 'every pair passed',
            tone: 'green',
            role: 'result',
            why: 'All five pairs keep their letter and move the allowed way.',
          },
        ],
        cost: {
          time: 'one sweep to list, one pass to pair → O(n)',
          space: 'two lists, one entry per robot → O(n)',
        },
      },
    },
  ],
};

export default spec;
