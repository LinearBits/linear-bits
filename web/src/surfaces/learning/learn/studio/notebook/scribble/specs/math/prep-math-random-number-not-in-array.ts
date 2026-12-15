import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: maxVal = 9, blocked = [2, 5, 5, 7, 12], seed = 2 → 6.
 * Trace (Go reference run with go1.26.2 math/rand, and the catalog Python port,
 * which reproduces Go's generator; both instrumented, both agree):
 *   blockedSet = {2, 5, 7} (12 is outside 0..9, the second 5 is a repeat)
 *   available = 9 + 1 − 3 = 7
 *   rand.New(rand.NewSource(2)).Intn(7) → k = 4
 *   v 0 free k→3, v 1 free k→2, v 2 blocked skip, v 3 free k→1,
 *   v 4 free k→0, v 5 blocked skip, v 6 free with k = 0 → return 6.
 * Other seeds on the same input (run): seed 1 → 9, seed 3 → 4, seed 9 → 0.
 * Edge case run: maxVal = 2, blocked = [0, 1, 2] → available 0 → −1.
 * Only seed 2 is drawn as a walk; any other seed rolls its own k.
 */

const shelf = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const ranks = [0, 1, '', 2, 3, '', 4, '', 5, 6];
const blockedMarks = [
  { from: 2, tone: 'red' as const, style: 'cross' as const },
  { from: 5, tone: 'red' as const, style: 'cross' as const },
  { from: 7, tone: 'red' as const, style: 'cross' as const },
];

const spec: ScribbleSpec = {
  itemId: 'prep-math-random-number-not-in-array',
  title: 'How Random Number Not in Array works',
  kicker: 'A raffle with some tickets banned, and one fair roll that skips them',
  steps: [
    {
      id: 'story',
      label: 'The raffle',
      title: 'Pick a ticket nobody banned',
      tone: 'teal',
      body: [
        'A raffle has tickets numbered **0 to 9**. Some numbers are [[red|banned]]: 2, 5, 5, 7 and 12. (12 is not even a ticket, and 5 is banned twice.)',
        'Pick one of the allowed tickets at random, fairly: each must have the same chance. If every ticket is banned, say **−1**.',
      ],
      note: 'The dice are "seeded": seed 2 always rolls the same way, so we can draw one run. Other seeds give other picks.',
      scene: {
        kind: 'story',
        headline: 'A fair pick from the allowed tickets',
        props: [
          { icon: 'ticket', label: 'Tickets', sub: '0 … 9', tone: 'orange', badge: '10' },
          { icon: 'lock', label: 'Banned', sub: '2, 5, 5, 7, 12', tone: 'red' },
          { icon: 'dice', label: 'Fair pick', sub: 'seed = 2', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 2, label: 'pick one', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'never these', tone: 'red', dashed: true },
        ],
        footer: 'Every allowed ticket gets the same chance.',
      },
    },
    {
      id: 'two-ways',
      label: 'Roll again?',
      title: 'Re-roll on a ban, or roll once?',
      tone: 'pink',
      body: [
        'The easy way: roll 0 to 9, and if the ticket is banned, roll again. With 999 of 1,000 tickets banned you would roll about **1,000** times, and with all of them banned you never stop.',
        'The clever way: count the allowed tickets, roll **once** for a place in that line, then walk to it.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to pick fairly',
        cards: [
          {
            title: 'Roll until free',
            lines: ['roll 5? banned, roll again', 'many bans → many rolls', 'all banned → forever'],
            value: 'luck',
            tone: 'red',
            icon: 'dice',
          },
          {
            title: 'Roll a place',
            lines: ['count the allowed: 7', 'roll a place k in 0 … 6', 'walk to allowed ticket k'],
            value: '1 roll',
            tone: 'green',
            icon: 'ticket',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'clean',
      label: 'Count the allowed',
      title: 'Which bans really count?',
      tone: 'purple',
      body: [
        'Only bans inside 0 to 9 matter, and a repeat bans nothing new. So the real ban set is [[red|{2, 5, 7}]].',
        'That leaves 10 − 3 = [[green|7]] allowed tickets. The code calls this **available**.',
      ],
      scene: {
        kind: 'array',
        headline: 'Bans versus tickets 0 … 9',
        showIndex: false,
        rows: [
          { label: 'banned', values: [2, 5, 5, 7, 12] },
          { label: 'tickets', values: shelf },
        ],
        frames: [
          {
            hint: 'The ban list as given, and the ten tickets.',
          },
          {
            hint: '12 is past 9: no such ticket. The second 5 is a repeat.',
            marks: [
              { row: 0, from: 4, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
              { row: 0, from: 0, to: 1, tone: 'red', style: 'ring' },
              { row: 0, from: 3, tone: 'red', style: 'ring' },
            ],
          },
          {
            hint: 'Tickets 2, 5 and 7 are banned. 10 − 3 = 7 tickets are allowed.',
            links: [
              { from: [0, 0], to: [1, 2], tone: 'red' },
              { from: [0, 1], to: [1, 5], tone: 'red' },
              { from: [0, 3], to: [1, 7], tone: 'red' },
            ],
            marks: [
              { row: 0, from: 4, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
              { row: 1, from: 2, tone: 'red', style: 'cross' },
              { row: 1, from: 5, tone: 'red', style: 'cross' },
              { row: 1, from: 7, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'ban set', value: '{2, 5, 7}', tone: 'red' },
              { label: 'available', value: '10 − 3 = 7', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'roll',
      label: 'Roll a place',
      title: 'Number the allowed tickets 0 to 6',
      tone: 'orange',
      body: [
        'Give the allowed tickets places in line: 0, 1, 2 … 6, skipping the banned ones. Now roll **k = rng.Intn(7)**, a fair number from 0 to 6.',
        'With seed 2 the roll is [[orange|k = 4]]. A different seed rolls a different k, and every place has the same 1-in-7 chance.',
      ],
      note: 'The code never writes these places down. The walk counts them as it goes.',
      scene: {
        kind: 'array',
        headline: 'Places in line for the allowed tickets',
        showIndex: false,
        rows: [
          { label: 'tickets', values: shelf },
          { label: 'place', values: ranks },
        ],
        frames: [
          {
            hint: 'Allowed tickets get places 0 to 6. Banned ones get no place.',
            marks: [
              { row: 0, from: 2, tone: 'red', style: 'cross' },
              { row: 0, from: 5, tone: 'red', style: 'cross' },
              { row: 0, from: 7, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'places', value: '0 … 6' }],
          },
          {
            hint: 'Seed 2 rolls k = 4. Place 4 sits under ticket 6.',
            marks: [
              { row: 0, from: 2, tone: 'red', style: 'cross' },
              { row: 0, from: 5, tone: 'red', style: 'cross' },
              { row: 0, from: 7, tone: 'red', style: 'cross' },
              { row: 1, from: 6, tone: 'orange', style: 'ring' },
            ],
            links: [{ from: [1, 6], to: [0, 6], tone: 'orange', label: 'k = 4' }],
            board: [
              { label: 'seed', value: '2' },
              { label: 'k', value: 'Intn(7) = 4', tone: 'orange' },
            ],
            say: { text: 'another seed, another k: real runs vary', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk to place 4',
      title: 'Count down k on allowed tickets only',
      tone: 'blue',
      body: [
        'Walk the tickets from 0. A [[red|banned]] ticket is skipped. An allowed one with k > 0 uses up one place: **k − 1**.',
        'The allowed ticket where k is already [[green|0]] is the pick.',
      ],
      scene: {
        kind: 'array',
        headline: 'k = 4, walk v from 0',
        showIndex: false,
        rows: [{ label: 'tickets', values: shelf }],
        frames: [
          {
            hint: 'Start at ticket 0 with k = 4.',
            pointers: [{ at: 0, label: 'v', tone: 'blue' }],
            marks: blockedMarks,
            board: [
              { label: 'v', value: '0' },
              { label: 'k', value: '4', tone: 'orange' },
            ],
          },
          {
            hint: 'Ticket 0 is allowed, but k is 4, not 0. Use a place: k = 3.',
            pointers: [{ at: 0, label: 'v', tone: 'blue' }],
            marks: [...blockedMarks, { from: 0, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'v', value: '0' },
              { label: 'k', value: '4 → 3', tone: 'orange' },
            ],
          },
          {
            hint: 'Ticket 1 is allowed, k is 3. k = 2.',
            pointers: [{ at: 1, label: 'v', tone: 'blue' }],
            marks: [...blockedMarks, { from: 0, to: 1, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'v', value: '1' },
              { label: 'k', value: '3 → 2', tone: 'orange' },
            ],
          },
          {
            hint: 'Ticket 2 is banned: skip it. k stays 2.',
            pointers: [{ at: 2, label: 'v', tone: 'red' }],
            marks: [...blockedMarks, { from: 0, to: 1, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'v', value: '2' },
              { label: 'k', value: '2 (skip)', tone: 'red' },
            ],
          },
          {
            hint: 'Ticket 3 is allowed, k is 2. k = 1.',
            pointers: [{ at: 3, label: 'v', tone: 'blue' }],
            marks: [
              ...blockedMarks,
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 3, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'v', value: '3' },
              { label: 'k', value: '2 → 1', tone: 'orange' },
            ],
          },
          {
            hint: 'Ticket 4 is allowed, k is 1. k = 0.',
            pointers: [{ at: 4, label: 'v', tone: 'blue' }],
            marks: [
              ...blockedMarks,
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 3, to: 4, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'v', value: '4' },
              { label: 'k', value: '1 → 0', tone: 'orange' },
            ],
          },
          {
            hint: 'Ticket 5 is banned: skip it. k stays 0.',
            pointers: [{ at: 5, label: 'v', tone: 'red' }],
            marks: [
              ...blockedMarks,
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 3, to: 4, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'v', value: '5' },
              { label: 'k', value: '0 (skip)', tone: 'red' },
            ],
          },
          {
            hint: 'Ticket 6 is allowed and k is 0: this is the pick. Return 6.',
            pointers: [{ at: 6, label: 'v', tone: 'green' }],
            marks: [
              ...blockedMarks,
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 3, to: 4, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'v', value: '6' },
              { label: 'k', value: '0', tone: 'green' },
              { label: 'pick', value: '6', tone: 'green' },
            ],
            say: { text: 'four allowed tickets passed, the fifth is ours', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Seed 2 picks ticket 6',
      tone: 'green',
      body: [
        'With seed 2 the answer is [[green|6]]. It is never 2, 5 or 7, because the walk skips banned tickets.',
        'Other seeds roll other places, so real runs land on different tickets, each allowed one with chance 1 in 7.',
      ],
      scene: {
        kind: 'array',
        headline: 'Where different seeds land',
        showIndex: false,
        rows: [
          { label: 'tickets', values: shelf },
          { label: 'place', values: ranks },
        ],
        frames: [
          {
            hint: 'Seed 2: k = 4, ticket 6.',
            marks: [...blockedMarks, { from: 6, tone: 'green', style: 'done' }],
            board: [{ label: 'seed 2', value: '6', tone: 'green' }],
          },
          {
            hint: 'Ran with other seeds: seed 1 lands on 9, seed 3 on 4, seed 9 on 0.',
            marks: [
              ...blockedMarks,
              { from: 9, tone: 'blue', style: 'ring' },
              { from: 4, tone: 'purple', style: 'ring' },
              { from: 0, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'seed 1', value: '9', tone: 'blue' },
              { label: 'seed 3', value: '4', tone: 'purple' },
              { label: 'seed 9', value: '0', tone: 'orange' },
            ],
            say: { text: 'never a banned ticket, whatever the seed', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'Every ticket banned',
      title: 'Nothing left to pick',
      tone: 'yellow',
      body: [
        'If every ticket is banned, available is 0. There is no place to roll, so the answer is [[yellow|−1]] before the dice are touched.',
        'Bans outside the tickets, like 12 or −3, never shrink the count.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Edge cases',
        cards: [
          {
            title: 'All banned',
            lines: ['maxVal 2, bans 0, 1, 2', 'available = 3 − 3 = 0', 'return before rolling'],
            value: '−1',
            tone: 'yellow',
            icon: 'lock',
          },
          {
            title: 'Odd bans',
            lines: ['12 or −3: not a ticket', 'repeat 5: counted once', 'they ban nothing more'],
            value: 'ignored',
            tone: 'teal',
            icon: 'ticket',
          },
        ],
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: ['Build the real ban set, count the allowed tickets, roll one place, and walk to it.'],
      scene: {
        kind: 'code',
        code: 'import (\n\t"math/rand"\n)\n\nfunc randomNumberNotInArray(maxVal int, blocked []int, seed int64) int {\n\tblockedSet := make(map[int]bool, len(blocked))\n\tfor _, v := range blocked {\n\t\tif v >= 0 && v <= maxVal {\n\t\t\tblockedSet[v] = true\n\t\t}\n\t}\n\tavailable := maxVal + 1 - len(blockedSet)\n\tif available <= 0 {\n\t\treturn -1\n\t}\n\trng := rand.New(rand.NewSource(seed))\n\tk := rng.Intn(available)\n\tfor v := 0; v <= maxVal; v++ {\n\t\tif blockedSet[v] {\n\t\t\tcontinue\n\t\t}\n\t\tif k == 0 {\n\t\t\treturn v\n\t\t}\n\t\tk--\n\t}\n\treturn -1\n}\n',
        notes: [
          {
            match: 'blockedSet := make(map[int]bool',
            note: 'the real ban set',
            tone: 'red',
            role: 'setup',
            why: 'A set ignores repeats, so the ban count is honest even when 5 is banned twice.',
          },
          {
            match: 'for _, v := range blocked',
            note: 'look at every ban',
            tone: 'red',
            role: 'loop',
            why: 'Every listed ban is checked once to see whether it really bans a ticket.',
          },
          {
            match: 'if v >= 0 && v <= maxVal',
            note: '12 is not a ticket: skip it',
            tone: 'purple',
            role: 'guard',
            why: 'A ban outside 0 to 9 removes no ticket, so it must not shrink the count.',
          },
          {
            match: 'blockedSet[v] = true',
            note: 'a set: the repeat 5 counts once',
            tone: 'red',
            role: 'store',
            why: 'The set ends as {2, 5, 7}: three real bans.',
          },
          {
            match: 'available := maxVal + 1 - len(blockedSet)',
            note: '10 − 3 = 7 allowed',
            tone: 'green',
            role: 'setup',
            why: 'Knowing how many tickets are allowed lets us roll once instead of re-rolling on bans.',
          },
          {
            match: 'if available <= 0',
            note: 'all banned: answer −1',
            tone: 'yellow',
            role: 'guard',
            why: 'Intn(0) would crash, and there is no ticket to give anyway.',
          },
          {
            match: 'return -1',
            note: 'nothing left to pick',
            tone: 'yellow',
            role: 'result',
            why: 'The problem asks for −1 when every ticket is banned.',
          },
          {
            match: 'rng := rand.New(rand.NewSource(seed))',
            note: 'dice that replay from the seed',
            tone: 'orange',
            role: 'setup',
            why: 'The same seed always gives the same roll, so a run can be tested and replayed.',
          },
          {
            match: 'k := rng.Intn(available)',
            note: 'seed 2 rolls place k = 4',
            tone: 'orange',
            role: 'setup',
            why: 'One fair roll from 0 to 6 picks a place in the line of allowed tickets, each with chance 1 in 7.',
          },
          {
            match: 'for v := 0; v <= maxVal; v++',
            note: 'walk the tickets from 0',
            tone: 'blue',
            role: 'loop',
            why: 'Walking in order turns the place number k into an actual ticket.',
          },
          {
            match: 'if blockedSet[v]',
            note: 'is this ticket banned?',
            tone: 'red',
            role: 'lookup',
            why: 'Banned tickets have no place in the line, so they must not use up k.',
          },
          {
            match: 'continue',
            note: 'banned ticket: skip, k unchanged',
            tone: 'red',
            role: 'move',
            why: 'Tickets 2 and 5 are passed over without counting.',
          },
          {
            match: 'if k == 0',
            note: 'this allowed ticket is the pick',
            tone: 'green',
            role: 'compare',
            why: 'k counts down allowed tickets; reaching 0 means we stand on place 4.',
          },
          {
            match: 'return v',
            note: 'ticket 6',
            tone: 'green',
            role: 'result',
            why: 'Places 0–4 are tickets 0, 1, 3, 4, 6, so place 4 is ticket [[green|6]].',
          },
          {
            match: 'k--',
            note: 'allowed but not yet: use a place',
            tone: 'blue',
            role: 'update',
            why: 'Each allowed ticket before the pick uses up one place: 4 → 3 → 2 → 1 → 0.',
          },
          {
            match: 'return -1',
            note: 'never reached',
            tone: 'yellow',
            role: 'result',
            why: 'k is always less than available, so the walk finds a ticket; Go just needs a final return.',
          },
        ],
        cost: {
          time: 'one pass over bans + one walk → O(len(blocked) + maxVal)',
          space: 'the ban set → O(len(blocked))',
        },
      },
    },
  ],
};

export default spec;
