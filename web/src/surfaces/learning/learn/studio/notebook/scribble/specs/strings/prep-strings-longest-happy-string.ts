import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: a = 1, b = 1, c = 7 → "ccaccbcc" (length 8, one c left over).
 * Trace from the Go reference (the Python solution prints the same rounds):
 *   round 1 sorted c7 a1 b1           take c → "c"
 *   round 2 sorted c6 a1 b1           take c → "cc"
 *   round 3 sorted c5 a1 b1  skip c   take a → "cca"
 *   round 4 sorted c5 b1 a0           take c → "ccac"
 *   round 5 sorted c4 b1 a0           take c → "ccacc"
 *   round 6 sorted c3 b1 a0  skip c   take b → "ccaccb"
 *   round 7 sorted c3 b0 a0           take c → "ccaccbc"
 *   round 8 sorted c2 b0 a0           take c → "ccaccbcc"
 *   round 9 sorted c1 b0 a0  skip c, a and b empty → stop.
 * Go's sort.Slice is not promised to be stable; on these three piles the tie
 * a1/b1 stays a-before-b, matching Python's stable sort.
 */

const empty = ['', '', '', '', '', '', '', ''];
const answer = ['c', 'c', 'a', 'c', 'c', 'b', 'c', 'c'];
const piles = ['a', 'b', 'c'];
const upTo = (n: number) => answer.map((value, i) => (i < n ? value : ''));

