import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "abababa", k = 3 → ["aba", "bab"].
 * Trace of the Go variant (letter code = byte + 1: a 98, b 99; base 257, power 257² = 66049):
 *   build: 98 → 98·257 + 99 = 25285 → 25285·257 + 98 = 6498343 (aba)
 *   start 0 aba 6498343  new bucket, aba 1     out []
 *   start 1 roll: 6498343 − 98·66049 = 25541, ·257 = 6564037, + 99 = 6564136 (bab)
 *           bab 6564136  new bucket, bab 1     out []
 *   start 2 aba 6498343  found bucket, aba 2   out [aba]
 *   start 3 bab 6564136  found bucket, bab 2   out [aba, bab]
 *   start 4 aba 6498343  found bucket, aba 3   out [aba, bab]
 *   start 5: 5 + 3 > 7, the loop stops. Two buckets, one piece in each (no clash).
 */

const tape = ['a', 'b', 'a', 'b', 'a', 'b', 'a'];
const codes = [98, 99, 98, 99, 98, 99, 98];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-find-repeated-substrings-size-k',
  solution: {
    approachId: 'collision-checked-rolling-hash',
    label: 'Collision-checked rolling hash',
    file: 'variants/rolling-hash.go',
  },
  title: 'Repeated K-Substrings by fingerprint',
  kicker: 'Turn each 3-letter window into one number and roll it along the strip',
  steps: [
    {
      id: 'story',
      label: 'The letter strip',
      title: 'Which 3-letter pieces show up twice?',
      tone: 'teal',
      body: [
        'A paper strip reads **a b a b a b a**. You hold a little window that shows exactly **k = 3** letters at a time.',
        'List every 3-letter piece that appears **at least twice**. Pieces may overlap, and each piece goes on the list only once.',
      ],
      note: 'If no piece repeats, the answer is an empty list.',
      scene: {
        kind: 'story',
        headline: 'Repeated pieces of length 3?',
        props: [
          {
            icon: 'scroll',
            label: 'Paper strip',
            sub: 'a b a b a b a',
            tone: 'orange',
            badge: '7',
          },
          {
            icon: 'magnifier',
            label: 'Window',
            sub: 'shows 3 letters',
            tone: 'blue',
            badge: 'k=3',
          },
          { icon: 'book', label: 'Answer list', sub: 'pieces seen twice', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'slide', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'repeat?', tone: 'faint', dashed: true },
        ],
        footer: 'This time: turn every window into one number first.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Tally the piece, or its number?',
      tone: 'pink',
      body: [
        'The main way uses the 3-letter piece itself as the key of its tally sheet: one tick per window.',
        'This way first turns each window into a [[orange|fingerprint]], one number that is quick to update as the window slides. The number picks a bucket, and inside the bucket the exact piece is still counted, so a clash can never fool it.',
      ],
      note: 'Counting the exact piece still reads its k letters, so both ways cost about n × k here.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to spot a twin piece',
        cards: [
          {
            title: 'Tally sheet',
            lines: ['key = the piece itself', 'one tick per window', '2 ticks? write it down'],
            value: 'O(n·k)',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Fingerprints',
            lines: ['one number per window', 'slide: drop one, add one', 'exact piece counted too'],
            value: 'O(n·k)',
            tone: 'green',
            icon: 'key',
            wins: true,
          },
        ],
        footer: 'Here we follow the fingerprints.',
      },
    },
    {
      id: 'fingerprint',
      label: 'The fingerprint',
      title: 'Three letters become one number',
      tone: 'orange',
      body: [
        'Give every letter a code, its byte value + 1: a is **98** and b is **99**. Then read the window’s codes like the digits of one big number in [[orange|base 257]].',
        'For a b a: start at 0, and for each letter multiply by 257 and add its code. Any other 3-letter piece gives a different number.',
      ],
      note: 'Just like base 10: the digits 1, 2, 3 make 1 × 100 + 2 × 10 + 3 = 123.',
      scene: {
        kind: 'array',
        headline: 'Window 0: a b a as one number',
        rows: [
          { label: 's', values: tape },
          { label: 'code', values: codes },
        ],
        frames: [
          {
            hint: 'Each letter gets a code, its byte + 1: a is 97 + 1 = 98, b is 98 + 1 = 99.',
          },
          {
            hint: 'Window 0 is a b a. Start from 0: 0 × 257 + 98 = 98.',
            pointers: [{ row: 1, at: 0, label: 'add', tone: 'orange' }],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { row: 1, from: 0, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'fingerprint', value: '98', tone: 'orange' }],
          },
          {
            hint: 'Next letter b: 98 × 257 + 99 = 25285.',
            pointers: [{ row: 1, at: 1, label: 'add', tone: 'orange' }],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { row: 1, from: 0, to: 1, tone: 'orange', style: 'fill' },
            ],
            board: [{ label: 'fingerprint', value: '25285', tone: 'orange' }],
          },
          {
            hint: 'Next letter a: 25285 × 257 + 98 = 6498343. That is aba’s fingerprint.',
            pointers: [{ row: 1, at: 2, label: 'add', tone: 'orange' }],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'bracket' },
              { row: 1, from: 0, to: 2, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'piece', value: 'aba' },
              { label: 'fingerprint', value: '6498343', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'roll',
      label: 'Roll it along',
      title: 'Slide without starting over',
      tone: 'blue',
      body: [
        'When the window slides, the front letter leaves: subtract its code times **257²**, its worth at the front. Shift the rest up one place by multiplying by 257, then add the new letter’s code.',
        'Three quick sums, however long the window is.',
      ],
      note: 'power = 257 × 257 = 66049 is worked out once, before the slide begins.',
      scene: {
        kind: 'array',
        headline: 'aba → bab in three sums',
        rows: [
          { label: 's', values: tape },
          { label: 'code', values: codes },
        ],
        frames: [
          {
            hint: 'The window at 0 reads a b a, fingerprint 6498343.',
            marks: [{ row: 0, from: 0, to: 2, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'fingerprint', value: '6498343', tone: 'orange' },
              { label: 'power', value: '257² = 66049' },
            ],
          },
          {
            hint: 'The a at spot 0 leaves: take away 98 × 66049. 6498343 → 25541.',
            pointers: [{ row: 1, at: 0, label: 'out', tone: 'red' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, to: 2, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'fingerprint', value: '25541', tone: 'orange' },
              { label: 'took away', value: '98 × 66049' },
            ],
          },
          {
            hint: 'Shift the remaining b a up one place: 25541 × 257 = 6564037.',
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, to: 2, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'fingerprint', value: '6564037', tone: 'orange' },
              { label: 'times', value: '257' },
            ],
          },
          {
            hint: 'Add the new b at spot 3: 6564037 + 99 = 6564136. That is bab’s fingerprint.',
            pointers: [{ row: 1, at: 3, label: 'in', tone: 'green' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 1, to: 3, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'piece', value: 'bab' },
              { label: 'fingerprint', value: '6564136', tone: 'green' },
            ],
            say: { text: 'one letter out, one letter in', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'buckets',
      label: 'Buckets and ticks',
      title: 'One bucket per fingerprint',
      tone: 'green',
      body: [
        'counts is a shelf of buckets, one per fingerprint. Inside each bucket sits a little tally sheet keyed by the [[green|exact piece]].',
        'Each window: find or make the bucket for its fingerprint, tick its exact piece, and write the piece down when it reaches **exactly 2** ticks.',
      ],
      note: 'Here each bucket only ever holds one piece. The inner tally is the safety net for a clash.',
      scene: {
        kind: 'array',
        headline: 'Fingerprint → bucket → exact piece',
        rows: [
          { label: 's', values: tape },
          { label: 'piece', values: ['', ''], showIndex: false },
          { label: 'ticks', values: [0, 0], showIndex: false },
        ],
        frames: [
          {
            hint: 'An empty shelf of buckets. Nothing found yet.',
            board: [{ label: 'out', value: '[ ]' }],
          },
          {
            hint: 'Window 0: aba, fingerprint 6498343. No bucket has it: new bucket, aba gets 1 tick.',
            values: [tape, ['aba', ''], [1, 0]],
            pointers: [{ at: 0, label: 'start', tone: 'green' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'fingerprint', value: '6498343' },
              { label: 'bucket', value: 'new', tone: 'orange' },
              { label: 'out', value: '[ ]' },
            ],
          },
          {
            hint: 'Window 1: bab, fingerprint 6564136. Another new bucket: bab gets 1 tick.',
            values: [tape, ['aba', 'bab'], [1, 1]],
            pointers: [{ at: 1, label: 'start', tone: 'green' }],
            marks: [{ from: 1, to: 3, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'fingerprint', value: '6564136' },
              { label: 'bucket', value: 'new', tone: 'orange' },
              { label: 'out', value: '[ ]' },
            ],
          },
          {
            hint: 'Window 2: 6498343 again, aba’s bucket. Its exact piece is aba: tick 2, write it!',
            values: [tape, ['aba', 'bab'], [2, 1]],
            pointers: [{ at: 2, label: 'start', tone: 'green' }],
            marks: [
              { from: 2, to: 4, tone: 'green', style: 'bracket' },
              { row: 2, from: 0, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'fingerprint', value: '6498343' },
              { label: 'bucket', value: 'found', tone: 'green' },
              { label: 'out', value: '[aba]', tone: 'pink' },
            ],
          },
          {
            hint: 'Window 3: 6564136, bab’s bucket. Exact piece bab: tick 2, onto the list.',
            values: [tape, ['aba', 'bab'], [2, 2]],
            pointers: [{ at: 3, label: 'start', tone: 'green' }],
            marks: [
              { from: 3, to: 5, tone: 'green', style: 'bracket' },
              { row: 2, from: 1, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'fingerprint', value: '6564136' },
              { label: 'bucket', value: 'found', tone: 'green' },
              { label: 'out', value: '[aba, bab]', tone: 'pink' },
            ],
          },
          {
            hint: 'Window 4: aba’s bucket a third time. 3 is not 2, so it is not written again.',
            values: [tape, ['aba', 'bab'], [3, 2]],
            pointers: [{ at: 4, label: 'start', tone: 'green' }],
            marks: [
              { from: 4, to: 6, tone: 'green', style: 'bracket' },
              { row: 2, from: 0, tone: 'faint', style: 'ring' },
            ],
            board: [
              { label: 'fingerprint', value: '6498343' },
              { label: 'bucket', value: 'found', tone: 'green' },
              { label: 'out', value: '[aba, bab]' },
            ],
            say: { text: 'already on the list: no copy', tone: 'faint' },
          },
          {
            hint: 'Window 5 would need spots 5, 6 and 7. Only 7 letters: the slide stops.',
            pointers: [{ at: 5, label: 'start', tone: 'red' }],
            marks: [{ from: 5, to: 6, tone: 'red', style: 'cross' }],
            board: [
              { label: 'start + k', value: '8 > 7' },
              { label: 'out', value: '[aba, bab]', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'clash',
      label: 'Why the exact piece',
      title: 'Why still count the exact piece?',
      tone: 'purple',
      body: [
        'A fingerprint lives in a uint64, which tops out near 18 billion billion. With 9 or more letters the number can wrap around past the top, so two different pieces might share a fingerprint.',
        'That is why each bucket counts the **exact** piece: a clash shares a bucket, never a tick.',
      ],
      note: 'With k = 3 the biggest fingerprint is under 257³, about 17 million: no wrap, no clash.',
      scene: {
        kind: 'cards',
        headline: 'Can two pieces share a fingerprint?',
        cards: [
          {
            title: 'Short windows',
            lines: ['up to 8 letters', 'the number is exact', 'no two pieces clash'],
            value: 'exact',
            tone: 'teal',
            icon: 'key',
          },
          {
            title: 'Long windows',
            lines: ['9 or more letters', 'the number wraps around', 'two pieces may clash'],
            value: 'check!',
            tone: 'orange',
            icon: 'magnifier',
          },
        ],
        footer: 'A clash costs a little time, never a wrong answer.',
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Two pieces repeat',
      tone: 'pink',
      body: [
        'Two buckets in the end: aba’s with **3** ticks and bab’s with **2**. Both reached 2, so both are on the list.',
      ],
      note: 'Answer: ["aba", "bab"] (any order is fine).',
      scene: {
        kind: 'array',
        headline: 'The two buckets at the end',
        showIndex: false,
        rows: [
          { label: 'piece', values: ['aba', 'bab'] },
          { label: 'ticks', values: [3, 2] },
        ],
        frames: [
          {
            hint: 'Both pieces were seen at least twice.',
            marks: [{ row: 0, from: 0, to: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'windows', value: '5' },
              { label: 'buckets', value: '2' },
              { label: 'answer', value: '[aba, bab]', tone: 'green' },
            ],
            say: { text: 'same fingerprint, same exact piece ✓', tone: 'green' },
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
        'fingerprint is the window’s number, rolled along with one subtract, one multiply and one add. counts maps each fingerprint to a bucket, and each bucket ticks the exact piece.',
      ],
      note: 'uint64 sums wrap around silently. The exact piece inside each bucket makes that harmless.',
      scene: {
        kind: 'code',
        code: 'func findRepeatedSubstringsSizeK(s string, k int) []string {\n\tif k <= 0 || len(s) < k {\n\t\treturn []string{}\n\t}\n\tconst base uint64 = 257\n\tvar power uint64 = 1\n\tfor count := 1; count < k; count++ {\n\t\tpower *= base\n\t}\n\tvar fingerprint uint64\n\tfor index := 0; index < k; index++ {\n\t\tfingerprint = fingerprint*base + uint64(s[index]) + 1\n\t}\n\tcounts := make(map[uint64]map[string]int)\n\tresult := make([]string, 0)\n\tfor start := 0; start+k <= len(s); start++ {\n\t\tif start > 0 {\n\t\t\toutgoing := uint64(s[start-1]) + 1\n\t\t\tincoming := uint64(s[start+k-1]) + 1\n\t\t\tfingerprint = (fingerprint-outgoing*power)*base + incoming\n\t\t}\n\t\tsubstring := s[start : start+k]\n\t\tbucket := counts[fingerprint]\n\t\tif bucket == nil {\n\t\t\tbucket = make(map[string]int)\n\t\t\tcounts[fingerprint] = bucket\n\t\t}\n\t\tbucket[substring]++\n\t\tif bucket[substring] == 2 {\n\t\t\tresult = append(result, substring)\n\t\t}\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'if k <= 0 || len(s) < k',
            note: 'no window fits: empty list',
            tone: 'purple',
            role: 'guard',
            why: 'With k ≤ 0 or a strip shorter than k, no real window exists, so the answer is empty before any hashing starts.',
          },
          {
            match: 'return []string{}',
            note: 'nothing to report',
            tone: 'purple',
            role: 'result',
            why: 'An empty list, not nil.',
          },
          {
            match: 'const base uint64 = 257',
            note: 'letter codes are digits in base 257',
            tone: 'orange',
            role: 'setup',
            why: 'Bigger than any letter code (byte + 1), so each window becomes one number like a k-digit number.',
          },
          {
            match: 'var power uint64 = 1',
            note: 'the front digit’s worth, built up',
            tone: 'orange',
            role: 'setup',
            why: 'Rolling needs to know how much the front letter is worth to subtract it.',
          },
          {
            match: 'for count := 1; count < k; count++',
            note: 'k − 1 times…',
            tone: 'orange',
            role: 'loop',
            why: 'The front letter of a k-letter window sits k − 1 places from the end.',
          },
          {
            match: 'power *= base',
            note: 'the front letter’s worth: 257^(k−1)',
            tone: 'orange',
            role: 'update',
            why: 'For k = 3 that is 257² = 66049.',
          },
          {
            match: 'var fingerprint uint64',
            note: 'the window’s number',
            tone: 'orange',
            role: 'setup',
            why: 'uint64 wraps around on overflow, which is fine: matches are checked exactly later.',
          },
          {
            match: 'for index := 0; index < k; index++',
            note: 'read the first window',
            tone: 'orange',
            role: 'loop',
            why: 'Window 0 is built letter by letter once; every later window is rolled from it.',
          },
          {
            match: 'fingerprint = fingerprint*base + uint64(s[index]) + 1',
            note: 'build window 0’s number',
            tone: 'orange',
            role: 'update',
            why: 'Shift left one digit and add the next letter: 98 → 25285 → 6498343 for aba.',
          },
          {
            match: 'counts := make(map[uint64]map[string]int)',
            note: 'buckets: number → exact-piece ticks',
            tone: 'green',
            role: 'setup',
            why: 'Two different pieces could share a number. Each bucket keeps the real strings, so a clash never fakes a repeat.',
          },
          {
            match: 'result := make([]string, 0)',
            note: 'the repeated pieces',
            tone: 'pink',
            role: 'setup',
            why: 'Each repeated piece is written here once, in the order its second copy is seen.',
          },
          {
            match: 'for start := 0; start+k <= len(s); start++',
            note: 'slide the window one spot',
            tone: 'blue',
            role: 'loop',
            why: 'Every start whose window still fits: 0 to 4 for abababa.',
          },
          {
            match: 'if start > 0',
            note: 'not the first window: roll',
            tone: 'blue',
            role: 'branch',
            why: 'Window 0 was already built; every later one is updated in O(1) instead of rebuilt.',
          },
          {
            match: 'outgoing := uint64(s[start-1]) + 1',
            note: 'the letter falling off the front',
            tone: 'blue',
            role: 'lookup',
            why: 'Same code as when it came in, so it can be subtracted exactly.',
          },
          {
            match: 'incoming := uint64(s[start+k-1]) + 1',
            note: 'the letter joining at the back',
            tone: 'blue',
            role: 'lookup',
            why: 'The new last letter of the window.',
          },
          {
            match: 'fingerprint = (fingerprint-outgoing*power)*base + incoming',
            note: 'drop the front, shift, add the new letter',
            tone: 'blue',
            role: 'update',
            why: 'aba → bab: 6498343 − 98·66049, ·257, + 99 = 6564136. Constant work per slide.',
          },
          {
            match: 'substring := s[start : start+k]',
            note: 'the piece itself',
            tone: 'green',
            role: 'setup',
            why: 'The real letters are kept for the bucket check. This is the safety cost: a k-letter string per window.',
          },
          {
            match: 'bucket := counts[fingerprint]',
            note: 'find this number’s bucket',
            tone: 'green',
            role: 'lookup',
            why: 'The number narrows the search to one bucket; the string inside decides.',
          },
          {
            match: 'if bucket == nil',
            note: 'number not seen yet?',
            tone: 'green',
            role: 'branch',
            why: 'A nil map cannot be written to in Go, so a new bucket must be made first.',
          },
          {
            match: 'bucket = make(map[string]int)',
            note: 'first time: a new bucket',
            tone: 'green',
            role: 'setup',
            why: 'aba at start 0 and bab at start 1 each open their own bucket.',
          },
          {
            match: 'counts[fingerprint] = bucket',
            note: 'file the bucket under its number',
            tone: 'green',
            role: 'store',
            why: 'So the next window with the same number finds it.',
          },
          {
            match: 'bucket[substring]++',
            note: 'tick the exact piece',
            tone: 'green',
            role: 'update',
            why: 'Counted by the real string, so only true copies add up: aba reaches 3, bab 2.',
          },
          {
            match: 'if bucket[substring] == 2',
            note: 'second tick: write it down once',
            tone: 'pink',
            role: 'compare',
            why: 'Exactly 2, not ≥ 2, so aba’s third copy at start 4 is not written again.',
          },
          {
            match: 'result = append(result, substring)',
            note: 'a repeat: add it',
            tone: 'pink',
            role: 'push',
            why: 'aba at start 2, bab at start 3.',
          },
          {
            match: 'return result',
            note: 'aba and bab',
            tone: 'pink',
            role: 'result',
            why: 'Each repeated piece once.',
          },
        ],
        cost: {
          time: 'quick roll, but each exact piece key costs k → O(n·k)',
          space: 'one bucket entry per window → O(n)',
        },
      },
    },
  ],
};

export default spec;
