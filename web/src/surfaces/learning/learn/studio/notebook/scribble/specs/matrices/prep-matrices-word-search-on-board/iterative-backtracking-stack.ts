import type { GridFrame, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-matrices-word-search-on-board/iterative-backtracking-stackPart2';
import { tiles } from '../_parts/prep-matrices-word-search-on-board/iterative-backtracking-stackShared';

/*
 * Example: board = A B C E / S F C S / A D E E, word = "SEED" → true.
 *
 * Instrumented trace of variants/iterative-backtracking.go (sides: → right, ↓ down,
 * ← left, ↑ up; "S←" = the card for S, left is its next side; no arrow = all tried):
 *   starts (0,0)..(0,3) A B C E ≠ S: no card
 *   start (1,0) S: mark, push S→
 *     turn 1 → (1,1) F ✗ · turn 2 ↓ (2,0) A ✗ · turn 3 ← off · turn 4 ↑ (0,0) A ✗
 *     turn 5: no sides left → unmark (1,0), pop. Pile empty.
 *   starts (1,1) F, (1,2) C: no card
 *   start (1,3) S: mark, push S→
 *     turn 6 → off · turn 7 ↓ (2,3) E ✓ push            pile S← E→
 *     turn 8 → off · turn 9 ↓ off · turn 10 ← (2,2) E ✓ push   pile S← E↑ E→
 *     turn 11 → (2,3) used ✗ · turn 12 ↓ off · turn 13 ← (2,1) D ✓ push   pile S← E↑ E↑ D→
 *     turn 14: top card idx 3 = len(word) − 1 → return true.
 *   14 loop turns, 5 cards pushed, 1 pop. Path (1,3) (2,3) (2,2) (2,1).
 */

type Chip = NonNullable<GridFrame['board']>[number];

const top = (value: string): Chip => ({ label: 'top card', value, tone: 'purple' });

const need = (value: string): Chip => ({ label: 'need', value, tone: 'orange' });

const pile = (...items: string[]) => ({ label: 'stack', items });

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-word-search-on-board',
  solution: {
    approachId: 'iterative-backtracking-stack',
    label: 'Iterative backtracking stack',
    file: 'variants/iterative-backtracking.go',
  },
  title: 'Word Search with a pile of cards',
  kicker: 'Spell SEED with one loop and a pile of cards that remember where to try next',
  steps: [
    {
      id: 'story',
      label: 'Letter tiles',
      title: 'Can you spell SEED on the tiles?',
      tone: 'teal',
      body: [
        'Twelve letter tiles lie in a 3 × 4 board. Put your finger on one tile, then slide to a tile **next to it** — up, down, left or right, never diagonal.',
        'Can your finger spell [[green|S E E D]]? You may not land on the same tile twice.',
      ],
      note: 'The answer is just yes (true) or no (false).',
      scene: {
        kind: 'story',
        headline: 'Spell SEED with one finger',
        props: [
          {
            icon: 'letters',
            label: 'Letter board',
            sub: '3 rows × 4 cols',
            tone: 'orange',
            badge: '12',
          },
          { icon: 'person', label: 'Your finger', sub: '↑ ↓ ← → only', tone: 'teal' },
          { icon: 'scroll', label: 'The word', sub: 'S E E D', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: a pile of cards remembers the path.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Calls inside calls, or a pile of cards?',
      tone: 'pink',
      body: [
        'The main way calls dfs again for every letter. The computer quietly keeps each unfinished call, so it knows where to go back to.',
        'This way does that remembering **itself**: one loop and a [[purple|pile of cards]], one card per matched tile. Each card notes the next side to try. Same tiles, same order, same used marks — just no calls inside calls.',
      ],
      note: 'One small change: a side is checked before a card is made, so off-board and wrong tiles never get a card.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to remember the path',
        cards: [
          {
            title: 'Calls in calls',
            lines: ['dfs calls itself', 'one call per letter', 'the main way'],
            value: 'O(R·C·3^L)',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Pile of cards',
            lines: ['one loop, no calls', 'a card per matched tile', 'card: tile, letter, side'],
            value: 'O(R·C·3^L)',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Same order, same cost: only who remembers the path changes.',
      },
    },
    {
      id: 'the-card',
      label: 'One card',
      title: 'What a card remembers',
      tone: 'purple',
      body: [
        'A card holds a [[purple|tile]], which **letter** of the word that tile matched (idx), and the [[orange|next side]] to try. Sides always go in the same order: → right, ↓ down, ← left, ↑ up.',
        'The top card is where the finger stands now. The cards under it are the path that led there.',
      ],
      note: 'In the pile, **S→** means: the card for S, try right next. A card with no arrow has tried all four sides.',
      scene: {
        ...tiles,
        headline: 'A card for the S at (1, 3)',
        frames: [
          {
            hint: 'Standing on the S at (1, 3): mark it used. Its card says idx 0, next side → right.',
            marks: [{ r: 1, c: 3, tone: 'purple', style: 'fill' }],
            strip: pile('S→'),
            board: [
              top('(1,3) S, idx 0'),
              { label: 'next side', value: '→ right', tone: 'orange' },
            ],
          },
          {
            hint: 'Its sides in try order: → 1st, ↓ 2nd, ← 3rd, ↑ 4th. Right is off the board.',
            marks: [{ r: 1, c: 3, tone: 'purple', style: 'fill' }],
            arrows: [
              { from: [1, 3], to: [2, 3], tone: 'orange', label: '↓ 2nd' },
              { from: [1, 3], to: [1, 2], tone: 'orange', label: '← 3rd' },
              { from: [1, 3], to: [0, 3], tone: 'orange', label: '↑ 4th' },
            ],
            strip: pile('S→'),
            board: [
              top('(1,3) S, idx 0'),
              { label: 'next side', value: '→ right', tone: 'orange' },
            ],
            say: { text: 'each turn tries one side, then the card moves on', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'one-turn',
      label: 'One turn',
      title: 'Each turn: look at the top card',
      tone: 'orange',
      body: [
        'The loop never calls itself. Each turn it looks only at the [[purple|top card]] and asks, in order: is its letter the **last** letter of the word? Has it tried **all four** sides?',
        'If neither, it tries the card’s [[orange|next side]]. A tile that fits — on the board, not used, the right letter — gets marked and a new card on top.',
      ],
      note: 'A side that does not fit just moves the card on to its next side. Nothing is pushed.',
      scene: {
        kind: 'cards',
        headline: 'Look at the top card, then do one thing',
        cards: [
          {
            title: 'Word done?',
            lines: ['top idx = last', 'return true'],
            tone: 'green',
            icon: 'trophy',
          },
          {
            title: 'Sides used?',
            lines: ['all 4 tried', 'unmark, pop'],
            tone: 'red',
            icon: 'box',
          },
          {
            title: 'Next side',
            lines: ['fits? mark it', 'push a new card'],
            tone: 'orange',
            icon: 'stairs',
          },
        ],
        footer: 'Repeat until the pile is empty, then try the next start.',
      },
    },
    {
      id: 'dead-end',
      label: 'A dead end',
      title: 'The first S runs out of sides',
      tone: 'red',
      body: [
        'The scan tries every tile as a start, row by row. A tile that is not S gets no card at all. The first S is at (1, 0).',
        'Its four sides are F, A, the edge and A — no E anywhere. When its card has tried them all, the card is [[red|popped]] and the tile [[orange|unmarked]].',
      ],
      note: 'Unmarking matters: another path may still need that tile later.',
      scene: {
        ...tiles,
        headline: 'Looking for S E E D',
        frames: [
          {
            hint: 'Starts (0, 0) to (0, 3): A, B, C, E. None is S, so no card is made.',
            marks: [{ r: 0, c: 0, c2: 3, tone: 'red', style: 'cross' }],
            strip: pile(),
            board: [need('S (letter 0)')],
          },
          {
            hint: 'Start (1, 0) is S! Mark it used and push its card: idx 0, next side →.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'red', style: 'cross' },
              { r: 1, c: 0, tone: 'purple', style: 'fill' },
            ],
            strip: pile('S→'),
            board: [top('(1,0) S, idx 0'), need('E (letter 1)')],
          },
          {
            hint: 'Turns 1–4: → F ✗, ↓ A ✗, ← off the board, ↑ A ✗. Each try just moves the card on.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'red', style: 'cross' },
              { r: 1, c: 0, tone: 'purple', style: 'fill' },
              { r: 1, c: 1, tone: 'red', style: 'ring' },
              { r: 2, c: 0, tone: 'red', style: 'ring' },
              { r: 0, c: 0, tone: 'red', style: 'ring' },
            ],
            arrows: [
              { from: [1, 0], to: [1, 1], tone: 'red', label: '→ F' },
              { from: [1, 0], to: [2, 0], tone: 'red', label: '↓ A' },
              { from: [1, 0], to: [0, 0], tone: 'red', label: '↑ A' },
            ],
            strip: pile('S'),
            board: [top('(1,0) S, idx 0'), need('E (letter 1)')],
          },
          {
            hint: 'Turn 5: the S card has no sides left. Unmark (1, 0) and pop it. The pile is empty.',
            marks: [
              { r: 0, c: 0, c2: 3, tone: 'red', style: 'cross' },
              { r: 1, c: 0, tone: 'orange', style: 'ring' },
            ],
            strip: pile(),
            board: [{ label: 'start', value: '(1, 0) failed', tone: 'red' }],
            say: { text: 'pop = card off the pile, tile free again', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'found',
      label: 'The second S',
      title: 'The second S spells it out',
      tone: 'green',
      body: [
        'The scan skips F and C and reaches the S at (1, 3). Now each card finds the next letter — after a few sides that run off the board, and one tile that is already used.',
      ],
      note: 'The used check comes before the letter check, so (2, 3) is turned away as used — it is not a D either.',
      scene: {
        ...tiles,
        headline: 'Looking for S E E D',
        frames: [
          {
            hint: 'F and C are not S. Start (1, 3) is S: mark it, push S→. We need an E next.',
            marks: [{ r: 1, c: 3, tone: 'purple', style: 'fill' }],
            strip: pile('S→'),
            board: [top('(1,3) S, idx 0'), need('E (letter 1)')],
          },
          {
            hint: 'Turn 6: → is off the board. Turn 7: ↓ (2, 3) is E ✓ Mark it, push E→.',
            marks: [{ r: 1, c: 3, r2: 2, tone: 'purple', style: 'fill' }],
            arrows: [{ from: [1, 3], to: [2, 3], tone: 'green', label: '↓' }],
            strip: pile('S←', 'E→'),
            board: [top('(2,3) E, idx 1'), need('E (letter 2)')],
          },
          {
            hint: 'Turns 8–9: this E tries → and ↓, both off the board. Its card moves on to ←.',
            marks: [{ r: 1, c: 3, r2: 2, tone: 'purple', style: 'fill' }],
            strip: pile('S←', 'E←'),
            board: [top('(2,3) E, idx 1'), need('E (letter 2)')],
          },
          {
            hint: 'Turn 10: ← (2, 2) is E ✓ Mark it, push E→. Now we need a D.',
            marks: [
              { r: 1, c: 3, r2: 2, tone: 'purple', style: 'fill' },
              { r: 2, c: 2, tone: 'purple', style: 'fill' },
            ],
            arrows: [{ from: [2, 3], to: [2, 2], tone: 'green', label: '←' }],
            strip: pile('S←', 'E↑', 'E→'),
            board: [top('(2,2) E, idx 2'), need('D (letter 3)')],
          },
          {
            hint: 'Turn 11: → (2, 3) is an E, but already used ✗ The card moves on to ↓.',
            marks: [
              { r: 1, c: 3, r2: 2, tone: 'purple', style: 'fill' },
              { r: 2, c: 2, tone: 'purple', style: 'fill' },
              { r: 2, c: 3, tone: 'red', style: 'ring' },
            ],
            arrows: [{ from: [2, 2], to: [2, 3], tone: 'red', label: 'used' }],
            strip: pile('S←', 'E↑', 'E↓'),
            board: [top('(2,2) E, idx 2'), need('D (letter 3)')],
          },
          {
            hint: 'Turn 12: ↓ is off the board. Turn 13: ← (2, 1) is D ✓ Mark it, push D→.',
            marks: [
              { r: 1, c: 3, r2: 2, tone: 'purple', style: 'fill' },
              { r: 2, c: 1, c2: 2, tone: 'purple', style: 'fill' },
            ],
            arrows: [{ from: [2, 2], to: [2, 1], tone: 'green', label: '←' }],
            strip: pile('S←', 'E↑', 'E↑', 'D→'),
            board: [top('(2,1) D, idx 3'), need('nothing left')],
          },
          {
            hint: 'Turn 14: the top card’s idx is 3, the last letter of SEED. Return true!',
            marks: [
              { r: 1, c: 3, r2: 2, tone: 'green', style: 'fill' },
              { r: 2, c: 1, c2: 2, tone: 'green', style: 'fill' },
            ],
            path: {
              cells: [
                [1, 3],
                [2, 3],
                [2, 2],
                [2, 1],
              ],
              tone: 'green',
            },
            strip: pile('S←', 'E↑', 'E↑', 'D→'),
            board: [top('(2,1) D, idx 3'), { label: 'returns', value: 'true', tone: 'green' }],
            say: { text: 'four cards, four letters: S E E D', tone: 'green' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
