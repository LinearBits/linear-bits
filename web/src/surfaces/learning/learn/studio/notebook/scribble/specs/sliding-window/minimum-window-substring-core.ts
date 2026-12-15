import type { ArrayFrame, ScribbleSpec } from '../../spec/scribbleSpec';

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

const sign = ['A', 'D', 'O', 'B', 'E', 'C', 'O', 'D', 'E', 'B', 'A', 'N', 'C'];

const win = (l: number, r: number, tone: 'blue' | 'green' | 'teal' = 'blue') => ({
  from: l,
  to: r,
  tone,
  style: 'bracket' as const,
});

const lr = (l: number, r: number): NonNullable<ArrayFrame['pointers']> => [
  { at: l, label: 'l', tone: 'orange' },
  { at: r, label: 'r', tone: 'blue' },
];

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
    {
      id: 'squeeze',
      label: 'Squeeze to BANC',
      title: 'The last C, and a deep squeeze',
      tone: 'green',
      body: [
        'r picks up N, then the final C. Covered again! Now l squeezes hard, and twice the window beats the best: first [[green|EBANC]], then [[green|BANC]].',
      ],
      note: 'Each check happens before l moves on: the length is r − l + 1 for the window as it stands.',
      scene: {
        kind: 'array',
        headline: 'Squeeze while covered, keep the shortest',
        rows: [{ label: 'sign', values: sign }],
        frames: [
          {
            hint: 'Window ODEBA owes one C. need = 1.',
            pointers: lr(6, 10),
            marks: [win(6, 10)],
            board: [
              { label: 'need', value: '1', tone: 'purple' },
              { label: 'owed', value: 'A0 B0 C1', tone: 'orange' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
          {
            hint: 'r = 11 takes N: not on the list. Still owe the C.',
            pointers: lr(6, 11),
            marks: [win(6, 11)],
            board: [
              { label: 'need', value: '1', tone: 'purple' },
              { label: 'owed', value: 'A0 B0 C1', tone: 'orange' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
          {
            hint: 'r = 12 takes C: need → 0. ODEBANC covers, but 7 letters is not shorter.',
            pointers: lr(6, 12),
            marks: [win(6, 12, 'green'), { from: 12, tone: 'green', style: 'ring' }],
            board: [
              { label: 'need', value: '0', tone: 'green' },
              { label: 'owed', value: 'A0 B0 C0', tone: 'orange' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
          {
            hint: 'Squeeze out O. DEBANC: 6 letters, a tie, not shorter. l = 7.',
            pointers: lr(7, 12),
            marks: [win(7, 12, 'green'), { from: 6, tone: 'faint', style: 'cross' }],
            board: [
              { label: 'need', value: '0', tone: 'green' },
              { label: 'owed', value: 'A0 B0 C0', tone: 'orange' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
          {
            hint: 'Squeeze out D. EBANC: 5 letters, shorter than 6: the new best!',
            pointers: lr(8, 12),
            marks: [
              win(8, 12, 'green'),
              { from: 8, to: 12, tone: 'green', style: 'fill' },
              { from: 7, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'need', value: '0', tone: 'green' },
              { label: 'owed', value: 'A0 B0 C0', tone: 'orange' },
              { label: 'best', value: 'EBANC (5)', tone: 'pink' },
            ],
          },
          {
            hint: 'Squeeze out E. BANC: 4 letters, the new best!',
            pointers: lr(9, 12),
            marks: [
              win(9, 12, 'green'),
              { from: 9, to: 12, tone: 'green', style: 'fill' },
              { from: 8, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'need', value: '0', tone: 'green' },
              { label: 'owed', value: 'A0 B0 C0', tone: 'orange' },
              { label: 'best', value: 'BANC (4)', tone: 'pink' },
            ],
          },
          {
            hint: 'Squeeze out B: no spare, B owes 1, need → 1. r is at the end: stop.',
            pointers: lr(10, 12),
            marks: [win(10, 12), { from: 9, tone: 'red', style: 'cross' }],
            board: [
              { label: 'need', value: '1', tone: 'purple' },
              { label: 'owed', value: 'A0 B1 C0', tone: 'orange' },
              { label: 'best', value: 'BANC (4)', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Cut out BANC',
      tone: 'pink',
      body: [
        'The best window starts at 9 and is 4 letters long: [[pink|BANC]]. It holds a B, an A and a C, and nothing shorter does.',
        'r moved 13 times and l moved 10 times: about two looks per letter, instead of testing 91 stretches.',
      ],
      note: 'Answer: "BANC". Had need never reached 0, minLen would still be 14 (too long), and the answer would be "".',
      scene: {
        kind: 'array',
        headline: 'Shortest cover: BANC',
        rows: [{ label: 'sign', values: sign }],
        frames: [
          {
            hint: 'minStart = 9, minLen = 4: s[9:13] = BANC.',
            marks: [
              { from: 9, to: 12, tone: 'green', style: 'bracket' },
              { from: 9, to: 12, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'minStart', value: '9', tone: 'orange' },
              { label: 'minLen', value: '4', tone: 'blue' },
              { label: 'answer', value: 'BANC', tone: 'pink' },
            ],
            say: { text: 'B, A, C, and one N in between ✓', tone: 'green' },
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
        'freq is the owed tally (128 boxes, one per ASCII letter). need counts missing list letters. The outer loop grows r; the inner loop squeezes l while need is 0.',
      ],
      note: 'minLen starts at len(s) + 1, an impossible length, so “never covered” is easy to spot at the end.',
      scene: {
        kind: 'code',
        code: 'func minWindow(s string, t string) string {\n\tif len(s) < len(t) {\n\t\treturn ""\n\t}\n\tvar freq [128]int\n\tfor i := 0; i < len(t); i++ {\n\t\tfreq[t[i]]++\n\t}\n\tneed := len(t)\n\tminLen, minStart := len(s)+1, 0\n\tl := 0\n\tfor r := 0; r < len(s); r++ {\n\t\tif freq[s[r]] > 0 {\n\t\t\tneed--\n\t\t}\n\t\tfreq[s[r]]--\n\t\tfor need == 0 {\n\t\t\tif r-l+1 < minLen {\n\t\t\t\tminLen = r - l + 1\n\t\t\t\tminStart = l\n\t\t\t}\n\t\t\tfreq[s[l]]++\n\t\t\tif freq[s[l]] > 0 {\n\t\t\t\tneed++\n\t\t\t}\n\t\t\tl++\n\t\t}\n\t}\n\tif minLen > len(s) {\n\t\treturn ""\n\t}\n\treturn s[minStart : minStart+minLen]\n}\n',
        notes: [
          {
            match: 'if len(s) < len(t)',
            note: 'sign shorter than the list?',
            tone: 'red',
            role: 'guard',
            why: 'A stretch can never hold more letters than the whole sign, so there is no answer.',
          },
          {
            match: 'return ""',
            note: 'no stretch can work',
            tone: 'red',
            role: 'result',
            why: 'An empty string means “no window”.',
          },
          {
            match: 'var freq [128]int',
            note: 'one box per letter',
            tone: 'orange',
            role: 'setup',
            why: 'A plain array indexed by the letter’s code is faster than a map for letters.',
          },
          {
            match: 'for i := 0; i < len(t)',
            note: 'read the shopping list',
            tone: 'orange',
            role: 'loop',
            why: 'Each list letter adds to its box, so repeats like “AAB” would owe 2.',
          },
          {
            match: 'freq[t[i]]++',
            note: 'the list: A, B, C each owe 1',
            tone: 'orange',
            role: 'store',
            why: 'A box above 0 means the window still owes that letter.',
          },
          {
            match: 'need := len(t)',
            note: 'letters still missing: 3',
            tone: 'purple',
            role: 'setup',
            why: 'One counter tells us at a glance whether the window covers the list — no scan of 128 boxes.',
          },
          {
            match: 'minLen, minStart := len(s)+1',
            note: 'best so far: longer than any real cut',
            tone: 'pink',
            role: 'setup',
            why: 'len(s) + 1 is impossible, so any real window beats it — and the end check can tell “none found”.',
          },
          {
            match: 'l := 0',
            note: 'left edge at the start',
            tone: 'orange',
            role: 'setup',
            why: 'The window starts empty at the first letter.',
          },
          {
            match: 'for r := 0',
            note: 'r grows the window',
            tone: 'blue',
            role: 'loop',
            why: 'Every letter enters the window once through r.',
          },
          {
            match: 'if freq[s[r]] > 0',
            note: 'an owed letter: one less missing',
            tone: 'green',
            role: 'compare',
            why: 'Only a letter the list still wants counts — the second B is a spare and doesn’t.',
          },
          {
            match: 'need--',
            note: 'one fewer letter missing',
            tone: 'green',
            role: 'update',
            why: 'At r = 5 the C brings need to 0: ADOBEC covers the list.',
          },
          {
            match: 'freq[s[r]]--',
            note: 'pay it down (below 0 = spare)',
            tone: 'purple',
            role: 'update',
            why: 'Non-list letters and spares go negative, so they can leave later without owing anything.',
          },
          {
            match: 'for need == 0',
            note: 'covered: squeeze from the left',
            tone: 'orange',
            role: 'loop',
            why: 'While nothing is owed, a shorter window might still cover the list.',
          },
          {
            match: 'if r-l+1 < minLen',
            note: 'strictly shorter? new best',
            tone: 'pink',
            role: 'compare',
            why: 'Every covering window is a candidate; strictly shorter keeps the earliest one on ties.',
          },
          {
            match: 'minLen = r - l + 1',
            note: 'remember the length',
            tone: 'pink',
            role: 'update',
            why: 'Shrinks from 6 (ADOBEC) to 5 (EBANC) to 4 (BANC).',
          },
          {
            match: 'minStart = l',
            note: 'and where it starts',
            tone: 'pink',
            role: 'update',
            why: 'Only the start and length are kept, so no string is copied until the end.',
          },
          {
            match: 'freq[s[l]]++',
            note: 'the left letter leaves',
            tone: 'orange',
            role: 'update',
            why: 'Leaving gives the letter back to its box.',
          },
          {
            match: 'if freq[s[l]] > 0',
            note: 'no spare left: owed again',
            tone: 'red',
            role: 'compare',
            why: 'If the box climbs above 0, the window just lost a letter it needed.',
          },
          {
            match: 'need++',
            note: 'one letter missing again',
            tone: 'red',
            role: 'update',
            why: 'need > 0 ends the squeeze; r must grow again.',
          },
          {
            match: 'l++',
            note: 'left edge steps in',
            tone: 'orange',
            role: 'move',
            why: 'l only ever moves forward, so each letter leaves at most once.',
          },
          {
            match: 'if minLen > len(s)',
            note: 'never covered?',
            tone: 'red',
            role: 'guard',
            why: 'minLen still at its impossible start means no window ever held the list.',
          },
          {
            match: 'return ""',
            note: 'no window found',
            tone: 'red',
            role: 'result',
            why: 'Nothing to cut out.',
          },
          {
            match: 'return s[minStart',
            note: 'cut out the best window',
            tone: 'pink',
            role: 'result',
            why: 'Start 9, length 4: BANC.',
          },
        ],
        cost: {
          time: 'r and l each cross s once → O(|s| + |t|)',
          space: 'a fixed 128-box tally → O(1)',
        },
      },
    },
  ],
};

export default spec;
