import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: nums = [3, 4, 7, 2, -3, 1, 4, 2], k = 7 → 4
 *   (stretches [3,4], [7], [7,2,-3,1], [1,4,2]).
 *
 * Instrumented trace of variants/prefix-pair-scan.go:
 *   prefix = [0, 3, 7, 14, 16, 13, 14, 18, 20]   (prefix[i] = coins before stone i)
 *   left 0 (0):  need 7,  rights 1..8 → hit right 2              count 1, checks 8
 *   left 1 (3):  need 10, rights 2..8 → none                     count 1, checks 15
 *   left 2 (7):  need 14, rights 3..8 → hits right 3 and right 6 count 3, checks 21
 *   left 3 (14): need 21, rights 4..8 → none                     count 3, checks 26
 *   left 4 (16): need 23, rights 5..8 → none                     count 3, checks 30
 *   left 5 (13): need 20, rights 6..8 → hit right 8              count 4, checks 33
 *   left 6 (14): need 21, rights 7..8 → none                     count 4, checks 35
 *   left 7 (18): need 25, rights 8..8 → none                     count 4, checks 36
 * Pair (left, right) = stones left..right−1: (0,2) (2,3) (2,6) (5,8).
 */

const coins = [3, 4, 7, 2, -3, 1, 4, 2];
const prefix = [0, 3, 7, 14, 16, 13, 14, 18, 20];

/** One frame of the outer loop: a start, the ends it tried, and its hits. */
const start = (
  left: number,
  hint: string,
  hits: number[],
  count: number,
  checks: number,
): ArrayFrame => ({
  hint,
  pointers: [{ row: 1, at: left, label: 'start', tone: 'purple' }],
  marks: [
    { row: 1, from: 0, to: left - 1, tone: 'faint', style: 'cross' },
    { row: 1, from: left, tone: 'purple', style: 'ring' },
    { row: 1, from: left + 1, to: 8, tone: 'teal', style: 'bracket' },
    ...hits.map((at) => ({ row: 1, from: at, tone: 'green' as const, style: 'ring' as const })),
  ],
  hops: hits.map((at) => ({ row: 1, from: left, to: at, tone: 'green' as const })),
  board: [
    { label: 'start', value: `${left} (total ${prefix[left]})`, tone: 'purple' },
    { label: 'need', value: `${prefix[left]! + 7}`, tone: 'orange' },
    { label: 'count', value: `${count}`, tone: 'pink' },
    { label: 'checks', value: `${checks}` },
  ],
});

