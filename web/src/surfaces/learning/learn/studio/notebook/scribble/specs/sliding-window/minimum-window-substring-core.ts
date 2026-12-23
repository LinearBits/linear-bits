import type { ScribbleSpec } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/minimum-window-substring-core/stepsPart2';
import { lr, sign, win } from './_parts/minimum-window-substring-core/stepsShared';

/*
 * Example: s = "ADOBECODEBANC", t = "ABC" → "BANC".
 * Trace from the Go reference (freq[A], freq[B], freq[C]; need):
 *   r0 A → A0 B1 C1 need 2   r1 D, r2 O: no change   r3 B → B0 need 1   r4 E: no change
 *   r5 C → C0 need 0: window 0..5 ADOBEC len 6 → best 6@0; drop A → A1 need 1, l = 1
 *   r6 O, r7 D, r8 E: no change   r9 B → B −1 (a spare), need 1   r10 A → A0 need 0
 *   window 1..10 len 10 (not < 6); drop D → l2 (9), drop O → l3 (8), drop B → B0 l4 (7),
 *   drop E → l5 CODEBA len 6 (not < 6); drop C → C1 need 1, l = 6
 *   r11 N: no change   r12 C → C0 need 0: window 6..12 len 7; drop O → l7 (6);
 *   drop D → l8 EBANC len 5 → best 5@8; drop E → l9 BANC len 4 → best 4@9;
 *   drop B → B1 need 1, l = 10. r ends. Answer s[9:13] = "BANC".
 * (The Python version counts covered letter kinds instead; the frames follow the Go freq/need.)
 */

