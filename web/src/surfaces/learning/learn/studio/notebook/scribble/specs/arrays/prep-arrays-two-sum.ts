import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: prices [3, 8, 4, 6, 1], target 10 → [2, 3] (4 + 6), found on the fourth price. */

const nums = [3, 8, 4, 6, 1];
const _ = '';

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-two-sum',
  title: 'How Two Sum works',
  kicker: 'A gift card worth 10, five price tags, and a notebook',
  steps: [
    {
      id: 'story',
      label: 'The gift card',
      title: 'Spend it exactly',
      tone: 'teal',
      body: [
        'You have a gift card worth exactly [[teal|10 coins]], and it only works if you spend all of it on [[orange|two different items]].',
        'The shelf has five price tags: 3, 8, 4, 6, 1. Which two add up to 10?',
      ],
      note: 'Answer with the two **positions** (indexes) of the prices, not the prices.',
      scene: {
        kind: 'story',
        headline: 'Which two prices make exactly 10?',
        props: [
          { icon: 'ticket', label: 'Gift card', sub: 'worth 10', tone: 'teal', badge: '10' },
          { icon: 'shelf', label: 'Five prices', sub: '3 8 4 6 1', tone: 'orange' },
          { icon: 'magnifier', label: 'Find two', sub: 'that add to 10', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'spend on…', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Exactly one pair works.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to look',
      title: 'Check every pair?',
      tone: 'pink',
      body: [
        'The obvious way: try 3+8, 3+4, 3+6, 3+1, then 8+4, 8+6… every pair.',
        'The smart way: walk the shelf **once**, and keep a [[green|notebook]] of the prices you have already seen.',
      ],
      note: 'Every pair = slow. One walk + a notebook = fast.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to search',
        cards: [
          {
            title: 'Try every pair',
            lines: ['3+8, 3+4, 3+6, …', '5 tags → 10 pairs', 'grows really fast'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Keep a notebook',
            lines: ['walk the shelf once', 'ask: is my partner', 'already written down?'],
            value: '1 walk',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Let’s see why the first way gets out of hand.',
      },
    },
    {
      id: 'pairs-pile-up',
      label: 'Pairs pile up',
      title: 'Pairs pile up',
      tone: 'pink',
      body: [
        'With n prices there are about n × n ÷ 2 pairs. Double the shelf and the work goes up **four times**.',
      ],
      note: 'A store with 10,000 prices has about 50 million pairs to try.',
      scene: {
        kind: 'growth',
        headline: 'How many pairs to try?',
        rows: [
          { left: '5 prices', right: '10 pairs' },
          { left: '100 prices', right: '4,950 pairs' },
          { left: '10,000 prices', right: '~50 million pairs' },
        ],
        mood: 'worried',
        footer: 'We need something that looks at each price once.',
      },
    },
    {
      id: 'partner',
      label: 'The partner trick',
      title: 'Every price has one partner',
      tone: 'orange',
      body: [
        'Standing at a price v, you don’t need to search for anything else: the only price that can finish the job is [[orange|10 − v]].',
        'At the 6, the partner must be 10 − 6 = 4. So the question becomes: **have I already seen a 4?**',
      ],
      note: 'partner = target − price',
      scene: {
        kind: 'array',
        headline: 'At 6, the partner is 10 − 6 = 4',
        rows: [{ values: nums }],
        frames: [
          {
            hint: 'Standing on 6 (index 3), the partner we need is 4.',
            pointers: [{ at: 3, label: 'v', tone: 'orange' }],
            marks: [{ from: 3, tone: 'orange', style: 'fill' }],
            hops: [{ from: 3, to: 2, tone: 'orange', label: 'need 4' }],
            board: [
              { label: 'v', value: '6', tone: 'orange' },
              { label: 'need', value: '10 − 6 = 4', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk with a notebook',
      title: 'Walk once, write things down',
      tone: 'green',
      body: [
        'Walk left to right. At each price, first ask the notebook: [[pink|is my partner in here?]]',
        'If not, write “price → index” on the next line of the [[green|notebook]], and move on. Press play to watch.',
      ],
      note: 'Ask first, then write — so a price never pairs with itself.',
      scene: {
        kind: 'array',
        headline: 'Target 10',
        rows: [
          { label: 'prices', values: nums },
          { label: 'notebook', values: [_, _, _, _, _] },
        ],
        frames: [
          {
            hint: 'i = 0: price 3 needs a 7. Notebook is empty — write 3 → 0.',
            values: [nums, ['3→0', _, _, _, _]],
            pointers: [{ at: 0, label: 'i', tone: 'green' }],
            board: [{ label: 'need', value: '10 − 3 = 7', tone: 'pink' }],
          },
          {
            hint: 'i = 1: price 8 needs a 2. No 2 yet — write 8 → 1.',
            values: [nums, ['3→0', '8→1', _, _, _]],
            pointers: [{ at: 1, label: 'i', tone: 'green' }],
            board: [{ label: 'need', value: '10 − 8 = 2', tone: 'pink' }],
          },
          {
            hint: 'i = 2: price 4 needs a 6. No 6 yet — write 4 → 2.',
            values: [nums, ['3→0', '8→1', '4→2', _, _]],
            pointers: [{ at: 2, label: 'i', tone: 'green' }],
            board: [{ label: 'need', value: '10 − 4 = 6', tone: 'pink' }],
          },
          {
            hint: 'i = 3: price 6 needs a 4 — the notebook says 4 is at index 2. Found it!',
            pointers: [
              { at: 3, label: 'i', tone: 'green' },
              { at: 2, label: 'j', tone: 'pink' },
            ],
            marks: [
              { from: 2, to: 3, tone: 'pink', style: 'ring' },
              { row: 1, from: 2, tone: 'pink', style: 'ring' },
            ],
            hops: [{ from: 3, to: 2, tone: 'pink', label: '4 is here!' }],
            board: [{ label: 'need', value: '10 − 6 = 4', tone: 'pink' }],
            say: { text: 'return [2, 3]', tone: 'pink' },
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
        'The pair is the 4 at index 2 and the 6 at index 3: 4 + 6 = [[pink|10]].',
        'We stopped as soon as we found it — the 1 at the end was never even looked at.',
      ],
      note: 'Answer: [2, 3]. One walk, each price checked once.',
      scene: {
        kind: 'array',
        headline: 'Found in one walk',
        rows: [{ values: nums }],
        frames: [
          {
            hint: '4 + 6 = 10, at indexes 2 and 3.',
            marks: [
              { from: 2, to: 3, tone: 'pink', style: 'fill' },
              { from: 2, to: 3, tone: 'pink', style: 'ring' },
              { from: 4, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'answer', value: '[2, 3]', tone: 'pink' }],
            say: { text: '4 + 6 = 10 ✓', tone: 'green' },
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
        'The notebook is a Go map from a price to its index. Each coloured line is something you already drew.',
      ],
      note: 'Looking up a map is instant, so the whole walk is one pass.',
      scene: {
        kind: 'code',
        code: 'func twoSum(nums []int, target int) []int {\n\tseen := map[int]int{}\n\tfor i, v := range nums {\n\t\tif j, ok := seen[target-v]; ok {\n\t\t\treturn []int{j, i}\n\t\t}\n\t\tseen[v] = i\n\t}\n\treturn nil\n}\n',
        notes: [
          {
            match: 'seen := map',
            note: 'the notebook: price → index',
            tone: 'green',
            role: 'setup',
            why: 'Looking a price up in a map takes one step, instead of re-reading the whole shelf.',
          },
          {
            match: 'for i, v := range',
            note: 'walk the shelf once',
            tone: 'blue',
            role: 'loop',
            why: 'Every pair gets checked when its second price is reached, so one walk is enough.',
          },
          {
            match: 'seen[target-v]',
            note: 'is my partner already written down?',
            tone: 'pink',
            role: 'lookup',
            why: 'The only price that finishes the job is 10 − v; at the 6 it asks for a 4.',
          },
          {
            match: 'return []int{j, i}',
            note: 'found: partner’s index, then mine',
            tone: 'pink',
            role: 'result',
            why: 'The 4 at index 2 and the 6 at index 3 — the 1 is never looked at.',
          },
          {
            match: 'seen[v] = i',
            note: 'not yet — write me down',
            tone: 'green',
            role: 'store',
            why: 'Writing after the check means a price never pairs with itself.',
          },
          {
            match: 'return nil',
            note: 'shelf done, no pair: nothing',
            tone: 'red',
            role: 'result',
            why: 'Reached only if no two prices make the target; here the 4 and 6 return [2, 3] at the fourth price, so the walk never gets this far.',
          },
        ],
        cost: {
          time: 'one walk over n prices → O(n)',
          space: 'the notebook holds up to n prices → O(n)',
        },
      },
    },
  ],
};

export default spec;
