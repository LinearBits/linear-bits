import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "loveleetcode" → 2 (the v).
 * Trace from the catalog solution:
 *   counts after "love": l1 o1 v1 e1; at spot 4 a second l → l2.
 *   all 12: l2 o2 v1 e4 t1 c1 d1; per spot: [2,2,1,4,2,4,4,1,1,2,1,4].
 *   scan: i=0 l→2 ✗, i=1 o→2 ✗, i=2 v→1 ✓ → return 2.
 */

const shirts = ['l', 'o', 'v', 'e', 'l', 'e', 'e', 't', 'c', 'o', 'd', 'e'];
const letters = ['l', 'o', 'v', 'e', 't', 'c', 'd'];
const counts = [2, 2, 1, 4, 1, 1, 1];
const perSpot = [2, 2, 1, 4, 2, 4, 4, 1, 1, 2, 1, 4];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-find-first-unique-character',
  title: 'How First Unique Character works',
  kicker: 'Twelve kids in letter shirts, a tally, and a second walk down the line',
  steps: [
    {
      id: 'story',
      label: 'The letter shirts',
      title: 'Who wears a letter nobody else has?',
      tone: 'teal',
      body: [
        'Twelve kids stand in a line, each in a shirt with one letter: **l o v e l e e t c o d e**.',
        'Find the [[pink|first kid]] in line whose letter nobody else is wearing. Say their spot, counting from 0. If every letter is shared, say −1.',
      ],
      note: 'Spots count from 0, so the third kid in line is at spot 2.',
      scene: {
        kind: 'story',
        headline: 'First one-of-a-kind shirt?',
        props: [
          { icon: 'person', label: 'Line of kids', sub: 'loveleetcode', tone: 'blue', badge: '12' },
          { icon: 'scroll', label: 'Tally sheet', sub: 'shirts per letter', tone: 'orange' },
          { icon: 'flag', label: 'First unique', sub: 'its spot, or −1', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'count', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'walk again', tone: 'faint', dashed: true },
        ],
        footer: 'Unique means: exactly one shirt with that letter.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to look',
      title: 'Ask the whole line, kid by kid?',
      tone: 'pink',
      body: [
        'The obvious way: for each kid, look along the whole line for the same letter. With 12 kids that can be up to 12 × 12 = **144** looks.',
        'The smart way: walk the line once to [[orange|count]] every letter, then walk it once more and stop at the first kid whose count is 1. That is 12 + 12 = **24** looks at most.',
      ],
      note: 'Two short walks beat one long search per kid.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the unique shirt',
        cards: [
          {
            title: 'Ask everyone',
            lines: ['for each kid, scan the line', '12 kids × 12 looks', 'up to 144 looks'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Tally, then walk',
            lines: ['count every letter once', 'walk again: count 1?', 'at most 24 looks'],
            value: '2 walks',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'trap',
      label: 'Why two walks',
      title: 'You can’t tell on the first walk',
      tone: 'red',
      body: [
        'Could we stop during the counting walk? After four kids, l, o, v and e each have been seen only once. l looks unique!',
        'But at spot 4 a [[red|second l]] shows up. A shirt is only proven unique after you have seen the **whole** line. So: count everything first, decide second.',
      ],
      note: 'Later kids can always spoil an early “unique”. The tally must be finished before anyone is picked.',
      scene: {
        kind: 'array',
        headline: 'Is l unique? Not so fast',
        rows: [{ label: 'shirts', values: shirts }],
        frames: [
          {
            hint: 'Twelve shirts in line.',
          },
          {
            hint: 'After four kids: l, o, v, e seen once each. l looks unique so far.',
            pointers: [{ at: 3, label: 'here', tone: 'blue' }],
            marks: [
              { from: 0, to: 3, tone: 'blue', style: 'bracket' },
              { from: 0, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'l so far', value: '1 shirt', tone: 'orange' }],
          },
          {
            hint: 'Spot 4 is another l! The early guess was wrong.',
            pointers: [{ at: 4, label: 'here', tone: 'red' }],
            marks: [
              { from: 0, to: 4, tone: 'blue', style: 'bracket' },
              { from: 0, tone: 'red', style: 'ring' },
              { from: 4, tone: 'red', style: 'ring' },
            ],
            hops: [{ from: 4, to: 0, tone: 'red', label: 'another l' }],
            board: [{ label: 'l so far', value: '2 shirts', tone: 'red' }],
            say: { text: 'never pick before the tally is done', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'tally',
      label: 'Walk 1: count',
      title: 'Count every shirt',
      tone: 'orange',
      body: [
        'Walk the whole line once. For each kid, add one to their letter on the [[orange|tally sheet]].',
        'Seven different letters appear. e is the most popular: four shirts.',
      ],
      note: 'The tally sheet is a map from letter to count. Its order does not matter; we only look letters up.',
      scene: {
        kind: 'array',
        headline: 'The line onto the tally sheet',
        rows: [
          { label: 'shirts', values: shirts },
          { label: 'letter', values: letters, showIndex: false },
          { label: 'count', values: [0, 0, 0, 0, 0, 0, 0], showIndex: false },
        ],
        frames: [
          {
            hint: 'Every count starts at zero.',
          },
          {
            hint: 'After four kids: l 1, o 1, v 1, e 1.',
            values: [shirts, letters, [1, 1, 1, 1, 0, 0, 0]],
            pointers: [{ row: 0, at: 3, label: 'here', tone: 'orange' }],
            marks: [{ row: 0, from: 0, to: 3, tone: 'orange', style: 'bracket' }],
          },
          {
            hint: 'All twelve counted: l 2, o 2, v 1, e 4, t 1, c 1, d 1.',
            values: [shirts, letters, counts],
            marks: [
              { row: 0, from: 0, to: 11, tone: 'orange', style: 'bracket' },
              { row: 2, from: 2, tone: 'green', style: 'ring' },
              { row: 2, from: 4, to: 6, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'count is 1', value: 'v, t, c, d', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'scan',
      label: 'Walk 2: first 1',
      title: 'Walk the line again, from the front',
      tone: 'green',
      body: [
        'Now go back to the front. For each kid, look up their letter’s count. The first kid whose count is [[green|1]] is the answer.',
        'Walking in line order is what makes it the **first** unique kid, not just any.',
      ],
      note: 't, c and d are unique too, but they stand later in line. v comes first.',
      scene: {
        kind: 'array',
        headline: 'Each kid with their letter’s count',
        rows: [
          { label: 'shirts', values: shirts },
          { label: 'its count', values: perSpot, showIndex: false },
        ],
        frames: [
          {
            hint: 'Under each kid: how many shirts in the line share their letter.',
          },
          {
            hint: 'Spot 0, l: count 2. Shared. Keep walking.',
            pointers: [{ at: 0, label: 'i', tone: 'green' }],
            marks: [{ row: 1, from: 0, tone: 'red', style: 'ring' }],
            board: [{ label: 'cnt[l]', value: '2' }],
          },
          {
            hint: 'Spot 1, o: count 2. Shared. Keep walking.',
            pointers: [{ at: 1, label: 'i', tone: 'green' }],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { row: 1, from: 1, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'cnt[o]', value: '2' }],
          },
          {
            hint: 'Spot 2, v: count 1. Nobody else wears v. Stop: return 2!',
            pointers: [{ at: 2, label: 'i', tone: 'green' }],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'cnt[v]', value: '1', tone: 'green' },
              { label: 'return', value: '2', tone: 'green' },
            ],
            say: { text: 'spots 3 to 11 are never visited', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The kid at spot 2',
      tone: 'pink',
      body: [
        'The kid in the [[green|v]] shirt, at spot 2, is the first one-of-a-kind. The answer is **2**.',
        'If every count had been 2 or more, the second walk would reach the end without stopping, and the answer would be −1.',
      ],
      note: 'Answer: 2.',
      scene: {
        kind: 'array',
        headline: 'loveleetcode: v is the first unique',
        rows: [
          { label: 'shirts', values: shirts },
          { label: 'its count', values: perSpot, showIndex: false },
        ],
        frames: [
          {
            hint: 'Spot 2 holds v, the first letter with a count of exactly 1.',
            pointers: [{ at: 2, label: 'first', tone: 'green' }],
            marks: [
              { from: 2, tone: 'green', style: 'fill' },
              { from: 7, tone: 'faint', style: 'ring' },
              { from: 8, tone: 'faint', style: 'ring' },
              { from: 10, tone: 'faint', style: 'ring' },
            ],
            board: [{ label: 'answer', value: '2', tone: 'green' }],
            say: { text: 't, c, d are unique too, but later in line', tone: 'faint' },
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
        'The first loop is walk 1, filling the tally cnt. The second loop is walk 2, from the front, stopping at the first count of 1.',
      ],
      note: 'Reaching the end of walk 2 means every shirt was shared: return −1.',
      scene: {
        kind: 'code',
        code: 'func findFirstUniqueCharacter(s string) int {\n\tcnt := map[byte]int{}\n\tfor i := 0; i < len(s); i++ {\n\t\tcnt[s[i]]++\n\t}\n\tfor i := 0; i < len(s); i++ {\n\t\tif cnt[s[i]] == 1 {\n\t\t\treturn i\n\t\t}\n\t}\n\treturn -1\n}\n',
        notes: [
          {
            match: 'cnt := map[byte]int{}',
            note: 'the tally sheet: letter → shirts',
            tone: 'orange',
            role: 'setup',
            why: 'A shirt is only proven unique after the whole line is seen, so we need a full count first.',
          },
          {
            match: 'for i := 0; i < len(s); i++ {',
            note: 'walk 1: down the whole line',
            tone: 'orange',
            role: 'loop',
            why: 'Counting all 12 kids first stops an early l from looking unique before the second l shows up.',
          },
          {
            match: 'cnt[s[i]]++',
            note: 'walk 1: count every shirt',
            tone: 'orange',
            role: 'update',
            why: 'After all 12: l2 o2 v1 e4 t1 c1 d1.',
          },
          {
            match: 'for i := 0; i < len(s); i++ {',
            note: 'walk 2: back to the front',
            tone: 'green',
            role: 'loop',
            why: 'Walking in line order is what makes the answer the **first** unique kid, not just any.',
          },
          {
            match: 'if cnt[s[i]] == 1 {',
            note: 'walk 2: is this kid’s letter unique?',
            tone: 'green',
            role: 'lookup',
            why: 'l and o have count 2, then v has count [[green|1]]: nobody else wears v.',
          },
          {
            match: 'return i',
            note: 'first one found: its spot',
            tone: 'green',
            role: 'result',
            why: 'v stands at spot 2, so 2 comes back; t, c and d are unique too but later.',
          },
          {
            match: 'return -1',
            note: 'every letter was shared',
            tone: 'red',
            role: 'result',
            why: 'Reaching the end of walk 2 means no count was 1, and −1 says so.',
          },
        ],
        cost: {
          time: 'two walks down the line → O(n)',
          space: 'one count per different letter (at most 26) → O(1)',
        },
      },
    },
  ],
};

export default spec;
