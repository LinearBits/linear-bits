import type { ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/minimum-window-substring-core/requirement-window-mapPart2';
import {
  chips,
  lr,
  sign,
  win,
} from '../_parts/minimum-window-substring-core/requirement-window-mapShared';

/*
 * Example: s = "ADOBECODEBANC", t = "ABC" → "BANC" (same as the reference).
 * Trace from the Go variant (window A/B/C counts; satisfied = kinds whose count
 * equals required; required has 3 kinds):
 *   r0 A → A1 sat 1   r1 D, r2 O   r3 B → B1 sat 2   r4 E
 *   r5 C → C1 sat 3: len 6 < 14 → best 6@0; drop A (A1 == 1) → sat 2, A0, l = 1
 *   r6 O, r7 D, r8 E   r9 B → B2 (≠ 1, no tick)   r10 A → A1 sat 3
 *   len 10, 9, 8 (l = 1, 2, 3) not < 6; drop B (B2 ≠ 1, keeps its tick) → B1, l = 4;
 *   len 7 not < 6, drop E → l = 5; len 6 (CODEBA) tie; drop C (C1 == 1) → sat 2, l = 6
 *   r11 N   r12 C → sat 3: len 7, drop O → l = 7; len 6 tie, drop D → l = 8;
 *   len 5 → best 5@8; drop E → l = 9; len 4 → best 4@9; drop B (B1 == 1) → sat 2, l = 10.
 *   Answer s[9:13] = "BANC". The window map also counts D, O, E, N (never ticked).
 */

const spec: ScribbleSpec = {
  itemId: 'minimum-window-substring-core',
  solution: {
    approachId: 'requirement-window-map',
    label: 'Requirement window map',
    file: 'variants/requirement-window-map.go',
  },
  title: 'Min Window by want-and-have ticks',
  kicker: 'Two tallies, a tick per letter kind, and a window that stretches and squeezes',
  steps: [
    {
      id: 'story',
      label: 'The letter shop',
      title: 'The shortest stretch with A, B and C',
      tone: 'teal',
      body: [
        'A long shop sign reads **ADOBECODEBANC**. You may cut out one stretch of letters in a row, and you need an [[orange|A]], a [[orange|B]] and a [[orange|C]] for your own sign.',
        'Extra letters inside are fine, but the shorter the cut, the better. Which stretch is the [[pink|shortest]]?',
      ],
      note: 'If the list had two Bs, the stretch would need two Bs. If two stretches tie, the one further left wins.',
      scene: {
        kind: 'story',
        headline: 'Cut the shortest stretch holding A, B, C',
        props: [
          {
            icon: 'letters',
            label: 'Shop sign',
            sub: 'ADOBECODEBANC',
            tone: 'orange',
            badge: '13',
          },
          { icon: 'scroll', label: 'Shopping list', sub: 'A, B, C', tone: 'purple' },
          { icon: 'magnifier', label: 'Shortest cut', sub: 'every list letter', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'find', tone: 'faint', dashed: true },
          { from: 0, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: two tallies, and a tick for each letter kind.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One owed tally, or want and have?',
      tone: 'pink',
      body: [
        'The main way keeps **one** tally of letters still owed and pays it down as letters enter. A counter, need, hits 0 when the list is covered.',
        'This way keeps [[purple|two]] tallies: what the list **wants** and what the window **has**. A letter kind gets a [[green|tick]] the moment its have reaches its want. Every kind ticked = covered.',
      ],
      note: 'Both are one pass, O(|s| + |t|). The main way uses a fixed 128-box array; the maps here keep one box per letter kind they meet (u kinds), so O(u) space.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to know the window is covered',
        cards: [
          {
            title: 'Owed tally',
            lines: [
              'one array of 128 boxes',
              'pay down as letters enter',
              'need = letters missing',
            ],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Want vs have',
            lines: [
              'two maps: want and have',
              'tick a kind when it is met',
              'covered = every kind ticked',
            ],
            value: 'O(u) space',
            tone: 'green',
            icon: 'letters',
            wins: true,
          },
        ],
        footer: 'Same window moves, same answer. Here we follow the ticks.',
      },
    },
    {
      id: 'ticks',
      label: 'Want and have',
      title: 'A tick when have meets want',
      tone: 'orange',
      body: [
        'Read the list ABC into [[orange|want]] (the code calls it required): A, B and C each want 1. That is **3 kinds**, so a covering window needs 3 ticks. The [[blue|have]] map counts what is inside the window.',
        'A letter entering bumps its have. If have now **equals** want, that kind gets a [[green|tick]]. A letter leaving while have equals want loses its tick.',
      ],
      note: 'satisfied counts ticked kinds, not letters. With t = AAB there would be 2 kinds: A wants 2, B wants 1.',
      scene: {
        kind: 'array',
        headline: 'want, have, and a tick per kind',
        showIndex: false,
        rows: [
          { label: 'letter', values: ['A', 'B', 'C'] },
          { label: 'want', values: [1, 1, 1] },
          { label: 'have', values: [0, 0, 0] },
        ],
        frames: [
          {
            hint: 'want comes from t = ABC: 1 each. have starts empty. 0 of 3 kinds ticked.',
            marks: [{ row: 1, from: 0, to: 2, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'kinds', value: '3', tone: 'orange' },
              { label: 'satisfied', value: '0', tone: 'purple' },
            ],
          },
          {
            hint: 'The first A enters: have A = 1 = want A. A gets its tick: satisfied = 1.',
            values: [
              ['A', 'B', 'C'],
              [1, 1, 1],
              [1, 0, 0],
            ],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 2, from: 0, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'kinds', value: '3', tone: 'orange' },
              { label: 'satisfied', value: '1', tone: 'purple' },
            ],
          },
          {
            hint: 'By r = 5 a B and a C are in too. All 3 kinds ticked: ADOBEC covers ABC.',
            values: [
              ['A', 'B', 'C'],
              [1, 1, 1],
              [1, 1, 1],
            ],
            marks: [{ row: 0, from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'kinds', value: '3', tone: 'orange' },
              { label: 'satisfied', value: '3', tone: 'green' },
            ],
            say: { text: 'satisfied == len(required) → covered', tone: 'green' },
          },
          {
            hint: 'Then A leaves while have A = want A, so A loses its tick: satisfied = 2.',
            values: [
              ['A', 'B', 'C'],
              [1, 1, 1],
              [0, 1, 1],
            ],
            marks: [
              { row: 0, from: 0, tone: 'red', style: 'cross' },
              { row: 0, from: 1, to: 2, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'kinds', value: '3', tone: 'orange' },
              { label: 'satisfied', value: '2', tone: 'purple' },
            ],
            say: { text: 'one kind short: not covered any more', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'grow',
      label: 'Grow to a cover',
      title: 'Grow r until all 3 kinds are ticked',
      tone: 'blue',
      body: [
        'The right edge [[blue|r]] takes one letter at a time into have. As soon as all 3 kinds are ticked, write the window down if it is the shortest yet, then try [[orange|squeezing]] from the left.',
      ],
      note: 'have counts D, O and E too, letters nobody wants. They never get a tick: want has nothing for them.',
      scene: {
        kind: 'array',
        headline: 'r grows the window',
        rows: [{ label: 'sign', values: sign }],
        frames: [
          {
            hint: 'Empty window, nothing ticked. bestLength starts at 14, longer than any window.',
            pointers: [{ at: 0, label: 'l', tone: 'orange' }],
            board: chips('A0 B0 C0', 0),
          },
          {
            hint: 'r = 0 takes A: have A = 1 = want. Tick A: 1 of 3.',
            pointers: lr(0, 0),
            marks: [win(0, 0), { from: 0, tone: 'green', style: 'ring' }],
            board: chips('A1 B0 C0', 1),
          },
          {
            hint: 'r takes D, then O. have counts them, but nobody wants them: still 1 of 3.',
            pointers: lr(0, 2),
            marks: [win(0, 2)],
            board: chips('A1 B0 C0', 1),
          },
          {
            hint: 'r = 3 takes B: tick, 2 of 3. Then E, which nobody wants.',
            pointers: lr(0, 4),
            marks: [win(0, 4), { from: 3, tone: 'green', style: 'ring' }],
            board: chips('A1 B1 C0', 2),
          },
          {
            hint: 'r = 5 takes C: 3 of 3 ticked! ADOBEC covers ABC. 6 < 14, so it is the best yet.',
            pointers: lr(0, 5),
            marks: [win(0, 5, 'green'), { from: 0, to: 5, tone: 'green', style: 'fill' }],
            board: chips('A1 B1 C1', 3, 'ADOBEC (6)'),
          },
          {
            hint: 'Squeeze: A leaves while have A = want A. Its tick comes off: 2 of 3. l = 1.',
            pointers: lr(1, 5),
            marks: [win(1, 5), { from: 0, tone: 'red', style: 'cross' }],
            board: chips('A0 B1 C1', 2, 'ADOBEC (6)'),
            say: { text: 'not covered: back to growing r', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'spare',
      label: 'A second B',
      title: 'A second B is a spare, not a tick',
      tone: 'purple',
      body: [
        'r walks on, hunting for an A. On the way it picks up a second B: have B = 2. That goes **past** want instead of landing on it, so there is no new tick.',
        'When the A arrives, all 3 kinds are ticked again. l squeezes, and the spare B lets the first B leave without B losing its tick.',
      ],
      note: 'Ties don’t count: CODEBA is also 6 letters, and the test is “shorter than”, so ADOBEC, the leftmost, stays best.',
      scene: {
        kind: 'array',
        headline: 'A spare keeps the tick',
        rows: [{ label: 'sign', values: sign }],
        frames: [
          {
            hint: 'r took O, D, E. Window DOBECODE: B and C are ticked, A is missing. 2 of 3.',
            pointers: lr(1, 8),
            marks: [win(1, 8)],
            board: chips('A0 B1 C1', 2, 'ADOBEC (6)'),
          },
          {
            hint: 'r = 9 takes B: have B = 2. It passed want B (1) instead of landing on it: no tick.',
            pointers: lr(1, 9),
            marks: [win(1, 9), { from: 9, tone: 'purple', style: 'ring' }],
            board: chips('A0 B2 C1', 2, 'ADOBEC (6)'),
          },
          {
            hint: 'r = 10 takes A: tick, 3 of 3. Covered, but 10 letters long: not shorter than 6.',
            pointers: lr(1, 10),
            marks: [win(1, 10, 'green'), { from: 10, tone: 'green', style: 'ring' }],
            board: chips('A1 B2 C1', 3, 'ADOBEC (6)'),
          },
          {
            hint: 'Squeeze out D, then O: still 3 of 3 (9, then 8 letters: not shorter). l = 3.',
            pointers: lr(3, 10),
            marks: [win(3, 10, 'green'), { from: 1, to: 2, tone: 'faint', style: 'cross' }],
            board: chips('A1 B2 C1', 3, 'ADOBEC (6)'),
          },
          {
            hint: 'Squeeze out B: have B was 2, not equal to want, so B keeps its tick. B → 1, l = 4.',
            pointers: lr(4, 10),
            marks: [win(4, 10, 'green'), { from: 3, tone: 'purple', style: 'cross' }],
            board: chips('A1 B1 C1', 3, 'ADOBEC (6)'),
            say: { text: 'the spare B paid for this one', tone: 'purple' },
          },
          {
            hint: 'Squeeze out E (ECODEBA, 7, was not shorter). CODEBA: 6 letters, a tie. l = 5.',
            pointers: lr(5, 10),
            marks: [win(5, 10, 'green'), { from: 4, tone: 'faint', style: 'cross' }],
            board: chips('A1 B1 C1', 3, 'ADOBEC (6)'),
          },
          {
            hint: 'Squeeze out C: have C = want C, so C loses its tick: 2 of 3. l = 6. Grow again.',
            pointers: lr(6, 10),
            marks: [win(6, 10), { from: 5, tone: 'red', style: 'cross' }],
            board: chips('A1 B1 C0', 2, 'ADOBEC (6)'),
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
