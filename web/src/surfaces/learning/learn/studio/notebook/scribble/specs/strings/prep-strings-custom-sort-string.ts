import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: order = "cba", s = "badcab" → "cbbaad".
 * Trace from the catalog solution:
 *   counts after "bad": a1 b1 d1; after all six: a2 b2 c1 d1.
 *   order c → "c"; order b → "cbb"; order a → "cbbaa"; leftovers a..z: d → "cbbaad".
 */

const tiles = ['b', 'a', 'd', 'c', 'a', 'b'];
const letters = ['a', 'b', 'c', 'd'];
const empty = ['', '', '', '', '', ''];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-custom-sort-string',
  title: 'How Custom Sort String works',
  kicker: 'An order card, six letter tiles, and a tally that calls them out',
  steps: [
    {
      id: 'story',
      label: 'The order card',
      title: 'Line the tiles up the card’s way',
      tone: 'teal',
      body: [
        'A game host holds up an **order card**: c first, then b, then a. You hold six tiles: b, a, d, c, a, b.',
        'Line them up so every [[pink|c]] comes before every [[blue|b]], and every b before every [[orange|a]]. The tile d is not on the card, so it may go anywhere.',
      ],
      note: 'Many lines are correct. Any one of them is a fine answer.',
      scene: {
        kind: 'story',
        headline: 'c before b before a',
        props: [
          { icon: 'scroll', label: 'Order card', sub: 'c, then b, then a', tone: 'purple' },
          { icon: 'letters', label: 'Your tiles', sub: 'b a d c a b', tone: 'orange', badge: '6' },
          { icon: 'flag', label: 'Line them up', sub: 'the card’s order', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 2, label: 'rules', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Letters not on the card can go anywhere.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to line up',
      title: 'Sort with a rule, or just count?',
      tone: 'pink',
      body: [
        'You could **sort** the tiles, comparing two at a time by their spot on the card. Sorting needs lots of comparisons when there are many tiles.',
        'But tiles with the same letter are all alike. So just [[green|count]] how many of each letter you hold, then call them out in the card’s order.',
      ],
      note: 'Counting is one pass over the tiles. Calling out is one pass over the card plus the 26 letters.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to line the tiles up',
        cards: [
          {
            title: 'Sort by rule',
            lines: ['compare pairs of tiles', 'by their spot on the card', 'many comparisons'],
            value: 'slower',
            tone: 'orange',
            icon: 'chart',
          },
          {
            title: 'Count, then call',
            lines: ['tally each letter once', 'call out c’s, b’s, a’s', 'then the rest'],
            value: '1 pass',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'count',
      label: 'Tally the tiles',
      title: 'Count every tile once',
      tone: 'blue',
      body: [
        'Walk along your tiles and add one to that letter’s tally.',
        'The tally has a box for all 26 letters. Only a, b, c, d are drawn: the other 22 stay at zero.',
      ],
      note: "cnt[c - 'a'] turns a letter into its box number: a → 0, b → 1, c → 2 …",
      scene: {
        kind: 'array',
        headline: 'Tiles onto the tally',
        rows: [
          { label: 'tiles', values: tiles },
          { label: 'letter', values: letters, showIndex: false },
          { label: 'count', values: [0, 0, 0, 0], showIndex: false },
        ],
        frames: [
          {
            hint: 'Six tiles. Every count starts at zero.',
          },
          {
            hint: 'After b, a, d: one a, one b, one d.',
            values: [tiles, letters, [1, 1, 0, 1]],
            pointers: [{ row: 0, at: 2, label: 'here', tone: 'blue' }],
            marks: [{ row: 0, from: 0, to: 2, tone: 'blue', style: 'bracket' }],
          },
          {
            hint: 'All six counted: a 2, b 2, c 1, d 1.',
            values: [tiles, letters, [2, 2, 1, 1]],
            marks: [
              { row: 0, from: 0, to: 5, tone: 'blue', style: 'bracket' },
              { row: 2, from: 0, to: 3, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'tiles', value: '6' }],
          },
        ],
      },
    },
    {
      id: 'call-out',
      label: 'Call out the card',
      title: 'Read the card, empty each tally',
      tone: 'green',
      body: [
        'Now read the order card, one letter at a time. For each letter, put down a tile and take one off its tally, until the tally is [[green|zero]].',
        'c first, then b, then a.',
      ],
      note: 'A crossed-out count is a tally that just went down to zero.',
      scene: {
        kind: 'array',
        headline: 'Order card: c, b, a',
        rows: [
          { label: 'letter', values: letters, showIndex: false },
          { label: 'count', values: [2, 2, 1, 1], showIndex: false },
          { label: 'result', values: empty },
        ],
        frames: [
          {
            hint: 'The tally from before. The result is still empty.',
            board: [{ label: 'order', value: 'c b a', tone: 'purple' }],
          },
          {
            hint: 'Card says c. The tally has one c: put it down. c’s tally is now 0.',
            values: [letters, [2, 2, 0, 1], ['c', '', '', '', '', '']],
            pointers: [{ row: 0, at: 2, label: 'card', tone: 'pink' }],
            links: [{ from: [1, 2], to: [2, 0], tone: 'pink', label: 'c ×1' }],
            board: [
              { label: 'order', value: 'c b a', tone: 'purple' },
              { label: 'now', value: 'c', tone: 'pink' },
              { label: 'result', value: 'c' },
            ],
          },
          {
            hint: 'Card says b. Two b’s: put both down. b’s tally is now 0.',
            values: [letters, [2, 0, 0, 1], ['c', 'b', 'b', '', '', '']],
            pointers: [{ row: 0, at: 1, label: 'card', tone: 'blue' }],
            links: [{ from: [1, 1], to: [2, 1], tone: 'blue', label: 'b ×2' }],
            marks: [{ row: 2, from: 0, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'order', value: 'c b a', tone: 'purple' },
              { label: 'now', value: 'b', tone: 'blue' },
              { label: 'result', value: 'cbb' },
            ],
          },
          {
            hint: 'Card says a. Two a’s: put both down. The card is used up.',
            values: [letters, [0, 0, 0, 1], ['c', 'b', 'b', 'a', 'a', '']],
            pointers: [{ row: 0, at: 0, label: 'card', tone: 'orange' }],
            links: [{ from: [1, 0], to: [2, 3], tone: 'orange', label: 'a ×2' }],
            marks: [
              { row: 2, from: 0, tone: 'pink', style: 'fill' },
              { row: 2, from: 1, to: 2, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'order', value: 'c b a', tone: 'purple' },
              { label: 'now', value: 'a', tone: 'orange' },
              { label: 'result', value: 'cbbaa' },
            ],
            say: { text: 'one tile is still on the tally: d', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'leftovers',
      label: 'The leftovers',
      title: 'Tiles the card never named',
      tone: 'purple',
      body: [
        'The tile d is not on the card, so its tally is still 1. The code sweeps all 26 tallies, a to z, and puts down whatever is left.',
        'a, b and c are already zero, so d is the only tile that comes out.',
      ],
      note: 'The rule says nothing about d, so the end of the line is as good as anywhere.',
      scene: {
        kind: 'array',
        headline: 'Sweep the tally from a to z',
        rows: [
          { label: 'letter', values: letters, showIndex: false },
          { label: 'count', values: [0, 0, 0, 1], showIndex: false },
          { label: 'result', values: ['c', 'b', 'b', 'a', 'a', ''] },
        ],
        frames: [
          {
            hint: 'After the card: only d’s tally is not zero.',
            marks: [
              { row: 1, from: 0, to: 2, tone: 'faint', style: 'fill' },
              { row: 1, from: 3, tone: 'purple', style: 'ring' },
            ],
          },
          {
            hint: 'Sweep a, b, c (all zero) … d has 1: put it down at the end.',
            values: [letters, [0, 0, 0, 0], ['c', 'b', 'b', 'a', 'a', 'd']],
            pointers: [{ row: 0, at: 3, label: 'sweep', tone: 'purple' }],
            links: [{ from: [1, 3], to: [2, 5], tone: 'purple', label: 'd ×1' }],
            marks: [{ row: 2, from: 0, to: 4, tone: 'green', style: 'done' }],
            board: [{ label: 'result', value: 'cbbaad', tone: 'green' }],
            say: { text: 'every tally is zero: all six tiles placed', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The line-up',
      tone: 'pink',
      body: [
        'The tiles come out as [[pink|c]], [[blue|b b]], [[orange|a a]], d. Every c is before every b, and every b is before every a.',
        'The code gives **cbbaad**. A line with d somewhere else, like dcbbaa, would be just as right.',
      ],
      note: 'Answer: "cbbaad".',
      scene: {
        kind: 'array',
        headline: 'c, then b’s, then a’s, then the rest',
        rows: [{ label: 'result', values: ['c', 'b', 'b', 'a', 'a', 'd'] }],
        frames: [
          {
            hint: 'Card letters in card order first, then the leftover d.',
            marks: [
              { from: 0, tone: 'pink', style: 'fill' },
              { from: 1, to: 2, tone: 'blue', style: 'fill' },
              { from: 3, to: 4, tone: 'orange', style: 'fill' },
              { from: 5, tone: 'faint', style: 'ring' },
            ],
            board: [{ label: 'answer', value: 'cbbaad', tone: 'green' }],
            say: { text: 'c before b before a ✓', tone: 'green' },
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
        'cnt is the tally with 26 boxes. The first big loop reads the order card; the last loop sweeps a to z for the leftovers.',
      ],
      note: 'Letters on the card are already zero by the sweep, so nothing comes out twice.',
      scene: {
        kind: 'code',
        code: "func customSortString(order string, s string) string {\n\tcnt := [26]int{}\n\tfor _, c := range s {\n\t\tcnt[c-'a']++\n\t}\n\tvar res []byte\n\tfor _, c := range order {\n\t\tfor cnt[c-'a'] > 0 {\n\t\t\tres = append(res, byte(c))\n\t\t\tcnt[c-'a']--\n\t\t}\n\t}\n\tfor i := 0; i < 26; i++ {\n\t\tfor cnt[i] > 0 {\n\t\t\tres = append(res, byte('a'+i))\n\t\t\tcnt[i]--\n\t\t}\n\t}\n\treturn string(res)\n}\n",
        notes: [
          {
            match: 'cnt := [26]int{}',
            note: 'the tally: one box per letter',
            tone: 'blue',
            role: 'setup',
            why: 'Tiles with the same letter are all alike, so a count per letter replaces sorting.',
          },
          {
            match: 'for _, c := range s {',
            note: 'walk your six tiles once',
            tone: 'blue',
            role: 'loop',
            why: 'One pass over b a d c a b fills the whole [[blue|tally]].',
          },
          {
            match: "cnt[c-'a']++",
            note: 'count each tile once',
            tone: 'blue',
            role: 'update',
            why: "c - 'a' turns a letter into its box (a → 0, b → 1); after all six: a2 b2 c1 d1.",
          },
          {
            match: 'var res []byte',
            note: 'the line-up starts empty',
            tone: 'green',
            role: 'setup',
            why: "Tiles are appended in the card's order, so res builds the answer left to right.",
          },
          {
            match: 'for _, c := range order {',
            note: 'read the order card: c, b, a',
            tone: 'green',
            role: 'loop',
            why: 'The card decides who goes first, so we call letters out in exactly its order.',
          },
          {
            match: "for cnt[c-'a'] > 0 {",
            note: 'tiles of this letter still left?',
            tone: 'green',
            role: 'loop',
            why: 'We keep putting down this letter until its tally hits [[green|zero]]: one c, then two b, then two a.',
          },
          {
            match: 'res = append(res, byte(c))',
            note: 'put down a tile from the card',
            tone: 'green',
            role: 'push',
            why: 'Each tile goes on the end of the line, so every c lands before every b.',
          },
          {
            match: "cnt[c-'a']--",
            note: 'take one off its tally',
            tone: 'green',
            role: 'update',
            why: 'Emptying the tally means the sweep later will not put this letter down a second time.',
          },
          {
            match: 'for i := 0; i < 26; i++ {',
            note: 'sweep a to z for the leftovers',
            tone: 'purple',
            role: 'loop',
            why: "Letters not on the card (here d) still have tiles; the card's letters are already at zero.",
          },
          {
            match: 'for cnt[i] > 0 {',
            note: 'any tiles left in this box?',
            tone: 'purple',
            role: 'loop',
            why: 'Only d still has a count of 1, so only d comes out here.',
          },
          {
            match: "res = append(res, byte('a'+i))",
            note: 'put down the leftover (d)',
            tone: 'purple',
            role: 'push',
            why: 'The rule says nothing about d, so the end of the line is a fine spot for it.',
          },
          {
            match: 'cnt[i]--',
            note: 'take it off the tally',
            tone: 'purple',
            role: 'update',
            why: 'Counting down stops the inner loop once every leftover tile is placed.',
          },
          {
            match: 'return string(res)',
            note: 'the line-up: cbbaad',
            tone: 'pink',
            role: 'result',
            why: 'The bytes become the string **cbbaad**: c, then b b, then a a, then d.',
          },
        ],
        cost: {
          time: 'count, call out, sweep → O(n + 26) = O(n)',
          space: '26 tally boxes plus the result → O(n)',
        },
      },
    },
  ],
};

export default spec;
