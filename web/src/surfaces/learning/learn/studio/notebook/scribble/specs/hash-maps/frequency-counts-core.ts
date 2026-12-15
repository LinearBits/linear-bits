import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: a = [3, 1, 3, 2, 3, 1] → {3: 3, 1: 2, 2: 1}.
 * Trace from the catalog solution (one line per marble):
 *   x=3 new  {3: 1}
 *   x=1 new  {3: 1, 1: 1}
 *   x=3 seen {3: 2, 1: 1}
 *   x=2 new  {3: 2, 1: 1, 2: 1}
 *   x=3 seen {3: 3, 1: 1, 2: 1}
 *   x=1 seen {3: 3, 1: 2, 2: 1}
 * Go returns the same map (fmt prints it key-sorted: map[1:2 2:1 3:3]). The
 * drawing writes numbers left to right in first-seen order; a Go map keeps no order.
 */

const marbles = [3, 1, 3, 2, 3, 1];

const spec: ScribbleSpec = {
  itemId: 'frequency-counts-core',
  title: 'How a frequency table works',
  kicker: 'A bag of numbered marbles and one tally sheet, filled in a single pass',
  steps: [
    {
      id: 'story',
      label: 'The marble bag',
      title: 'How many marbles of each number?',
      tone: 'teal',
      body: [
        'You tip out a bag of six numbered marbles: 3, 1, 3, 2, 3, 1.',
        'Make a **tally sheet**: every number that shows up, and how many marbles carry it.',
      ],
      note: 'The answer is a map: number → how many times it appears.',
      scene: {
        kind: 'story',
        headline: 'Count the marbles of each number',
        props: [
          { icon: 'box', label: 'Marble bag', sub: '3 1 3 2 3 1', tone: 'orange', badge: '6' },
          { icon: 'scroll', label: 'Tally sheet', sub: 'number → count', tone: 'blue' },
        ],
        arrows: [{ from: 0, to: 1, label: 'tally', tone: 'faint', dashed: true }],
        footer: 'Every number gets exactly one line on the sheet.',
      },
    },
    {
      id: 'recount',
      label: 'Recount each time',
      title: 'Counting from scratch is slow',
      tone: 'red',
      body: [
        'The obvious way: pick up a marble, then walk the **whole bag** again to count its twins.',
        'Six marbles means six walks of six looks: 36 looks. And the bag keeps growing.',
      ],
      note: 'Each marble costs a full walk of the bag, so the work grows like n × n.',
      scene: {
        kind: 'growth',
        headline: 'One full walk of the bag per marble',
        mood: 'dizzy',
        rows: [
          { left: '6 marbles', right: '36 looks' },
          { left: '100 marbles', right: '10,000 looks' },
          { left: '1,000 marbles', right: '1,000,000 looks' },
        ],
        footer: 'We keep counting the same marbles again and again.',
      },
    },
    {
      id: 'two-ways',
      label: 'One tally sheet',
      title: 'Write it down as you go',
      tone: 'pink',
      body: [
        'Better: keep the [[blue|tally sheet]] beside you. Pick up each marble **once** and add one to its line.',
        'One walk of the bag, one tick per marble.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Six marbles, two ways to count',
        cards: [
          {
            title: 'Recount',
            lines: ['walk the bag per marble', 'same marbles, again', 'n × n looks'],
            value: '36 looks',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Tally sheet',
            lines: ['one walk of the bag', 'one tick per marble', 'n looks'],
            value: '6 looks',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'A map finds a number’s line instantly: each tick is quick.',
      },
    },
    {
      id: 'missing-zero',
      label: 'New or seen?',
      title: 'A missing line counts as zero',
      tone: 'purple',
      body: [
        'Each marble is either **new** (no line yet) or **seen** (its line is already there).',
        'In Go you do not need two cases. Looking up a missing number gives [[purple|0]], so counts[x]++ makes it 1.',
      ],
      note: 'Python’s counts.get(x, 0) + 1 does the same trick by hand.',
      scene: {
        kind: 'array',
        headline: 'The sheet after three marbles: 3, 1, 3',
        showIndex: false,
        rows: [
          { label: 'number', values: [3, 1, ''] },
          { label: 'count', values: [2, 1, ''] },
        ],
        frames: [
          {
            hint: 'Next marble: 2. The sheet has no line for 2 yet.',
            marks: [{ row: 0, from: 2, tone: 'purple', style: 'ring' }],
            board: [{ label: 'counts[2]', value: 'missing → 0' }],
          },
          {
            hint: '0 + 1 = 1: the new line for 2 appears with a count of 1.',
            values: [
              [3, 1, 2],
              [2, 1, 1],
            ],
            marks: [{ row: 1, from: 2, tone: 'purple', style: 'fill' }],
            board: [{ label: 'counts[2]', value: '0 + 1 = 1', tone: 'purple' }],
            say: { text: 'new or seen, it is always just +1', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'tally',
      label: 'Tally the bag',
      title: 'One pass, one tick per marble',
      tone: 'blue',
      body: [
        'Finger [[blue|x]] picks up the marbles left to right. Each one adds 1 to its own line.',
        'A seen number’s old count gets crossed out and replaced.',
      ],
      note: 'A Go map keeps no order. We write numbers left to right as they first show up.',
      scene: {
        kind: 'array',
        headline: 'Marbles onto the tally sheet',
        rows: [
          { label: 'marbles', values: marbles },
          { label: 'number', values: ['', '', ''], showIndex: false },
          { label: 'count', values: ['', '', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'Six marbles. The tally sheet is empty.',
            board: [{ label: 'looks', value: '0' }],
          },
          {
            hint: 'Marble 3 is new: line 3 gets a count of 1.',
            values: [marbles, [3, '', ''], [1, '', '']],
            pointers: [{ at: 0, label: 'x', tone: 'blue' }],
            links: [{ from: [0, 0], to: [1, 0], tone: 'blue' }],
            board: [{ label: 'looks', value: '1' }],
          },
          {
            hint: 'Marble 1 is new: line 1 gets a count of 1.',
            values: [marbles, [3, 1, ''], [1, 1, '']],
            pointers: [{ at: 1, label: 'x', tone: 'blue' }],
            links: [{ from: [0, 1], to: [1, 1], tone: 'blue' }],
            board: [{ label: 'looks', value: '2' }],
          },
          {
            hint: 'Another 3: seen before. Its count goes from 1 to 2.',
            values: [marbles, [3, 1, ''], [2, 1, '']],
            pointers: [{ at: 2, label: 'x', tone: 'blue' }],
            links: [{ from: [0, 2], to: [1, 0], tone: 'blue' }],
            board: [{ label: 'looks', value: '3' }],
          },
          {
            hint: 'Marble 2 is new: line 2 gets a count of 1.',
            values: [marbles, [3, 1, 2], [2, 1, 1]],
            pointers: [{ at: 3, label: 'x', tone: 'blue' }],
            links: [{ from: [0, 3], to: [1, 2], tone: 'blue' }],
            board: [{ label: 'looks', value: '4' }],
          },
          {
            hint: 'A third 3: its count goes from 2 to 3.',
            values: [marbles, [3, 1, 2], [3, 1, 1]],
            pointers: [{ at: 4, label: 'x', tone: 'blue' }],
            links: [{ from: [0, 4], to: [1, 0], tone: 'blue' }],
            board: [{ label: 'looks', value: '5' }],
          },
          {
            hint: 'The last marble, 1: its count goes from 1 to 2. Done!',
            values: [marbles, [3, 1, 2], [3, 2, 1]],
            pointers: [{ at: 5, label: 'x', tone: 'blue' }],
            links: [{ from: [0, 5], to: [1, 1], tone: 'blue' }],
            marks: [{ row: 2, from: 0, to: 2, tone: 'green', style: 'fill' }],
            board: [{ label: 'looks', value: '6', tone: 'green' }],
            say: { text: 'six marbles, six looks', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The finished tally sheet',
      tone: 'green',
      body: [
        'Three marbles say 3, two say 1, and one says 2. The counts add up to **6**, one per marble.',
      ],
      note: 'Answer: {3: 3, 1: 2, 2: 1}. Go prints it sorted by key: map[1:2 2:1 3:3].',
      scene: {
        kind: 'array',
        headline: 'Number → how many marbles',
        showIndex: false,
        rows: [
          { label: 'number', values: [3, 1, 2] },
          { label: 'count', values: [3, 2, 1] },
        ],
        frames: [
          {
            hint: '3 + 2 + 1 = 6: every marble was counted exactly once.',
            marks: [{ row: 1, from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'answer', value: '{3:3, 1:2, 2:1}', tone: 'green' },
              { label: 'total', value: '6' },
            ],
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
        'counts is the tally sheet. The loop is finger x picking up each marble once, and counts[x]++ is the tick.',
      ],
      note: 'No “is it new?” check is needed: a missing key reads as 0.',
      scene: {
        kind: 'code',
        code: 'func getAllElementCounts(a []int) map[int]int {\n\tcounts := make(map[int]int)\n\tfor _, x := range a {\n\t\tcounts[x]++\n\t}\n\treturn counts\n}\n',
        notes: [
          {
            match: 'counts := make(map[int]int)',
            note: 'the empty tally sheet',
            tone: 'blue',
            role: 'setup',
            why: "A map finds any number's line instantly, so each tick is quick instead of a recount of the bag.",
          },
          {
            match: 'for _, x := range a',
            note: 'finger x: each marble once',
            tone: 'blue',
            role: 'loop',
            why: 'One walk of the bag is enough: 6 marbles, 6 looks, never the same marble twice.',
          },
          {
            match: 'counts[x]++',
            note: 'missing reads 0, so new or seen: +1',
            tone: 'purple',
            role: 'update',
            why: 'Go reads a missing key as 0, so a new number like 2 needs no special case: 0 + 1 = 1.',
          },
          {
            match: 'return counts',
            note: 'the finished sheet',
            tone: 'green',
            role: 'result',
            why: 'Every marble ticked once, so the counts add back up to 6: {3:3, 1:2, 2:1}.',
          },
        ],
        cost: {
          time: 'one tick per marble → O(n)',
          space: 'one line per different number → O(n) at worst',
        },
      },
    },
  ],
};

export default spec;
