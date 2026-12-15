import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: nums = [23, 2, 6, 4, 7], k = 6 → true (2 + 6 + 4 = 12 = 2 × 6).
 * Trace from the catalog solution (modMap starts {0: -1}):
 *   i0 +23 → leftover 5, new → store 5:0
 *   i1 +2  → leftover 1, new → store 1:1
 *   i2 +6  → leftover 1, seen at 1, length 2 − 1 = 1 < 2 → keep going (1:1 stays)
 *   i3 +4  → leftover 5, seen at 0, length 3 − 0 = 3 ≥ 2 → return true
 * Running totals for the picture: 23, 25, 31, 35, 42 (leftovers 5, 1, 1, 5, 0).
 * The code never reaches i4; had it, leftover 0 would match the seed at −1 (42 = 7 × 6).
 */

const eggs = [23, 2, 6, 4, 7];
const totals = [23, 25, 31, 35, 42];
const lefts = [5, 1, 1, 5, 0];
const blank = ['', '', '', '', ''];
const leftUpTo = (i: number) => lefts.map((v, j) => (j <= i ? v : ''));

const spec: ScribbleSpec = {
  itemId: 'prep-prefix-sum-continuous-subarray-sum',
  title: 'How Continuous Subarray Sum works',
  kicker: 'Baskets of eggs, cartons of six, and a leftover that comes back',
  steps: [
    {
      id: 'story',
      label: 'Egg baskets',
      title: 'Fill cartons with nothing left over',
      tone: 'teal',
      body: [
        'Five baskets of eggs sit in a row: 23, 2, 6, 4 and 7 eggs. Egg cartons hold exactly **6**.',
        'Is there a run of [[pink|two or more baskets side by side]] whose eggs fill whole cartons, with not a single egg left over?',
      ],
      note: 'Zero eggs left over is the goal: 12 eggs make 2 full cartons, 0 eggs would make 0 cartons and also count.',
      scene: {
        kind: 'story',
        headline: 'A run of baskets that packs exactly',
        props: [
          { icon: 'shelf', label: 'Five baskets', sub: '23 2 6 4 7', tone: 'orange', badge: '5' },
          { icon: 'box', label: 'Cartons of 6', sub: 'k = 6', tone: 'blue' },
          { icon: 'magnifier', label: '2+ in a row', sub: 'no egg left over?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'pack', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'One basket alone does not count, even the 6.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to check',
      title: 'Add up every run?',
      tone: 'pink',
      body: [
        'The obvious way: try every run of two or more baskets, add its eggs, and check whether 6 divides the total. That is about n × n runs.',
        'The smart way: walk once, and only remember the [[orange|leftover]]: the eggs that would not fit in full cartons so far.',
      ],
      note: 'Leftover = total eggs so far % 6, a number from 0 to 5.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the run',
        cards: [
          {
            title: 'Every run',
            lines: ['every start, every end', 'add up its eggs', 'check total % 6 == 0'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Watch leftovers',
            lines: [
              'one walk along the row',
              'leftover after each basket',
              'same leftover twice? yes!',
            ],
            value: '1 pass',
            tone: 'green',
            icon: 'box',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'key-idea',
      label: 'Same leftover twice',
      title: 'Same leftover twice: full cartons between',
      tone: 'orange',
      body: [
        'After basket 0 you hold 23 eggs: 3 full cartons and [[orange|5 left over]]. After basket 3 you hold 35 eggs: 5 cartons and again [[orange|5 left over]].',
        'The leftovers match, so the eggs added in between, 35 − 23 = 12, fill cartons exactly.',
      ],
      note: 'The code never keeps the big totals: it keeps only the leftover, (leftover + eggs) % 6, which stays small.',
      scene: {
        kind: 'array',
        headline: 'Leftover after each basket (total % 6)',
        rows: [
          { label: 'eggs', values: eggs },
          { label: 'total', values: totals },
          { label: 'leftover', values: lefts },
        ],
        frames: [
          {
            hint: 'Totals 23, 25, 31, 35, 42 leave leftovers 5, 1, 1, 5, 0.',
            marks: [{ row: 2, from: 0, to: 4, tone: 'orange', style: 'fill' }],
          },
          {
            hint: 'Leftover 5 after basket 0 and after basket 3: baskets 1..3 add 12 = 2 cartons.',
            marks: [
              { row: 2, from: 0, tone: 'orange', style: 'ring' },
              { row: 2, from: 3, tone: 'orange', style: 'ring' },
              { row: 0, from: 1, to: 3, tone: 'green', style: 'bracket' },
            ],
            hops: [{ row: 2, from: 0, to: 3, tone: 'green', label: 'same 5' }],
            say: { text: '2 + 6 + 4 = 12, two full cartons ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'seed',
      label: 'Leftover 0 at start',
      title: 'Before any basket, the leftover is 0',
      tone: 'purple',
      body: [
        'A run that starts at basket 0 has no earlier leftover to match. So the notebook starts with one line: [[purple|leftover 0 at spot −1]], just before the first basket.',
        'A what-if shows why (the real walk stops at basket 3): had it reached basket 4, leftover 0 would match spot −1, so all five baskets (42 eggs) pack into 7 cartons.',
      ],
      note: 'Spot −1 also makes the length rule work: a run from basket 0 to basket i has length i − (−1) = i + 1.',
      scene: {
        kind: 'array',
        headline: 'The empty start has leftover 0',
        rows: [
          { label: 'eggs', values: eggs },
          { label: 'leftover', values: lefts },
        ],
        frames: [
          {
            hint: 'What if the walk reached basket 4? Leftover 0 matches spot −1: all 5 baskets, 42 eggs.',
            pointers: [{ row: 1, at: -1, label: 'start', tone: 'purple' }],
            marks: [
              { row: 1, from: 4, tone: 'purple', style: 'ring' },
              { row: 0, from: 0, to: 4, tone: 'purple', style: 'bracket' },
            ],
            board: [{ label: 'length', value: '4 − (−1) = 5', tone: 'purple' }],
            say: { text: 'only a what-if: the real walk returns at basket 3', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the baskets',
      title: 'Seen this leftover before, 2+ spots back?',
      tone: 'green',
      body: [
        'Walk the baskets. Work out the new leftover. If it is [[blue|new]], write down where it first appeared. If it was seen before, check the run length: at least 2 baskets means **true**.',
      ],
      note: 'Only the first spot is written down, never overwritten: the earliest spot gives the longest run.',
      scene: {
        kind: 'array',
        headline: 'Same leftover, 2 or more baskets apart',
        rows: [
          { label: 'eggs', values: eggs },
          { label: 'leftover', values: blank },
        ],
        frames: [
          {
            hint: 'Start: the notebook holds leftover 0 at spot −1.',
            pointers: [{ row: 1, at: -1, label: 'start', tone: 'purple' }],
            strip: { label: 'first at', items: ['0:-1'] },
            board: [{ label: 'leftover', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Basket 0 (+23): leftover (0 + 23) % 6 = 5. New: write 5 at spot 0.',
            values: [eggs, leftUpTo(0)],
            pointers: [{ row: 0, at: 0, label: 'i', tone: 'blue' }],
            strip: { label: 'first at', items: ['0:-1', '5:0'] },
            board: [
              { label: 'leftover', value: '5', tone: 'orange' },
              { label: 'seen?', value: 'no: write 5:0', tone: 'blue' },
            ],
          },
          {
            hint: 'Basket 1 (+2): leftover (5 + 2) % 6 = 1. New: write 1 at spot 1.',
            values: [eggs, leftUpTo(1)],
            pointers: [{ row: 0, at: 1, label: 'i', tone: 'blue' }],
            strip: { label: 'first at', items: ['0:-1', '5:0', '1:1'] },
            board: [
              { label: 'leftover', value: '1', tone: 'orange' },
              { label: 'seen?', value: 'no: write 1:1', tone: 'blue' },
            ],
          },
          {
            hint: 'Basket 2 (+6): leftover (1 + 6) % 6 = 1. Seen at spot 1, but 2 − 1 = 1: too short.',
            values: [eggs, leftUpTo(2)],
            pointers: [{ row: 0, at: 2, label: 'i', tone: 'blue' }],
            marks: [
              { row: 0, from: 2, tone: 'red', style: 'bracket' },
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
              { row: 1, from: 2, tone: 'orange', style: 'ring' },
            ],
            strip: { label: 'first at', items: ['0:-1', '5:0', '1:1'] },
            board: [
              { label: 'leftover', value: '1', tone: 'orange' },
              { label: 'seen at', value: '1', tone: 'blue' },
              { label: 'length', value: '2 − 1 = 1', tone: 'red' },
            ],
            say: { text: 'one basket of 6 is not a run: keep 1:1', tone: 'red' },
          },
          {
            hint: 'Basket 3 (+4): leftover (1 + 4) % 6 = 5. Seen at spot 0, 3 − 0 = 3 ≥ 2: true!',
            values: [eggs, leftUpTo(3)],
            pointers: [{ row: 0, at: 3, label: 'i', tone: 'blue' }],
            marks: [
              { row: 0, from: 1, to: 3, tone: 'green', style: 'bracket' },
              { row: 1, from: 0, tone: 'orange', style: 'ring' },
              { row: 1, from: 3, tone: 'orange', style: 'ring' },
            ],
            hops: [{ row: 1, from: 0, to: 3, tone: 'green', label: 'same 5' }],
            strip: { label: 'first at', items: ['0:-1', '5:0', '1:1'] },
            board: [
              { label: 'leftover', value: '5', tone: 'orange' },
              { label: 'seen at', value: '0', tone: 'blue' },
              { label: 'length', value: '3 − 0 = 3', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Yes: baskets 1 to 3 pack exactly',
      tone: 'pink',
      body: [
        'Baskets 1, 2 and 3 hold 2 + 6 + 4 = 12 eggs: [[pink|two full cartons]], nothing left over. The answer is **true**.',
        'The walk stopped at basket 3. It never needed to look at basket 4.',
      ],
      note: 'Answer: true. If no leftover had ever come back 2+ spots later, the loop would end and return false.',
      scene: {
        kind: 'array',
        headline: 'A run of 3 baskets, 12 eggs',
        rows: [{ label: 'eggs', values: eggs }],
        frames: [
          {
            hint: 'Baskets 1..3: 12 eggs = 2 cartons of 6.',
            marks: [
              { from: 1, to: 3, tone: 'green', style: 'bracket' },
              { from: 1, to: 3, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'eggs', value: '12', tone: 'orange' },
              { label: 'answer', value: 'true', tone: 'pink' },
            ],
            say: { text: '12 % 6 = 0 ✓', tone: 'green' },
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
        'modMap is the notebook: leftover → first spot. prefix is the running leftover, never the big total.',
      ],
      note: 'The “if prefix < 0” line fixes negative numbers: in Go, −1 % 6 is −1, so add 6 to get 5.',
      scene: {
        kind: 'code',
        code: 'func checkSubarraySum(nums []int, k int) bool {\n\tmodMap := map[int]int{0: -1}\n\tprefix := 0\n\tfor i, num := range nums {\n\t\tprefix = (prefix + num) % k\n\t\tif prefix < 0 {\n\t\t\tprefix += k\n\t\t}\n\t\tif prev, ok := modMap[prefix]; ok {\n\t\t\tif i-prev >= 2 {\n\t\t\t\treturn true\n\t\t\t}\n\t\t} else {\n\t\t\tmodMap[prefix] = i\n\t\t}\n\t}\n\treturn false\n}\n',
        notes: [
          {
            match: 'modMap := map[int]int{0: -1}',
            note: 'leftover 0 at spot −1',
            tone: 'purple',
            role: 'setup',
            why: 'A run starting at basket 0 needs an earlier leftover to match: 0, just before the first basket.',
          },
          {
            match: 'prefix := 0',
            note: 'leftover so far',
            tone: 'orange',
            role: 'setup',
            why: 'No eggs yet, nothing left over.',
          },
          {
            match: 'for i, num := range nums',
            note: 'walk the baskets',
            tone: 'blue',
            role: 'loop',
            why: 'One walk: each basket updates the leftover once.',
          },
          {
            match: 'prefix = (prefix + num) % k',
            note: 'the new leftover',
            tone: 'orange',
            role: 'update',
            why: 'Only the leftover matters, so full cartons are dropped as we go: 23 → 5.',
          },
          {
            match: 'if prefix < 0',
            note: 'leftover below 0?',
            tone: 'yellow',
            role: 'guard',
            why: 'Go’s % keeps the sign, so negative eggs would give a negative leftover.',
          },
          {
            match: 'prefix += k',
            note: 'negative leftover → 0..k−1',
            tone: 'yellow',
            role: 'update',
            why: 'Shifting by k makes equal leftovers look equal.',
          },
          {
            match: 'if prev, ok := modMap[prefix]',
            note: 'seen this leftover before?',
            tone: 'blue',
            role: 'lookup',
            why: 'Same leftover twice means the baskets in between fill whole cartons.',
          },
          {
            match: 'if i-prev >= 2',
            note: 'at least 2 baskets long?',
            tone: 'green',
            role: 'compare',
            why: 'At basket 2 the leftover 1 matches only 1 spot back — too short. At basket 3, 5 matches spot 0: 3 long.',
          },
          {
            match: 'return true',
            note: 'baskets 1 to 3 pack exactly',
            tone: 'pink',
            role: 'result',
            why: '2 + 6 + 4 = 12 eggs: two full cartons.',
          },
          {
            match: 'modMap[prefix] = i',
            note: 'new: remember its first spot',
            tone: 'blue',
            role: 'store',
            why: 'Keeping only the **first** spot gives the longest run, so a too-short match never overwrites it.',
          },
          {
            match: 'return false',
            note: 'no leftover ever came back',
            tone: 'red',
            role: 'result',
            why: 'No run of 2+ baskets fills whole cartons.',
          },
        ],
        cost: {
          time: 'one walk, one map lookup per basket → O(n)',
          space: 'at most k different leftovers → O(min(n, k))',
        },
      },
    },
  ],
};

export default spec;
