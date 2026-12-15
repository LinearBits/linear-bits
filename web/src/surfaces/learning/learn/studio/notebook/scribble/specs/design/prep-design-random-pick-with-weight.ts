import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: w = [3, 1, 4, 2] → prefix [3, 4, 8, 10] (catalog Python).
 * Dice rolls fixed by hand: 7, 4, 10, 1. bisect_left / sort.SearchInts look at
 *   7: slot 2 (8), slot 1 (4) → 2
 *   4: slot 2 (8), slot 1 (4), slot 0 (3) → 1
 *   10: slot 2 (8), slot 3 (10) → 3
 *   1: slot 2 (8), slot 1 (4), slot 0 (3) → 0
 */

const names = ['Ava', 'Ben', 'Cat', 'Dan'];
const totals = [3, 4, 8, 10];
const _ = '';

const spec: ScribbleSpec = {
  itemId: 'prep-design-random-pick-with-weight',
  title: 'How Random Pick with Weight works',
  kicker: 'Four friends, ten raffle tickets, a 10-sided dice, and a halving search',
  steps: [
    {
      id: 'story',
      label: 'The raffle',
      title: 'More tickets, more chances',
      tone: 'teal',
      body: [
        'Four friends buy raffle tickets: [[teal|Ava 3, Ben 1, Cat 4, Dan 2]]. That makes 10 tickets, numbered 1 to 10.',
        'A [[purple|10-sided dice]] picks the winning ticket. Cat holds 4 of the 10 tickets, so she should win 4 times in 10. Ben, with 1 ticket, wins 1 time in 10.',
      ],
      note: 'The answer is the winner’s index: Ava is 0, Ben 1, Cat 2, Dan 3.',
      scene: {
        kind: 'story',
        headline: 'Who holds the winning ticket?',
        props: [
          {
            icon: 'ticket',
            label: 'Tickets',
            sub: 'Ava 3 Ben 1 Cat 4…',
            tone: 'teal',
            badge: '10',
          },
          { icon: 'dice', label: '10-sided dice', sub: 'rolls 1 to 10', tone: 'purple' },
          { icon: 'trophy', label: 'Winner', sub: 'whose ticket?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Your chance to win = your tickets ÷ all the tickets.',
      },
    },
    {
      id: 'buttons',
      label: 'Two buttons',
      title: 'Hand out tickets, then draw',
      tone: 'blue',
      body: [
        '[[blue|Constructor(w)]] hands out the tickets: w[i] is how many tickets friend i bought. Here w = 3, 1, 4, 2.',
        '[[green|pickIndex()]] rolls the dice and answers the index of the friend holding that ticket.',
      ],
      note: 'Constructor runs once. pickIndex() gets pressed again and again, so it must be quick.',
      scene: {
        kind: 'cards',
        headline: 'Set up once, draw many times',
        cards: [
          {
            title: 'Constructor(w)',
            lines: ['w = 3, 1, 4, 2', 'hand out the tickets', 'runs once'],
            tone: 'blue',
            icon: 'ticket',
          },
          {
            title: 'pickIndex()',
            lines: ['roll the dice', 'find who holds it', 'answer their index'],
            tone: 'green',
            icon: 'dice',
          },
        ],
        footer: 'Draw as often as you like.',
      },
    },
    {
      id: 'easy-ways',
      label: 'Easy ways',
      title: 'Two easy ways, two problems',
      tone: 'pink',
      body: [
        'Write a name on every ticket, then roll for one: easy. But if Ava buys a million tickets, that’s [[red|a million names]] to write.',
        'Or count up from Ava: “3 tickets… 4… 8… passed the roll!” That works, but a raffle with a million friends means [[orange|a million counts]] per draw.',
      ],
      note: 'The smart way needs two ideas: running totals, and halving.',
      scene: {
        kind: 'cards',
        headline: 'Which way works for a huge raffle?',
        cards: [
          {
            title: 'A name each',
            lines: ['write all 10', 'names in a row', 'roll for one'],
            value: 'huge',
            tone: 'red',
            icon: 'scroll',
          },
          {
            title: 'Count up',
            lines: ['add tickets from', 'Ava till you', 'reach the roll'],
            value: 'slow',
            tone: 'orange',
            icon: 'magnifier',
          },
          {
            title: 'Halve it',
            lines: ['write totals,', 'then open in', 'the middle'],
            value: 'fast',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'First the totals, then the halving.',
      },
    },
    {
      id: 'totals',
      label: 'Running totals',
      title: 'Each friend’s last ticket',
      tone: 'orange',
      body: [
        'Hand out the tickets in order: Ava gets 1–3, Ben gets 4, Cat gets 5–8, Dan gets 9–10.',
        'Write down each friend’s [[orange|last ticket number]]. It’s a running total: the last number so far, plus my tickets. A roll belongs to the first friend whose last ticket is at least the roll.',
      ],
      note: 'Running totals are also called **prefix sums**. They only ever go up.',
      scene: {
        kind: 'array',
        headline: 'Constructor(w) with w = 3, 1, 4, 2',
        rows: [
          { label: 'friend', values: names },
          { label: 'tickets', values: [3, 1, 4, 2] },
          { label: 'last #', values: [_, _, _, _] },
        ],
        frames: [
          {
            hint: 'Ava has 3 tickets: numbers 1, 2, 3. Her last ticket is 3.',
            values: [names, [3, 1, 4, 2], [3, _, _, _]],
            marks: [{ row: 2, from: 0, tone: 'orange', style: 'fill' }],
            board: [{ label: 'total so far', value: '3', tone: 'orange' }],
          },
          {
            hint: 'Ben has 1 ticket: number 4. His last ticket is 3 + 1 = 4.',
            values: [names, [3, 1, 4, 2], [3, 4, _, _]],
            marks: [{ row: 2, from: 1, tone: 'orange', style: 'fill' }],
            hops: [{ row: 2, from: 0, to: 1, tone: 'orange', label: '+1' }],
            board: [{ label: 'total so far', value: '4', tone: 'orange' }],
          },
          {
            hint: 'Cat has 4 tickets: 5, 6, 7, 8. Her last ticket is 4 + 4 = 8.',
            values: [names, [3, 1, 4, 2], [3, 4, 8, _]],
            marks: [{ row: 2, from: 2, tone: 'orange', style: 'fill' }],
            hops: [{ row: 2, from: 1, to: 2, tone: 'orange', label: '+4' }],
            board: [{ label: 'total so far', value: '8', tone: 'orange' }],
          },
          {
            hint: 'Dan has 2 tickets: 9 and 10. His last ticket is 8 + 2 = 10, the whole total.',
            values: [names, [3, 1, 4, 2], totals],
            marks: [{ row: 2, from: 3, tone: 'orange', style: 'fill' }],
            hops: [{ row: 2, from: 2, to: 3, tone: 'orange', label: '+2' }],
            board: [{ label: 'total so far', value: '10', tone: 'orange' }],
            say: { text: 'the last total is the dice size: 1 to 10', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'halving',
      label: 'Open in the middle',
      title: 'Find ticket 7 by halving',
      tone: 'purple',
      body: [
        'Say the dice gives [[purple|7]]. Who holds ticket 7? We want the first friend whose last ticket is 7 or more.',
        '**Binary search** = open the list in the middle and throw away the wrong half. Repeat until one friend is left.',
      ],
      note: 'The last-ticket numbers only go up, so one look tells you which half to throw away.',
      scene: {
        kind: 'array',
        headline: 'The dice gives 7',
        rows: [
          { label: 'friend', values: names },
          { label: 'last #', values: totals },
        ],
        frames: [
          {
            hint: 'Look in the middle: Cat ends at 8. 8 ≥ 7, so it’s Cat or someone to her left. Dan is out.',
            marks: [
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
              { row: 0, from: 3, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'dice', value: '7', tone: 'purple' },
              { label: 'look', value: 'Cat: 8 ≥ 7', tone: 'purple' },
            ],
          },
          {
            hint: 'Middle of Ava, Ben, Cat: Ben ends at 4. 4 < 7, too small, so Ava and Ben are out too.',
            marks: [
              { row: 1, from: 1, tone: 'purple', style: 'ring' },
              { row: 0, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 0, from: 3, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'dice', value: '7', tone: 'purple' },
              { label: 'look', value: 'Ben: 4 < 7', tone: 'purple' },
            ],
          },
          {
            hint: 'Only Cat is left. Her tickets are 5 to 8, so ticket 7 is hers. Answer: index 2.',
            marks: [
              { row: 0, from: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'green', style: 'fill' },
              { row: 0, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 0, from: 3, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'dice', value: '7', tone: 'purple' },
              { label: 'looks', value: '2', tone: 'purple' },
              { label: 'winner', value: 'Cat → 2', tone: 'green' },
            ],
            say: { text: 'two looks (counting up from Ava takes three)', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'why-halve',
      label: 'Why halve?',
      title: 'Halving beats counting',
      tone: 'green',
      body: [
        'Counting up from Ava checks the friends one by one. Halving throws away half of the friends left with every look.',
        'A million friends need up to a million counts, but only [[green|20 looks]] when you halve: 1,000,000 → 500,000 → 250,000 → … → 1.',
      ],
      note: 'With 4 friends it hardly matters. With a million, it’s the difference between instant and slow.',
      scene: {
        kind: 'growth',
        headline: 'Looks needed, at worst',
        rows: [
          { left: '4 friends', right: 'count 4 · halve 3' },
          { left: '1,000 friends', right: 'count 1,000 · halve 10' },
          { left: '1 million', right: 'count 1M · halve 20' },
        ],
        mood: 'happy',
        footer: 'Each look throws away half of the friends left.',
      },
    },
    {
      id: 'walk',
      label: 'Draw four times',
      title: 'Four presses of pickIndex()',
      tone: 'green',
      body: [
        'Each frame is one press. Paper can’t roll a dice, so we pick the rolls ourselves: [[purple|7, 4, 10, 1]].',
        '[[purple|Purple rings]] are the friends the halving looked at. The winner is filled in [[green|green]].',
      ],
      note: 'Ticket 4 is Ben’s only ticket, and 4 ≥ 4 counts. That’s why we want the first total that is **at least** the roll.',
      scene: {
        kind: 'array',
        headline: 'Last tickets: 3, 4, 8, 10',
        rows: [
          { label: 'friend', values: names },
          { label: 'last #', values: totals },
        ],
        frames: [
          {
            hint: 'We pick the roll 7. Look at Cat (8), then Ben (4). The first total ≥ 7 is Cat’s.',
            marks: [
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 1, tone: 'purple', style: 'ring' },
              { row: 0, from: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'pickIndex()', tone: 'green' },
              { label: 'dice', value: '7', tone: 'purple' },
              { label: 'gives', value: '2 (Cat)', tone: 'green' },
            ],
          },
          {
            hint: 'We pick the roll 4. Look at Cat (8), Ben (4), Ava (3). Ben’s 4 is the first ≥ 4.',
            marks: [
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 1, tone: 'purple', style: 'ring' },
              { row: 1, from: 0, tone: 'purple', style: 'ring' },
              { row: 0, from: 1, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'pickIndex()', tone: 'green' },
              { label: 'dice', value: '4', tone: 'purple' },
              { label: 'gives', value: '1 (Ben)', tone: 'green' },
            ],
          },
          {
            hint: 'We pick the roll 10. Cat’s 8 is too small, so look right: Dan ends at 10. Dan wins.',
            marks: [
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 3, tone: 'purple', style: 'ring' },
              { row: 0, from: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'pickIndex()', tone: 'green' },
              { label: 'dice', value: '10', tone: 'purple' },
              { label: 'gives', value: '3 (Dan)', tone: 'green' },
            ],
          },
          {
            hint: 'We pick the roll 1. Look at Cat (8), Ben (4), Ava (3). Even Ava’s 3 is ≥ 1: Ava wins.',
            marks: [
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 1, tone: 'purple', style: 'ring' },
              { row: 1, from: 0, tone: 'purple', style: 'ring' },
              { row: 0, from: 0, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'pickIndex()', tone: 'green' },
              { label: 'dice', value: '1', tone: 'purple' },
              { label: 'gives', value: '0 (Ava)', tone: 'green' },
            ],
            say: { text: 'four draws gave 2, 1, 3, 0', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'fair',
      label: 'Is it fair?',
      title: 'Tickets are chances',
      tone: 'pink',
      body: [
        'Each friend wins on exactly as many dice faces as tickets they hold. Ava wins on 3 faces (1–3), Ben on 1 (4), Cat on 4 (5–8), Dan on 2 (9–10).',
        'So Cat wins [[green|4 times in 10]] and Ben 1 time in 10, exactly as the tickets promised.',
      ],
      note: 'Our four draws gave Cat, Ben, Dan, Ava. Over many draws, Cat shows up the most.',
      scene: {
        kind: 'array',
        headline: 'Tickets = winning dice faces',
        display: 'bars',
        rows: [{ label: 'tickets', values: [3, 1, 4, 2] }],
        frames: [
          {
            hint: 'Bar height = tickets = dice faces that win. Index 2 (Cat) has the tallest bar.',
            marks: [{ from: 2, tone: 'green', style: 'fill' }],
            board: [
              { label: 'Ava', value: '3 in 10' },
              { label: 'Ben', value: '1 in 10' },
              { label: 'Cat', value: '4 in 10', tone: 'green' },
              { label: 'Dan', value: '2 in 10' },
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
        'prefix holds each friend’s last ticket number. sort.SearchInts does the halving for us: it finds the first total that is at least the roll.',
      ],
      note: 'rand.Intn(10) gives 0 to 9, so + 1 makes it a dice from 1 to 10.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"math/rand"\n\t"sort"\n)\n\ntype Solution struct{ prefix []int }\n\nfunc Constructor(w []int) Solution {\n\tp := make([]int, len(w))\n\tp[0] = w[0]\n\tfor i := 1; i < len(w); i++ {\n\t\tp[i] = p[i-1] + w[i]\n\t}\n\treturn Solution{p}\n}\n\nfunc (s *Solution) PickIndex() int {\n\ttarget := rand.Intn(s.prefix[len(s.prefix)-1]) + 1\n\treturn sort.SearchInts(s.prefix, target)\n}\n',
        notes: [
          {
            match: 'type Solution struct{ prefix []int }',
            note: 'each friend’s last ticket number',
            tone: 'orange',
            role: 'setup',
            why: 'Running totals turn "who owns ticket 7?" into a search in a sorted list.',
          },
          {
            match: 'p := make([]int, len(w))',
            note: 'one last-ticket number per friend',
            tone: 'orange',
            role: 'setup',
            why: 'Built once, so every draw afterwards is quick.',
          },
          {
            match: 'p[0] = w[0]',
            note: 'the first friend ends at their count',
            tone: 'orange',
            role: 'store',
            why: 'Ava has tickets 1 to 3, so her last ticket is 3.',
          },
          {
            match: 'for i := 1; i < len(w); i++ {',
            note: 'every next friend',
            tone: 'orange',
            role: 'loop',
            why: 'Each friend’s tickets start right after the friend before.',
          },
          {
            match: 'p[i] = p[i-1] + w[i]',
            note: 'last ticket = previous last + my tickets',
            tone: 'orange',
            role: 'store',
            why: 'Gives [3, 4, 8, 10]: Cat’s 4 tickets end at 4 + 4 = 8.',
          },
          {
            match: 'return Solution{p}',
            note: 'the ticket machine is ready',
            tone: 'orange',
            role: 'result',
            why: 'The totals are always going up, which halving needs.',
          },
          {
            match: 'target := rand.Intn(s.prefix[len(s.prefix)-1]) + 1',
            note: 'roll a dice from 1 to the total',
            tone: 'purple',
            role: 'setup',
            why: 'Intn gives 0 to 9, so + 1 makes every ticket 1 to 10 equally likely.',
          },
          {
            match: 'return sort.SearchInts(s.prefix, target)',
            note: 'halving: first last-ticket ≥ the roll',
            tone: 'green',
            role: 'result',
            why: 'The first friend whose last ticket reaches the roll owns it: roll 7 → Cat, index 2.',
          },
        ],
        cost: {
          time: 'build: one walk, O(n) · each pick: halving, O(log n)',
          space: 'one last-ticket number per friend → O(n)',
        },
      },
    },
  ],
};

export default spec;
