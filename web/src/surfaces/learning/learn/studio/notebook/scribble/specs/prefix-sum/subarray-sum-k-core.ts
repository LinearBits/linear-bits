import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: nums = [3, 4, 7, 2, -3, 1, 4, 2], k = 7 → 4
 *   (stretches [3,4], [7], [7,2,-3,1], [1,4,2]; brute force agrees).
 * Trace from the catalog solution (map starts {0:1}):
 *   i0 +3  sum 3   look −4 no              map +3:1
 *   i1 +4  sum 7   look 0  yes ×1 → cnt 1  map +7:1
 *   i2 +7  sum 14  look 7  yes ×1 → cnt 2  map +14:1
 *   i3 +2  sum 16  look 9  no              map +16:1
 *   i4 −3  sum 13  look 6  no              map +13:1
 *   i5 +1  sum 14  look 7  yes ×1 → cnt 3  map 14:2
 *   i6 +4  sum 18  look 11 no              map +18:1
 *   i7 +2  sum 20  look 13 yes ×1 → cnt 4  map +20:1
 * The Go map has no order; the strip lists keys in the order they were first added.
 */

const coins = [3, 4, 7, 2, -3, 1, 4, 2];
const sums = [3, 7, 14, 16, 13, 14, 18, 20];
const blank = ['', '', '', '', '', '', '', ''];
const upTo = (i: number) => sums.map((s, j) => (j <= i ? s : ''));

