import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "anagram", t = "nagaram" → true. Second look: "rat" vs "car" → false.
 * Trace from the catalog solution (cnt after each i: s[i] gets +1, t[i] gets −1):
 *   i=0 a,n {a:1, n:-1}        i=1 n,a {a:0, n:0}
 *   i=2 a,g {a:1, n:0, g:-1}   i=3 g,a {a:0, n:0, g:0}
 *   i=4 r,r {.., r:0}          i=5 a,a {.., a:0}      i=6 m,m {.., m:0}
 *   every count is 0 → true.
 *   rat/car: i=0 {r:1, c:-1}  i=1 {r:1, c:-1, a:0}  i=2 {r:0, c:-1, a:0, t:1} → false.
 * Go walks the map in random order, so the first non-zero count it meets may be
 * c or t; either way the answer is false.
 */

const s = ['a', 'n', 'a', 'g', 'r', 'a', 'm'];
const t = ['n', 'a', 'g', 'a', 'r', 'a', 'm'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-is-anagram',
  title: 'How Valid Anagram works',
  kicker: 'Two bags of letter tiles and one tally sheet that adds and takes away',
  steps: [
    {
      id: 'story',
      label: 'Two bags of tiles',
      title: 'Do both bags hold the same tiles?',
      tone: 'teal',
      body: [
        'Bag one spells **anagram**. Bag two spells **nagaram**. Tip them out and shuffle.',
        'Could you build each word from the other bag’s tiles? That needs the **same letters**, each the **same number of times**.',
      ],
      note: 'Only lowercase letters a to z appear on the tiles.',
      scene: {
        kind: 'story',
        headline: 'Same tiles, maybe in a different order?',
        props: [
          { icon: 'backpack', label: 'Bag s', sub: 'a n a g r a m', tone: 'orange', badge: '7' },
          { icon: 'scale', label: 'Tally sheet', sub: '+ for s, − for t', tone: 'blue' },
          { icon: 'backpack', label: 'Bag t', sub: 'n a g a r a m', tone: 'purple', badge: '7' },
        ],
        arrows: [
          { from: 0, to: 1, label: '+1 each', tone: 'faint', dashed: true },
          { from: 2, to: 1, label: '−1 each', tone: 'faint', dashed: true },
        ],
        footer: 'Answer true or false.',
      },
    },
    {
      id: 'ideas',
      label: 'Three ideas',
      title: 'Sorting works, one tally is quicker',
      tone: 'red',
      body: [
        'You could **sort** both words (aaagmnr and aaagmnr) and compare. Sorting does more work than we need.',
        'You could keep **two** tally sheets and compare them. Or keep **one** sheet: each tile from s adds one, each tile from t takes one away. Twins leave every count at [[green|0]].',
      ],
      scene: {
        kind: 'cards',
        headline: 'How to compare two bags?',
        cards: [
          {
            title: 'Sort both',
            lines: ['aaagmnr', 'aaagmnr', 'sorting costs'],
            value: 'ok',
            tone: 'orange',
          },
          {
            title: 'Two tallies',
            lines: ['count s, count t', 'then compare', 'two sheets'],
            value: 'ok',
            tone: 'blue',
          },
          {
            title: 'One ± tally',
            lines: ['s adds, t takes', 'all zero = twins', 'one pass'],
            value: 'best',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'The Go solution uses one sheet with + and −.',
      },
    },
    {
      id: 'length',
      label: 'Count tiles first',
      title: 'Different sizes can never match',
      tone: 'purple',
      body: [
        'Before any tally, count the tiles. If one bag has **more** tiles than the other, they cannot be twins. Answer false at once.',
        'Here both bags hold 7 tiles, so we keep going. Equal lengths also let us read **both** words with one finger i.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Step zero: compare the lengths',
        cards: [
          {
            title: 'abc vs abcd',
            lines: ['3 tiles vs 4 tiles', 'one extra tile'],
            value: 'false',
            tone: 'red',
          },
          {
            title: 'anagram/nagaram',
            lines: ['7 tiles vs 7 tiles', 'go on to the tally'],
            value: 'tally',
            tone: 'green',
            wins: true,
          },
        ],
        footer: 'One quick check saves the whole tally.',
      },
    },
    {
      id: 'walk',
      label: 'Add and take away',
      title: 'Plus for s, minus for t',
      tone: 'green',
      body: [
        'Finger [[green|i]] points at one tile in each word. The tile in s adds 1 to its letter. The tile in t takes 1 away from its letter.',
        'When the same letter comes from both bags, the + and − cancel out.',
      ],
      note: 'Each box on the sheet shows a letter and its count: “n −1” means t has shown one more n than s so far.',
      scene: {
        kind: 'array',
        headline: 'Two words, one ± tally sheet',
        rows: [
          { label: 's', values: s },
          { label: 't', values: t },
          { label: 'tally', values: ['', '', '', '', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'An empty tally sheet. Finger i is about to start at 0.',
          },
          {
            hint: 'i = 0: s gives a (+1), t gives n (−1).',
            values: [s, t, ['a 1', 'n −1', '', '', '']],
            pointers: [{ at: 0, label: 'i', tone: 'green' }],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'ring' },
              { row: 1, from: 0, tone: 'red', style: 'ring' },
            ],
          },
          {
            hint: 'i = 1: s gives n (+1), t gives a (−1). Both cancel back to 0.',
            values: [s, t, ['a 0', 'n 0', '', '', '']],
            pointers: [{ at: 1, label: 'i', tone: 'green' }],
            marks: [
              { row: 0, from: 1, tone: 'green', style: 'ring' },
              { row: 1, from: 1, tone: 'red', style: 'ring' },
            ],
          },
          {
            hint: 'i = 2: s gives a (+1), t gives g (−1).',
            values: [s, t, ['a 1', 'n 0', 'g −1', '', '']],
            pointers: [{ at: 2, label: 'i', tone: 'green' }],
            marks: [
              { row: 0, from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 2, tone: 'red', style: 'ring' },
            ],
          },
          {
            hint: 'i = 3: s gives g (+1), t gives a (−1). Back to all zeros.',
            values: [s, t, ['a 0', 'n 0', 'g 0', '', '']],
            pointers: [{ at: 3, label: 'i', tone: 'green' }],
            marks: [
              { row: 0, from: 3, tone: 'green', style: 'ring' },
              { row: 1, from: 3, tone: 'red', style: 'ring' },
            ],
          },
          {
            hint: 'i = 4: r from both bags. +1 then −1: r stays at 0.',
            values: [s, t, ['a 0', 'n 0', 'g 0', 'r 0', '']],
            pointers: [{ at: 4, label: 'i', tone: 'green' }],
            marks: [
              { row: 0, from: 4, tone: 'green', style: 'ring' },
              { row: 1, from: 4, tone: 'red', style: 'ring' },
            ],
          },
          {
            hint: 'i = 5: a from both bags. a stays at 0.',
            pointers: [{ at: 5, label: 'i', tone: 'green' }],
            marks: [
              { row: 0, from: 5, tone: 'green', style: 'ring' },
              { row: 1, from: 5, tone: 'red', style: 'ring' },
            ],
          },
          {
            hint: 'i = 6: m from both bags. m stays at 0.',
            values: [s, t, ['a 0', 'n 0', 'g 0', 'r 0', 'm 0']],
            pointers: [{ at: 6, label: 'i', tone: 'green' }],
            marks: [
              { row: 0, from: 6, tone: 'green', style: 'ring' },
              { row: 1, from: 6, tone: 'red', style: 'ring' },
            ],
          },
          {
            hint: 'Read the sheet: every letter is back at 0. The bags match!',
            marks: [{ row: 2, from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [
              { label: 'non-zero', value: 'none' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'mismatch',
      label: 'A bag that differs',
      title: 'rat and car do not match',
      tone: 'orange',
      body: [
        'Try **rat** against **car**. Both have 3 tiles, so the tally runs.',
        'At the end the sheet still says [[red|t 1]] and [[red|c −1]]: bag s had a t that bag t never took away, and bag t had a c that bag s never added.',
      ],
      scene: {
        kind: 'array',
        headline: 'Same tally, different bags',
        rows: [
          { label: 's', values: ['r', 'a', 't'] },
          { label: 't', values: ['c', 'a', 'r'] },
          { label: 'tally', values: ['', '', '', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'rat and car: 3 tiles each. An empty sheet.',
          },
          {
            hint: 'i = 0: s gives r (+1), t gives c (−1).',
            values: [
              ['r', 'a', 't'],
              ['c', 'a', 'r'],
              ['r 1', 'c −1', '', ''],
            ],
            pointers: [{ at: 0, label: 'i', tone: 'green' }],
          },
          {
            hint: 'i = 1: a from both bags: a is 0.',
            values: [
              ['r', 'a', 't'],
              ['c', 'a', 'r'],
              ['r 1', 'c −1', 'a 0', ''],
            ],
            pointers: [{ at: 1, label: 'i', tone: 'green' }],
          },
          {
            hint: 'i = 2: s gives t (+1), t gives r (−1). r cancels, t does not.',
            values: [
              ['r', 'a', 't'],
              ['c', 'a', 'r'],
              ['r 0', 'c −1', 'a 0', 't 1'],
            ],
            pointers: [{ at: 2, label: 'i', tone: 'green' }],
          },
          {
            hint: 'c and t are not 0, so the bags are different.',
            marks: [
              { row: 2, from: 1, tone: 'red', style: 'ring' },
              { row: 2, from: 3, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'answer', value: 'false', tone: 'red' }],
            say: { text: 'one non-zero count is enough to say no', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'anagram and nagaram are twins',
      tone: 'pink',
      body: [
        'Both bags hold three a, one n, one g, one r and one m. Every + met its −, so the tally sheet ended at all zeros.',
      ],
      note: 'Answer: true. For rat and car: false.',
      scene: {
        kind: 'array',
        headline: 'The same tiles in both bags',
        showIndex: false,
        rows: [
          { label: 'letter', values: ['a', 'n', 'g', 'r', 'm'] },
          { label: 'in s', values: [3, 1, 1, 1, 1] },
          { label: 'in t', values: [3, 1, 1, 1, 1] },
        ],
        frames: [
          {
            hint: 'Each letter shows up the same number of times in s and t.',
            marks: [
              { row: 1, from: 0, to: 4, tone: 'green', style: 'fill' },
              { row: 2, from: 0, to: 4, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'tiles', value: '7 and 7' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
            say: { text: 'same letters, same counts ✓', tone: 'green' },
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
        'The length check is step zero. cnt is the one tally sheet; finger i adds for s and takes away for t. The last loop looks for any count that is not 0.',
      ],
      note: 'Go reads the map in random order, so for rat/car it may notice c or t first. Both give false.',
      scene: {
        kind: 'code',
        code: 'func isAnagram(s, t string) bool {\n\tif len(s) != len(t) {\n\t\treturn false\n\t}\n\tcnt := map[byte]int{}\n\tfor i := 0; i < len(s); i++ {\n\t\tcnt[s[i]]++\n\t\tcnt[t[i]]--\n\t}\n\tfor _, v := range cnt {\n\t\tif v != 0 {\n\t\t\treturn false\n\t\t}\n\t}\n\treturn true\n}\n',
        notes: [
          {
            match: 'if len(s) != len(t) {',
            note: 'different tile counts: no match',
            tone: 'purple',
            role: 'guard',
            why: 'Bags with a different number of tiles can never be twins, so we skip the whole tally.',
          },
          {
            match: 'return false',
            note: 'sizes differ: not twins',
            tone: 'purple',
            role: 'result',
            why: 'abc vs abcd ends here with false, before any counting.',
          },
          {
            match: 'cnt := map[byte]int{}',
            note: 'the one tally sheet',
            tone: 'blue',
            role: 'setup',
            why: 'One sheet that adds for s and takes away for t replaces sorting or keeping two sheets.',
          },
          {
            match: 'for i := 0; i < len(s); i++ {',
            note: 'finger i reads both words at once',
            tone: 'green',
            role: 'loop',
            why: 'Equal lengths (7 and 7) let one finger visit the same spot in both words.',
          },
          {
            match: 'cnt[s[i]]++',
            note: 'tile from s: +1',
            tone: 'green',
            role: 'update',
            why: 'Each tile from bag s adds one to its letter on the sheet.',
          },
          {
            match: 'cnt[t[i]]--',
            note: 'tile from t: −1',
            tone: 'red',
            role: 'update',
            why: 'A matching tile from bag t cancels it; for rat/car, c is left at −1.',
          },
          {
            match: 'for _, v := range cnt {',
            note: 'read every count on the sheet',
            tone: 'blue',
            role: 'loop',
            why: 'Twins leave every letter at 0, so we look for any count that is not.',
          },
          {
            match: 'if v != 0 {',
            note: 'a leftover count: not twins',
            tone: 'red',
            role: 'compare',
            why: 'rat/car leaves t at 1 and c at −1; Go may meet either first, both mean false.',
          },
          {
            match: 'return false',
            note: 'a letter did not cancel: false',
            tone: 'red',
            role: 'result',
            why: 'One non-zero count is enough to say the bags differ.',
          },
          {
            match: 'return true',
            note: 'every count back at 0',
            tone: 'green',
            role: 'result',
            why: 'For anagram/nagaram every + met its −, so the bags hold the same tiles.',
          },
        ],
        cost: {
          time: 'one pass over both words, one over the sheet → O(n)',
          space: 'at most 26 letters on the sheet → O(1)',
        },
      },
    },
  ],
};

export default spec;
