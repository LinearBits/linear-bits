import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "anagram", t = "nagaram" → true. Second look: "rat" vs "car" → false.
 * Same words as the main explainer. Trace from the instrumented Go:
 *   lengths 7 and 7 → go on. sorted left = aaagmnr, sorted right = aaagmnr.
 *   index 0..6: a=a a=a a=a g=g m=m n=n r=r → true.
 *   rat/car: lengths 3 and 3. sorted left = art, sorted right = acr.
 *   index 0 a=a, index 1 r≠c → false (index 2 is never read).
 * Sorting bytes gives one fixed result whatever order sort.Slice swaps in, so
 * Go and Python draw the same rows.
 */

const sSorted = ['a', 'a', 'a', 'g', 'm', 'n', 'r'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-is-anagram',
  solution: {
    approachId: 'sorted-byte-comparison',
    label: 'Sorted byte comparison',
    file: 'variants/sorted-bytes.go',
  },
  title: 'Valid Anagram by sorting the tiles',
  kicker: 'Line both bags up from a to z, then compare them tile by tile',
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
          { icon: 'shelf', label: 'Sorting tray', sub: 'a to z order', tone: 'blue' },
          { icon: 'backpack', label: 'Bag t', sub: 'n a g a r a m', tone: 'purple', badge: '7' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'line up', tone: 'faint', dashed: true },
          { from: 2, to: 1, label: 'line up', tone: 'faint', dashed: true },
        ],
        footer: 'This time: put both bags in a to z order, then compare.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Tally the tiles, or sort them?',
      tone: 'pink',
      body: [
        'The main way keeps **one tally sheet**: each tile from s adds 1, each tile from t takes 1 away, and twins end at all zeros.',
        'This way is different: copy both bags, [[green|sort each copy from a to z]], and compare the two rows box by box. Twin bags sort into the **very same row**.',
      ],
      note: 'Fair warning: sorting costs O(n log n) time and two copies cost O(n) space. The tally is O(n) with 26 counts.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to compare two bags',
        cards: [
          {
            title: 'One ± tally',
            lines: ['s adds, t takes away', 'all zero = twins', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'scale',
          },
          {
            title: 'Sort and compare',
            lines: ['copy both bags', 'sort each copy a to z', 'compare box by box'],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'Here we follow sort-and-compare. It is easy to trust.',
      },
    },
    {
      id: 'sort',
      label: 'Line them up',
      title: 'Sorted twins look exactly alike',
      tone: 'blue',
      body: [
        'First count the tiles: 7 and 7, so the bags might match. (Different counts would mean false at once.)',
        'Now copy each bag into a row and [[blue|sort]] it: a’s first, then g, m, n, r. Shuffled twins turn into **the same row**, because every letter shows up the same number of times.',
      ],
      note: 'left and right are copies, so the words s and t themselves stay as they were.',
      scene: {
        kind: 'array',
        headline: 'Copy each bag, then sort the copy',
        rows: [
          { label: 'left = s', values: ['a', 'n', 'a', 'g', 'r', 'a', 'm'] },
          { label: 'right = t', values: ['n', 'a', 'g', 'a', 'r', 'a', 'm'] },
        ],
        frames: [
          {
            hint: 'Both bags hold 7 tiles. Copy them out: left from s, right from t.',
            board: [{ label: 'lengths', value: '7 and 7', tone: 'green' }],
          },
          {
            hint: 'Sort left from a to z: a a a g m n r.',
            fresh: true,
            values: [sSorted, ['n', 'a', 'g', 'a', 'r', 'a', 'm']],
            marks: [{ row: 0, from: 0, to: 6, tone: 'blue', style: 'fill' }],
            board: [{ label: 'left', value: 'aaagmnr', tone: 'blue' }],
          },
          {
            hint: 'Sort right too: also a a a g m n r.',
            fresh: true,
            values: [sSorted, sSorted],
            marks: [
              { row: 0, from: 0, to: 6, tone: 'blue', style: 'fill' },
              { row: 1, from: 0, to: 6, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'left', value: 'aaagmnr', tone: 'blue' },
              { label: 'right', value: 'aaagmnr', tone: 'blue' },
            ],
            say: { text: 'same letters, same counts → same row', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'compare',
      label: 'Box by box',
      title: 'Compare the two rows, box by box',
      tone: 'green',
      body: [
        'Finger [[green|index]] walks along both sorted rows at once. If the two boxes ever hold different letters, the bags differ.',
        'Here every pair of boxes matches, all the way to the end.',
      ],
      scene: {
        kind: 'array',
        headline: 'Two sorted rows side by side',
        rows: [
          { label: 'left', values: sSorted },
          { label: 'right', values: sSorted },
        ],
        frames: [
          {
            hint: 'Both rows sorted. Finger index is about to start at 0.',
          },
          {
            hint: 'index 0: a and a. Same.',
            pointers: [{ at: 0, label: 'index', tone: 'green' }],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'ring' },
              { row: 1, from: 0, tone: 'green', style: 'ring' },
            ],
          },
          {
            hint: 'index 1: a and a. Same.',
            pointers: [{ at: 1, label: 'index', tone: 'green' }],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'done' },
              { row: 0, from: 1, tone: 'green', style: 'ring' },
              { row: 1, from: 1, tone: 'green', style: 'ring' },
            ],
          },
          {
            hint: 'index 2: a and a. Same.',
            pointers: [{ at: 2, label: 'index', tone: 'green' }],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 0, from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 2, tone: 'green', style: 'ring' },
            ],
          },
          {
            hint: 'index 3: g and g. Same.',
            pointers: [{ at: 3, label: 'index', tone: 'green' }],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 0, from: 3, tone: 'green', style: 'ring' },
              { row: 1, from: 3, tone: 'green', style: 'ring' },
            ],
          },
          {
            hint: 'index 4: m and m. Same.',
            pointers: [{ at: 4, label: 'index', tone: 'green' }],
            marks: [
              { row: 0, from: 0, to: 3, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 3, tone: 'green', style: 'done' },
              { row: 0, from: 4, tone: 'green', style: 'ring' },
              { row: 1, from: 4, tone: 'green', style: 'ring' },
            ],
          },
          {
            hint: 'index 5: n and n. Same.',
            pointers: [{ at: 5, label: 'index', tone: 'green' }],
            marks: [
              { row: 0, from: 0, to: 4, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 4, tone: 'green', style: 'done' },
              { row: 0, from: 5, tone: 'green', style: 'ring' },
              { row: 1, from: 5, tone: 'green', style: 'ring' },
            ],
          },
          {
            hint: 'index 6: r and r. Same.',
            pointers: [{ at: 6, label: 'index', tone: 'green' }],
            marks: [
              { row: 0, from: 0, to: 5, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 5, tone: 'green', style: 'done' },
              { row: 0, from: 6, tone: 'green', style: 'ring' },
              { row: 1, from: 6, tone: 'green', style: 'ring' },
            ],
          },
          {
            hint: 'The finger reached the end with no mismatch. The bags match!',
            marks: [
              { row: 0, from: 0, to: 6, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 6, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'mismatches', value: '0' },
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
        'Try **rat** against **car**. Both have 3 tiles, so the copies get sorted: rat becomes **art** and car becomes **acr**.',
        'The first boxes are both a. The second boxes are [[red|r and c]]: different letters, so the answer is false right there.',
      ],
      scene: {
        kind: 'array',
        headline: 'Sorted copies of rat and car',
        rows: [
          { label: 'left = s', values: ['r', 'a', 't'] },
          { label: 'right = t', values: ['c', 'a', 'r'] },
        ],
        frames: [
          {
            hint: 'rat and car: 3 tiles each, so we keep going.',
            board: [{ label: 'lengths', value: '3 and 3', tone: 'green' }],
          },
          {
            hint: 'Sort both copies: rat → a r t, car → a c r.',
            fresh: true,
            values: [
              ['a', 'r', 't'],
              ['a', 'c', 'r'],
            ],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'blue', style: 'fill' },
              { row: 1, from: 0, to: 2, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'left', value: 'art', tone: 'blue' },
              { label: 'right', value: 'acr', tone: 'blue' },
            ],
          },
          {
            hint: 'index 0: a and a. Same.',
            pointers: [{ at: 0, label: 'index', tone: 'green' }],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'ring' },
              { row: 1, from: 0, tone: 'green', style: 'ring' },
            ],
          },
          {
            hint: 'index 1: r and c. Different! Stop: the bags are not twins.',
            pointers: [{ at: 1, label: 'index', tone: 'red' }],
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'done' },
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 1, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'index 1', value: 'r ≠ c', tone: 'red' },
              { label: 'answer', value: 'false', tone: 'red' },
            ],
            say: { text: 'index 2 is never read: one mismatch is enough', tone: 'faint' },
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
        'Sorted, both bags read **aaagmnr**: three a, then one each of g, m, n and r. The two rows matched in every box.',
      ],
      note: 'Answer: true. For rat and car: false.',
      scene: {
        kind: 'array',
        headline: 'One sorted row for both bags',
        rows: [
          { label: 'left', values: sSorted },
          { label: 'right', values: sSorted },
        ],
        frames: [
          {
            hint: 'Seven boxes, seven matches.',
            marks: [
              { row: 0, from: 0, to: 6, tone: 'green', style: 'fill' },
              { row: 1, from: 0, to: 6, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'tiles', value: '7 and 7' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
            say: { text: 'same sorted row → same tiles ✓', tone: 'green' },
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
        'The length check comes first. left and right are copies of the tiles; sort.Slice lines each copy up from a to z. The loop is the finger walking both rows.',
      ],
      note: 'Sorting two copies is the price: O(n log n) time and O(n) space, against the tally’s O(n) and 26 counts.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc isAnagram(s, t string) bool {\n\tif len(s) != len(t) {\n\t\treturn false\n\t}\n\tleft, right := []byte(s), []byte(t)\n\tsort.Slice(left, func(i, j int) bool { return left[i] < left[j] })\n\tsort.Slice(right, func(i, j int) bool { return right[i] < right[j] })\n\tfor index := range left {\n\t\tif left[index] != right[index] {\n\t\t\treturn false\n\t\t}\n\t}\n\treturn true\n}\n',
        notes: [
          {
            match: 'if len(s) != len(t)',
            note: 'different tile counts: no match',
            tone: 'purple',
            role: 'guard',
            why: 'Anagrams use every tile once, so different lengths can never match. It also keeps both rows the same length.',
          },
          {
            match: 'return false',
            note: 'not an anagram',
            tone: 'purple',
            role: 'result',
            why: 'Answered without sorting anything.',
          },
          {
            match: 'left, right := []byte(s), []byte(t)',
            note: 'copy the tiles out of each bag',
            tone: 'orange',
            role: 'setup',
            why: 'Strings cannot change in Go, so each word’s tiles are copied into a slice that can be sorted.',
          },
          {
            match: 'sort.Slice(left',
            note: 'line up the copy of s, a to z',
            tone: 'blue',
            role: 'sort',
            why: 'Sorting puts equal tiles side by side: anagram becomes aaagmnr. It costs n log n, more than counting.',
          },
          {
            match: 'sort.Slice(right',
            note: 'line up the copy of t, a to z',
            tone: 'blue',
            role: 'sort',
            why: 'Same rule on t: nagaram also becomes aaagmnr. Anagrams always sort to the same row.',
          },
          {
            match: 'for index := range left',
            note: 'finger walks both rows',
            tone: 'green',
            role: 'loop',
            why: 'With both rows sorted, matching spot by spot is enough; no count table is needed.',
          },
          {
            match: 'if left[index] != right[index]',
            note: 'a mismatch: not twins',
            tone: 'red',
            role: 'compare',
            why: 'rat/car: art and acr differ at index 1, r ≠ c, so the tiles are different.',
          },
          {
            match: 'return false',
            note: 'stop at the first mismatch',
            tone: 'red',
            role: 'result',
            why: 'One different box is proof; index 2 is never read.',
          },
          {
            match: 'return true',
            note: 'every box matched',
            tone: 'green',
            role: 'result',
            why: 'The sorted rows are equal, so both words use exactly the same tiles.',
          },
        ],
        cost: {
          time: 'two sorts of n tiles, then one walk → O(n log n)',
          space: 'two sorted copies of the tiles → O(n)',
        },
      },
    },
  ],
};

export default spec;