const spec: ScribbleSpec = {
  itemId: 'prep-strings-longest-happy-string',
  title: 'How Longest Happy String works',
  kicker: 'Three jars of beads and a necklace that hates three in a row',
  steps: [
    {
      id: 'story',
      label: 'The bead jars',
      title: 'How long can the necklace get?',
      tone: 'teal',
      body: [
        'Three jars of letter beads: **1** a, **1** b and **7** c. Thread them onto a necklace one at a time.',
        'One rule: never **three equal beads in a row**. Make the necklace as long as you can. You do not have to use every bead.',
      ],
      note: 'If several necklaces tie for longest, any one of them is a fine answer.',
      scene: {
        kind: 'story',
        headline: 'Longest string, no aaa, bbb or ccc',
        props: [
          { icon: 'bottle', label: 'Jar a', sub: '1 bead', tone: 'orange', badge: '1' },
          { icon: 'bottle', label: 'Jar b', sub: '1 bead', tone: 'blue', badge: '1' },
          { icon: 'bottle', label: 'Jar c', sub: '7 beads', tone: 'purple', badge: '7' },
          { icon: 'chain', label: 'Necklace', sub: 'no 3 in a row', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 3, tone: 'faint', dashed: true },
          { from: 2, to: 3, label: 'thread', tone: 'faint', dashed: true },
        ],
        footer: 'Here: a = 1, b = 1, c = 7.',
      },
    },
    {
      id: 'ideas',
      label: 'Which bead first?',
      title: 'Spend the biggest jar first',
      tone: 'red',
      body: [
        'Easy plan: thread the jars in order, a then b then c. You get **abcc**, and the third c would break the rule. Only 4 beads!',
        'The big jar is the danger. Use it **as early as you can**, and save the small jars as [[green|spacers]] to break up runs of c.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to pick the next bead',
        cards: [
          {
            title: 'Jars a, b, c',
            lines: ['a, b, then c, c', 'a 3rd c makes ccc', 'small jars wasted early'],
            value: '4 beads',
            tone: 'red',
          },
          {
            title: 'Fullest first',
            lines: ['c, c, then a spacer', 'c, c, then b spacer', 'c, c to finish'],
            value: '8 beads',
            tone: 'green',
            icon: 'bottle',
            wins: true,
          },
        ],
        footer: 'Greedy: the fullest jar, unless it makes three in a row.',
      },
    },
    {
      id: 'spacers',
      label: 'Spacers',
      title: 'Each spacer lets two more c in',
      tone: 'blue',
      body: [
        'Two c in a row is fine, three is not. So c beads come in **pairs**, and each pair must be split from the next one by a spacer.',
        'Two spacers (a and b) make room for **three** pairs of c: 2 + 1 + 2 + 1 + 2 = 8 beads.',
      ],
      scene: {
        kind: 'array',
        headline: 'Pairs of c, split by the spacers',
        showIndex: false,
        rows: [{ label: 'necklace', values: ['c', 'c', '?', 'c', 'c', '?', 'c', 'c'] }],
        frames: [
          {
            hint: 'Three pairs of c need two spacers between them.',
            marks: [
              { from: 0, to: 1, tone: 'purple', style: 'bracket' },
              { from: 3, to: 4, tone: 'purple', style: 'bracket' },
              { from: 6, to: 7, tone: 'purple', style: 'bracket' },
              { from: 2, tone: 'green', style: 'ring' },
              { from: 5, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'spacers', value: '2 (a, b)' },
              { label: 'c used', value: '6 of 7' },
            ],
            say: { text: 'a 7th c has no spacer left to stand behind', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Round by round',
      title: 'Sort the jars, take the best safe bead',
      tone: 'green',
      body: [
        'Every round: **sort** the jars, fullest first. Take a bead from the first jar that is not empty and would **not** make three in a row.',
        'If no jar is safe, stop. The board shows the sorted jars at the start of each round.',
      ],
      note: 'Jars a and b tie at 1 bead in rounds 1 to 3. The sort keeps a ahead of b, so a is the first spacer.',
      scene: {
        kind: 'array',
        headline: 'Jars and the growing necklace',
        rows: [
          { label: 'necklace', values: empty },
          { label: 'jar', values: piles, showIndex: false },
          { label: 'beads', values: [1, 1, 7], showIndex: false },
        ],
        frames: [
          {
            hint: 'An empty necklace. Jars: a 1, b 1, c 7.',
            board: [{ label: 'length', value: '0' }],
          },
          {
            hint: 'Round 1: c is fullest and safe. Take c.',
            values: [upTo(1), piles, [1, 1, 6]],
            pointers: [{ row: 1, at: 2, label: 'take', tone: 'green' }],
            board: [
              { label: 'sorted', value: 'c7 a1 b1' },
              { label: 'length', value: '1' },
            ],
          },
          {
            hint: 'Round 2: c is still fullest, and one c in a row is safe. Take c.',
            values: [upTo(2), piles, [1, 1, 5]],
            pointers: [{ row: 1, at: 2, label: 'take', tone: 'green' }],
            board: [
              { label: 'sorted', value: 'c6 a1 b1' },
              { label: 'length', value: '2' },
            ],
          },
          {
            hint: 'Round 3: the tail is cc, so c is blocked. Next in line is a. Take a.',
            values: [upTo(3), piles, [0, 1, 5]],
            pointers: [{ row: 1, at: 0, label: 'take', tone: 'green' }],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'red', style: 'bracket' },
              { row: 1, from: 2, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'sorted', value: 'c5 a1 b1' },
              { label: 'skip', value: 'c', tone: 'red' },
              { label: 'length', value: '3' },
            ],
          },
          {
            hint: 'Round 4: the tail is a, so c is safe again. Take c.',
            values: [upTo(4), piles, [0, 1, 4]],
            pointers: [{ row: 1, at: 2, label: 'take', tone: 'green' }],
            board: [
              { label: 'sorted', value: 'c5 b1 a0' },
              { label: 'length', value: '4' },
            ],
          },
          {
            hint: 'Round 5: c again. Two c in a row is still allowed.',
            values: [upTo(5), piles, [0, 1, 3]],
            pointers: [{ row: 1, at: 2, label: 'take', tone: 'green' }],
            board: [
              { label: 'sorted', value: 'c4 b1 a0' },
              { label: 'length', value: '5' },
            ],
          },
          {
            hint: 'Round 6: tail cc blocks c. a is empty, so b is the spacer.',
            values: [upTo(6), piles, [0, 0, 3]],
            pointers: [{ row: 1, at: 1, label: 'take', tone: 'green' }],
            marks: [
              { row: 0, from: 3, to: 4, tone: 'red', style: 'bracket' },
              { row: 1, from: 2, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'sorted', value: 'c3 b1 a0' },
              { label: 'skip', value: 'c', tone: 'red' },
              { label: 'length', value: '6' },
            ],
          },
          {
            hint: 'Round 7: the tail is b. Take c.',
            values: [upTo(7), piles, [0, 0, 2]],
            pointers: [{ row: 1, at: 2, label: 'take', tone: 'green' }],
            board: [
              { label: 'sorted', value: 'c3 b0 a0' },
              { label: 'length', value: '7' },
            ],
          },
          {
            hint: 'Round 8: one c at the tail. Take c.',
            values: [answer, piles, [0, 0, 1]],
            pointers: [{ row: 1, at: 2, label: 'take', tone: 'green' }],
            board: [
              { label: 'sorted', value: 'c2 b0 a0' },
              { label: 'length', value: '8' },
            ],
          },
          {
            hint: 'Round 9: tail cc blocks c, and a and b are empty. No safe bead: stop.',
            pointers: [{ row: 0, at: 8, label: 'c?', tone: 'red' }],
            marks: [
              { row: 0, from: 6, to: 7, tone: 'red', style: 'bracket' },
              { row: 1, from: 0, to: 2, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'sorted', value: 'c1 b0 a0' },
              { label: 'pick', value: 'none', tone: 'red' },
              { label: 'length', value: '8', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'leftover',
      label: 'One bead left over',
      title: 'Why the last c stays in its jar',
      tone: 'orange',
      body: [
        'One c is still in the jar. Threading it would make the tail **ccc**, and there are no spacers left to put in front of it.',
        'So stopping is not giving up early: no safe bead exists, and no other order could fit more than 8 beads.',
      ],
      scene: {
        kind: 'array',
        headline: 'The 9th bead would break the rule',
        rows: [{ label: 'necklace', values: answer }],
        frames: [
          {
            hint: 'Adding c at slot 8 would put three c in a row.',
            pointers: [{ at: 8, label: 'c', tone: 'red' }],
            marks: [
              { from: 6, to: 7, tone: 'red', style: 'fill' },
              { from: 2, tone: 'green', style: 'ring' },
              { from: 5, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'jar c', value: '1 left' },
              { label: 'spacers', value: '0 left', tone: 'red' },
            ],
            say: { text: 'c c + c = ccc ✗', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The happy necklace',
      tone: 'pink',
      body: [
        'The necklace reads **ccaccbcc**: 8 beads, never three equal in a row. Every a and b was used as a spacer, and 6 of the 7 c fit.',
      ],
      note: 'Answer: "ccaccbcc". Other longest necklaces, like "ccbccacc", are also correct.',
      scene: {
        kind: 'array',
        headline: 'Three pairs of c, two spacers',
        rows: [{ label: 'necklace', values: answer }],
        frames: [
          {
            hint: 'Pairs of c at 0–1, 3–4 and 6–7. Spacers a and b at 2 and 5.',
            marks: [
              { from: 0, to: 1, tone: 'purple', style: 'fill' },
              { from: 3, to: 4, tone: 'purple', style: 'fill' },
              { from: 6, to: 7, tone: 'purple', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
              { from: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'length', value: '8' },
              { label: 'answer', value: 'ccaccbcc', tone: 'green' },
            ],
            say: { text: 'no three in a row anywhere ✓', tone: 'green' },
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
        'counts holds the three jars. Each pass of the loop is one round: sort the jars, then pick the first jar that is not empty and does not end in two of the same bead.',
      ],
      scene: {
        kind: 'code',
        code: "import \"sort\"\n\nfunc longestDiverseString(a int, b int, c int) string {\n\ttype pair struct {\n\t\tcnt int\n\t\tch  byte\n\t}\n\tvar res []byte\n\tcounts := []pair{{a, 'a'}, {b, 'b'}, {c, 'c'}}\n\tfor {\n\t\tsort.Slice(counts, func(i, j int) bool { return counts[i].cnt > counts[j].cnt })\n\t\tpick := -1\n\t\tfor i := range counts {\n\t\t\tif counts[i].cnt == 0 {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tn := len(res)\n\t\t\tif n >= 2 && res[n-1] == counts[i].ch && res[n-2] == counts[i].ch {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tpick = i\n\t\t\tbreak\n\t\t}\n\t\tif pick == -1 {\n\t\t\tbreak\n\t\t}\n\t\tres = append(res, counts[pick].ch)\n\t\tcounts[pick].cnt--\n\t}\n\treturn string(res)\n}\n",
        notes: [
          {
            match: 'var res []byte',
            note: 'the necklace starts empty',
            tone: 'green',
            role: 'setup',
            why: 'Beads are appended one per round, and the last two tell us what is safe next.',
          },
          {
            match: "counts := []pair{{a, 'a'}, {b, 'b'}, {c, 'c'}}",
            note: 'three jars: beads left of each letter',
            tone: 'blue',
            role: 'setup',
            why: 'Each jar keeps its letter with its count, so sorting moves them together.',
          },
          {
            match: 'for {',
            note: 'one bead per round, until stuck',
            tone: 'blue',
            role: 'loop',
            why: 'How many rounds is unknown up front; the loop ends only when no jar is safe, in round 9 here.',
          },
          {
            match:
              'sort.Slice(counts, func(i, j int) bool { return counts[i].cnt > counts[j].cnt })',
            note: 'fullest jar first, every round',
            tone: 'blue',
            role: 'sort',
            why: 'The big c jar is the danger, so we spend it as early as the rule allows.',
          },
          {
            match: 'pick := -1',
            note: 'no jar chosen yet',
            tone: 'green',
            role: 'setup',
            why: '−1 means "nothing safe found"; it stays −1 only when every jar is empty or blocked.',
          },
          {
            match: 'for i := range counts {',
            note: 'try the jars, fullest first',
            tone: 'green',
            role: 'loop',
            why: 'The first safe jar in sorted order is the best bead to take this round.',
          },
          {
            match: 'if counts[i].cnt == 0 {',
            note: 'empty jar: skip it',
            tone: 'orange',
            role: 'guard',
            why: 'Once a and b are used up, only c can be offered.',
          },
          {
            match: 'continue',
            note: 'try the next jar',
            tone: 'orange',
            role: 'guard',
            why: 'An empty jar has nothing to give, so we look further down the list.',
          },
          {
            match: 'n := len(res)',
            note: 'how long the necklace is now',
            tone: 'green',
            role: 'setup',
            why: 'We need the last two beads, so we look at the length first.',
          },
          {
            match: 'if n >= 2 && res[n-1] == counts[i].ch && res[n-2] == counts[i].ch {',
            note: 'tail already has two: blocked',
            tone: 'red',
            role: 'compare',
            why: 'After cc, a third c would break the rule; in round 3 c is skipped and a is taken.',
          },
          {
            match: 'continue',
            note: 'blocked: try a spacer jar',
            tone: 'red',
            role: 'guard',
            why: 'Skipping the blocked jar lets a smaller jar act as a [[green|spacer]].',
          },
          {
            match: 'pick = i',
            note: 'this jar is safe',
            tone: 'green',
            role: 'update',
            why: 'The first jar that is not empty and not blocked wins the round.',
          },
          {
            match: 'break',
            note: 'stop looking this round',
            tone: 'green',
            role: 'guard',
            why: 'Jars are sorted fullest first, so the first safe one is the one we want.',
          },
          {
            match: 'if pick == -1 {',
            note: 'no safe bead: stop',
            tone: 'red',
            role: 'guard',
            why: 'Round 9: c is blocked and a, b are empty, so no bead can go on.',
          },
          {
            match: 'break',
            note: 'the necklace is finished',
            tone: 'red',
            role: 'guard',
            why: 'Leaving the endless loop here keeps the last c in its jar.',
          },
          {
            match: 'res = append(res, counts[pick].ch)',
            note: 'thread the bead',
            tone: 'green',
            role: 'push',
            why: 'Round by round the necklace grows: c, cc, cca, … ccaccbcc.',
          },
          {
            match: 'counts[pick].cnt--',
            note: 'one fewer in that jar',
            tone: 'green',
            role: 'update',
            why: "The jar shrinks, so next round's sort can reorder the jars.",
          },
          {
            match: 'return string(res)',
            note: 'the happy necklace: ccaccbcc',
            tone: 'pink',
            role: 'result',
            why: '8 beads, never three equal in a row; one c stays in its jar.',
          },
        ],
        cost: {
          time: 'one round per bead, three jars to sort → O(a + b + c)',
          space: 'the necklace itself → O(a + b + c)',
        },
      },
    },
  ],
};

export default spec;
