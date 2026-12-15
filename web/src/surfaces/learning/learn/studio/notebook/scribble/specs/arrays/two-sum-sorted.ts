import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: numbers = [1, 3, 4, 6, 8, 11], target = 10 → [3, 4] (1-based). */

const plates = [1, 3, 4, 6, 8, 11];

const spec: ScribbleSpec = {
  itemId: 'two-sum-sorted',
  title: 'How Two Sum II (sorted) works',
  kicker: 'Six weight plates, a 10 kg dumbbell, and one hand on each end',
  steps: [
    {
      id: 'story',
      label: 'The dumbbell',
      title: 'Build a 10 kg dumbbell',
      tone: 'teal',
      body: [
        'The gym rack holds six weight plates, sorted from lightest to heaviest: 1, 3, 4, 6, 8 and 11 kg.',
        'Your dumbbell handle takes exactly [[orange|two plates]], and the coach wants [[teal|10 kg]] on the dot. Which two plates?',
      ],
      note: 'Answer with the plates’ **spots** on the rack, counting from 1 — so the lightest plate is spot 1.',
      scene: {
        kind: 'story',
        headline: 'Which two plates make exactly 10 kg?',
        props: [
          { icon: 'shelf', label: 'Plate rack', sub: '1 3 4 6 8 11', tone: 'orange' },
          { icon: 'person', label: 'Coach', sub: 'wants 10 kg', tone: 'teal', badge: '10' },
          { icon: 'magnifier', label: 'Pick two', sub: 'their spots', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'The rack is sorted. That is the whole trick.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to look',
      title: 'Every pair, or two hands?',
      tone: 'pink',
      body: [
        'The obvious way: weigh 1+3, 1+4, 1+6… every possible pair until one hits 10.',
        'The smart way uses the sorting: put [[blue|one hand on the lightest]] plate and [[orange|one on the heaviest]], then walk the hands towards each other.',
      ],
      note: 'Every pair = slow. Two hands walking in = fast.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to search',
        cards: [
          {
            title: 'Every pair',
            lines: ['1+3, 1+4, 1+6, …', '6 plates → 15 pairs', 'ignores the sorting'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Two hands',
            lines: ['lightest + heaviest', 'too heavy? lighter plate', 'too light? heavier plate'],
            value: '≤ 5 moves',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
        footer: 'Let’s see how fast the pairs pile up first.',
      },
    },
    {
      id: 'pairs-pile-up',
      label: 'Pairs pile up',
      title: 'Pairs pile up',
      tone: 'pink',
      body: [
        'With n plates there are about n × n ÷ 2 pairs. Two hands need at most **n − 1 moves**, because every move retires one plate for good.',
      ],
      note: '1 million plates: about 500 billion pairs, but under a million hand moves.',
      scene: {
        kind: 'growth',
        headline: 'How many pairs to weigh?',
        rows: [
          { left: '6 plates', right: '15 pairs' },
          { left: '100 plates', right: '4,950 pairs' },
          { left: '1 million', right: '~500 billion pairs' },
        ],
        mood: 'worried',
        footer: 'Two hands: at most 5, 99 or 999,999 moves.',
      },
    },
    {
      id: 'hopeless',
      label: 'Hopeless plates',
      title: 'Why a hand is allowed to move',
      tone: 'orange',
      body: [
        '1 + 11 = 12 is too heavy. And 1 is the **lightest** plate there is — so the 11 is too heavy with every plate. Cross it out and move the [[orange|right hand]] left.',
        'Then 1 + 8 = 9 is too light, and 8 is now the heaviest plate left — so the 1 can never reach 10. Cross it out and move the [[blue|left hand]] right.',
      ],
      note: 'Each move throws away a plate that can’t be in any answer.',
      scene: {
        kind: 'array',
        headline: 'Too heavy or too light? Drop a plate',
        rows: [{ values: plates }],
        frames: [
          {
            hint: '1 + 11 = 12. Even the lightest plate is too much for 11, so 11 is hopeless.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 5, label: 'hi', tone: 'orange' },
            ],
            marks: [{ from: 5, tone: 'red', style: 'cross' }],
            hops: [{ from: 5, to: 4, tone: 'orange', label: 'lighter' }],
            board: [
              { label: 'sum', value: '1 + 11 = 12', tone: 'orange' },
              { label: 'need', value: '10', tone: 'teal' },
            ],
            say: { text: 'too heavy → right hand moves left', tone: 'orange' },
          },
          {
            hint: '1 + 8 = 9. Even the heaviest plate left can’t lift 1 to 10, so 1 is hopeless.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 4, label: 'hi', tone: 'orange' },
            ],
            marks: [
              { from: 5, tone: 'faint', style: 'cross' },
              { from: 0, tone: 'red', style: 'cross' },
            ],
            hops: [{ from: 0, to: 1, tone: 'blue', label: 'heavier' }],
            board: [
              { label: 'sum', value: '1 + 8 = 9', tone: 'blue' },
              { label: 'need', value: '10', tone: 'teal' },
            ],
            say: { text: 'too light → left hand moves right', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the hands in',
      title: 'Walk the hands towards each other',
      tone: 'green',
      body: [
        'Weigh the two plates under your hands. [[orange|Too heavy]]: the right hand steps left. [[blue|Too light]]: the left hand steps right. Exactly 10: done!',
        'Press play and watch the hopeless plates get crossed out one by one.',
      ],
      note: 'The hands only ever move inwards, so the walk ends after at most 5 moves.',
      scene: {
        kind: 'array',
        headline: 'Target 10 kg',
        rows: [{ values: plates }],
        frames: [
          {
            hint: '1 + 11 = 12 — too heavy. The right hand steps left.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 5, label: 'hi', tone: 'orange' },
            ],
            hops: [{ from: 5, to: 4, tone: 'orange', label: 'lighter' }],
            board: [
              { label: 'sum', value: '1 + 11 = 12', tone: 'orange' },
              { label: 'need', value: '10', tone: 'teal' },
            ],
          },
          {
            hint: '1 + 8 = 9 — too light. The left hand steps right.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 4, label: 'hi', tone: 'orange' },
            ],
            marks: [{ from: 5, tone: 'faint', style: 'cross' }],
            hops: [{ from: 0, to: 1, tone: 'blue', label: 'heavier' }],
            board: [
              { label: 'sum', value: '1 + 8 = 9', tone: 'blue' },
              { label: 'need', value: '10', tone: 'teal' },
            ],
          },
          {
            hint: '3 + 8 = 11 — too heavy again. The right hand steps left.',
            pointers: [
              { at: 1, label: 'lo', tone: 'blue' },
              { at: 4, label: 'hi', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 5, tone: 'faint', style: 'cross' },
            ],
            hops: [{ from: 4, to: 3, tone: 'orange', label: 'lighter' }],
            board: [
              { label: 'sum', value: '3 + 8 = 11', tone: 'orange' },
              { label: 'need', value: '10', tone: 'teal' },
            ],
          },
          {
            hint: '3 + 6 = 9 — too light. The left hand steps right.',
            pointers: [
              { at: 1, label: 'lo', tone: 'blue' },
              { at: 3, label: 'hi', tone: 'orange' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 4, to: 5, tone: 'faint', style: 'cross' },
            ],
            hops: [{ from: 1, to: 2, tone: 'blue', label: 'heavier' }],
            board: [
              { label: 'sum', value: '3 + 6 = 9', tone: 'blue' },
              { label: 'need', value: '10', tone: 'teal' },
            ],
          },
          {
            hint: '4 + 6 = 10 — exactly right! Indexes 2 and 3 are spots 3 and 4.',
            pointers: [
              { at: 2, label: 'lo', tone: 'blue' },
              { at: 3, label: 'hi', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 4, to: 5, tone: 'faint', style: 'cross' },
              { from: 2, to: 3, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'sum', value: '4 + 6 = 10', tone: 'pink' },
              { label: 'need', value: '10', tone: 'teal' },
            ],
            say: { text: 'return [3, 4]', tone: 'pink' },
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
        'The 4 kg and 6 kg plates make [[pink|10 kg]]. They sit at indexes 2 and 3, which are spots **3 and 4** when you count from 1.',
        'If the hands had met without hitting 10, there would be no pair at all — the code returns nil.',
      ],
      note: 'Answer: [3, 4]. Four plates crossed out, five weighings.',
      scene: {
        kind: 'array',
        headline: 'Spots 3 and 4',
        rows: [{ values: plates }],
        frames: [
          {
            hint: '4 + 6 = 10 at indexes 2 and 3 → spots 3 and 4.',
            marks: [
              { from: 2, to: 3, tone: 'pink', style: 'fill' },
              { from: 2, to: 3, tone: 'pink', style: 'ring' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 4, to: 5, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'answer', value: '[3, 4]', tone: 'pink' }],
            say: { text: '4 kg + 6 kg = 10 kg ✓', tone: 'green' },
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
        'Two numbers, lo and hi, are your two hands. sum is the weigh-in, and the switch reads it: exactly 10, too light, or too heavy.',
      ],
      note: 'No notebook, no extra list — just two hands.',
      scene: {
        kind: 'code',
        code: 'func twoSum(numbers []int, target int) []int {\n\tlo, hi := 0, len(numbers)-1\n\tfor lo < hi {\n\t\tsum := numbers[lo] + numbers[hi]\n\t\tswitch {\n\t\tcase sum == target:\n\t\t\treturn []int{lo + 1, hi + 1}\n\t\tcase sum < target:\n\t\t\tlo++\n\t\tdefault:\n\t\t\thi--\n\t\t}\n\t}\n\treturn nil\n}\n',
        notes: [
          {
            match: 'lo, hi := 0',
            note: 'one hand on each end of the rack',
            tone: 'blue',
            role: 'setup',
            why: 'The lightest and heaviest plates give the widest range of sums.',
          },
          {
            match: 'for lo < hi',
            note: 'until the hands meet',
            tone: 'teal',
            role: 'loop',
            why: 'Every move retires one plate for good, so at most n − 1 moves.',
          },
          {
            match: 'sum := numbers',
            note: 'weigh the two plates',
            tone: 'teal',
            role: 'setup',
            why: 'The two plates under the hands.',
          },
          {
            match: 'case sum == target',
            note: 'exactly 10?',
            tone: 'pink',
            role: 'compare',
            why: 'The 4 and the 6 hit 10 on the dot.',
          },
          {
            match: 'return []int{lo + 1, hi + 1}',
            note: 'exactly 10: spots count from 1',
            tone: 'pink',
            role: 'result',
            why: 'The problem counts spots from 1, so indexes 2 and 3 become [3, 4].',
          },
          {
            match: 'case sum < target',
            note: 'too light?',
            tone: 'blue',
            role: 'compare',
            why: 'The left plate is too light even with the heaviest plate left, so it can never reach 10.',
          },
          {
            match: 'lo++',
            note: 'too light: left hand → heavier plate',
            tone: 'blue',
            role: 'move',
            why: 'Retire the light plate — like the 1 after 1 + 8 = 9.',
          },
          {
            match: 'hi--',
            note: 'too heavy: right hand → lighter plate',
            tone: 'orange',
            role: 'move',
            why: 'The heavy plate is too heavy even with the lightest left — like the 11.',
          },
          {
            match: 'return nil',
            note: 'hands met: no pair works',
            tone: 'red',
            role: 'result',
            why: 'Every plate got retired without hitting the target.',
          },
        ],
        cost: {
          time: 'each move retires one plate → O(n)',
          space: 'just two hands, lo and hi → O(1)',
        },
      },
    },
  ],
};

export default spec;
