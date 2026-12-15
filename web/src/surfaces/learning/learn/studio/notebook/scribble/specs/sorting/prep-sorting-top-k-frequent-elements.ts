import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: stickers [5, 3, 5, 1, 3, 5, 7, 3, 5], k = 2 → [5, 3].
 * Trace from the catalog solution:
 *   after 5 stickers: {5: 2, 3: 2, 1: 1}; after all 9: {5: 4, 3: 3, 1: 1, 7: 1}.
 *   10 buckets (0..9): [[], [1, 7], [], [3], [5], [], [], [], [], []].
 *   scan 9 → 5 empty; i=4 takes 5; i=3 takes 3 → 2 found, return [5, 3].
 */

const stickers = [5, 3, 5, 1, 3, 5, 7, 3, 5];
const numbers = [5, 3, 1, 7];
const counts = [4, 3, 1, 1];
const noBuckets = ['', '', '', '', '', '', '', '', '', ''];
const filled = ['', '1,7', '', 3, 5, '', '', '', '', ''];

const spec: ScribbleSpec = {
  itemId: 'prep-sorting-top-k-frequent-elements',
  title: 'How Top K Frequent works',
  kicker: 'A box of numbered stickers, a tally sheet, and a shelf of buckets',
  steps: [
    {
      id: 'story',
      label: 'The sticker box',
      title: 'Which stickers do you have most of?',
      tone: 'teal',
      body: [
        'You have a box of numbered stickers: 5, 3, 5, 1, 3, 5, 7, 3, 5. Some numbers show up many times.',
        'Find the **k = 2** numbers you have the most copies of. Any order is fine.',
      ],
      note: 'The puzzle promises one clear answer: no tie at the cut-off point.',
      scene: {
        kind: 'story',
        headline: 'Top 2 by number of copies?',
        props: [
          {
            icon: 'box',
            label: 'Sticker box',
            sub: '5 3 5 1 3 5 7 3 5',
            tone: 'orange',
            badge: '9',
          },
          { icon: 'scroll', label: 'Tally sheet', sub: 'copies of each', tone: 'blue' },
          { icon: 'trophy', label: 'Top 2', sub: 'most copies', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'count', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'pick 2', tone: 'faint', dashed: true },
        ],
        footer: 'k says how many numbers to hand back.',
      },
    },
    {
      id: 'trap',
      label: 'Biggest ≠ most',
      title: 'Top means most copies, not biggest',
      tone: 'red',
      body: [
        'A tempting mistake: sort the stickers and grab the two **biggest** numbers, 7 and 5.',
        'But you have only **one** 7. The question is about how many [[green|copies]] each number has, not how big it is.',
      ],
      note: 'So we must count copies first, then sort by the counts.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to read “top 2”',
        cards: [
          {
            title: 'Biggest numbers',
            lines: ['7 and 5', 'but only one 7', 'wrong question'],
            value: '7, 5 ✗',
            tone: 'red',
          },
          {
            title: 'Most copies',
            lines: ['5 has four copies', '3 has three copies', 'right question'],
            value: '5, 3 ✓',
            tone: 'green',
            wins: true,
          },
        ],
        footer: 'Count the copies, then find the biggest counts.',
      },
    },
    {
      id: 'sort-or-bucket',
      label: 'Sort or bucket?',
      title: 'Sorting the counts is more than we need',
      tone: 'pink',
      body: [
        'Once we have the counts, we could **sort** them, biggest first. That works, but sorting a long list takes extra work.',
        'Here is a trick: a count can never be bigger than the number of stickers. So make one **bucket** for each possible count.',
      ],
      note: 'A bucket is a labelled jar: bucket 4 holds every number that shows up exactly 4 times.',
      scene: {
        kind: 'cards',
        headline: 'How to line up the counts?',
        cards: [
          {
            title: 'Sort counts',
            lines: ['compare and swap', 'many passes', 'more work'],
            value: 'slower',
            tone: 'orange',
            icon: 'chart',
          },
          {
            title: 'Buckets',
            lines: ['jar per count', 'drop each in', 'one pass'],
            value: 'faster',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'Buckets are already in order: 0, 1, 2, 3 …',
      },
    },
    {
      id: 'tally',
      label: 'Tally the copies',
      title: 'Count every sticker once',
      tone: 'blue',
      body: [
        'Walk through the box. For each sticker, add one to its number on the [[blue|tally sheet]].',
        'Nine stickers, nine quick ticks.',
      ],
      note: 'The tally sheet is a map: number → how many copies. A map keeps no order.',
      scene: {
        kind: 'array',
        headline: 'Stickers onto the tally sheet',
        rows: [
          { label: 'stickers', values: stickers, showIndex: false },
          { label: 'number', values: numbers, showIndex: false },
          { label: 'copies', values: [0, 0, 0, 0], showIndex: false },
        ],
        frames: [
          {
            hint: 'Nine stickers. The tally sheet starts at zero.',
          },
          {
            hint: 'After five stickers: two 5s, two 3s, one 1.',
            values: [stickers, numbers, [2, 2, 1, 0]],
            marks: [{ row: 0, from: 0, to: 4, tone: 'blue', style: 'bracket' }],
            pointers: [{ row: 0, at: 4, label: 'here', tone: 'blue' }],
          },
          {
            hint: 'All nine counted: 5 four times, 3 three times, 1 once, 7 once.',
            values: [stickers, numbers, counts],
            marks: [
              { row: 0, from: 0, to: 8, tone: 'blue', style: 'bracket' },
              { row: 2, from: 0, to: 3, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'stickers', value: '9' }],
          },
        ],
      },
    },
    {
      id: 'buckets',
      label: 'Fill the buckets',
      title: 'Drop each number in its bucket',
      tone: 'purple',
      body: [
        'Line up **10** buckets, numbered 0 to 9. Nine stickers means no number can show up more than 9 times.',
        'Each number goes into the bucket that matches its copies. 5 has four copies, so it goes into bucket **4**.',
        'Go reads a tally sheet in a **random** order each run. So the numbers may drop in any order. The buckets still end up holding the same numbers.',
      ],
      note: 'Two numbers with the same count share a bucket, like 1 and 7. Which one lands first is up to chance.',
      scene: {
        kind: 'array',
        headline: 'Bucket number = how many copies',
        rows: [
          { label: 'number', values: numbers, showIndex: false },
          { label: 'copies', values: counts, showIndex: false },
          { label: 'buckets', values: noBuckets, showIndex: true },
        ],
        frames: [
          {
            hint: 'Ten empty buckets, 0 to 9.',
          },
          {
            hint: 'Say 5 comes up first. It has 4 copies: into bucket 4.',
            values: [numbers, counts, ['', '', '', '', 5, '', '', '', '', '']],
            links: [{ from: [1, 0], to: [2, 4], tone: 'purple', label: '5' }],
          },
          {
            hint: '3 has 3 copies: into bucket 3.',
            values: [numbers, counts, ['', '', '', 3, 5, '', '', '', '', '']],
            links: [{ from: [1, 1], to: [2, 3], tone: 'purple', label: '3' }],
          },
          {
            hint: '1 and 7 have 1 copy each: both share bucket 1, in either order.',
            values: [numbers, counts, filled],
            links: [
              { from: [1, 2], to: [2, 1], tone: 'purple', label: '1' },
              { from: [1, 3], to: [2, 1], tone: 'purple', label: '7' },
            ],
            say: { text: 'any drop order gives these same buckets', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'scan',
      label: 'Pick from the top',
      title: 'Walk from the fullest end',
      tone: 'green',
      body: [
        'Finger [[green|i]] starts at the right end, the bucket for the most copies. It walks left, taking every number it finds.',
        'As soon as it holds **k = 2** numbers, it stops. The shelf itself is in order of copies, so random drop order never matters here.',
      ],
      note: 'Empty buckets cost one quick look each. There are only 10 of them.',
      scene: {
        kind: 'array',
        headline: 'Bucket shelf, read right to left',
        rows: [
          { label: 'buckets', values: filled, showIndex: true },
          { label: 'top 2', values: ['', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'i starts at bucket 9: nine copies, the most possible.',
            pointers: [{ at: 9, label: 'i', tone: 'green' }],
            board: [{ label: 'found', value: '0 of 2' }],
          },
          {
            hint: 'Buckets 9, 8, 7, 6 and 5 are empty. Keep walking left.',
            pointers: [{ at: 5, label: 'i', tone: 'green' }],
            marks: [{ from: 5, to: 9, tone: 'faint', style: 'bracket' }],
            board: [{ label: 'found', value: '0 of 2' }],
          },
          {
            hint: 'Bucket 4 holds 5. Take it.',
            values: [filled, [5, '']],
            pointers: [{ at: 4, label: 'i', tone: 'green' }],
            links: [{ from: [0, 4], to: [1, 0], tone: 'green' }],
            marks: [{ from: 4, tone: 'green', style: 'ring' }],
            board: [{ label: 'found', value: '1 of 2' }],
          },
          {
            hint: 'Bucket 3 holds 3. Take it. That makes 2: stop!',
            values: [filled, [5, 3]],
            pointers: [{ at: 3, label: 'i', tone: 'green' }],
            links: [{ from: [0, 3], to: [1, 1], tone: 'green' }],
            marks: [
              { from: 3, tone: 'green', style: 'ring' },
              { from: 1, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'found', value: '2 of 2', tone: 'green' }],
            say: { text: 'bucket 1 is never opened', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Your top two stickers',
      tone: 'pink',
      body: [
        'You have four 5s and three 3s. Every other number shows up only once.',
        'So the answer is **5 and 3**. Sorted by size, the top two would have been 7 and 5: the trap!',
      ],
      note: 'Answer: [5, 3] (any order is fine).',
      scene: {
        kind: 'array',
        headline: 'The two numbers with the most copies',
        showIndex: false,
        rows: [
          { label: 'top 2', values: [5, 3] },
          { label: 'copies', values: [4, 3] },
        ],
        frames: [
          {
            hint: '5 has 4 copies, 3 has 3 copies. No other number has more than 1.',
            marks: [{ row: 0, from: 0, to: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'k', value: '2' },
              { label: 'answer', value: '[5, 3]', tone: 'green' },
            ],
            say: { text: 'most copies wins, not biggest number ✓', tone: 'green' },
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
        'freq is the tally sheet. buckets is the shelf of jars, one per possible count. The last loop is finger i, walking from the most-copies end.',
      ],
      note: 'Go hands map entries back in random order, so a shared bucket like 1, 7 may fill in either order.',
      scene: {
        kind: 'code',
        code: 'func topKFrequent(nums []int, k int) []int {\n\tfreq := map[int]int{}\n\tfor _, num := range nums {\n\t\tfreq[num]++\n\t}\n\tbuckets := make([][]int, len(nums)+1)\n\tfor num, cnt := range freq {\n\t\tbuckets[cnt] = append(buckets[cnt], num)\n\t}\n\tvar res []int\n\tfor i := len(buckets) - 1; i >= 0 && len(res) < k; i-- {\n\t\tfor _, num := range buckets[i] {\n\t\t\tres = append(res, num)\n\t\t\tif len(res) == k {\n\t\t\t\treturn res\n\t\t\t}\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'freq := map[int]int{}',
            note: 'the tally sheet: number → copies',
            tone: 'blue',
            role: 'setup',
            why: 'Copies matter, not how big the number is.',
          },
          {
            match: 'for _, num := range nums',
            note: 'walk the box',
            tone: 'blue',
            role: 'loop',
            why: 'Nine stickers, nine ticks.',
          },
          {
            match: 'freq[num]++',
            note: 'one more copy of this sticker',
            tone: 'blue',
            role: 'store',
            why: 'Ends at 5: 4, 3: 3, 1: 1, 7: 1.',
          },
          {
            match: 'buckets := make',
            note: 'buckets 0 to n, one per count',
            tone: 'purple',
            role: 'setup',
            why: 'No number can show up more than n times, so n + 1 buckets replace sorting.',
          },
          {
            match: 'for num, cnt := range freq',
            note: 'every number on the sheet',
            tone: 'purple',
            role: 'loop',
            why: 'Map order is random, but each number lands in its bucket either way.',
          },
          {
            match: 'buckets[cnt] = append',
            note: 'drop the number in its count’s bucket',
            tone: 'purple',
            role: 'push',
            why: '5 goes to bucket 4, 3 to bucket 3.',
          },
          {
            match: 'var res []int',
            note: 'the answer, empty',
            tone: 'green',
            role: 'setup',
            why: 'Collect numbers here, most copies first.',
          },
          {
            match: 'for i := len(buckets) - 1',
            note: 'finger i: from the most-copies end',
            tone: 'green',
            role: 'loop',
            why: 'Stop early once k numbers are held; buckets 9 to 5 are empty here.',
          },
          {
            match: 'for _, num := range buckets[i]',
            note: 'everything in this bucket',
            tone: 'green',
            role: 'loop',
            why: 'Numbers tied on copies share a bucket.',
          },
          {
            match: 'res = append(res, num)',
            note: 'take every number in this bucket',
            tone: 'green',
            role: 'push',
            why: 'Bucket 4 gives 5, then bucket 3 gives 3.',
          },
          {
            match: 'if len(res) == k {',
            note: 'holding k numbers: stop',
            tone: 'green',
            role: 'compare',
            why: 'Stop mid-bucket so ties never push the answer past k.',
          },
          { match: 'return res', note: 'the top k', tone: 'pink', role: 'result', why: '[5, 3].' },
          {
            match: 'return res',
            note: 'buckets ran out: all that was found',
            tone: 'pink',
            role: 'result',
            why: 'Only reached when fewer than k numbers exist; here the early return already gave [5, 3], so this line is skipped.',
          },
        ],
        cost: {
          time: 'count, fill, scan: each one pass → O(n)',
          space: 'tally sheet plus n + 1 buckets → O(n)',
        },
      },
    },
  ],
};

export default spec;
