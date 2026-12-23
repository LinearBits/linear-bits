import type { ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-matrices-find-path-between-cells/iterative-dfsPart2';
import {
  base,
  chalk,
  cheese,
  route,
  stack,
  walls,
} from '../_parts/prep-matrices-find-path-between-cells/iterative-dfsShared';

/*
 * Example (same maze as the main explainer): 4 × 4, 1 = wall,
 * start (0,0), destination (3,3)
 *   0 0 0 0
 *   0 1 1 0
 *   0 0 0 1
 *   1 1 0 0
 * → [(0,0), (1,0), (2,0), (2,1), (2,2), (3,2), (3,3)]
 *
 * Instrumented trace (the Go; dirs right, down, left, up). A card is
 * "row,col + next way to try" (→ ↓ ← ↑, ✗ = all four used):
 *    1 (0,0) right (0,1) open → push   [0,0↓ 0,1→]
 *    2 (0,1) right (0,2) open → push   [0,0↓ 0,1↓ 0,2→]
 *    3 (0,2) right (0,3) open → push   [0,0↓ 0,1↓ 0,2↓ 0,3→]
 *    4 (0,3) right off the maze        [… 0,3↓]
 *    5 (0,3) down (1,3) open → push    [0,0↓ 0,1↓ 0,2↓ 0,3← 1,3→]
 *  6-9 (1,3) right off, down wall, left wall, up visited → [… 1,3✗]
 *   10 pop (1,3)                       [0,0↓ 0,1↓ 0,2↓ 0,3←]
 * 11-13 (0,3) left visited, up off → pop        [0,0↓ 0,1↓ 0,2↓]
 * 14-17 (0,2) down wall, left visited, up off → pop   [0,0↓ 0,1↓]
 * 18-21 (0,1) down wall, left visited, up off → pop   [0,0↓]
 *   22 (0,0) down (1,0) open → push    [0,0← 1,0→]
 *   23 (1,0) right (1,1) wall          [0,0← 1,0↓]
 *   24 (1,0) down (2,0) open → push    [0,0← 1,0← 2,0→]
 *   25 (2,0) right (2,1) open → push   [… 2,0↓ 2,1→]
 *   26 (2,1) right (2,2) open → push   [… 2,1↓ 2,2→]
 *   27 (2,2) right (2,3) wall          [… 2,2↓]
 *   28 (2,2) down (3,2) open → push    [… 2,2← 3,2→]
 *   29 (3,2) right (3,3) open → push   [… 3,2↓ 3,3→]
 *   30 top (3,3) is the destination → return path (7 squares)
 */

const spec: ScribbleSpec = {
  itemId: 'prep-matrices-find-path-between-cells',
  solution: {
    approachId: 'iterative-dfs',
    label: 'Iterative depth-first search',
    file: 'variants/iterative-dfs.go',
  },
  title: 'Find Path with a stack of cards',
  kicker: 'A mouse, a maze, chalk, and a pile of cards that remembers the way back',
  steps: [
    {
      id: 'story',
      label: 'The maze',
      title: 'Help the mouse reach the cheese',
      tone: 'teal',
      body: [
        'A mouse sits in the top-left corner of a maze. The [[yellow|cheese]] is in the bottom-right corner. **1** is a wall, 0 is open floor.',
        'The mouse can step right, down, left or up — never through a wall, never off the maze. Find **any** route, as a list of squares from start to cheese, or say there is none.',
      ],
      note: 'Any route is fine — it does not have to be the shortest.',
      scene: {
        kind: 'story',
        headline: 'Any route from start to cheese',
        props: [
          { icon: 'person', label: 'The mouse', sub: 'starts at (0, 0)', tone: 'teal' },
          { icon: 'map', label: 'The maze', sub: '1 = wall, 0 = open', tone: 'purple' },
          { icon: 'gift', label: 'The cheese', sub: 'waits at (3, 3)', tone: 'yellow' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: a stack of cards remembers the way back.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Let dfs call itself, or keep cards?',
      tone: 'pink',
      body: [
        'The main way lets **dfs call itself**: each call stands on one square, and Go quietly remembers which way to try next when a call comes back.',
        'This way writes that memory down. A [[orange|stack of cards]] replaces the calls, and each card says which way to try next. Same squares, same order, same route — a little more bookkeeping, and no recursion at all.',
      ],
      note: 'Both chalk each square once, so both take O(R × C) time and space.',
      scene: {
        kind: 'cards',
        headline: 'Who remembers the way back?',
        cards: [
          {
            title: 'Recursive DFS',
            lines: ['dfs calls itself', 'Go remembers the way back', 'the main way'],
            value: 'O(R·C)',
            tone: 'blue',
            icon: 'chain',
          },
          {
            title: 'Stack of cards',
            lines: [
              'we keep the stack ourselves',
              'card = square + next way',
              'one loop, no recursion',
            ],
            value: 'O(R·C)',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Here we follow the stack of cards.',
      },
    },
    {
      id: 'cards',
      label: 'The cards',
      title: 'A card: a square and its next way',
      tone: 'orange',
      body: [
        'Each card names a square and the **next way** to try from it: [[blue|→ ↓ ← ↑]], in that order, or [[red|✗]] once all four are used. The top card is where the mouse stands.',
        'One rule, again and again: look at the top card. On the cheese? Done. ✗? Throw it away — the mouse steps back. Otherwise try its next way and turn the card; an open square gets a new card on top.',
      ],
      note: 'The route is always the squares on the cards, bottom to top. Green chalk marks every square already used: it is never entered again.',
      scene: {
        ...base,
        headline: 'One card to start',
        frames: [
          {
            hint: 'The first card, 0,0→: stand on (0, 0), try right next. Down comes after that.',
            marks: [...walls, cheese, chalk(0, 0), { r: 0, c: 0, tone: 'orange', style: 'ring' }],
            arrows: [
              { from: [0, 0], to: [0, 1], tone: 'blue', label: '1 →' },
              { from: [0, 0], to: [1, 0], tone: 'blue', label: '2 ↓' },
            ],
            strip: stack([0, 0, 0]),
            say: { text: 'left and up from (0, 0) are off the maze', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'dead-end',
      label: 'Into the dead end',
      title: 'Right first… into a dead end',
      tone: 'red',
      body: [
        'Right, right, right: each open square gets a new card on top. At (1, 3) every way fails, so its card reads ✗ and is thrown away.',
        'Then each card below gets its turn again, tries its remaining ways, runs out, and is thrown away too.',
      ],
      note: 'Green = chalked. A cross = a card thrown away. The orange line is the route on the cards.',
      scene: {
        ...base,
        headline: 'The top corridor',
        frames: [
          {
            hint: 'Start: one card, 0,0→. (0, 0) is chalked.',
            marks: [...walls, cheese, chalk(0, 0)],
            path: route([0, 0, 0]),
            strip: stack([0, 0, 0]),
            board: [{ label: 'try', value: 'right', tone: 'blue' }],
          },
          {
            hint: 'Try right: (0, 1) is open. Chalk it, new card 0,1→. The card below turns to ↓.',
            marks: [...walls, cheese, chalk(0, 0, 0, 1)],
            path: route([0, 0, 1], [0, 1, 0]),
            strip: stack([0, 0, 1], [0, 1, 0]),
            board: [{ label: 'try', value: 'right: open', tone: 'green' }],
          },
          {
            hint: 'Top card 0,1→ tries right: (0, 2) is open. New card on top.',
            marks: [...walls, cheese, chalk(0, 0, 0, 2)],
            path: route([0, 0, 1], [0, 1, 1], [0, 2, 0]),
            strip: stack([0, 0, 1], [0, 1, 1], [0, 2, 0]),
            board: [{ label: 'try', value: 'right: open', tone: 'green' }],
          },
          {
            hint: 'Top card 0,2→ tries right: (0, 3) is open. New card on top.',
            marks: [...walls, cheese, chalk(0, 0, 0, 3)],
            path: route([0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 0]),
            strip: stack([0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 0]),
            board: [{ label: 'try', value: 'right: open', tone: 'green' }],
          },
          {
            hint: '0,3→ tries right: off the maze. No new card; it just turns to ↓.',
            marks: [...walls, cheese, chalk(0, 0, 0, 3)],
            path: route([0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 0]),
            strip: stack([0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 1]),
            board: [{ label: 'try', value: 'right: off', tone: 'red' }],
          },
          {
            hint: '0,3↓ tries down: (1, 3) is open. Chalk it, new card 1,3→.',
            marks: [...walls, cheese, chalk(0, 0, 0, 3), chalk(1, 3)],
            path: route([0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 2], [1, 3, 0]),
            strip: stack([0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 2], [1, 3, 0]),
            board: [{ label: 'try', value: 'down: open', tone: 'green' }],
          },
          {
            hint: '(1, 3) tries all four: off the maze, wall, wall, chalked. Its card reads ✗.',
            marks: [
              ...walls,
              cheese,
              chalk(0, 0, 0, 3),
              chalk(1, 3),
              { r: 1, c: 3, tone: 'red', style: 'ring' },
            ],
            path: route([0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 2], [1, 3, 0]),
            strip: stack([0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 2], [1, 3, 4]),
            board: [{ label: 'tries', value: 'off/wall/wall/chalk', tone: 'red' }],
          },
          {
            hint: 'Top card is ✗: throw it away. The mouse is back on (0, 3), whose card says ←.',
            marks: [
              ...walls,
              cheese,
              chalk(0, 0, 0, 3),
              chalk(1, 3),
              { r: 1, c: 3, tone: 'red', style: 'cross' },
            ],
            path: route([0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 2]),
            strip: stack([0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 2]),
            board: [{ label: 'thrown', value: '1,3', tone: 'red' }],
          },
          {
            hint: '0,3← tries left (chalked), then up (off). Now ✗: throw it away too.',
            marks: [
              ...walls,
              cheese,
              chalk(0, 0, 0, 3),
              chalk(1, 3),
              { r: 0, c: 3, r2: 1, tone: 'red', style: 'cross' },
            ],
            path: route([0, 0, 1], [0, 1, 1], [0, 2, 1]),
            strip: stack([0, 0, 1], [0, 1, 1], [0, 2, 1]),
            board: [{ label: 'thrown', value: '1,3 and 0,3', tone: 'red' }],
          },
          {
            hint: '0,2↓ tries down (wall), left (chalked), up (off). ✗: throw it away.',
            marks: [
              ...walls,
              cheese,
              chalk(0, 0, 0, 3),
              chalk(1, 3),
              { r: 0, c: 2, c2: 3, tone: 'red', style: 'cross' },
              { r: 1, c: 3, tone: 'red', style: 'cross' },
            ],
            path: route([0, 0, 1], [0, 1, 1]),
            strip: stack([0, 0, 1], [0, 1, 1]),
            board: [{ label: 'thrown', value: '3 cards', tone: 'red' }],
          },
          {
            hint: '0,1↓ tries down (wall), left (chalked), up (off). ✗: thrown away. Only 0,0↓ is left.',
            marks: [
              ...walls,
              cheese,
              chalk(0, 0, 0, 3),
              chalk(1, 3),
              { r: 0, c: 1, c2: 3, tone: 'red', style: 'cross' },
              { r: 1, c: 3, tone: 'red', style: 'cross' },
            ],
            path: route([0, 0, 1]),
            strip: stack([0, 0, 1]),
            board: [{ label: 'thrown', value: '4 cards', tone: 'red' }],
            say: { text: '4 cards thrown away, but their squares stay chalked', tone: 'red' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