const spec: ScribbleSpec = {
  itemId: 'subarray-sum-k-core',
  solution: {
    approachId: 'prefix-pair-scan',
    label: 'Prefix-pair scan',
    file: 'variants/prefix-pair-scan.go',
  },
  title: 'Subarray Sum K by every pair',
  kicker: 'Write down the running totals, then subtract every pair of them',
  steps: [
    {
      id: 'story',
      label: 'The stepping stones',
      title: 'Which stretches pay exactly 7?',
      tone: 'teal',
      body: [
        'A path of eight stepping stones crosses a pond. Each stone pays you coins: 3, 4, 7, 2, then a [[red|toll stone]] that takes 3, then 1, 4, 2.',
        'Hop along any stretch of stones in a row. How many stretches pay [[pink|exactly 7 coins]]?',
      ],
      note: 'A stretch is one stone or more, side by side. A single stone of 7 counts too.',
      scene: {
        kind: 'story',
        headline: 'Count the stretches worth 7',
        props: [
          { icon: 'island', label: '8 stones', sub: '3 4 7 2 −3 1 4 2', tone: 'blue', badge: '8' },
          { icon: 'coin', label: 'Coins per stone', sub: 'one stone takes 3', tone: 'orange' },
          { icon: 'magnifier', label: 'Exactly 7', sub: 'how many runs?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'k = 7. This time: try every pair of running totals.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Look it up, or try every pair?',
      tone: 'pink',
      body: [
        'The main way walks once and asks a notebook how often [[blue|total − 7]] was seen before: one lookup per stone.',
        'This way first writes down [[orange|every running total]]. Then it simply tries **every** pair of them: each start, with every end after it. If the two totals differ by exactly 7, that stretch counts.',
        'No notebook at all, but far more checks: 36 for 8 stones, and about n × n ÷ 2 for n stones.',
      ],
      note: 'The −3 toll stone is no trouble here: every stretch gets checked, whatever its coins.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count the stretches',
        cards: [
          {
            title: 'Totals + map',
            lines: ['one walk', 'running total', 'notebook lookup'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Every pair',
            lines: ['all totals first', 'every start, every end', 'end − start = 7?'],
            value: 'O(n²)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow every pair: simple, sure, and slow.',
      },
    },
    {
      id: 'key-idea',
      label: 'Totals subtract',
      title: 'Totals before each stone',
      tone: 'orange',
      body: [
        'Write **prefix[i]** = the coins collected **before** stone i. prefix[0] = 0: you start with nothing. prefix[8] = 20, after all eight stones.',
        'Stones start to end − 1 pay prefix[end] − prefix[start]. One subtraction per stretch, however long it is.',
      ],
      note: 'prefix[i] sits under stone i and counts the stones to its left. The last box, prefix[8], sticks out past the path.',
      scene: {
        kind: 'array',
        headline: 'prefix[end] − prefix[start] = the stretch',
        rows: [
          { label: 'coins', values: coins },
          { label: 'prefix', values: prefix },
        ],
        frames: [
          {
            hint: 'prefix: 0, 3, 7, 14, 16, 13, 14, 18, 20. Each is the one before plus a stone.',
            marks: [{ row: 1, from: 0, to: 8, tone: 'orange', style: 'fill' }],
          },
          {
            hint: 'prefix[6] − prefix[2] = 14 − 7 = 7: stones 2 to 5 pay exactly 7.',
            marks: [
              { row: 1, from: 2, tone: 'blue', style: 'ring' },
              { row: 1, from: 6, tone: 'orange', style: 'ring' },
              { row: 0, from: 2, to: 5, tone: 'green', style: 'bracket' },
            ],
            hops: [{ row: 1, from: 2, to: 6, tone: 'green', label: '14 − 7 = 7' }],
            say: { text: '7 + 2 − 3 + 1 = 7 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'start-zero',
      label: 'Start 0',
      title: 'Start 0: try every end',
      tone: 'blue',
      body: [
        'Fix a start, then slide the end along. Each end is one subtraction: prefix[end] − prefix[start].',
        'With start 0 the total before is 0, so an end hits when its own total is exactly [[orange|7]].',
      ],
      note: 'Every end is tried, even after a hit: another end might hit too.',
      scene: {
        kind: 'array',
        headline: 'start 0: which ends are 7 more?',
        rows: [
          { label: 'coins', values: coins },
          { label: 'prefix', values: prefix },
        ],
        frames: [
          {
            hint: 'start = 0, total 0. An end hits if its total is 0 + 7 = 7. Try ends 1 to 8.',
            pointers: [{ row: 1, at: 0, label: 'start', tone: 'purple' }],
            marks: [{ row: 1, from: 1, to: 8, tone: 'teal', style: 'bracket' }],
            board: [
              { label: 'need', value: '7', tone: 'orange' },
              { label: 'count', value: '0', tone: 'pink' },
              { label: 'checks', value: '0' },
            ],
          },
          {
            hint: 'end 1: 3 − 0 = 3, not 7 ✗',
            pointers: [
              { row: 1, at: 0, label: 'start', tone: 'purple' },
              { row: 1, at: 1, label: 'end', tone: 'blue' },
            ],
            marks: [{ row: 1, from: 1, tone: 'red', style: 'ring' }],
            board: [
              { label: 'need', value: '7', tone: 'orange' },
              { label: 'count', value: '0', tone: 'pink' },
              { label: 'checks', value: '1' },
            ],
          },
          {
            hint: 'end 2: 7 − 0 = 7 ✓ Stones 0 and 1, 3 + 4. count = 1.',
            pointers: [
              { row: 1, at: 0, label: 'start', tone: 'purple' },
              { row: 1, at: 2, label: 'end', tone: 'blue' },
            ],
            marks: [
              { row: 1, from: 2, tone: 'green', style: 'ring' },
              { row: 0, from: 0, to: 1, tone: 'green', style: 'bracket' },
            ],
            hops: [{ row: 1, from: 0, to: 2, tone: 'green', label: '7 − 0' }],
            board: [
              { label: 'need', value: '7', tone: 'orange' },
              { label: 'count', value: '1', tone: 'pink' },
              { label: 'checks', value: '2' },
            ],
          },
          {
            hint: 'Ends 3 to 8: totals 14, 16, 13, 14, 18, 20. None is 7. Start 0 is done.',
            pointers: [{ row: 1, at: 0, label: 'start', tone: 'purple' }],
            marks: [
              { row: 1, from: 3, to: 8, tone: 'red', style: 'cross' },
              { row: 1, from: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'need', value: '7', tone: 'orange' },
              { label: 'count', value: '1', tone: 'pink' },
              { label: 'checks', value: '8' },
            ],
            say: { text: 'one start, eight ends, eight subtractions', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'every-start',
      label: 'Every start',
      title: 'Every other start, every end',
      tone: 'green',
      body: [
        'Move the start one stone right each time and try every end after it. An end hits when its total is the start’s total [[orange|+ 7]].',
      ],
      note: 'Each start tries one end fewer: 8 + 7 + 6 + … + 1 = 36 checks in all.',
      scene: {
        kind: 'array',
        headline: 'need = prefix[start] + 7',
        rows: [
          { label: 'coins', values: coins },
          { label: 'prefix', values: prefix },
        ],
        frames: [
          start(
            1,
            'start 1 (total 3): need 10. Ends 2–8 hold 7, 14, 16, 13, 14, 18, 20: no 10.',
            [],
            1,
            15,
          ),
          start(
            2,
            'start 2 (total 7): need 14. Ends 3 and 6 both hold 14: two hits! count 3.',
            [3, 6],
            3,
            21,
          ),
          start(
            3,
            'start 3 (total 14): need 21. Ends 4–8 hold 16, 13, 14, 18, 20: no 21.',
            [],
            3,
            26,
          ),
          start(4, 'start 4 (total 16): need 23. Ends 5–8 hold 13, 14, 18, 20: no 23.', [], 3, 30),
          start(
            5,
            'start 5 (total 13): need 20. End 8 holds 20: a hit! Stones 5–7. count 4.',
            [8],
            4,
            33,
          ),
          start(6, 'start 6 (total 14): need 21. Ends 7–8 hold 18, 20: no 21.', [], 4, 35),
          {
            ...start(
              7,
              'start 7 (total 18): need 25. End 8 holds 20: no. That was the last pair.',
              [],
              4,
              36,
            ),
            say: { text: '36 checks, 4 stretches worth 7', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Four stretches pay exactly 7',
      tone: 'pink',
      body: [
        'The count ends at [[pink|4]]: [3, 4], [7], [7, 2, −3, 1] and [1, 4, 2]. They are the pairs (start 0, end 2), (2, 3), (2, 6) and (5, 8).',
        'Same answer as the notebook way, after 36 subtractions instead of 8 lookups.',
      ],
      note: 'Answer: 4.',
      scene: {
        kind: 'array',
        headline: 'The four 7-coin stretches',
        rows: [
          { label: 'coins', values: coins },
          { label: 'prefix', values: prefix },
        ],
        frames: [
          {
            hint: 'Stones 0..1 (3 + 4) and stones 2..5 (7 + 2 − 3 + 1).',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'bracket' },
              { row: 0, from: 2, to: 5, tone: 'blue', style: 'bracket' },
            ],
            board: [{ label: 'count', value: '2 of 4', tone: 'pink' }],
          },
          {
            hint: 'Stone 2 alone (7) and stones 5..7 (1 + 4 + 2).',
            marks: [
              { row: 0, from: 2, tone: 'green', style: 'bracket' },
              { row: 0, from: 5, to: 7, tone: 'blue', style: 'bracket' },
            ],
            board: [{ label: 'count', value: '4', tone: 'pink' }],
            say: { text: 'four stretches, each worth 7 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many checks',
      title: 'Every pair adds up fast',
      tone: 'red',
      body: [
        'n stones give n + (n − 1) + … + 1 = n × (n + 1) ÷ 2 pairs to check. Doubling the stones makes about [[red|four times]] the work.',
        'The notebook way does one lookup per stone, so it wins easily on long paths.',
      ],
      note: 'The pair scan never needs a map: just the list of totals and two loops.',
      scene: {
        kind: 'growth',
        headline: 'Checks the pair scan makes',
        rows: [
          { left: '8 stones', right: '36 checks' },
          { left: '100 stones', right: '5,050 checks' },
          { left: '10,000 stones', right: '50 million checks' },
          { left: '1 million', right: '500 billion checks' },
        ],
        mood: 'dizzy',
        footer: 'The notebook way: 8, 100, 10,000 and 1 million lookups.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The first loop writes the totals into prefix. Then left is the start and right the end: every pair gets one subtraction.',
      ],
      note: 'right runs up to len(nums), so prefix[right] can be the total after the last stone.',
      scene: {
        kind: 'code',
        code: 'func subarraySum(nums []int, k int) int {\n\tprefix := make([]int, len(nums)+1)\n\tfor index, value := range nums {\n\t\tprefix[index+1] = prefix[index] + value\n\t}\n\tcount := 0\n\tfor left := 0; left < len(nums); left++ {\n\t\tfor right := left + 1; right <= len(nums); right++ {\n\t\t\tif prefix[right]-prefix[left] == k {\n\t\t\t\tcount++\n\t\t\t}\n\t\t}\n\t}\n\treturn count\n}\n',
        notes: [
          {
            match: 'prefix := make([]int, len(nums)+1)',
            note: 'prefix[0] = 0: before any stone',
            tone: 'purple',
            role: 'setup',
            why: "Totals written down once make any stretch's coins a single subtraction.",
          },
          {
            match: 'for index, value := range nums {',
            note: 'walk the stones once',
            tone: 'orange',
            role: 'loop',
            why: 'One pass fills all 9 totals before any pair is tried.',
          },
          {
            match: 'prefix[index+1] = prefix[index] + value',
            note: 'total before the next stone',
            tone: 'orange',
            role: 'store',
            why: 'Each total is the one before plus this stone: 0, 3, 7, 14, 16, 13, 14, 18, 20.',
          },
          {
            match: 'count := 0',
            note: '7-coin stretches found',
            tone: 'pink',
            role: 'setup',
            why: 'Every hit adds one.',
          },
          {
            match: 'for left := 0; left < len(nums); left++ {',
            note: 'every start',
            tone: 'purple',
            role: 'loop',
            why: 'No notebook means every start must be tried against every end — about n × n ÷ 2 checks.',
          },
          {
            match: 'for right := left + 1; right <= len(nums); right++ {',
            note: 'every end after it',
            tone: 'blue',
            role: 'loop',
            why: 'A stretch needs at least one stone, so the end starts one past the start.',
          },
          {
            match: 'if prefix[right]-prefix[left] == k {',
            note: 'stones left..right−1 pay exactly k?',
            tone: 'green',
            role: 'compare',
            why: 'The difference of two totals is exactly what that stretch pays, toll stone included.',
          },
          {
            match: 'count++',
            note: 'one more 7-coin stretch',
            tone: 'pink',
            role: 'update',
            why: 'Hits at (0, 2), (2, 3), (2, 6) and (5, 8).',
          },
          {
            match: 'return count',
            note: 'all the stretches',
            tone: 'pink',
            role: 'result',
            why: '4, the same as the notebook way, after 36 subtractions instead of 8 lookups.',
          },
        ],
        cost: {
          time: 'n × (n + 1) ÷ 2 pairs, one subtraction each → O(n²)',
          space: 'the n + 1 totals → O(n)',
        },
      },
    },
  ],
};

export default spec;
