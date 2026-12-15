import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "ADOBECODEBANC", t = "ABC" → "BANC".
 * Trace from the catalog solution (formed = how many of A, B, C are fully covered):
 *   r=0 A formed 1 · r=3 B formed 2 · r=5 C formed 3
 *     window ADOBEC (0..5) len 6 RECORD; drop A → formed 2, l = 1
 *   r=6..9 O D E B: have B = 2, formed 2
 *   r=10 A formed 3: windows DOBECODEBA 10, OBECODEBA 9, BECODEBA 8 (drop B, B still 1),
 *     ECODEBA 7, CODEBA 6 (not < 6, no record); drop C → formed 2, l = 6
 *   r=11 N · r=12 C formed 3: ODEBANC 7, DEBANC 6, EBANC 5 RECORD, BANC 4 RECORD;
 *     drop B → formed 2, l = 10. Loop ends. return s[9:13] = "BANC".
 */

const street = ['A', 'D', 'O', 'B', 'E', 'C', 'O', 'D', 'E', 'B', 'A', 'N', 'C'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-min-window-substring',
  title: 'How Minimum Window works',
  kicker: 'A street of 13 stalls, a shopping list A B C, and the shortest stroll',
  steps: [
    {
      id: 'story',
      label: 'The market street',
      title: 'The shortest stroll for your list',
      tone: 'teal',
      body: [
        'A street has 13 stalls in a row. Each stall sells one thing, written as a letter: **A D O B E C O D E B A N C**.',
        'Your list says **A, B, C**. Find the [[pink|shortest stretch]] of stalls side by side that sells everything on the list.',
      ],
      note: 'If the list said B twice, the stretch would need two B stalls. If two stretches tie, take the one further left.',
      scene: {
        kind: 'story',
        headline: 'Shortest stretch with A, B and C?',
        props: [
          {
            icon: 'building',
            label: 'Market street',
            sub: 'ADOBECODEBANC',
            tone: 'blue',
            badge: '13',
          },
          { icon: 'scroll', label: 'Shopping list', sub: 'A, B, C', tone: 'orange' },
          { icon: 'map', label: 'Shortest stroll', sub: 'stalls in a row', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Return the stretch itself, or "" if none works.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to look',
      title: 'Check every stretch?',
      tone: 'pink',
      body: [
        'The obvious way: try every start and every end, and check each stretch against the list. 13 stalls already make **91** stretches.',
        'The smart way: a [[teal|window]]. Push its right edge until the list is covered, then pull its left edge in while it stays covered. Repeat.',
      ],
      note: 'Each edge only ever moves right, so every stall is added once and dropped at most once.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the stroll',
        cards: [
          {
            title: 'Every stretch',
            lines: ['every start, every end', '13 stalls → 91 stretches', 'check each one'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Grow and shrink',
            lines: [
              'right edge: grow to cover',
              'left edge: shrink while ok',
              'one walk down the street',
            ],
            value: '1 pass',
            tone: 'green',
            icon: 'map',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'counts',
      label: 'Need and have',
      title: 'Count what the window holds',
      tone: 'orange',
      body: [
        'Write the list as [[orange|need]]: one A, one B, one C. As stalls join the window, count what it [[blue|has]].',
        'A third number, **formed**, says how many list items are fully covered. The list is done when formed = 3.',
      ],
      note: 'formed goes up when a count climbs to exactly its need, and down when it drops below it.',
      scene: {
        kind: 'array',
        headline: 'The list and the window’s basket',
        showIndex: false,
        rows: [
          { label: 'item', values: ['A', 'B', 'C'] },
          { label: 'need', values: [1, 1, 1] },
          { label: 'have', values: [1, 1, 0] },
        ],
        frames: [
          {
            hint: 'Window A D O B: has one A and one B, no C. formed = 2.',
            marks: [
              { row: 2, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 2, from: 2, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'formed', value: '2 of 3', tone: 'orange' }],
          },
          {
            hint: 'Later, window D O B E C O D E B A: two B’s. The extra B doesn’t add to formed.',
            values: [
              ['A', 'B', 'C'],
              [1, 1, 1],
              [1, 2, 1],
            ],
            marks: [{ row: 2, from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [{ label: 'formed', value: '3 of 3', tone: 'green' }],
          },
          {
            hint: 'Drop D, O and one B from the left: B is still 1, enough. formed stays 3.',
            values: [
              ['A', 'B', 'C'],
              [1, 1, 1],
              [1, 1, 1],
            ],
            marks: [{ row: 2, from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [{ label: 'formed', value: '3 of 3', tone: 'green' }],
            say: { text: 'a spare copy can leave without breaking the list', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'first-window',
      label: 'The first window',
      title: 'Grow until the list is covered',
      tone: 'green',
      body: [
        'The right edge [[green|r]] walks right, adding stalls. When formed hits 3, the window is a candidate: keep it if it is the shortest so far.',
        'Then the left edge [[blue|l]] drops stalls until something on the list goes missing.',
      ],
      note: 'The basket shows the window’s A, B and C counts.',
      scene: {
        kind: 'array',
        headline: 'Window from l to r',
        rows: [{ values: street }],
        frames: [
          {
            hint: 'Both edges start at stall 0. The basket is empty.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 0, label: 'r', tone: 'green' },
            ],
            strip: { label: 'basket', items: ['A:0', 'B:0', 'C:0'] },
            board: [
              { label: 'formed', value: '0 of 3' },
              { label: 'best', value: 'none yet', tone: 'pink' },
            ],
          },
          {
            hint: 'r adds A, D, O, B. A and B are covered: formed = 2.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 3, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'teal', style: 'bracket' },
              { from: 0, tone: 'green', style: 'ring' },
              { from: 3, tone: 'green', style: 'ring' },
            ],
            strip: { label: 'basket', items: ['A:1', 'B:1', 'C:0'] },
            board: [
              { label: 'formed', value: '2 of 3' },
              { label: 'best', value: 'none yet', tone: 'pink' },
            ],
          },
          {
            hint: 'r adds E, then C. formed = 3! A D O B E C, 6 stalls: the best so far.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 5, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 5, tone: 'teal', style: 'bracket' },
              { from: 0, to: 5, tone: 'pink', style: 'fill' },
            ],
            strip: { label: 'basket', items: ['A:1', 'B:1', 'C:1'] },
            board: [
              { label: 'formed', value: '3 of 3', tone: 'green' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
          {
            hint: 'l drops A. Now A is missing: formed = 2. Time to grow again.',
            pointers: [
              { at: 1, label: 'l', tone: 'blue' },
              { at: 5, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 1, to: 5, tone: 'teal', style: 'bracket' },
              { from: 0, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'basket', items: ['A:0', 'B:1', 'C:1'] },
            board: [
              { label: 'formed', value: '2 of 3' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'slide-on',
      label: 'Grow, shrink, repeat',
      title: 'Keep sliding down the street',
      tone: 'green',
      body: [
        'Same two moves, over and over: r grows until formed = 3, then l shrinks while formed stays 3, checking each window on the way.',
        'A window only becomes the best if it is **shorter**. A tie keeps the older, further-left one.',
      ],
      note: 'r reaches the last stall once. After that the loop ends.',
      scene: {
        kind: 'array',
        headline: 'Window from l to r',
        rows: [{ values: street }],
        frames: [
          {
            hint: 'r adds O, D, E, B. Two B’s now, but still no A: formed = 2.',
            pointers: [
              { at: 1, label: 'l', tone: 'blue' },
              { at: 9, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 1, to: 9, tone: 'teal', style: 'bracket' },
              { from: 0, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'basket', items: ['A:0', 'B:2', 'C:1'] },
            board: [
              { label: 'formed', value: '2 of 3' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
          {
            hint: 'r adds A at stall 10: formed = 3. But D…A is 10 stalls, longer than 6.',
            pointers: [
              { at: 1, label: 'l', tone: 'blue' },
              { at: 10, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 1, to: 10, tone: 'teal', style: 'bracket' },
              { from: 0, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'basket', items: ['A:1', 'B:2', 'C:1'] },
            board: [
              { label: 'formed', value: '3 of 3', tone: 'green' },
              { label: 'window', value: '10 stalls' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
          {
            hint: 'l drops D, O, B, E. The spare B can go. C O D E B A is 6: a tie, not shorter.',
            pointers: [
              { at: 5, label: 'l', tone: 'blue' },
              { at: 10, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 5, to: 10, tone: 'teal', style: 'bracket' },
              { from: 0, to: 4, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'basket', items: ['A:1', 'B:1', 'C:1'] },
            board: [
              { label: 'formed', value: '3 of 3', tone: 'green' },
              { label: 'window', value: '6 stalls' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
          {
            hint: 'l drops C. C is missing: formed = 2. Grow again.',
            pointers: [
              { at: 6, label: 'l', tone: 'blue' },
              { at: 10, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 6, to: 10, tone: 'teal', style: 'bracket' },
              { from: 0, to: 5, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'basket', items: ['A:1', 'B:1', 'C:0'] },
            board: [
              { label: 'formed', value: '2 of 3' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
          {
            hint: 'r adds N, then C at the last stall: formed = 3. O D E B A N C is 7 stalls.',
            pointers: [
              { at: 6, label: 'l', tone: 'blue' },
              { at: 12, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 6, to: 12, tone: 'teal', style: 'bracket' },
              { from: 0, to: 5, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'basket', items: ['A:1', 'B:1', 'C:1'] },
            board: [
              { label: 'formed', value: '3 of 3', tone: 'green' },
              { label: 'window', value: '7 stalls' },
              { label: 'best', value: 'ADOBEC (6)', tone: 'pink' },
            ],
          },
          {
            hint: 'l drops O and D. E B A N C is 5 stalls: a new best!',
            pointers: [
              { at: 8, label: 'l', tone: 'blue' },
              { at: 12, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 8, to: 12, tone: 'teal', style: 'bracket' },
              { from: 8, to: 12, tone: 'pink', style: 'fill' },
              { from: 0, to: 7, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'basket', items: ['A:1', 'B:1', 'C:1'] },
            board: [
              { label: 'formed', value: '3 of 3', tone: 'green' },
              { label: 'best', value: 'EBANC (5)', tone: 'pink' },
            ],
          },
          {
            hint: 'l drops E. B A N C is 4 stalls: a new best!',
            pointers: [
              { at: 9, label: 'l', tone: 'blue' },
              { at: 12, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 9, to: 12, tone: 'teal', style: 'bracket' },
              { from: 9, to: 12, tone: 'pink', style: 'fill' },
              { from: 0, to: 8, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'basket', items: ['A:1', 'B:1', 'C:1'] },
            board: [
              { label: 'formed', value: '3 of 3', tone: 'green' },
              { label: 'best', value: 'BANC (4)', tone: 'pink' },
            ],
          },
          {
            hint: 'l drops B. B is missing: formed = 2. r is at the last stall, so the walk ends.',
            pointers: [
              { at: 10, label: 'l', tone: 'blue' },
              { at: 12, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 10, to: 12, tone: 'teal', style: 'bracket' },
              { from: 0, to: 9, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'basket', items: ['A:1', 'B:0', 'C:1'] },
            board: [
              { label: 'formed', value: '2 of 3' },
              { label: 'best', value: 'BANC (4)', tone: 'pink' },
            ],
            say: { text: 'r is at the last stall: the walk is over', tone: 'faint' },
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
        'The best window starts at stall **9** and is **4** stalls long: [[pink|B A N C]].',
        'It holds one A, one B and one C, and no shorter stretch of the street does.',
      ],
      note: 'Answer: "BANC".',
      scene: {
        kind: 'array',
        headline: 'Stalls 9 to 12',
        rows: [{ values: street }],
        frames: [
          {
            hint: 'B A N C: every item on the list, in just 4 stalls.',
            marks: [
              { from: 9, to: 12, tone: 'pink', style: 'fill' },
              { from: 9, to: 12, tone: 'pink', style: 'bracket' },
              { from: 0, to: 5, tone: 'faint', style: 'bracket' },
            ],
            board: [
              { label: 'first try', value: 'ADOBEC (6)' },
              { label: 'answer', value: 'BANC (4)', tone: 'pink' },
            ],
            say: { text: 'bestL = 9, bestLen = 4 → s[9 : 13]', tone: 'pink' },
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
        'need is the shopping list, have is the basket, formed counts the covered items. The outer loop is r growing; the inner loop is l shrinking.',
      ],
      note: 'bestLen starts as the biggest int, so “still that big” means no window ever covered the list.',
      scene: {
        kind: 'code',
        code: 'func minWindowSubstring(s, t string) string {\n\tif len(t) == 0 {\n\t\treturn ""\n\t}\n\tneed := map[byte]int{}\n\tfor i := 0; i < len(t); i++ {\n\t\tneed[t[i]]++\n\t}\n\trequired := len(need)\n\tformed := 0\n\thave := map[byte]int{}\n\tl, bestL, bestLen := 0, 0, int(^uint(0)>>1)\n\tfor r := 0; r < len(s); r++ {\n\t\tc := s[r]\n\t\thave[c]++\n\t\tif cnt, ok := need[c]; ok && have[c] == cnt {\n\t\t\tformed++\n\t\t}\n\t\tfor formed == required && l <= r {\n\t\t\tif r-l+1 < bestLen {\n\t\t\t\tbestLen = r - l + 1\n\t\t\t\tbestL = l\n\t\t\t}\n\t\t\tleft := s[l]\n\t\t\thave[left]--\n\t\t\tif cnt, ok := need[left]; ok && have[left] < cnt {\n\t\t\t\tformed--\n\t\t\t}\n\t\t\tl++\n\t\t}\n\t}\n\tif bestLen == int(^uint(0)>>1) {\n\t\treturn ""\n\t}\n\treturn s[bestL : bestL+bestLen]\n}\n',
        notes: [
          {
            match: 'if len(t) == 0 {',
            note: 'empty list? nothing to find',
            tone: 'red',
            role: 'guard',
            why: 'With no items on the list there is no stretch worth reporting.',
          },
          {
            match: 'return ""',
            note: 'empty list: empty stretch',
            tone: 'red',
            role: 'result',
            why: 'The empty string is the answer when the list asks for nothing.',
          },
          {
            match: 'need := map[byte]int{}',
            note: 'the shopping list as counts',
            tone: 'orange',
            role: 'setup',
            why: 'Counting the list handles repeats: a list with two B needs two B stalls.',
          },
          {
            match: 'for i := 0; i < len(t); i++ {',
            note: 'read the shopping list',
            tone: 'orange',
            role: 'loop',
            why: 'Every letter of t adds to [[orange|need]] once.',
          },
          {
            match: 'need[t[i]]++',
            note: 'the shopping list: how many of each',
            tone: 'orange',
            role: 'update',
            why: 'For ABC the list ends as one A, one B, one C.',
          },
          {
            match: 'required := len(need)',
            note: 'different items on the list (3)',
            tone: 'orange',
            role: 'setup',
            why: 'The window is good when all 3 different items are fully covered.',
          },
          {
            match: 'formed := 0',
            note: 'no item covered yet',
            tone: 'green',
            role: 'setup',
            why: 'formed counts covered items, so we check one number instead of the whole basket.',
          },
          {
            match: 'have := map[byte]int{}',
            note: 'the basket starts empty',
            tone: 'blue',
            role: 'setup',
            why: '[[blue|have]] counts what the window holds right now.',
          },
          {
            match: 'l, bestL, bestLen := 0, 0, int(^uint(0)>>1)',
            note: 'left edge, best start, best length',
            tone: 'pink',
            role: 'setup',
            why: 'bestLen starts as the biggest int, so any real window beats it.',
          },
          {
            match: 'for r := 0; r < len(s); r++ {',
            note: 'right edge walks the street',
            tone: 'green',
            role: 'loop',
            why: 'Each stall is added once as r moves right.',
          },
          {
            match: 'c := s[r]',
            note: 'the stall that just joined',
            tone: 'green',
            role: 'setup',
            why: 'Naming the new stall keeps the basket and list lookups short.',
          },
          {
            match: 'have[c]++',
            note: 'r adds a stall to the basket',
            tone: 'green',
            role: 'update',
            why: 'The window now holds one more of this letter.',
          },
          {
            match: 'if cnt, ok := need[c]; ok && have[c] == cnt {',
            note: 'this item just became covered',
            tone: 'green',
            role: 'compare',
            why: 'Only reaching the need exactly counts, so a second B (r = 9) does not bump formed again.',
          },
          {
            match: 'formed++',
            note: 'one more list item covered',
            tone: 'green',
            role: 'update',
            why: 'At r = 5 (the C) formed hits 3: ADOBEC covers the list.',
          },
          {
            match: 'for formed == required && l <= r {',
            note: 'list covered: shrink from the left',
            tone: 'blue',
            role: 'loop',
            why: 'While the window still covers A, B, C we try smaller windows by dropping stalls.',
          },
          {
            match: 'if r-l+1 < bestLen {',
            note: 'shorter than the best? keep it',
            tone: 'pink',
            role: 'compare',
            why: 'Strictly shorter only: CODEBA (6) ties ADOBEC and keeps the older one.',
          },
          {
            match: 'bestLen = r - l + 1',
            note: 'new best length',
            tone: 'pink',
            role: 'update',
            why: 'The best shrinks 6 → 5 → 4 as the window closes in on BANC.',
          },
          {
            match: 'bestL = l',
            note: 'new best start',
            tone: 'pink',
            role: 'update',
            why: 'The last record starts at stall 9.',
          },
          {
            match: 'left := s[l]',
            note: 'the stall about to leave',
            tone: 'blue',
            role: 'setup',
            why: 'We look at the leftmost stall before dropping it.',
          },
          {
            match: 'have[left]--',
            note: 'drop it from the basket',
            tone: 'blue',
            role: 'update',
            why: 'The window gets one stall shorter on the left.',
          },
          {
            match: 'if cnt, ok := need[left]; ok && have[left] < cnt {',
            note: 'dropped a needed one: not covered',
            tone: 'red',
            role: 'compare',
            why: 'Dropping the only A (or C, or B) breaks the list; dropping a spare B does not.',
          },
          {
            match: 'formed--',
            note: 'one list item now missing',
            tone: 'red',
            role: 'update',
            why: 'formed < 3 ends the shrinking, and r must grow again.',
          },
          {
            match: 'l++',
            note: 'left edge steps right',
            tone: 'blue',
            role: 'move',
            why: 'l only moves right, so every stall is dropped at most once.',
          },
          {
            match: 'if bestLen == int(^uint(0)>>1) {',
            note: 'never covered the list?',
            tone: 'red',
            role: 'guard',
            why: 'bestLen still at the biggest int means no window ever held A, B and C.',
          },
          {
            match: 'return ""',
            note: 'no stretch works: empty',
            tone: 'red',
            role: 'result',
            why: 'The empty string says the street cannot fill this list.',
          },
          {
            match: 'return s[bestL : bestL+bestLen]',
            note: 'cut the best stretch out',
            tone: 'pink',
            role: 'result',
            why: 'Start 9, length 4 gives s[9:13] = **BANC**.',
          },
        ],
        cost: {
          time: 'each stall added once, dropped once → O(|s| + |t|)',
          space: 'counts for the different letters → O(alphabet)',
        },
      },
    },
  ],
};

export default spec;
