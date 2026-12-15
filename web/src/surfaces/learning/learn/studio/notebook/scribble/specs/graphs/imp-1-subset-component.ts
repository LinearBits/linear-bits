import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: d = [2, 5, 9] → 504.
 * active = [5, 9] (2 has one set bit, so inactive = 1). DFS leaves in code
 * order: {} 64, {9} 63, {5} 63, {5, 9} 62 → 252, then 252 << 1 = 504.
 * Arrows per pick: {9} 0→3; {5} 0→2; {5, 9} 0→2, 2→3.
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
 * The walk's hand-holding arrows (camper → leader), hidden until a frame draws
 * them. A mark drawn camper → leader picks the arrow; each card link runs from
 * the leader's end, so it bows aside from it.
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
  title: 'How Subset Component works',
  kicker: '64 campers, three club cards, and every way to pick them',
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
        footer: 'Loners count: one camper alone is one group.',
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
      id: 'picks-explode',
      label: 'So many picks',
      title: 'Every card doubles the picks',
      tone: 'pink',
      body: [
        'Each card is a yes/no switch, so n cards give **2ⁿ** picks. There’s no shortcut around visiting them all here — but we can make each one [[green|cheap]].',
        'Rebuilding 64 campers from scratch for every pick wastes time. Two tricks fix that.',
      ],
      note: 'Trick 1: lonely cards just double the total. Trick 2: build picks one card at a time.',
      scene: {
        kind: 'growth',
        headline: 'Picks of n cards',
        icon: 'cards',
        rows: [
          { left: '3 cards', right: '8 picks' },
          { left: '10 cards', right: '1,024 picks' },
          { left: '20 cards', right: '1,048,576 picks' },
        ],
        mood: 'worried',
        footer: 'Each pick should cost as little as possible.',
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
      id: 'walk',
      label: 'Take or skip',
      title: 'Skip it, then take it',
      tone: 'green',
      body: [
        'For each active card, first **skip** it, then **take** it. Taking copies the 64 hand-holding arrows and joins the card’s campers.',
        'When every card is decided, add that pick’s group count to the [[pink|total]]. Press play.',
      ],
      note: 'Copying 64 small arrows is cheap, and the skip branch keeps the old copy untouched — no undo needed.',
      scene: {
        ...withArrows,
        headline: 'Active cards: 5, then 9',
        frames: [
          {
            hint: 'Start: no links, 64 groups, total 0.',
            board: [
              { label: 'picked', value: 'none', tone: 'green' },
              { label: 'groups', value: '64', tone: 'blue' },
              { label: 'total', value: '0', tone: 'pink' },
            ],
          },
          {
            hint: 'Skip 5, skip 9: nothing linked. Add 64.',
            board: [
              { label: 'picked', value: 'none', tone: 'green' },
              { label: 'groups', value: '64', tone: 'blue' },
              { label: 'total', value: '64', tone: 'pink' },
            ],
          },
          {
            hint: 'Skip 5, take 9: camper 0 now points to 3, one fewer group. Add 63.',
            tones: { '0': 'green', '3': 'green' },
            edges: [{ from: '3', to: '0', tone: 'green' }, arrow('0', '3')],
            board: [
              { label: 'picked', value: '9', tone: 'green' },
              { label: 'groups', value: '63', tone: 'blue' },
              { label: 'total', value: '64 + 63 = 127', tone: 'pink' },
            ],
          },
          {
            hint: 'Take 5, skip 9: a fresh copy; camper 0 points to 2. Add 63.',
            tones: { '0': 'orange', '2': 'orange' },
            edges: [{ from: '2', to: '0', tone: 'orange' }, arrow('0', '2')],
            board: [
              { label: 'picked', value: '5', tone: 'green' },
              { label: 'groups', value: '63', tone: 'blue' },
              { label: 'total', value: '127 + 63 = 190', tone: 'pink' },
            ],
          },
          {
            hint: 'Take 5, take 9: 0’s leader is 2, so 2 points to 3. 62 groups. Add 62.',
            tones: { '0': 'orange', '2': 'orange', '3': 'orange' },
            edges: [
              { from: '2', to: '0', tone: 'orange' },
              { from: '3', to: '0', tone: 'orange' },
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
            hint: 'Every active pick done: 252. Card 2 was lonely, so double it once.',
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
        'The four active picks give 64 + 63 + 63 + 62 = 252 groups. Each one appears twice — with card 2 and without — so the answer is [[pink|504]].',
      ],
      note: 'Answer: 504',
      scene: {
        kind: 'growth',
        headline: 'Each active pick, with and without card 2',
        rows: [
          { left: 'no 5, no 9', right: '64 × 2 = 128' },
          { left: 'only 9', right: '63 × 2 = 126' },
          { left: 'only 5', right: '63 × 2 = 126' },
          { left: '5 and 9', right: '62 × 2 = 124' },
        ],
        mood: 'happy',
        footer: '128 + 126 + 126 + 124 = 504',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'bitDSU is the 64 arrows, one byte each, so copying it is just copying a value. The recursion is the skip-then-take walk you played.',
      ],
      note: 'Each take joins at most 63 pairs, and with no shortcuts a find can walk up to 64 arrows.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"math/bits"\n)\n\ntype bitDSU [64]uint8\n\nfunc findConnectedComponents(d []uint64) int64 {\n\tvar active []uint64\n\tfor _, v := range d {\n\t\tif bits.OnesCount64(v) >= 2 {\n\t\t\tactive = append(active, v)\n\t\t}\n\t}\n\tinactive := len(d) - len(active)\n\n\tvar baseDSU bitDSU\n\tfor i := 0; i < 64; i++ {\n\t\tbaseDSU[i] = uint8(i)\n\t}\n\n\tvar total int64\n\tsubsetComponentDfs(active, 0, baseDSU, 64, &total)\n\treturn total << inactive\n}\n\nfunc bitDSUFind(dsu *bitDSU, x uint8) uint8 {\n\tfor dsu[x] != x {\n\t\tx = dsu[x]\n\t}\n\treturn x\n}\n\nfunc subsetComponentDfs(active []uint64, idx int, dsu bitDSU, cnt int, total *int64) {\n\tif idx == len(active) {\n\t\t*total += int64(cnt)\n\t\treturn\n\t}\n\tsubsetComponentDfs(active, idx+1, dsu, cnt, total)\n\n\tnext := dsu\n\tnc := cnt\n\tv := active[idx]\n\tfirst := -1\n\tfor v > 0 {\n\t\tb := bits.TrailingZeros64(v)\n\t\tif first == -1 {\n\t\t\tfirst = b\n\t\t} else {\n\t\t\tra, rb := bitDSUFind(&next, uint8(first)), bitDSUFind(&next, uint8(b))\n\t\t\tif ra != rb {\n\t\t\t\tnext[ra] = rb\n\t\t\t\tnc--\n\t\t\t}\n\t\t}\n\t\tv &= v - 1\n\t}\n\tsubsetComponentDfs(active, idx+1, next, nc, total)\n}\n',
        notes: [
          {
            match: 'var active []uint64',
            note: 'cards that can link someone',
            tone: 'orange',
            role: 'setup',
            why: 'Only cards with two or more campers can change the groups; the rest are handled by doubling.',
          },
          {
            match: 'for _, v := range d {',
            note: 'look at every card',
            tone: 'orange',
            role: 'loop',
            why: 'Each card is sorted into active or lonely once.',
          },
          {
            match: 'if bits.OnesCount64(v) >= 2 {',
            note: 'active: links two campers or more',
            tone: 'orange',
            role: 'compare',
            why: '5 (101) and 9 (1001) have two 1s each; 2 (10) has one, so it never joins anyone.',
          },
          {
            match: 'active = append(active, v)',
            note: 'keep it for the walk',
            tone: 'orange',
            role: 'push',
            why: 'active becomes [5, 9]; only these get skip-or-take choices.',
          },
          {
            match: 'inactive := len(d) - len(active)',
            note: 'lonely cards, set aside',
            tone: 'purple',
            role: 'setup',
            why: 'Here 1 card (2): every pick with it equals the same pick without it.',
          },
          {
            match: 'var baseDSU bitDSU',
            note: '64 arrows, one per camper',
            tone: 'blue',
            role: 'setup',
            why: 'Each camper’s arrow points toward its group leader; a fixed array copies as a plain value.',
          },
          {
            match: 'for i := 0; i < 64; i++ {',
            note: 'every camper 0 to 63',
            tone: 'blue',
            role: 'loop',
            why: 'All 64 campers need an arrow, not just the four on our cards.',
          },
          {
            match: 'baseDSU[i] = uint8(i)',
            note: 'every camper starts alone',
            tone: 'blue',
            role: 'store',
            why: 'Pointing at yourself means you lead your own group of one.',
          },
          {
            match: 'var total int64',
            note: 'the running sum of group counts',
            tone: 'pink',
            role: 'setup',
            why: 'Each finished pick adds its count here.',
          },
          {
            match: 'subsetComponentDfs(active, 0, baseDSU, 64, &total)',
            note: 'walk all picks from card 0',
            tone: 'green',
            role: 'recurse',
            why: 'Starts with no cards decided and 64 loners.',
          },
          {
            match: 'return total << inactive',
            note: 'double once per lonely card',
            tone: 'purple',
            role: 'result',
            why: 'Each lonely card doubles the picks without changing their counts: 252 << 1 = 504.',
          },
          {
            match: 'for dsu[x] != x {',
            note: 'follow arrows to the group leader',
            tone: 'blue',
            role: 'loop',
            why: 'The leader is the camper whose arrow points at itself.',
          },
          {
            match: 'x = dsu[x]',
            note: 'one arrow up',
            tone: 'blue',
            role: 'move',
            why: 'Each hop moves one step closer to the leader.',
          },
          {
            match: 'return x',
            note: 'the group’s leader',
            tone: 'blue',
            role: 'result',
            why: 'Two campers are in the same group exactly when they share a leader.',
          },
          {
            match: 'if idx == len(active) {',
            note: 'every card decided?',
            tone: 'pink',
            role: 'compare',
            why: 'Only a fully decided pick has a group count worth adding.',
          },
          {
            match: '*total += int64(cnt)',
            note: 'a finished pick: add its groups',
            tone: 'pink',
            role: 'update',
            why: 'The four picks add 64, 63, 63 and 62, for 252.',
          },
          {
            match: 'return',
            note: 'back to try the next choice',
            tone: 'pink',
            role: 'guard',
            why: 'This pick is done, so the walk backs up.',
          },
          {
            match: 'subsetComponentDfs(active, idx+1, dsu, cnt, total)',
            note: 'skip this card',
            tone: 'teal',
            role: 'recurse',
            why: 'Skipping first leaves the arrows untouched, so picks come out as {} then {9}.',
          },
          {
            match: 'next := dsu',
            note: 'take it: copy the 64 arrows',
            tone: 'green',
            role: 'setup',
            why: 'A copy, so joining campers for this take can’t spoil the skip branch’s arrows.',
          },
          {
            match: 'nc := cnt',
            note: 'group count for this take',
            tone: 'green',
            role: 'setup',
            why: 'Starts from the current count and drops by one per join.',
          },
          {
            match: 'v := active[idx]',
            note: 'the card being taken',
            tone: 'orange',
            role: 'lookup',
            why: 'Its 1-bits name the campers to link.',
          },
          {
            match: 'first := -1',
            note: 'no first camper yet',
            tone: 'orange',
            role: 'setup',
            why: 'Every other camper on the card is joined to the first one.',
          },
          {
            match: 'for v > 0 {',
            note: 'one camper per set bit',
            tone: 'orange',
            role: 'loop',
            why: 'Stops once every 1 on the card is used.',
          },
          {
            match: 'b := bits.TrailingZeros64(v)',
            note: 'the next camper on this card',
            tone: 'orange',
            role: 'lookup',
            why: 'The lowest 1-bit’s position: for 9 that is camper 0, then camper 3.',
          },
          {
            match: 'if first == -1 {',
            note: 'is this the card’s first camper?',
            tone: 'orange',
            role: 'compare',
            why: 'The first camper is the anchor the others hold hands with.',
          },
          {
            match: 'first = b',
            note: 'remember the anchor',
            tone: 'orange',
            role: 'update',
            why: 'For card 9 the anchor is camper 0.',
          },
          {
            match: 'ra, rb := bitDSUFind(&next, uint8(first)), bitDSUFind(&next, uint8(b))',
            note: 'both campers’ leaders',
            tone: 'blue',
            role: 'lookup',
            why: 'Comparing leaders tells whether they are already in one group.',
          },
          {
            match: 'if ra != rb {',
            note: 'two groups meet: one fewer group',
            tone: 'blue',
            role: 'compare',
            why: 'Joining two different groups lowers the count; same leader means nothing changes.',
          },
          {
            match: 'next[ra] = rb',
            note: 'point one leader at the other',
            tone: 'blue',
            role: 'store',
            why: 'The two groups become one.',
          },
          {
            match: 'nc--',
            note: 'one group fewer',
            tone: 'blue',
            role: 'update',
            why: 'With 5 and 9 both taken the count drops 64 → 63 → 62.',
          },
          {
            match: 'v &= v - 1',
            note: 'cross off that camper',
            tone: 'orange',
            role: 'update',
            why: 'Clears the lowest 1-bit so the next round finds the next camper.',
          },
          {
            match: 'subsetComponentDfs(active, idx+1, next, nc, total)',
            note: 'go on with the card taken',
            tone: 'green',
            role: 'recurse',
            why: 'Carries the joined arrows and lower count into the remaining cards.',
          },
        ],
        cost: {
          time: '2ⁿ picks × 64 finds × up to 64 arrows each → O(2ⁿ · 64²)',
          space: 'one 64-arrow copy per card in the walk → O(64 · n)',
        },
      },
    },
  ],
};

export default spec;
