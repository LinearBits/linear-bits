import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "abaab" → "baab".
 * Trace from the catalog solution (expand(l, r): where it stopped, the piece, record?):
 *   i=0 tile: (-1, 1) "a" len 1 → best "a"      i=0 gap: (0, 1) "" (a ≠ b)
 *   i=1 tile: (1,1) ✓ (0,2) ✓ stop (-1, 3) "aba" len 3 → best "aba"
 *   i=1 gap: (1, 2) "" (b ≠ a)                    i=2 tile: (1, 3) "a" len 1
 *   i=2 gap: (2,3) ✓ (1,4) ✓ stop (0, 5) "baab" len 4 → best "baab" (start 1)
 *   i=3 tile "a" 1, i=3 gap "" (a ≠ b), i=4 tile "b" 1, i=4 gap "" (off the end).
 *   return s[1:5] = "baab".
 */

const tiles = ['a', 'b', 'a', 'a', 'b'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-longest-palindromic-substring',
  title: 'How Longest Palindrome Piece works',
  kicker: 'Five fridge magnets and the longest run that reads the same both ways',
  steps: [
    {
      id: 'story',
      label: 'The fridge magnets',
      title: 'A mirror hiding in the magnets',
      tone: 'teal',
      body: [
        'Five letter magnets sit in a row on the fridge: **a b a a b**.',
        'Find the longest run of magnets **side by side** that reads the [[pink|same from both ends]], like “noon” or “level”.',
      ],
      note: 'A word that reads the same both ways is a **palindrome**. If two runs tie, either one is fine.',
      scene: {
        kind: 'story',
        headline: 'Longest run that reads the same both ways?',
        props: [
          { icon: 'letters', label: 'Fridge magnets', sub: 'a b a a b', tone: 'blue', badge: '5' },
          { icon: 'magnifier', label: 'Read both ways', sub: 'left = right', tone: 'orange' },
          { icon: 'crown', label: 'Longest mirror', sub: 'which run?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Magnets stay in order and next to each other.',
      },
    },
    {
      id: 'every-run',
      label: 'Check every run?',
      title: 'Checking every run is a lot',
      tone: 'red',
      body: [
        'The obvious way: pick every start and every end, then read that run from both ends to test it.',
        '5 magnets already give **15** runs. Every run you test can mean reading its letters again, so the work piles up fast.',
      ],
      note: 'A row of n magnets has n × (n + 1) ÷ 2 runs.',
      scene: {
        kind: 'growth',
        headline: 'Runs you would have to test',
        rows: [
          { left: '5 magnets', right: '15 runs' },
          { left: '100 magnets', right: '5,050 runs' },
          { left: '1,000 magnets', right: '500,500 runs' },
        ],
        footer: 'Instead: start in the middle and grow outward.',
      },
    },
    {
      id: 'grow',
      label: 'Grow from the middle',
      title: 'Every mirror has a middle',
      tone: 'orange',
      body: [
        'Stand in the middle of a mirror and step out one magnet each way: the two letters always match.',
        'So pick a middle, then push a [[blue|left]] finger and a [[green|right]] finger outward while their letters match. When they differ, or a finger falls off the row, stop.',
      ],
      note: 'The run is everything strictly between the two fingers when they stop.',
      scene: {
        kind: 'array',
        headline: 'Growing out from the b',
        rows: [{ values: tiles }],
        frames: [
          {
            hint: 'Middle: the b at spot 1. Both fingers start on it, and b matches itself.',
            pointers: [
              { at: 1, label: 'l', tone: 'blue' },
              { at: 1, label: 'r', tone: 'green' },
            ],
            marks: [{ from: 1, tone: 'orange', style: 'fill' }],
          },
          {
            hint: 'Step out: spot 0 is a, spot 2 is a. They match, so the mirror is a b a.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 2, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'orange', style: 'bracket' },
              { from: 0, tone: 'green', style: 'ring' },
              { from: 2, tone: 'green', style: 'ring' },
            ],
          },
          {
            hint: 'Step out again: l falls off the front. Stop. The mirror is a b a, 3 long.',
            pointers: [
              { at: -1, label: 'l', tone: 'blue' },
              { at: 3, label: 'r', tone: 'green' },
            ],
            marks: [{ from: 0, to: 2, tone: 'orange', style: 'fill' }],
            board: [{ label: 'length', value: 'r − l − 1 = 3', tone: 'orange' }],
          },
        ],
      },
    },
    {
      id: 'two-middles',
      label: 'Two kinds of middle',
      title: 'A middle can be a gap',
      tone: 'purple',
      body: [
        'An **odd** mirror like a b a has a magnet in the middle. An **even** mirror like b a a b has no middle magnet: its middle is the [[purple|gap]] between the two a’s.',
        'So for every spot i the code tries two middles: the magnet i itself, and the gap between i and i + 1.',
      ],
      note: 'Trying only magnets would never find b a a b.',
      scene: {
        kind: 'cards',
        headline: 'Where can a mirror’s middle be?',
        cards: [
          {
            title: 'On a magnet',
            lines: ['a b a', 'middle is the b', 'expand(i, i)'],
            value: 'odd',
            tone: 'orange',
            icon: 'letters',
          },
          {
            title: 'In a gap',
            lines: ['b a a b', 'middle is between a, a', 'expand(i, i + 1)'],
            value: 'even',
            tone: 'purple',
            icon: 'letters',
          },
        ],
        footer: '5 magnets → 5 magnet middles + 5 gap middles.',
      },
    },
    {
      id: 'walk',
      label: 'Try every middle',
      title: 'Walk the middles left to right',
      tone: 'green',
      body: [
        'Spot i walks from 0 to 4. At each spot, grow from the magnet, then from the gap after it.',
        'Whenever a mirror is longer than the [[pink|best]] so far, remember where it starts and how long it is.',
      ],
      note: 'The gap after the last magnet has nothing on its right, so it stops at once.',
      scene: {
        kind: 'array',
        headline: 'Fingers grow out from each middle',
        rows: [{ values: tiles }],
        frames: [
          {
            hint: 'No mirror found yet. Spot i starts at 0.',
            pointers: [{ at: 0, label: 'i', tone: 'teal' }],
            board: [{ label: 'best', value: 'none yet', tone: 'pink' }],
          },
          {
            hint: 'Magnet 0: a alone, then l falls off the front. Mirror a, length 1. New best.',
            pointers: [
              { at: -1, label: 'l', tone: 'blue' },
              { at: 1, label: 'r', tone: 'green' },
            ],
            marks: [{ from: 0, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'middle', value: 'magnet 0' },
              { label: 'mirror', value: 'a (1)', tone: 'orange' },
              { label: 'best', value: 'a (1)', tone: 'pink' },
            ],
          },
          {
            hint: 'Gap 0|1: a ≠ b, so this middle holds nothing.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 1, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 0, tone: 'red', style: 'ring' },
              { from: 1, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'middle', value: 'gap 0|1' },
              { label: 'mirror', value: 'empty (0)' },
              { label: 'best', value: 'a (1)', tone: 'pink' },
            ],
          },
          {
            hint: 'Magnet 1: b, then a = a one step out. Still growing.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 2, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'orange', style: 'bracket' },
              { from: 0, tone: 'green', style: 'ring' },
              { from: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'middle', value: 'magnet 1' },
              { label: 'best', value: 'a (1)', tone: 'pink' },
            ],
          },
          {
            hint: 'l falls off the front: stop. Mirror a b a, length 3. New best.',
            pointers: [
              { at: -1, label: 'l', tone: 'blue' },
              { at: 3, label: 'r', tone: 'green' },
            ],
            marks: [{ from: 0, to: 2, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'middle', value: 'magnet 1' },
              { label: 'mirror', value: 'aba (3)', tone: 'orange' },
              { label: 'best', value: 'aba (3)', tone: 'pink' },
            ],
          },
          {
            hint: 'Gap 1|2: b ≠ a, nothing here.',
            pointers: [
              { at: 1, label: 'l', tone: 'blue' },
              { at: 2, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 1, tone: 'red', style: 'ring' },
              { from: 2, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'middle', value: 'gap 1|2' },
              { label: 'mirror', value: 'empty (0)' },
              { label: 'best', value: 'aba (3)', tone: 'pink' },
            ],
          },
          {
            hint: 'Magnet 2: a alone, then b ≠ a. Length 1 does not beat 3.',
            pointers: [
              { at: 1, label: 'l', tone: 'blue' },
              { at: 3, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 2, tone: 'orange', style: 'fill' },
              { from: 1, tone: 'red', style: 'ring' },
              { from: 3, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'middle', value: 'magnet 2' },
              { label: 'mirror', value: 'a (1)' },
              { label: 'best', value: 'aba (3)', tone: 'pink' },
            ],
          },
          {
            hint: 'Gap 2|3: a = a! The fingers start on both sides of the gap.',
            pointers: [
              { at: 2, label: 'l', tone: 'blue' },
              { at: 3, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 3, tone: 'purple', style: 'bracket' },
              { from: 2, tone: 'green', style: 'ring' },
              { from: 3, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'middle', value: 'gap 2|3' },
              { label: 'best', value: 'aba (3)', tone: 'pink' },
            ],
          },
          {
            hint: 'Step out: b = b. The mirror is now b a a b.',
            pointers: [
              { at: 1, label: 'l', tone: 'blue' },
              { at: 4, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 1, to: 4, tone: 'purple', style: 'bracket' },
              { from: 1, tone: 'green', style: 'ring' },
              { from: 4, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'middle', value: 'gap 2|3' },
              { label: 'best', value: 'aba (3)', tone: 'pink' },
            ],
          },
          {
            hint: 'r falls off the end: stop. Mirror b a a b, length 4. New best, starting at 1.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 5, label: 'r', tone: 'green' },
            ],
            marks: [{ from: 1, to: 4, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'middle', value: 'gap 2|3' },
              { label: 'mirror', value: 'baab (4)', tone: 'purple' },
              { label: 'best', value: 'baab (4)', tone: 'pink' },
            ],
          },
          {
            hint: 'Spots 3 and 4: their magnets give 1 and their gaps give 0. None beats 4.',
            pointers: [{ at: 4, label: 'i', tone: 'teal' }],
            marks: [
              { from: 1, to: 4, tone: 'pink', style: 'bracket' },
              { from: 3, to: 4, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'start', value: '1' },
              { label: 'length', value: '4' },
              { label: 'best', value: 'baab (4)', tone: 'pink' },
            ],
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
        'The best mirror starts at spot **1** and is **4** magnets long: [[pink|b a a b]].',
        'It is an even mirror, so only the gap middles could find it. The odd mirror a b a was one magnet shorter.',
      ],
      note: 'Answer: "baab".',
      scene: {
        kind: 'array',
        headline: 'b a a b reads the same both ways',
        rows: [{ values: tiles }],
        frames: [
          {
            hint: 'Spots 1 to 4: b a a b. Read it backwards: b a a b again.',
            marks: [
              { from: 1, to: 4, tone: 'pink', style: 'fill' },
              { from: 1, to: 4, tone: 'pink', style: 'bracket' },
            ],
            hops: [
              { from: 1, to: 4, tone: 'pink', label: 'b = b' },
              { from: 2, to: 3, tone: 'purple', label: 'a = a' },
            ],
            board: [{ label: 'answer', value: 'baab', tone: 'pink' }],
            say: { text: 'start 1, length 4 → s[1 : 5]', tone: 'pink' },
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
        'expand is the two fingers growing out from one middle. The loop calls it twice per spot: once on the magnet, once on the gap after it.',
      ],
      note: 'When the fingers stop, the mirror sits strictly between them: from l + 1, length r − l − 1.',
      scene: {
        kind: 'code',
        code: 'func longestPalindromicSubstring(s string) string {\n\tstart, maxLen := 0, 0\n\texpand := func(l, r int) {\n\t\tfor l >= 0 && r < len(s) && s[l] == s[r] {\n\t\t\tl--\n\t\t\tr++\n\t\t}\n\t\tif r-l-1 > maxLen {\n\t\t\tmaxLen = r - l - 1\n\t\t\tstart = l + 1\n\t\t}\n\t}\n\tfor i := 0; i < len(s); i++ {\n\t\texpand(i, i)\n\t\texpand(i, i+1)\n\t}\n\treturn s[start : start+maxLen]\n}\n',
        notes: [
          {
            match: 'start, maxLen := 0, 0',
            note: 'best so far: where it starts, how long',
            tone: 'pink',
            role: 'setup',
            why: 'Keeping just a start and a length is enough to cut the best mirror out at the end.',
          },
          {
            match: 'expand := func(l, r int) {',
            note: 'two fingers grow out from a middle',
            tone: 'orange',
            role: 'setup',
            why: 'Every mirror has a middle, so one helper grows from any middle we hand it.',
          },
          {
            match: 'for l >= 0 && r < len(s) && s[l] == s[r] {',
            note: 'both fingers on the row and letters match?',
            tone: 'green',
            role: 'loop',
            why: "The fingers keep stepping out while the mirror holds; at i = 2's gap they grow a a, then b a a b.",
          },
          {
            match: 'l--',
            note: 'left finger steps out',
            tone: 'blue',
            role: 'move',
            why: 'The letters matched, so the mirror is at least one step wider on the left.',
          },
          {
            match: 'r++',
            note: 'right finger steps out',
            tone: 'green',
            role: 'move',
            why: '…and one step wider on the right, keeping the two fingers in balance.',
          },
          {
            match: 'if r-l-1 > maxLen {',
            note: 'longer than the best? remember it',
            tone: 'pink',
            role: 'compare',
            why: 'The mirror sits strictly between the stopped fingers, so its length is r − l − 1.',
          },
          {
            match: 'maxLen = r - l - 1',
            note: 'new best length',
            tone: 'pink',
            role: 'update',
            why: 'The best grows 1 (a), then 3 (aba), then 4 (baab).',
          },
          {
            match: 'start = l + 1',
            note: 'new best starts here',
            tone: 'pink',
            role: 'update',
            why: 'l stopped one spot left of the mirror, so the mirror starts at l + 1: spot 1 for baab.',
          },
          {
            match: 'for i := 0; i < len(s); i++ {',
            note: 'try every spot as a middle',
            tone: 'green',
            role: 'loop',
            why: 'Each of the 5 spots gives two middles to grow from.',
          },
          {
            match: 'expand(i, i)',
            note: 'middle on magnet i (odd mirror)',
            tone: 'orange',
            role: 'recurse',
            why: 'A magnet middle finds odd mirrors like a b a.',
          },
          {
            match: 'expand(i, i+1)',
            note: 'middle in the gap after i (even)',
            tone: 'purple',
            role: 'recurse',
            why: 'A [[purple|gap]] middle finds even mirrors like b a a b, which magnet middles never could.',
          },
          {
            match: 'return s[start : start+maxLen]',
            note: 'cut the best mirror out of the row',
            tone: 'pink',
            role: 'result',
            why: 'start 1, length 4 gives s[1:5] = **baab**.',
          },
        ],
        cost: {
          time: 'n middles × 2, each grows up to n → O(n²)',
          space: 'just a few numbers → O(1)',
        },
      },
    },
  ],
};

export default spec;
