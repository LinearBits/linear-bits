import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/imp-1-subset-component/iterative-subset-dsuPart2';

/*
 * Example: d = [2, 5, 9] → 504 (the reference spec's cards).
 * active = [5, 9] (2 has one set bit, so inactive = 1). Masks in code order, each with
 * fresh arrows: 0 = {} 64 · 1 = {5} 0→2, 63 · 2 = {9} 0→3, 63 · 3 = {5, 9} 0→2 then
 * root(0) = 2, root(3) = 3 → 2→3, 62. Total 252, then 252 << 1 = 504.
 * Card joins: 4 here (masks 1, 2, 3 + 3 again) against the main way's 3.
 */

const camp: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 20, y: 18 },
    { id: '1', x: 80, y: 18 },
    { id: '2', x: 20, y: 86 },
    { id: '3', x: 80, y: 86 },
  ],
  edges: [
    { from: '2', to: '0', weight: '5' },
    { from: '3', to: '0', weight: '9' },
  ],
};

/**
 * The hand-holding arrows (camper → leader), hidden until a frame draws them.
 * A mark drawn camper → leader picks the arrow; each card link runs from the
 * leader's end, so it bows aside from it.
 */
const withArrows: Omit<GraphScene, 'frames' | 'headline'> = {
  ...camp,
  edges: [
    { from: '0', to: '3', hidden: true, directed: true },
    { from: '0', to: '2', hidden: true, directed: true },
    { from: '2', to: '3', hidden: true, directed: true },
    ...camp.edges,
  ],
};

type Mark = NonNullable<GraphFrame['edges']>[number];
const arrow = (from: string, to: string): Mark => ({ from, to, tone: 'purple' });