const spec: ScribbleSpec = {
  itemId: 'subarray-sum-k-core',
  title: 'How Subarray Sum Equals K works',
  kicker: 'Eight stepping stones, one toll stone, and a notebook of running totals',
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
        footer: 'k = 7. The −3 toll stone makes it tricky.',
      },
    },
    {
      id: 'three-ways',
      label: 'Three ways',
      title: 'Why not just slide a window?',
      tone: 'pink',
      body: [
        'Adding up every stretch works, but 8 stones already give 36 stretches, and each sum costs more adding.',
        'A sliding window would shrink when the total gets too big. But the [[red|toll stone]] can make a too-big total small again, so shrinking can skip answers.',
      ],
      note: 'Sliding windows need every number ≥ 0. Here one is −3, so we need a different trick.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to count the stretches',
        cards: [
          {
            title: 'Every stretch',
            lines: ['36 stretches', 'add each one up', 'n × n work'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Slide window',
            lines: ['shrink if too big', 'but −3 shrinks it', 'misses answers'],
            value: 'wrong',
            tone: 'orange',
            icon: 'chain',
          },
          {
            title: 'Totals + map',
            lines: ['one walk', 'running total', 'notebook lookup'],
            value: '1 pass',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'key-idea',
      label: 'Totals subtract',
      title: 'Two running totals make a stretch',
      tone: 'orange',
      body: [
        'Walk the stones and keep a [[orange|running total]]: after stone 1 you hold 7 coins, after stone 5 you hold 14.',
        'So stones 2 to 5 paid 14 − 7 = **7**. Any stretch is just a later total minus an earlier total.',
      ],
      note: 'Flip it around: standing at total 14, a stretch ending here pays 7 exactly when some earlier total was 14 − 7 = 7.',
      scene: {
        kind: 'array',
        headline: 'later total − earlier total = the stretch',
        rows: [
          { label: 'coins', values: coins },
          { label: 'total', values: sums },
        ],
        frames: [
          {
            hint: 'The running total after each stone: 3, 7, 14, 16, 13, 14, 18, 20.',
            marks: [{ row: 1, from: 0, to: 7, tone: 'orange', style: 'fill' }],
          },
          {
            hint: 'Total 14 after stone 5, total 7 after stone 1: stones 2..5 pay 14 − 7 = 7.',
            marks: [
              { row: 0, from: 2, to: 5, tone: 'green', style: 'bracket' },
              { row: 1, from: 1, tone: 'blue', style: 'ring' },
              { row: 1, from: 5, tone: 'orange', style: 'ring' },
            ],
            hops: [{ row: 1, from: 1, to: 5, tone: 'green', label: '14 − 7 = 7' }],
            say: { text: '7 + 2 − 3 + 1 = 7 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'seed',
      label: 'Total 0 at the start',
      title: 'Before the first stone, you hold 0',
      tone: 'purple',
      body: [
        'What about a stretch that starts at stone 0, like 3 + 4? There is no earlier stone to subtract.',
        'Fix: the notebook starts with one line, [[purple|total 0 seen once]]: the total before you step on anything.',
      ],
      note: 'That is the {0: 1} in the code. Without it, 3 + 4 and every other stretch from the start would be missed.',
      scene: {
        kind: 'array',
        headline: 'The empty start counts as total 0',
        rows: [
          { label: 'coins', values: coins },
          { label: 'total', values: upTo(1) },
        ],
        frames: [
          {
            hint: 'Total 7 after stone 1, total 0 before stone 0: stones 0..1 pay 7 − 0 = 7.',
            pointers: [{ row: 1, at: -1, label: 'start', tone: 'purple' }],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'bracket' },
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'notebook', items: ['0:1', '3:1'] },
            board: [
              { label: 'total', value: '7', tone: 'orange' },
              { label: 'look for', value: '7 − 7 = 0', tone: 'purple' },
            ],
            say: { text: '3 + 4 = 7 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the stones',
      title: 'Look back in the notebook, then write',
      tone: 'green',
      body: [
        'At each stone: add its coins to the total. Ask the notebook how many times [[blue|total − 7]] was seen before, and add that to the count. Then write the new total down.',
      ],
      note: 'The notebook stores total:times seen. Look first, write second, so a stone never pairs with itself.',
      scene: {
        kind: 'array',
        headline: 'count += times we saw total − 7',
        rows: [
          { label: 'coins', values: coins },
          { label: 'total', values: blank },
        ],
        frames: [
          {
            hint: 'Start: total 0, count 0. The notebook holds 0:1.',
            strip: { label: 'notebook', items: ['0:1'] },
            board: [
              { label: 'total', value: '0', tone: 'orange' },
              { label: 'count', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Stone 0 (+3): total 3. Look for 3 − 7 = −4: not there. Write 3.',
            values: [coins, upTo(0)],
            pointers: [{ row: 0, at: 0, label: 'i', tone: 'blue' }],
            strip: { label: 'notebook', items: ['0:1', '3:1'] },
            board: [
              { label: 'total', value: '3', tone: 'orange' },
              { label: 'look for', value: '-4: none', tone: 'blue' },
              { label: 'count', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Stone 1 (+4): total 7. Look for 0: seen once (the start). count 1: [3, 4].',
            values: [coins, upTo(1)],
            pointers: [
              { row: 0, at: 1, label: 'i', tone: 'blue' },
              { row: 1, at: -1, label: 'start', tone: 'purple' },
            ],
            marks: [{ row: 0, from: 0, to: 1, tone: 'green', style: 'bracket' }],
            strip: { label: 'notebook', items: ['0:1', '3:1', '7:1'] },
            board: [
              { label: 'total', value: '7', tone: 'orange' },
              { label: 'look for', value: '0: once', tone: 'green' },
              { label: 'count', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Stone 2 (+7): total 14. Look for 7: seen once (after stone 1). count 2: [7].',
            values: [coins, upTo(2)],
            pointers: [{ row: 0, at: 2, label: 'i', tone: 'blue' }],
            marks: [{ row: 0, from: 2, tone: 'green', style: 'bracket' }],
            hops: [{ row: 1, from: 1, to: 2, tone: 'green' }],
            strip: { label: 'notebook', items: ['0:1', '3:1', '7:1', '14:1'] },
            board: [
              { label: 'total', value: '14', tone: 'orange' },
              { label: 'look for', value: '7: once', tone: 'green' },
              { label: 'count', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Stone 3 (+2): total 16. Look for 9: never seen. Write 16.',
            values: [coins, upTo(3)],
            pointers: [{ row: 0, at: 3, label: 'i', tone: 'blue' }],
            strip: { label: 'notebook', items: ['0:1', '3:1', '7:1', '14:1', '16:1'] },
            board: [
              { label: 'total', value: '16', tone: 'orange' },
              { label: 'look for', value: '9: none', tone: 'blue' },
              { label: 'count', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Toll stone (−3): total drops to 13. Look for 6: never seen. Write 13.',
            values: [coins, upTo(4)],
            pointers: [{ row: 0, at: 4, label: 'i', tone: 'blue' }],
            marks: [{ row: 0, from: 4, tone: 'red', style: 'ring' }],
            strip: { label: 'notebook', items: ['0:1', '3:1', '7:1', '14:1', '16:1', '13:1'] },
            board: [
              { label: 'total', value: '13', tone: 'orange' },
              { label: 'look for', value: '6: none', tone: 'blue' },
              { label: 'count', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Stone 5 (+1): total 14. Look for 7: seen once. count 3: [7, 2, −3, 1].',
            values: [coins, upTo(5)],
            pointers: [{ row: 0, at: 5, label: 'i', tone: 'blue' }],
            marks: [{ row: 0, from: 2, to: 5, tone: 'green', style: 'bracket' }],
            hops: [{ row: 1, from: 1, to: 5, tone: 'green' }],
            strip: { label: 'notebook', items: ['0:1', '3:1', '7:1', '14:2', '16:1', '13:1'] },
            board: [
              { label: 'total', value: '14', tone: 'orange' },
              { label: 'look for', value: '7: once', tone: 'green' },
              { label: 'count', value: '3', tone: 'pink' },
            ],
            say: { text: 'total 14 again: its line now says 14:2', tone: 'orange' },
          },
          {
            hint: 'Stone 6 (+4): total 18. Look for 11: never seen. Write 18.',
            values: [coins, upTo(6)],
            pointers: [{ row: 0, at: 6, label: 'i', tone: 'blue' }],
            strip: {
              label: 'notebook',
              items: ['0:1', '3:1', '7:1', '14:2', '16:1', '13:1', '18:1'],
            },
            board: [
              { label: 'total', value: '18', tone: 'orange' },
              { label: 'look for', value: '11: none', tone: 'blue' },
              { label: 'count', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Stone 7 (+2): total 20. Look for 13: seen once (after the toll). count 4: [1, 4, 2].',
            values: [coins, upTo(7)],
            pointers: [{ row: 0, at: 7, label: 'i', tone: 'blue' }],
            marks: [{ row: 0, from: 5, to: 7, tone: 'green', style: 'bracket' }],
            hops: [{ row: 1, from: 4, to: 7, tone: 'green' }],
            strip: {
              label: 'notebook',
              items: ['0:1', '3:1', '7:1', '14:2', '16:1', '13:1', '18:1', '20:1'],
            },
            board: [
              { label: 'total', value: '20', tone: 'orange' },
              { label: 'look for', value: '13: once', tone: 'green' },
              { label: 'count', value: '4', tone: 'pink' },
            ],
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
        'The count ends at [[pink|4]]: [3, 4], [7], [7, 2, −3, 1] and [1, 4, 2]. One walk, one notebook lookup per stone.',
        'If a total had been seen twice before, one lookup would have counted two stretches at once.',
      ],
      note: 'Answer: 4.',
      scene: {
        kind: 'array',
        headline: 'The four 7-coin stretches',
        rows: [
          { label: 'coins', values: coins },
          { label: 'total', values: sums },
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
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'prefixMap is the notebook (total → times seen), sum is the running total and cnt is the count.',
      ],
      note: 'The lookup comes before prefixMap[sum]++, so a stretch is never empty.',
      scene: {
        kind: 'code',
        code: 'func subarraySum(nums []int, k int) int {\n\tprefixMap := map[int]int{0: 1}\n\tsum, cnt := 0, 0\n\tfor _, num := range nums {\n\t\tsum += num\n\t\tif c, ok := prefixMap[sum-k]; ok {\n\t\t\tcnt += c\n\t\t}\n\t\tprefixMap[sum]++\n\t}\n\treturn cnt\n}\n',
        notes: [
          {
            match: 'prefixMap := map[int]int{0: 1}',
            note: 'the notebook starts with 0:1',
            tone: 'purple',
            role: 'setup',
            why: 'Stretches that start at stone 0, like 3 + 4, subtract the total before any stone: 0.',
          },
          {
            match: 'sum, cnt := 0, 0',
            note: 'running total; stretches found',
            tone: 'orange',
            role: 'setup',
            why: 'Nothing collected, nothing counted yet.',
          },
          {
            match: 'for _, num := range nums',
            note: 'walk the stones',
            tone: 'blue',
            role: 'loop',
            why: 'A sliding window fails here because the toll stone can shrink a total; running totals don’t care.',
          },
          {
            match: 'sum += num',
            note: 'step on a stone: running total',
            tone: 'orange',
            role: 'update',
            why: 'The total after this stone; any stretch is a later total minus an earlier one.',
          },
          {
            match: 'prefixMap[sum-k]',
            note: 'seen total − 7 before?',
            tone: 'blue',
            role: 'lookup',
            why: 'An earlier total of sum − 7 means the stones since then paid exactly 7.',
          },
          {
            match: 'cnt += c',
            note: 'one stretch per earlier sighting',
            tone: 'green',
            role: 'update',
            why: 'If total − 7 was seen twice, two different stretches end here.',
          },
          {
            match: 'prefixMap[sum]++',
            note: 'write this total down',
            tone: 'orange',
            role: 'store',
            why: 'Written **after** the lookup so a stone never pairs with its own total.',
          },
          {
            match: 'return cnt',
            note: 'all the 7-coin stretches',
            tone: 'pink',
            role: 'result',
            why: 'Four: [3, 4], [7], [7, 2, −3, 1] and [1, 4, 2].',
          },
        ],
        cost: {
          time: 'one walk, one map lookup per stone → O(n)',
          space: 'up to n + 1 totals in the map → O(n)',
        },
      },
    },
  ],
};

export default spec;