const spec: ScribbleSpec = {
  itemId: 'minimum-window-substring-core',
  title: 'How Minimum Window Substring works',
  kicker: 'A shop sign, a list of letters, and a window that stretches and squeezes',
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
        footer: 'ADOBEC works (6 letters). Can we do better?',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to look',
      title: 'Test every stretch?',
      tone: 'pink',
      body: [
        'The obvious way: try every start and every end, and count the letters inside each stretch. Thirteen letters already give 91 stretches.',
        'The smart way: a [[blue|window]] whose right edge grows until the list is covered, then whose left edge squeezes in while it still is.',
      ],
      note: 'Each edge only ever moves right, so each letter goes in once and out once.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the shortest stretch',
        cards: [
          {
            title: 'Every stretch',
            lines: [
              'every start, every end',
              'count letters each time',
              '13 letters → 91 stretches',
            ],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Grow and squeeze',
            lines: [
              'r grows until covered',
              'l squeezes while covered',
              'each letter in, then out',
            ],
            value: '1 pass',
            tone: 'green',
            icon: 'letters',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'owed',
      label: 'The owed tally',
      title: 'A tally of letters still owed',
      tone: 'orange',
      body: [
        'Keep a box per letter, [[orange|freq]]. Read the list first: A, B and C each owe 1. A counter [[purple|need]] says how many list letters are still missing: 3.',
        'A letter entering the window pays its box down by 1. If the box was above 0, it was a letter we needed, so need drops too.',
      ],
      note: 'A box below 0 is a spare: the window holds more of that letter than the list asks for. Letters not on the list just go negative and never touch need.',
      scene: {
        kind: 'array',
        headline: 'freq = letters still owed',
        showIndex: false,
        rows: [
          { label: 'letter', values: ['A', 'B', 'C'] },
          { label: 'freq', values: [0, 0, 0] },
        ],
        frames: [
          { hint: 'One box for each letter on the list.' },
          {
            hint: 'Read the list ABC: A, B and C each owe 1. need = 3.',
            values: [
              ['A', 'B', 'C'],
              [1, 1, 1],
            ],
            marks: [{ row: 1, from: 0, to: 2, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'list', value: 'ABC', tone: 'purple' },
              { label: 'need', value: '3', tone: 'purple' },
            ],
            say: { text: 'need = 0 means the window covers the list', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'grow',
      label: 'Grow to a cover',
      title: 'Grow r until nothing is owed',
      tone: 'blue',
      body: [
        'The right edge [[blue|r]] takes one letter at a time. As soon as need hits 0, the window covers the list: write down its length, then try [[orange|squeezing]] from the left.',
      ],
      note: 'Squeezing out a list letter that has no spare makes it owed again, and need goes back up to 1.',
      scene: {
        kind: 'array',
        headline: 'r grows the window',
        rows: [{ label: 'sign', values: sign }],
        frames: [
          {
            hint: 'Empty window. A, B and C each owe 1.',
            pointers: [{ at: 0, label: 'l', tone: 'orange' }],
            board: [
              { label: 'need', value: '3', tone: 'purple' },
              { label: 'owed', value: 'A1 B1 C1', tone: 'orange' },
            ],
          },
          {
            hint: 'r = 0 takes A: A was owed, so A → 0 and need → 2.',
            pointers: lr(0, 0),
            marks: [win(0, 0), { from: 0, tone: 'green', style: 'ring' }],
            board: [
              { label: 'need', value: '2', tone: 'purple' },
              { label: 'owed', value: 'A0 B1 C1', tone: 'orange' },
            ],
          },
          {
            hint: 'r takes D, then O: not on the list. need stays 2.',
            pointers: lr(0, 2),
            marks: [win(0, 2)],
            board: [
              { label: 'need', value: '2', tone: 'purple' },
              { label: 'owed', value: 'A0 B1 C1', tone: 'orange' },
            ],
          },
          {
            hint: 'r = 3 takes B: B → 0, need → 1. Then E, not on the list.',
            pointers: lr(0, 4),
            marks: [win(0, 4), { from: 3, tone: 'green', style: 'ring' }],
            board: [
              { label: 'need', value: '1', tone: 'purple' },
              { label: 'owed', value: 'A0 B0 C1', tone: 'orange' },
            ],
          },
          {
            hint: 'r = 5 takes C: need → 0! ADOBEC covers the list. Length 6: the best so far.',
            pointers: lr(0, 5),
            marks: [win(0, 5, 'green'), { from: 0, to: 5, tone: 'green', style: 'fill' }],
            board: [
              { label: 'need', value: '0', tone: 'green' },
              { label: 'owed', value: 'A0 B0 C0', tone: 'orange' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
          {
            hint: 'Squeeze: A leaves. It had no spare, so A owes 1 again, need → 1. l = 1.',
            pointers: lr(1, 5),
            marks: [win(1, 5), { from: 0, tone: 'red', style: 'cross' }],
            board: [
              { label: 'need', value: '1', tone: 'purple' },
              { label: 'owed', value: 'A1 B0 C0', tone: 'orange' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
            say: { text: 'covered no more: back to growing r', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'spare',
      label: 'A spare B',
      title: 'A spare letter lets l squeeze further',
      tone: 'purple',
      body: [
        'r walks on hunting for an A. On the way it picks up a second B. That B is a [[purple|spare]]: its box goes to −1.',
        'When the A arrives, the window covers again, but it is long. l squeezes out letters while need stays 0, and the spare B lets it slip past the first B.',
      ],
      note: 'A tie does not count: CODEBA is also 6 letters, and the rule is “shorter than”, so ADOBEC, the leftmost, stays best.',
      scene: {
        kind: 'array',
        headline: 'A spare keeps the window covered',
        rows: [{ label: 'sign', values: sign }],
        frames: [
          {
            hint: 'r took O, D, E (not on the list). Window DOBECODE still owes one A.',
            pointers: lr(1, 8),
            marks: [win(1, 8)],
            board: [
              { label: 'need', value: '1', tone: 'purple' },
              { label: 'owed', value: 'A1 B0 C0', tone: 'orange' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
          {
            hint: 'r = 9 takes B. B was not owed, so B → −1: a spare. need stays 1.',
            pointers: lr(1, 9),
            marks: [win(1, 9), { from: 9, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'need', value: '1', tone: 'purple' },
              { label: 'owed', value: 'A1 B-1 C0', tone: 'orange' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
          {
            hint: 'r = 10 takes A: need → 0. Covered, but 10 letters long: not shorter than 6.',
            pointers: lr(1, 10),
            marks: [win(1, 10, 'green'), { from: 10, tone: 'green', style: 'ring' }],
            board: [
              { label: 'need', value: '0', tone: 'green' },
              { label: 'owed', value: 'A0 B-1 C0', tone: 'orange' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
          {
            hint: 'Squeeze out D, then O: not on the list. Still covered, l = 3.',
            pointers: lr(3, 10),
            marks: [win(3, 10, 'green'), { from: 1, to: 2, tone: 'faint', style: 'cross' }],
            board: [
              { label: 'need', value: '0', tone: 'green' },
              { label: 'owed', value: 'A0 B-1 C0', tone: 'orange' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
          {
            hint: 'Squeeze out B: the spare covers it. B −1 → 0, need stays 0. l = 4.',
            pointers: lr(4, 10),
            marks: [win(4, 10, 'green'), { from: 3, tone: 'purple', style: 'cross' }],
            board: [
              { label: 'need', value: '0', tone: 'green' },
              { label: 'owed', value: 'A0 B0 C0', tone: 'orange' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
            say: { text: 'the spare B paid for this one', tone: 'purple' },
          },
          {
            hint: 'Squeeze out E. Window CODEBA: 6 letters, a tie, not shorter. l = 5.',
            pointers: lr(5, 10),
            marks: [win(5, 10, 'green'), { from: 4, tone: 'faint', style: 'cross' }],
            board: [
              { label: 'need', value: '0', tone: 'green' },
              { label: 'owed', value: 'A0 B0 C0', tone: 'orange' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
          {
            hint: 'Squeeze out C: no spare, so C owes 1 and need → 1. l = 6. Back to growing.',
            pointers: lr(6, 10),
            marks: [win(6, 10), { from: 5, tone: 'red', style: 'cross' }],
            board: [
              { label: 'need', value: '1', tone: 'purple' },
              { label: 'owed', value: 'A0 B0 C1', tone: 'orange' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