const spec: ScribbleSpec = {
  itemId: 'imp-1-subset-component',
  solution: {
    approachId: 'iterative-subset-dsu',
    label: 'Iterative subset DSU',
    file: 'variants/iterative-subset-dsu.go',
  },
  title: 'Subset Component by numbering picks',
  kicker: 'Give every pick of the cards a number, then build its groups from scratch',
  steps: [
    {
      id: 'story',
      label: 'The camp',
      title: 'Count the groups, every way',
      tone: 'teal',
      body: [
        'A camp has [[teal|64 campers]], numbered 0 to 63. Each number card is a club: the campers in it hold hands. Our cards are **2, 5 and 9**.',
        'For every way to pick some of the cards (even none), count the groups of hand-holders — loners count as a group too. Add up all those counts.',
      ],
      note: '3 cards → 2 × 2 × 2 = 8 ways to pick them.',
      scene: {
        kind: 'story',
        headline: 'Pick some cards, count the groups, add it all',
        props: [
          { icon: 'cards', label: 'Club cards', sub: '2, 5 and 9', tone: 'orange' },
          { icon: 'person', label: '64 campers', sub: 'numbered 0–63', tone: 'teal' },
          { icon: 'puzzle', label: 'Count groups', sub: 'for every pick', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'links', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: number every pick and build each one fresh.',
      },
    },
    {
      id: 'bits',
      label: 'Cards in binary',
      title: 'Which campers are in a card?',
      tone: 'orange',
      body: [
        'Write the number in **binary** (only 0s and 1s). Each 1 is a camper in that club. Positions count from the right, starting at 0.',
        '5 is 101 in binary: campers [[orange|0 and 2]]. 9 is 1001: campers [[orange|0 and 3]]. 2 is 10: just camper [[red|1]], all alone.',
      ],
      note: 'Boxes are listed from position 0 on the left. Campers 4 to 63 are in no card at all.',
      scene: {
        kind: 'array',
        headline: 'Each 1 is a camper in that club',
        rows: [
          { label: 'card 2', values: [0, 1, 0, 0] },
          { label: 'card 5', values: [1, 0, 1, 0] },
          { label: 'card 9', values: [1, 0, 0, 1] },
        ],
        frames: [
          {
            hint: 'Card 2 = binary 10: only camper 1. A club of one links nobody.',
            marks: [{ row: 0, from: 1, tone: 'red', style: 'ring' }],
          },
          {
            hint: 'Card 5 = binary 101: campers 0 and 2 hold hands.',
            marks: [
              { row: 1, from: 0, tone: 'orange', style: 'ring' },
              { row: 1, from: 2, tone: 'orange', style: 'ring' },
            ],
          },
          {
            hint: 'Card 9 = binary 1001: campers 0 and 3 hold hands.',
            marks: [
              { row: 2, from: 0, tone: 'orange', style: 'ring' },
              { row: 2, from: 3, tone: 'orange', style: 'ring' },
            ],
          },
        ],
      },
    },
    {
      id: 'links',
      label: 'Cards make links',
      title: 'Picked cards join campers',
      tone: 'blue',
      body: [
        'Draw the campers 0–3 as **nodes**. Card 5 is a link between 0 and 2; card 9 a link between 0 and 3.',
        'Each link that joins two different groups makes [[blue|one fewer group]]. The other 60 campers stay loners every time.',
      ],
      note: 'Groups = 64 − (number of links that joined two different groups).',
      scene: {
        ...camp,
        headline: 'Campers 0–3 (the other 60 are always alone)',
        frames: [
          {
            hint: 'No cards picked: every camper alone → 64 groups.',
            board: [{ label: 'groups', value: '64', tone: 'blue' }],
          },
          {
            hint: 'Pick card 5: campers 0 and 2 join → 63 groups.',
            tones: { '0': 'orange', '2': 'orange' },
            edges: [{ from: '2', to: '0', tone: 'orange' }],
            board: [{ label: 'groups', value: '63', tone: 'blue' }],
          },
          {
            hint: 'Pick 5 and 9: campers 0, 2 and 3 are one group → 62 groups.',
            tones: { '0': 'orange', '2': 'orange', '3': 'orange' },
            edges: [
              { from: '2', to: '0', tone: 'orange' },
              { from: '3', to: '0', tone: 'orange' },
            ],
            board: [{ label: 'groups', value: '62', tone: 'blue' }],
          },
        ],
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Skip-or-take, or count the picks?',
      tone: 'pink',
      body: [
        'The main way walks a tree of choices: for each card, skip it or take it. Taking copies the arrows built so far, so joins made earlier are reused.',
        'This way gives every pick a [[orange|number]] and simply counts through them. Each pick starts with [[blue|fresh arrows]] and joins all of its cards from scratch.',
      ],
      note: 'Simpler: one loop, no recursion, one set of 64 arrows. The price: joins shared between picks get redone, O(64·A·2^A) time for A active cards.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to visit every pick',
        cards: [
          {
            title: 'Skip, then take',
            lines: ['a skip-or-take walk', 'taking copies the arrows', 'the main way'],
            value: 'recursion',
            tone: 'blue',
            icon: 'puzzle',
          },
          {
            title: 'Number the picks',
            lines: [
              'count the picks 0, 1, 2, 3',
              'fresh arrows every pick',
              'join its cards from scratch',
            ],
            value: 'a loop',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Here we follow the numbered picks.',
      },
    },
    {
      id: 'lonely',
      label: 'Lonely cards',
      title: 'Lonely cards just double it',
      tone: 'purple',
      body: [
        'Card 2 has a single 1, so it never links anyone. A pick **with** card 2 has exactly the same groups as the same pick **without** it.',
        'So drop such cards, count the rest, and [[purple|double]] the total once per dropped card. Doubling is a left shift: x << 1.',
      ],
      note: 'A card of 0 has no campers at all — also lonely.',
      scene: {
        kind: 'cards',
        headline: 'Split the cards in two',
        cards: [
          {
            title: 'Lonely: 2',
            lines: ['one camper only', 'never changes a count', 'every count twice'],
            value: '× 2',
            tone: 'purple',
            icon: 'person',
          },
          {
            title: 'Active: 5, 9',
            lines: ['two campers or more', 'really link people', 'try all 4 picks'],
            value: '4 picks',
            tone: 'orange',
            icon: 'cards',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Number the picks',
      title: 'A pick is just a number',
      tone: 'orange',
      body: [
        'Two active cards give 2 × 2 = 4 picks. Number them 0 to 3 and write each number in binary: [[orange|bit 0]] (the right digit) says “take card 5”, [[orange|bit 1]] says “take card 9”.',
        'So counting 0, 1, 2, 3 visits **every pick exactly once**.',
      ],
      note: 'The code tests a bit with mask & (1 << index): non-zero means that card is in the pick.',
      scene: {
        kind: 'array',
        headline: 'Pick numbers in binary',
        rows: [
          { label: 'pick', values: [0, 1, 2, 3] },
          { label: 'binary', values: ['00', '01', '10', '11'] },
          { label: 'cards', values: ['none', '5', '9', '5 9'] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'Pick 0 is 00: both bits off, so no cards.',
            marks: [
              { row: 0, from: 0, tone: 'orange', style: 'fill' },
              { row: 1, from: 0, tone: 'orange', style: 'fill' },
              { row: 2, from: 0, tone: 'orange', style: 'ring' },
            ],
          },
          {
            hint: 'Pick 1 is 01: bit 0 is on, so card 5 only.',
            marks: [
              { row: 0, from: 1, tone: 'orange', style: 'fill' },
              { row: 1, from: 1, tone: 'orange', style: 'fill' },
              { row: 2, from: 1, tone: 'orange', style: 'ring' },
            ],
          },
          {
            hint: 'Pick 2 is 10: bit 1 is on, so card 9 only.',
            marks: [
              { row: 0, from: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'green', style: 'fill' },
              { row: 2, from: 2, tone: 'green', style: 'ring' },
            ],
          },
          {
            hint: 'Pick 3 is 11: both bits on, so cards 5 and 9.',
            marks: [
              { row: 0, from: 3, tone: 'pink', style: 'fill' },
              { row: 1, from: 3, tone: 'pink', style: 'fill' },
              { row: 2, from: 3, tone: 'pink', style: 'ring' },
            ],
            say: { text: 'counting 0 to 3 visits every pick once', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Count the picks',
      title: 'Pick by pick, fresh each time',
      tone: 'green',
      body: [
        'For each pick: start with [[blue|64 fresh arrows]] — every camper leads itself, 64 groups. Then, for each card in the pick, join its campers.',
        'Add the pick’s group count to the [[pink|total]]. Press play.',
      ],
      note: 'Pick 3 joins card 5 all over again — the main way would reuse that join from its earlier branch.',
      scene: {
        ...withArrows,
        headline: 'Active cards: 5 (bit 0) and 9 (bit 1)',
        frames: [
          {
            hint: 'Start: total 0.',
            board: [{ label: 'total', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Pick 0 = 00: no cards. Fresh arrows, everyone alone: 64 groups. Add 64.',
            board: [
              { label: 'picked', value: 'none', tone: 'green' },
              { label: 'groups', value: '64', tone: 'blue' },
              { label: 'total', value: '0 + 64 = 64', tone: 'pink' },
            ],
          },
          {
            hint: 'Pick 1 = 01, card 5: fresh arrows, then join 0 and 2 — 0 points to 2. Add 63.',
            tones: { '0': 'orange', '2': 'orange' },
            edges: [{ from: '2', to: '0', tone: 'orange' }, arrow('0', '2')],
            board: [
              { label: 'picked', value: '5', tone: 'green' },
              { label: 'groups', value: '63', tone: 'blue' },
              { label: 'total', value: '64 + 63 = 127', tone: 'pink' },
            ],
          },
          {
            hint: 'Pick 2 = 10, card 9: fresh arrows (0 → 2 is gone), join 0 and 3: 0 points to 3.',
            tones: { '0': 'green', '3': 'green' },
            edges: [{ from: '3', to: '0', tone: 'green' }, arrow('0', '3')],
            board: [
              { label: 'picked', value: '9', tone: 'green' },
              { label: 'groups', value: '63', tone: 'blue' },
              { label: 'total', value: '127 + 63 = 190', tone: 'pink' },
            ],
          },
          {
            hint: 'Pick 3 = 11: fresh arrows again. Card 5 first: 0 points to 2. 63 groups so far.',
            tones: { '0': 'orange', '2': 'orange' },
            edges: [{ from: '2', to: '0', tone: 'orange' }, arrow('0', '2')],
            board: [
              { label: 'picked', value: '5 and 9', tone: 'green' },
              { label: 'groups', value: '63 so far', tone: 'blue' },
              { label: 'total', value: '190', tone: 'pink' },
            ],
          },
          {
            hint: 'Then card 9: 0’s leader is 2 and 3 leads itself, so 2 points to 3. 62 groups.',
            tones: { '0': 'orange', '2': 'orange', '3': 'orange' },
            edges: [
              { from: '2', to: '0', tone: 'orange' },
              { from: '3', to: '0', tone: 'green' },
              arrow('0', '2'),
              arrow('2', '3'),
            ],
            board: [
              { label: 'picked', value: '5 and 9', tone: 'green' },
              { label: 'groups', value: '62', tone: 'blue' },
              { label: 'total', value: '190 + 62 = 252', tone: 'pink' },
            ],
          },
          {
            hint: 'All 4 picks done: 252. Card 2 was lonely, so double once.',
            board: [
              { label: 'active sum', value: '252', tone: 'orange' },
              { label: 'doubled', value: '252 × 2 = 504', tone: 'pink' },
            ],
            say: { text: '252 << 1 = 504', tone: 'pink' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
