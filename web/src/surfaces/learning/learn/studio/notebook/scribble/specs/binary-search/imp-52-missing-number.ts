import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: a = [9, 6, 4, 2, 3, 5, 7, 0, 1] → 8.
 * Trace from the catalog solution (instrumented):
 *   expected = 9 × 10 / 2 = 45
 *   − 9 → 36, − 6 → 30, − 4 → 26, − 2 → 24, − 3 → 21,
 *   − 5 → 16, − 7 → 9, − 0 → 9, − 1 → 8 → return 8.
 */

const drawer = [9, 6, 4, 2, 3, 5, 7, 0, 1];
const roll = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const totals = [36, 30, 26, 24, 21, 16, 9, 9, 8];

const spec: ScribbleSpec = {
  itemId: 'imp-52-missing-number',
  title: 'How Missing Number works',
  kicker: 'Ten raffle tickets, nine in the drawer, and one quick subtraction',
  steps: [
    {
      id: 'story',
      label: 'The raffle drawer',
      title: 'Which ticket is missing?',
      tone: 'teal',
      body: [
        'A raffle roll had tickets numbered **0 to 9** — ten tickets. Someone tidied the drawer, and now only nine are left, in a jumble: 9, 6, 4, 2, 3, 5, 7, 0, 1.',
        'No number shows up twice. Which ticket is [[pink|missing]]?',
      ],
      note: 'We found n = 9 tickets, so the full roll ran from 0 to n = 9.',
      scene: {
        kind: 'story',
        headline: 'Nine tickets found, one gone',
        props: [
          {
            icon: 'ticket',
            label: 'Tickets 0 to 9',
            sub: 'ten on the roll',
            tone: 'teal',
            badge: '10',
          },
          { icon: 'box', label: 'The drawer', sub: 'only nine inside', tone: 'orange', badge: '9' },
          { icon: 'magnifier', label: 'Missing one', sub: 'which number?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Every ticket number is different.',
      },
    },
    {
      id: 'three-ways',
      label: 'Three ways',
      title: 'Sort, tick, or add?',
      tone: 'pink',
      body: [
        'You could **sort** the tickets and look for the skip, but sorting costs n log n. You could keep a **checklist** with a box per number, but that is a whole extra list.',
        'Or you could just [[green|add]]. One running number is all you need.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Three ways to spot the gap',
        cards: [
          {
            title: 'Sort first',
            lines: ['sort the tickets', 'find the skip', 'n log n time'],
            value: 'slow',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Tick a list',
            lines: ['a box per number', 'tick each ticket', 'an extra list'],
            value: 'n space',
            tone: 'orange',
            icon: 'scroll',
          },
          {
            title: 'Add them up',
            lines: ['total of 0 to 9', 'minus each ticket', 'what is left'],
            value: '1 number',
            tone: 'green',
            icon: 'coin',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'pairs',
      label: 'The full total',
      title: 'Add 0 to 9 in one go',
      tone: 'blue',
      body: [
        'A famous trick (told about young Gauss) adds a run of numbers fast. Pair the smallest with the biggest: 0 + 9, 1 + 8, 2 + 7… every pair makes [[blue|9]], and there are 5 pairs.',
        'So the full roll adds up to 5 × 9 = **45**. The general rule: n × (n + 1) ÷ 2 = 9 × 10 ÷ 2 = 45.',
      ],
      scene: {
        kind: 'array',
        headline: 'Five pairs, each making 9',
        showIndex: false,
        rows: [{ label: 'full roll', values: roll }],
        frames: [
          {
            hint: 'The full roll 0 to 9. Pair the ends: 0 + 9, 1 + 8, 2 + 7, 3 + 6, 4 + 5.',
            hops: [
              { from: 0, to: 9, tone: 'blue', label: '9' },
              { from: 1, to: 8, tone: 'teal' },
              { from: 2, to: 7, tone: 'purple' },
              { from: 3, to: 6, tone: 'orange' },
              { from: 4, to: 5, tone: 'pink' },
            ],
            board: [
              { label: 'pairs', value: '5', tone: 'purple' },
              { label: 'each pair', value: '9', tone: 'blue' },
              { label: 'full total', value: '5 × 9 = 45', tone: 'teal' },
            ],
          },
        ],
      },
    },
    {
      id: 'difference',
      label: 'Full minus found',
      title: 'The difference is the missing ticket',
      tone: 'orange',
      body: [
        'The drawer’s nine tickets add up to 37. The full roll adds up to 45. Every ticket that **is** there appears in both totals and cancels out.',
        'What is left over is exactly the [[pink|missing ticket]]: 45 − 37 = 8.',
      ],
      scene: {
        kind: 'cards',
        headline: 'What should be there vs. what is',
        cards: [
          {
            title: 'Full roll',
            lines: ['0 + 1 + … + 9'],
            value: '45',
            tone: 'blue',
            icon: 'ticket',
          },
          {
            title: 'In the drawer',
            lines: ['9+6+4+2+3+5+7+0+1'],
            value: '37',
            tone: 'orange',
            icon: 'box',
          },
          {
            title: 'Missing',
            lines: ['45 − 37'],
            value: '8',
            tone: 'pink',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'The code does the subtraction one ticket at a time.',
      },
    },
    {
      id: 'walk',
      label: 'Cross off tickets',
      title: 'Subtract each ticket you find',
      tone: 'green',
      body: [
        'Start with the full total, [[teal|45]]. Walk the drawer once, left to right, and subtract each ticket’s number.',
        'Whatever is left when the drawer is empty is the ticket that never showed up.',
      ],
      note: 'Ticks mark tickets already subtracted. The ring is the one we are on.',
      scene: {
        kind: 'array',
        headline: 'One running total, one pass',
        rows: [{ label: 'drawer', values: drawer }],
        frames: [
          {
            hint: 'Start with the full total of 0 to 9: 9 × 10 / 2 = 45.',
            board: [{ label: 'expected', value: '45', tone: 'teal' }],
          },
          ...drawer.map((ticket, i) => ({
            hint:
              ticket === 0
                ? `Ticket 0: ${totals[i - 1]} − 0 = ${totals[i]}. A zero changes nothing, but it still counts.`
                : i === drawer.length - 1
                  ? `Last ticket ${ticket}: ${totals[i - 1]} − ${ticket} = ${totals[i]}. The drawer is empty: ${totals[i]} is left.`
                  : `Ticket ${ticket}: ${i === 0 ? 45 : totals[i - 1]} − ${ticket} = ${totals[i]}.`,
            pointers: [{ at: i, label: 'value', tone: 'orange' as const }],
            marks: [
              ...(i > 0
                ? [{ from: 0, to: i - 1, tone: 'green' as const, style: 'done' as const }]
                : []),
              { from: i, tone: 'orange' as const, style: 'ring' as const },
            ],
            board: [
              {
                label: 'expected',
                value: `${i === 0 ? 45 : totals[i - 1]} − ${ticket} = ${totals[i]}`,
                tone: 'teal' as const,
              },
              { label: 'found', value: `${i + 1} of 9`, tone: 'green' as const },
            ],
            ...(i === drawer.length - 1
              ? { say: { text: 'the last ticket is gone: 8 is left', tone: 'pink' as const } }
              : {}),
          })),
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Ticket 8 is the one that is gone',
      tone: 'pink',
      body: [
        'Tickets 0 to 7 and 9 are all in the drawer. The number left over, [[pink|8]], is the one ticket nobody found.',
        'We never sorted anything and never made a checklist — one running number did all the work.',
      ],
      note: 'Answer: 8.',
      scene: {
        kind: 'array',
        headline: 'The full roll with the gap circled',
        showIndex: false,
        rows: [{ label: 'full roll', values: roll }],
        frames: [
          {
            hint: 'Ticked tickets are in the drawer. The leftover 8 is the gap in the roll.',
            marks: [
              { from: 0, to: 7, tone: 'green', style: 'done' },
              { from: 9, tone: 'green', style: 'done' },
              { from: 8, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'missing', value: '45 − 37 = 8', tone: 'pink' }],
            say: { text: 'ticket 8 is the missing one ✓', tone: 'green' },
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
        'expected starts as the full total of 0 to n. The loop crosses off each ticket. What survives is returned.',
      ],
      note: 'int64 keeps the total safe even for an enormous roll of tickets.',
      scene: {
        kind: 'code',
        code: 'func findMissingInConsecNums(a []int) int {\n\texpected := int64(len(a)) * int64(len(a)+1) / 2\n\tfor _, value := range a {\n\t\texpected -= int64(value)\n\t}\n\treturn int(expected)\n}\n',
        notes: [
          {
            match: 'expected := int64(len(a)) * int64(len(a)+1) / 2',
            note: 'full total: 9 × 10 / 2 = 45',
            tone: 'teal',
            role: 'setup',
            why: "Gauss's pairing trick gives the sum of 0 to 9 at once; int64 keeps big rolls from overflowing.",
          },
          {
            match: 'for _, value := range a',
            note: 'walk the drawer once',
            tone: 'green',
            role: 'loop',
            why: 'No sorting and no checklist — one pass is enough.',
          },
          {
            match: 'expected -= int64(value)',
            note: 'cross off each ticket found',
            tone: 'orange',
            role: 'update',
            why: 'Every ticket that is there cancels out of the total: 45 → 36 → … → 8.',
          },
          {
            match: 'return int(expected)',
            note: 'what is left: 8',
            tone: 'pink',
            role: 'result',
            why: 'Only the missing ticket was never subtracted.',
          },
        ],
        cost: {
          time: 'one pass over the tickets → O(n)',
          space: 'one running total → O(1)',
        },
      },
    },
  ],
};

export default spec;
