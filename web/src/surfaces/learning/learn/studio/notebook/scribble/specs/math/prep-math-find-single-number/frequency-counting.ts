import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: nums = [4, 1, 2, 1, 2] → 4.
 * Trace of the frequency-map variant (run instrumented):
 *   pass 1: 4 count 0→1, 1 count 0→1, 2 count 0→1, 1 count 1→2, 2 count 1→2
 *           tally {4: 1, 1: 2, 2: 2} — 3 lines for 5 socks
 *   pass 2: Go walks the map in a shuffled order. Runs seen: "4 → return 4"
 *           and "2 (count 2, skip), 4 (count 1) → return 4". The walk draws
 *           the second run; the answer is 4 in every order.
 * Tally sizes: 2k − 1 socks → k lines (5 → 3, 101 → 51, 1,000,001 → 500,001).
 */

const nums = [4, 1, 2, 1, 2];
const blank3 = ['', '', ''];

const spec: ScribbleSpec = {
  itemId: 'prep-math-find-single-number',
  solution: {
    approachId: 'frequency-counting',
    label: 'Frequency counting',
    file: 'variants/frequency-map.go',
  },
  title: 'Find Single Number with a tally',
  kicker: 'Count every sock on a tally sheet, then find the line that says 1',
  steps: [
    {
      id: 'story',
      label: 'The sock drawer',
      title: 'Find the sock with no twin',
      tone: 'teal',
      body: [
        'A drawer holds five numbered socks: 4, 1, 2, 1, 2. Every number comes in a **pair**, except one lonely sock.',
        'Find the [[pink|lonely sock]]. Here it is 4. How can a program be sure?',
      ],
      note: 'Every other number shows up exactly twice. The lonely one shows up exactly once.',
      scene: {
        kind: 'story',
        headline: 'Which sock has no partner?',
        props: [
          { icon: 'box', label: 'Sock drawer', sub: '4 1 2 1 2', tone: 'orange', badge: '5' },
          { icon: 'magnifier', label: 'Tally them', sub: 'count each number', tone: 'blue' },
          { icon: 'gift', label: 'Lonely sock', sub: 'no twin', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: tally every number, then look for a count of 1.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'XOR it all, or keep a tally?',
      tone: 'pink',
      body: [
        'The main way XORs every sock into one number: twins cancel, and the lonely sock is what is left.',
        'This way is more direct: keep a [[green|tally]] with one line per different number, count every sock, then read off the line that says **1**.',
      ],
      note: 'Both take one pass over the socks. The tally needs a line for each of the k different numbers; XOR keeps one number.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the lonely sock',
        cards: [
          {
            title: 'XOR it all',
            lines: ['twins cancel out', 'one number kept', 'the main way'],
            value: 'O(1) room',
            tone: 'blue',
            icon: 'bulb',
          },
          {
            title: 'Tally sheet',
            lines: ['count each number', 'then find a count of 1', 'a line per number'],
            value: 'O(k) room',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow the tally sheet.',
      },
    },
    {
      id: 'tally',
      label: 'How a tally works',
      title: 'A missing line counts as 0',
      tone: 'purple',
      body: [
        'The tally is a Go **map**: number → count. frequencies[value]++ finds the number’s line and adds 1.',
        'A number with no line yet reads as [[purple|0]], so ++ simply starts its line at 1. A number seen twice ends at **2**.',
      ],
      note: 'Twins finish at 2. The lonely sock’s line stays at 1.',
      scene: {
        kind: 'array',
        headline: 'frequencies[1]++, twice',
        showIndex: false,
        rows: [
          { label: 'number', values: [''] },
          { label: 'count', values: [''] },
        ],
        frames: [
          {
            hint: 'An empty tally: no lines at all.',
            board: [{ label: 'lines', value: '0' }],
          },
          {
            hint: 'The first 1 arrives. It has no line, so its count reads 0.',
            values: [[1], [0]],
            marks: [{ row: 1, from: 0, tone: 'purple', style: 'ring' }],
            board: [{ label: 'count of 1', value: '0 (no line)', tone: 'purple' }],
          },
          {
            hint: '++ adds one: the line for 1 now says 1.',
            values: [[1], [1]],
            marks: [{ row: 1, from: 0, tone: 'blue', style: 'fill' }],
            board: [{ label: 'count of 1', value: '0 → 1', tone: 'blue' }],
          },
          {
            hint: 'The second 1 arrives: same line, 1 → 2. A twin always ends at 2.',
            values: [[1], [2]],
            marks: [{ row: 1, from: 0, tone: 'blue', style: 'fill' }],
            board: [{ label: 'count of 1', value: '1 → 2', tone: 'blue' }],
            say: { text: 'twins end at 2, the lonely sock at 1', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'count',
      label: 'Pass 1: count',
      title: 'Tally every sock',
      tone: 'blue',
      body: [
        'Pass one walks the socks left to right. Each sock finds its line on the tally (a new number gets a new line) and adds one to its count.',
      ],
      note: 'Five socks, three lines: k = 3 different numbers.',
      scene: {
        kind: 'array',
        headline: 'frequencies[value]++',
        showIndex: false,
        rows: [
          { label: 'socks', values: nums },
          { label: 'number', values: blank3 },
          { label: 'count', values: blank3 },
        ],
        frames: [
          {
            hint: 'Start: the tally is empty.',
            board: [{ label: 'lines', value: '0' }],
          },
          {
            hint: 'Sock 4: no line yet, so a new line starts. count 0 → 1.',
            values: [nums, [4, '', ''], [1, '', '']],
            pointers: [{ row: 0, at: 0, label: 'value', tone: 'blue' }],
            links: [{ from: [0, 0], to: [1, 0], tone: 'blue' }],
            board: [
              { label: 'count of 4', value: '0 → 1', tone: 'blue' },
              { label: 'lines', value: '1' },
            ],
          },
          {
            hint: 'Sock 1: also new. A second line, count 0 → 1.',
            values: [nums, [4, 1, ''], [1, 1, '']],
            pointers: [{ row: 0, at: 1, label: 'value', tone: 'blue' }],
            links: [{ from: [0, 1], to: [1, 1], tone: 'blue' }],
            board: [
              { label: 'count of 1', value: '0 → 1', tone: 'blue' },
              { label: 'lines', value: '2' },
            ],
          },
          {
            hint: 'Sock 2: new again. A third line, count 0 → 1.',
            values: [nums, [4, 1, 2], [1, 1, 1]],
            pointers: [{ row: 0, at: 2, label: 'value', tone: 'blue' }],
            links: [{ from: [0, 2], to: [1, 2], tone: 'blue' }],
            board: [
              { label: 'count of 2', value: '0 → 1', tone: 'blue' },
              { label: 'lines', value: '3' },
            ],
          },
          {
            hint: 'Sock 1 again: it already has a line. count 1 → 2.',
            values: [nums, [4, 1, 2], [1, 2, 1]],
            pointers: [{ row: 0, at: 3, label: 'value', tone: 'blue' }],
            links: [{ from: [0, 3], to: [1, 1], tone: 'orange' }],
            marks: [{ row: 2, from: 1, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'count of 1', value: '1 → 2', tone: 'orange' },
              { label: 'lines', value: '3' },
            ],
          },
          {
            hint: 'Sock 2 again: count 1 → 2. Every sock is on the tally.',
            values: [nums, [4, 1, 2], [1, 2, 2]],
            pointers: [{ row: 0, at: 4, label: 'value', tone: 'blue' }],
            links: [{ from: [0, 4], to: [1, 2], tone: 'orange' }],
            marks: [{ row: 2, from: 1, to: 2, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'count of 2', value: '1 → 2', tone: 'orange' },
              { label: 'lines', value: '3' },
            ],
            say: { text: 'pass one done: 4 → 1, 1 → 2, 2 → 2', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'scan',
      label: 'Pass 2: read',
      title: 'Find the line that says 1',
      tone: 'green',
      body: [
        'Pass two walks the **tally**, not the socks. The first line with count [[green|1]] is the lonely sock, and the code returns it at once.',
        'Go visits a map’s lines in a shuffled order, so the lines may be checked in any order. Only one line says 1, so the answer is always 4.',
      ],
      note: 'One run checked 2 first, then 4. Another went straight to 4. Same answer.',
      scene: {
        kind: 'array',
        headline: 'for value, count := range frequencies',
        showIndex: false,
        rows: [
          { label: 'number', values: [4, 1, 2] },
          { label: 'count', values: [1, 2, 2] },
        ],
        frames: [
          {
            hint: 'The finished tally: three lines. Go picks the order to read them in.',
            board: [{ label: 'lines', value: '3' }],
          },
          {
            hint: 'Say Go reads the line for 2 first: count 2, a pair. Skip it.',
            pointers: [{ row: 0, at: 2, label: 'check', tone: 'purple' }],
            marks: [{ row: 1, from: 2, tone: 'red', style: 'cross' }],
            board: [{ label: 'count of 2', value: '2 → skip', tone: 'red' }],
          },
          {
            hint: 'Next it reads the line for 4: count 1! Return 4 right away.',
            pointers: [{ row: 0, at: 0, label: 'check', tone: 'purple' }],
            marks: [
              { row: 1, from: 2, tone: 'faint', style: 'cross' },
              { row: 0, from: 0, tone: 'green', style: 'ring' },
              { row: 1, from: 0, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'count of 4', value: '1 → return', tone: 'green' },
              { label: 'not read', value: 'the line for 1' },
            ],
            say: { text: 'count == 1: the lonely sock is 4', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The lonely sock is 4',
      tone: 'pink',
      body: [
        'Both 1s and both 2s pushed their lines to 2. Only the 4 kept a count of 1, so the answer is [[green|4]].',
      ],
      scene: {
        kind: 'array',
        headline: 'Counts of 2 have a twin, a count of 1 does not',
        showIndex: false,
        rows: [{ label: 'socks', values: nums }],
        frames: [
          {
            hint: 'The pairs of 1s and 2s are crossed out. The 4 is the only sock counted once.',
            marks: [
              { from: 1, to: 4, tone: 'faint', style: 'cross' },
              { from: 0, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'answer', value: '4', tone: 'green' },
              { label: 'tally lines', value: '3' },
            ],
            say: { text: 'the line that says 1 is the lonely sock ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'room',
      label: 'The cost of room',
      title: 'The tally takes room',
      tone: 'orange',
      body: [
        'Every different number needs its own line, so the tally grows with the drawer: about half as many lines as socks, since almost every number comes twice.',
        'Each tally update is one map lookup, quick on average, so the time is **O(n) expected**. The room is [[orange|O(k)]] for k different numbers.',
      ],
      note: 'XOR finds the same sock while holding just one number.',
      scene: {
        kind: 'growth',
        headline: 'Lines on the tally sheet',
        rows: [
          { left: '5 socks', right: '3 lines' },
          { left: '101 socks', right: '51 lines' },
          { left: '1,000,001', right: '500,001 lines' },
        ],
        icon: 'scroll',
        mood: 'worried',
        footer: 'XOR: one number, however big the drawer.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'frequencies is the tally sheet. The first loop counts every sock; the second reads the lines and returns the one whose count is 1.',
      ],
      note: 'The final return 0 only runs if no line says 1, which a valid drawer never allows.',
      scene: {
        kind: 'code',
        code: 'func findSingleNumber(nums []int) int {\n\tfrequencies := map[int]int{}\n\tfor _, value := range nums {\n\t\tfrequencies[value]++\n\t}\n\tfor value, count := range frequencies {\n\t\tif count == 1 {\n\t\t\treturn value\n\t\t}\n\t}\n\treturn 0\n}',
        notes: [
          {
            match: 'frequencies := map[int]int{}',
            note: 'an empty tally sheet',
            tone: 'teal',
            role: 'setup',
            why: 'The tally needs a line per different number, k lines in all, where XOR keeps just one number.',
          },
          {
            match: 'for _, value := range nums',
            note: 'pass 1: every sock',
            tone: 'orange',
            role: 'loop',
            why: 'Every sock must be counted before anyone can tell which one has no twin.',
          },
          {
            match: 'frequencies[value]++',
            note: 'a missing line reads 0; add one',
            tone: 'blue',
            role: 'update',
            why: 'Go maps give 0 for a missing key, so the first 1 goes 0 → 1 with no check needed.',
          },
          {
            match: 'for value, count := range frequencies',
            note: 'pass 2: every line, any order',
            tone: 'purple',
            role: 'loop',
            why: 'Only 3 lines for 5 socks; Go walks them in a shuffled order, but just one line says 1.',
          },
          {
            match: 'if count == 1',
            note: 'counted once: no twin',
            tone: 'green',
            role: 'compare',
            why: 'Twins finish at 2, so the only line still at 1 is the lonely sock.',
          },
          {
            match: 'return value',
            note: 'the lonely sock',
            tone: 'pink',
            role: 'result',
            why: 'That line’s number is the answer: 4.',
          },
          {
            match: 'return 0',
            note: 'never reached on valid input',
            tone: 'red',
            role: 'result',
            why: 'Go needs a return after the loop; a valid drawer always has a line that says 1.',
          },
        ],
        cost: {
          time: 'one map update per sock → O(n) expected',
          space: 'a tally line per different number → O(k)',
        },
      },
    },
  ],
};

export default spec;
