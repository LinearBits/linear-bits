import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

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
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'The four picks give 64 + 63 + 63 + 62 = 252 groups. Each one appears twice — with card 2 and without — so the answer is [[pink|504]], the same as the main way.',
      ],
      note: 'Answer: 504',
      scene: {
        kind: 'growth',
        headline: 'Each pick, with and without card 2',
        rows: [
          { left: 'pick 0: none', right: '64 × 2 = 128' },
          { left: 'pick 1: 5', right: '63 × 2 = 126' },
          { left: 'pick 2: 9', right: '63 × 2 = 126' },
          { left: 'pick 3: 5, 9', right: '62 × 2 = 124' },
        ],
        mood: 'happy',
        footer: '128 + 126 + 126 + 124 = 504',
      },
    },
    {
      id: 'cost',
      label: 'Fresh costs joins',
      title: 'Starting fresh redoes joins',
      tone: 'purple',
      body: [
        'Counting every pick, this way joins A × 2^(A−1) cards in all (A = active cards). The skip-or-take walk joins only 2^A − 1, because each branch keeps the joins made above it.',
        'Here A = 2: [[purple|4 joins against 3]]. Both still visit all 2^A picks — neither escapes the doubling.',
      ],
      note: 'In return this way keeps a single set of 64 arrows, where the main way keeps a copy for every level of its walk.',
      scene: {
        kind: 'growth',
        headline: 'Card joins: numbered picks vs skip-or-take',
        rows: [
          { left: '2 cards', right: '4 vs 3' },
          { left: '10 cards', right: '5,120 vs 1,023' },
          { left: '20 cards', right: '10.5 M vs 1.05 M' },
        ],
        mood: 'worried',
        footer: 'Both visit all 2^A picks; the main way just joins less.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'parent is the 64 arrows, rebuilt at the top of every pick. mask is the pick number, and mask & (1 << index) asks whether card index is in it.',
      ],
      note: 'rootOf follows arrows with no shortcuts, so one find can walk up to 64 arrows.',
      scene: {
        kind: 'code',
        code: 'import "math/bits"\n\nfunc findConnectedComponents(values []uint64) int64 {\n\tactive := []uint64{}\n\tfor _, value := range values {\n\t\tif bits.OnesCount64(value) >= 2 {\n\t\t\tactive = append(active, value)\n\t\t}\n\t}\n\tinactive := len(values) - len(active)\n\ttotal := int64(0)\n\tsubsets := 1 << len(active)\n\tfor mask := 0; mask < subsets; mask++ {\n\t\tparent := [64]uint8{}\n\t\tfor bit := 0; bit < 64; bit++ {\n\t\t\tparent[bit] = uint8(bit)\n\t\t}\n\t\tcomponents := 64\n\t\tfor index, value := range active {\n\t\t\tif mask&(1<<index) == 0 {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tfirst := -1\n\t\t\tfor bit := 0; bit < 64; bit++ {\n\t\t\t\tif value&(uint64(1)<<uint(bit)) == 0 {\n\t\t\t\t\tcontinue\n\t\t\t\t}\n\t\t\t\tif first == -1 {\n\t\t\t\t\tfirst = bit\n\t\t\t\t\tcontinue\n\t\t\t\t}\n\t\t\t\tleft := rootOf(&parent, uint8(first))\n\t\t\t\tright := rootOf(&parent, uint8(bit))\n\t\t\t\tif left != right {\n\t\t\t\t\tparent[left] = right\n\t\t\t\t\tcomponents--\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t\ttotal += int64(components)\n\t}\n\treturn total << inactive\n}\n\nfunc rootOf(parent *[64]uint8, bit uint8) uint8 {\n\tfor parent[bit] != bit {\n\t\tbit = parent[bit]\n\t}\n\treturn bit\n}\n',
        notes: [
          {
            match: 'active := []uint64{}',
            note: 'cards that link campers',
            tone: 'orange',
            role: 'setup',
            why: 'Only cards with two or more campers can join groups, so only they need picking.',
          },
          {
            match: 'for _, value := range values {',
            note: 'look at every card',
            tone: 'orange',
            role: 'loop',
            why: 'Sort the cards into active and lonely: 5 and 9 are active, 2 is lonely.',
          },
          {
            match: 'if bits.OnesCount64(value) >= 2 {',
            note: 'active: links two campers or more',
            tone: 'orange',
            role: 'compare',
            why: 'Counting 1s in binary: 5 = 101 has two, 2 = 10 has one.',
          },
          {
            match: 'active = append(active, value)',
            note: 'keep it for picking',
            tone: 'orange',
            role: 'push',
            why: 'A = 2 active cards means just 4 picks.',
          },
          {
            match: 'inactive := len(values) - len(active)',
            note: 'lonely cards, set aside',
            tone: 'purple',
            role: 'setup',
            why: 'Each lonely card doubles the answer without changing any group, so it never needs picking.',
          },
          {
            match: 'total := int64(0)',
            note: 'groups over all picks',
            tone: 'pink',
            role: 'setup',
            why: 'Every pick adds its group count here.',
          },
          {
            match: 'subsets := 1 << len(active)',
            note: '2^A picks in all',
            tone: 'teal',
            role: 'setup',
            why: 'Each active card is in or out, so 2 cards make 4 picks.',
          },
          {
            match: 'for mask := 0; mask < subsets; mask++ {',
            note: 'count through every pick',
            tone: 'teal',
            role: 'loop',
            why: 'No skip-or-take tree: picks 0, 1, 2, 3 are just numbers, each read in binary.',
          },
          {
            match: 'parent := [64]uint8{}',
            note: 'an arrow for every camper',
            tone: 'blue',
            role: 'setup',
            why: 'A fresh set of arrows for each pick; this is why joins get redone.',
          },
          {
            match: 'for bit := 0; bit < 64; bit++ {',
            note: 'all 64 campers',
            tone: 'blue',
            role: 'loop',
            why: 'Every camper is reset before each pick.',
          },
          {
            match: 'parent[bit] = uint8(bit)',
            note: 'fresh arrows: everyone alone',
            tone: 'blue',
            role: 'store',
            why: 'Each camper leads itself, so there are 64 groups.',
          },
          {
            match: 'components := 64',
            note: '64 groups to start',
            tone: 'blue',
            role: 'setup',
            why: 'Each join that meets two groups takes one off.',
          },
          {
            match: 'for index, value := range active {',
            note: 'each active card',
            tone: 'teal',
            role: 'loop',
            why: 'Bit index of the pick says whether this card is in.',
          },
          {
            match: 'if mask&(1<<index) == 0 {',
            note: 'card not in this pick? skip it',
            tone: 'teal',
            role: 'guard',
            why: 'Pick 2 = binary 10 takes card 9 but not card 5.',
          },
          {
            match: 'continue',
            note: 'next card',
            tone: 'teal',
            role: 'guard',
            why: 'A card out of the pick links nobody.',
          },
          {
            match: 'first := -1',
            note: 'no camper found yet',
            tone: 'orange',
            role: 'setup',
            why: 'Every other camper in the card gets joined to the first.',
          },
          {
            match: 'for bit := 0; bit < 64; bit++ {',
            note: 'check every camper',
            tone: 'orange',
            role: 'loop',
            why: 'Read the card’s binary digits from the right.',
          },
          {
            match: 'if value&(uint64(1)<<uint(bit)) == 0 {',
            note: 'is this camper in the card?',
            tone: 'orange',
            role: 'compare',
            why: 'A 0 digit means not in this club.',
          },
          {
            match: 'continue',
            note: 'not in the club',
            tone: 'orange',
            role: 'guard',
            why: 'Move on to the next digit.',
          },
          {
            match: 'if first == -1 {',
            note: 'the first camper of the card?',
            tone: 'orange',
            role: 'compare',
            why: 'The first 1 found has nobody to join yet.',
          },
          {
            match: 'first = bit',
            note: 'the card’s first camper',
            tone: 'orange',
            role: 'store',
            why: 'Card 5’s first camper is 0; camper 2 gets joined to it.',
          },
          {
            match: 'continue',
            note: 'nothing to join yet',
            tone: 'orange',
            role: 'guard',
            why: 'Wait for the next camper in the card.',
          },
          {
            match: 'left := rootOf(&parent, uint8(first))',
            note: 'leader of the first camper…',
            tone: 'blue',
            role: 'lookup',
            why: 'Two campers are in one group exactly when they share a leader.',
          },
          {
            match: 'right := rootOf(&parent, uint8(bit))',
            note: '…and of this one',
            tone: 'blue',
            role: 'lookup',
            why: 'In pick 3, card 9 finds leaders 2 (for 0) and 3.',
          },
          {
            match: 'if left != right {',
            note: 'two groups meet: one fewer group',
            tone: 'blue',
            role: 'compare',
            why: 'Same leader means already joined, so nothing changes.',
          },
          {
            match: 'parent[left] = right',
            note: 'point one leader at the other',
            tone: 'blue',
            role: 'move',
            why: 'Pick 3 draws 0 → 2, then 2 → 3.',
          },
          {
            match: 'components--',
            note: 'one fewer group',
            tone: 'blue',
            role: 'update',
            why: 'Pick 3 goes 64 → 63 → 62.',
          },
          {
            match: 'total += int64(components)',
            note: 'add this pick’s groups',
            tone: 'pink',
            role: 'update',
            why: '64 + 63 + 63 + 62 = 252.',
          },
          {
            match: 'return total << inactive',
            note: 'double once per lonely card',
            tone: 'purple',
            role: 'result',
            why: 'One lonely card: 252 << 1 = 504, the same as the main way.',
          },
          {
            match: 'for parent[bit] != bit {',
            note: 'follow arrows to the leader',
            tone: 'blue',
            role: 'loop',
            why: 'No path shortening: here a group holds at most 3 campers (0, 2, 3), so the walk is a hop or two.',
          },
          {
            match: 'bit = parent[bit]',
            note: 'one arrow up',
            tone: 'blue',
            role: 'move',
            why: 'Stops at the camper who points at itself.',
          },
          {
            match: 'return bit',
            note: 'the group’s leader',
            tone: 'blue',
            role: 'result',
            why: 'Campers with the same leader are in the same group.',
          },
        ],
        cost: {
          time: 'every pick joins its cards from scratch → O(64 · A · 2^A)',
          space: 'one set of 64 arrows plus the active list → O(64 + A)',
        },
      },
    },
  ],
};

export default spec;
