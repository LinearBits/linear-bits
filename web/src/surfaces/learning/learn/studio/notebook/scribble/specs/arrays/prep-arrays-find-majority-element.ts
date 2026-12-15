import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: nums = [2, 2, 1, 1, 1, 2, 2] → 2. Second walk: [1, 1, 1, 2, 2, 2, 2] → 2. */

const kids = [2, 2, 1, 1, 1, 2, 2];
const lateKids = [1, 1, 1, 2, 2, 2, 2];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-find-majority-element',
  title: 'How Find majority element works',
  kicker: 'Seven kids, two teams, one hill — and a game of king of the hill',
  steps: [
    {
      id: 'story',
      label: 'King of the hill',
      title: 'Which team is bigger than half?',
      tone: 'teal',
      body: [
        'Seven kids line up for king of the hill. Each wears a team number on their shirt: 2, 2, 1, 1, 1, 2, 2.',
        'One team has **more than half** of all the kids — that is the [[pink|majority]]. Which team is it?',
      ],
      note: 'The problem promises a majority always exists.',
      scene: {
        kind: 'story',
        headline: 'One team has more than half the kids',
        props: [
          { icon: 'person', label: 'Seven kids', sub: '2 2 1 1 1 2 2', tone: 'teal', badge: '7' },
          { icon: 'mountain', label: 'One hill', sub: 'king of the hill', tone: 'orange' },
          { icon: 'crown', label: 'Majority team', sub: 'more than half', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'charge!', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Find it in one walk, remembering only two numbers.',
      },
    },
    {
      id: 'three-ways',
      label: 'Three ways',
      title: 'Tally, sort, or brawl?',
      tone: 'pink',
      body: [
        'A tally sheet (one box per team) works, but with a million different team numbers you need a million boxes. Sorting works too, but it is slower than one walk.',
        'The fun way is a [[orange|brawl on the hill]]: rivals knock each other off in pairs.',
      ],
      note: 'One walk, two numbers to remember: who holds the hill, and how many of them.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to find the big team',
        cards: [
          {
            title: 'Tally teams',
            lines: ['a box per team', 'count every kid', 'lots of boxes'],
            value: 'memory',
            tone: 'orange',
            icon: 'book',
          },
          {
            title: 'Sort them',
            lines: ['1 1 1 2 2 2 2', 'middle kid = 2', 'sorting is slow'],
            value: 'slower',
            tone: 'red',
            icon: 'shelf',
          },
          {
            title: 'King of hill',
            lines: ['one walk', 'rivals cancel', 'two numbers'],
            value: 'fast',
            tone: 'green',
            icon: 'mountain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Rivals cancel',
      title: 'Rivals tumble off in pairs',
      tone: 'orange',
      body: [
        'The rule: when a kid from the **other** team charges the hill, that kid and one defender both tumble off. A teammate just joins the defenders.',
        'Each tumble takes out two kids from **different** teams, so at most one of them is from the [[blue|majority]]. The majority outnumbers everyone else put together, so the others run out first.',
      ],
      note: '4 kids of team 2 vs 3 kids of team 1: three pairs tumble, one 2 is left.',
      scene: {
        kind: 'array',
        headline: 'Each rival takes one defender down',
        rows: [{ values: kids }],
        frames: [
          {
            hint: 'Three pairs knock each other off. One kid of team 2 is left on the hill.',
            marks: [
              { from: 0, to: 4, tone: 'faint', style: 'cross' },
              { from: 5, tone: 'faint', style: 'cross' },
              { from: 6, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'blue', style: 'ring' },
            ],
            hops: [
              { from: 2, to: 1, tone: 'orange', label: 'pow' },
              { from: 3, to: 0, tone: 'orange', label: 'pow' },
              { from: 5, to: 4, tone: 'blue', label: 'pow' },
            ],
            say: { text: 'the last kid standing is from team 2', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Play the hill',
      title: 'Play it kid by kid',
      tone: 'green',
      body: [
        'Walk the line once. Keep two numbers: [[blue|cand]], the team holding the hill, and [[green|count]], how many of them are up there.',
        'If the hill is empty (count 0), the next kid claims it. A teammate adds 1, a rival takes 1 away.',
      ],
      note: 'The hill changes hands twice here — and team 2 still ends on top.',
      scene: {
        kind: 'array',
        headline: 'Who holds the hill?',
        rows: [{ values: kids }],
        frames: [
          {
            hint: 'Hill empty (count 0): kid 2 climbs up. cand = 2, count = 1.',
            pointers: [{ at: 0, label: 'i', tone: 'green' }],
            marks: [{ from: 0, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'cand', value: '2', tone: 'blue' },
              { label: 'count', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Another 2: a teammate joins. count = 2.',
            pointers: [{ at: 1, label: 'i', tone: 'green' }],
            marks: [{ from: 0, to: 1, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'cand', value: '2', tone: 'blue' },
              { label: 'count', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'A 1 charges: it and one 2 tumble off. count = 1.',
            pointers: [{ at: 2, label: 'i', tone: 'green' }],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'orange', style: 'fill' },
            ],
            hops: [{ from: 2, to: 1, tone: 'orange', label: 'pow' }],
            board: [
              { label: 'cand', value: '2', tone: 'blue' },
              { label: 'count', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Another 1 takes the last 2 down. count = 0 — the hill is empty.',
            pointers: [{ at: 3, label: 'i', tone: 'green' }],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 2, to: 3, tone: 'orange', style: 'fill' },
            ],
            hops: [{ from: 3, to: 0, tone: 'orange', label: 'pow' }],
            board: [
              { label: 'cand', value: '2', tone: 'blue' },
              { label: 'count', value: '0', tone: 'green' },
            ],
          },
          {
            hint: 'Count is 0, so this 1 claims the empty hill. cand = 1, count = 1.',
            pointers: [{ at: 4, label: 'i', tone: 'green' }],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 2, to: 4, tone: 'orange', style: 'fill' },
              { from: 4, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'cand', value: '1', tone: 'orange' },
              { label: 'count', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'A 2 charges: it and the 1 tumble off. count = 0.',
            pointers: [{ at: 5, label: 'i', tone: 'green' }],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 2, to: 4, tone: 'orange', style: 'fill' },
              { from: 5, tone: 'blue', style: 'fill' },
            ],
            hops: [{ from: 5, to: 4, tone: 'blue', label: 'pow' }],
            board: [
              { label: 'cand', value: '1', tone: 'orange' },
              { label: 'count', value: '0', tone: 'green' },
            ],
          },
          {
            hint: 'Empty hill again: the last 2 claims it. cand = 2, count = 1. Walk over!',
            pointers: [{ at: 6, label: 'i', tone: 'green' }],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 2, to: 4, tone: 'orange', style: 'fill' },
              { from: 5, to: 6, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'cand', value: '2', tone: 'blue' },
              { label: 'count', value: '1', tone: 'green' },
            ],
            say: { text: 'return 2', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'late-start',
      label: 'A bad start',
      title: 'Even a bad start can’t stop them',
      tone: 'purple',
      body: [
        'What if all the 1s charge first? Same kids, new order: 1, 1, 1, 2, 2, 2, 2.',
        'Team 1 builds a tower of three — but the four 2s knock it down one by one, and the last 2 claims the empty hill.',
      ],
      note: 'The order of the line doesn’t matter. The majority always wins the hill at the end.',
      scene: {
        kind: 'array',
        headline: 'All the 1s go first',
        rows: [{ values: lateKids }],
        frames: [
          {
            hint: 'Hill empty: the first 1 claims it. cand = 1, count = 1.',
            pointers: [{ at: 0, label: 'i', tone: 'green' }],
            marks: [{ from: 0, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'cand', value: '1', tone: 'orange' },
              { label: 'count', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Another 1 joins. count = 2.',
            pointers: [{ at: 1, label: 'i', tone: 'green' }],
            marks: [{ from: 0, to: 1, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'cand', value: '1', tone: 'orange' },
              { label: 'count', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'A third 1 joins. count = 3 — team 1 looks unbeatable…',
            pointers: [{ at: 2, label: 'i', tone: 'green' }],
            marks: [{ from: 0, to: 2, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'cand', value: '1', tone: 'orange' },
              { label: 'count', value: '3', tone: 'green' },
            ],
          },
          {
            hint: 'A 2 charges: one 1 and the 2 tumble. count = 2.',
            pointers: [{ at: 3, label: 'i', tone: 'green' }],
            marks: [
              { from: 0, to: 2, tone: 'orange', style: 'fill' },
              { from: 3, tone: 'blue', style: 'fill' },
            ],
            hops: [{ from: 3, to: 2, tone: 'blue', label: 'pow' }],
            board: [
              { label: 'cand', value: '1', tone: 'orange' },
              { label: 'count', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'Another 2 charges. count = 1.',
            pointers: [{ at: 4, label: 'i', tone: 'green' }],
            marks: [
              { from: 0, to: 2, tone: 'orange', style: 'fill' },
              { from: 3, to: 4, tone: 'blue', style: 'fill' },
            ],
            hops: [{ from: 4, to: 1, tone: 'blue', label: 'pow' }],
            board: [
              { label: 'cand', value: '1', tone: 'orange' },
              { label: 'count', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'A third 2 takes the last 1 down. count = 0.',
            pointers: [{ at: 5, label: 'i', tone: 'green' }],
            marks: [
              { from: 0, to: 2, tone: 'orange', style: 'fill' },
              { from: 3, to: 5, tone: 'blue', style: 'fill' },
            ],
            hops: [{ from: 5, to: 0, tone: 'blue', label: 'pow' }],
            board: [
              { label: 'cand', value: '1', tone: 'orange' },
              { label: 'count', value: '0', tone: 'green' },
            ],
          },
          {
            hint: 'The fourth 2 finds the hill empty and claims it. cand = 2.',
            pointers: [{ at: 6, label: 'i', tone: 'green' }],
            marks: [
              { from: 0, to: 2, tone: 'orange', style: 'fill' },
              { from: 3, to: 6, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'cand', value: '2', tone: 'blue' },
              { label: 'count', value: '1', tone: 'green' },
            ],
            say: { text: 'return 2 again', tone: 'pink' },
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
        'When the walk ends, whoever holds the hill is the answer: [[pink|team 2]]. Count to check: four 2s out of seven kids is more than half.',
      ],
      note: 'Answer: 2. Careful — the count at the end (1) is not how many 2s there are.',
      scene: {
        kind: 'array',
        headline: 'Four of seven kids are team 2',
        rows: [{ values: kids }],
        frames: [
          {
            hint: 'Team 2 holds the hill: 4 of the 7 kids, more than half.',
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 5, to: 6, tone: 'blue', style: 'fill' },
              { from: 2, to: 4, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'answer', value: '2', tone: 'pink' },
              { label: 'team 2', value: '4 of 7', tone: 'blue' },
            ],
            say: { text: '4 > 7 ÷ 2 ✓', tone: 'green' },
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
        'The whole brawl fits in one loop and two numbers. Each coloured line is a move you already played.',
      ],
      note: 'This is called Boyer–Moore voting.',
      scene: {
        kind: 'code',
        code: 'func findMajorityElement(nums []int) int {\n\tcount, cand := 0, 0\n\tfor _, v := range nums {\n\t\tif count == 0 {\n\t\t\tcand = v\n\t\t}\n\t\tif v == cand {\n\t\t\tcount++\n\t\t} else {\n\t\t\tcount--\n\t\t}\n\t}\n\treturn cand\n}\n',
        notes: [
          {
            match: 'count, cand := 0, 0',
            note: 'empty hill: nobody, count 0',
            tone: 'green',
            role: 'setup',
            why: 'The hill starts empty, so the first kid will claim it.',
          },
          {
            match: 'for _, v := range nums',
            note: 'kids charge one at a time',
            tone: 'teal',
            role: 'loop',
            why: 'One walk is enough: every tumble removes two kids from different teams, and the majority can’t be wiped out.',
          },
          {
            match: 'if count == 0',
            note: 'hill empty?',
            tone: 'orange',
            role: 'compare',
            why: 'With nobody on top there is no defender to tumble against.',
          },
          {
            match: 'cand = v',
            note: '…then this kid claims it',
            tone: 'blue',
            role: 'update',
            why: 'The newcomer’s team holds the hill now — even a bad start like three 1s gets replaced later.',
          },
          {
            match: 'if v == cand',
            note: 'teammate or rival?',
            tone: 'blue',
            role: 'compare',
            why: 'Teammates make the tower taller; rivals knock one defender off.',
          },
          {
            match: 'count++',
            note: 'a teammate joins',
            tone: 'green',
            role: 'update',
            why: 'One more defender on the hill.',
          },
          {
            match: 'count--',
            note: 'a rival: one of each tumbles off',
            tone: 'orange',
            role: 'update',
            why: 'Two kids from different teams leave at once, so the majority always has kids left over.',
          },
          {
            match: 'return cand',
            note: 'whoever holds the hill wins',
            tone: 'pink',
            role: 'result',
            why: 'The team with more than half can’t be knocked off for good: team 2.',
          },
        ],
        cost: { time: 'one walk over n kids → O(n)', space: 'two numbers: cand and count → O(1)' },
      },
    },
  ],
};

export default spec;
