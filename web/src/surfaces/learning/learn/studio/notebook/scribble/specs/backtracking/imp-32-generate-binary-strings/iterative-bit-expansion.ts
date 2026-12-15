import type { ArrayFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: n = 3 → 000, 001, 010, 011, 100, 101, 110, 111 (Go output, same order).
 * Instrumented trace (each round copies every prefix twice, + "0" then + "1"):
 *   start   [""]
 *   round 1 "" → 0, 1                               → [0 1]
 *   round 2 0 → 00, 01; 1 → 10, 11                  → [00 01 10 11]
 *   round 3 00 → 000, 001; 01 → 010, 011; 10 → 100, 101; 11 → 110, 111 → 8 strings
 * n = 0 → [""]: the loop never runs.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '""', x: 50, y: 0 },
    { id: '0', x: 27, y: 33 },
    { id: '1', x: 80, y: 33 },
    { id: '00', x: 12, y: 66 },
    { id: '01', x: 42, y: 66 },
    { id: '10', x: 68, y: 66 },
    { id: '11', x: 92, y: 66 },
    { id: '000', x: 4, y: 100 },
    { id: '001', x: 20, y: 100 },
    { id: '010', x: 36, y: 100 },
    { id: '011', x: 52, y: 100 },
  ],
  edges: [
    { from: '""', to: '0', weight: '+0' },
    { from: '""', to: '1', weight: '+1' },
    { from: '0', to: '00', weight: '+0' },
    { from: '0', to: '01', weight: '+1' },
    { from: '1', to: '10', weight: '+0' },
    { from: '1', to: '11', weight: '+1' },
    { from: '00', to: '000', weight: '+0' },
    { from: '00', to: '001', weight: '+1' },
    { from: '01', to: '010', weight: '+0' },
    { from: '01', to: '011', weight: '+1' },
  ],
};

const level1 = ['0', '1'];
const level2 = ['00', '01', '10', '11'];
const level3 = ['000', '001', '010', '011'];

const _ = '';
const len1 = ['0', '1'];
const len2 = ['00', '01', '10', '11'];
const all8 = ['000', '001', '010', '011', '100', '101', '110', '111'];
const upTo = (list: string[], k: number) => list.map((s, i) => (i < k ? s : _));

type Link = NonNullable<ArrayFrame['links']>[number];
/** Prefix `at` in row `row` makes the two boxes 2·at and 2·at + 1 of the next row. */
const twice = (row: number, at: number): Link[] => [
  { from: [row, at], to: [row + 1, 2 * at], tone: 'blue', label: '+0' },
  { from: [row, at], to: [row + 1, 2 * at + 1], tone: 'orange', label: '+1' },
];

const copy = (
  row: number,
  at: number,
  values: string[][],
  prefix: string,
  made: string,
  size: number,
  hint: string,
): ArrayFrame => ({
  hint,
  values,
  marks: [{ row, from: at, tone: 'purple', style: 'ring' }],
  links: twice(row, at),
  board: [
    { label: 'prefix', value: prefix, tone: 'purple' },
    { label: 'makes', value: made, tone: 'green' },
    { label: 'next size', value: String(size), tone: 'blue' },
  ],
});

const spec: ScribbleSpec = {
  itemId: 'imp-32-generate-binary-strings',
  solution: {
    approachId: 'iterative-bit-expansion',
    label: 'Iterative bit expansion',
    file: 'variants/iterative-bit-expansion.go',
  },
  title: 'Binary Strings, a round at a time',
  kicker: 'Start with nothing, then copy the whole list twice for every switch',
  steps: [
    {
      id: 'story',
      label: 'The switches',
      title: 'Every way to set three switches',
      tone: 'teal',
      body: [
        'A panel has **3** light switches in a row. Each one is [[blue|0]] (off) or [[orange|1]] (on).',
        'Write down **every** pattern the panel can show, like 010 or 111. No pattern twice, none missing.',
      ],
      note: 'The puzzle calls the number of switches n. Here n = 3.',
      scene: {
        kind: 'story',
        headline: 'List every on/off pattern',
        props: [
          {
            icon: 'bulb',
            label: 'Three switches',
            sub: 'each 0 or 1',
            tone: 'orange',
            badge: 'n=3',
          },
          { icon: 'scroll', label: 'Pattern list', sub: '000 … 111', tone: 'blue' },
        ],
        arrows: [{ from: 0, to: 1, label: 'write all', tone: 'faint', dashed: true }],
        footer: 'This time: grow the whole list, one switch per round.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One pattern at a time, or all at once?',
      tone: 'pink',
      body: [
        'The main way finishes **one pattern at a time**: it forks 0 or 1 at each slot, goes all the way down, saves, and backs up. That needs a function that calls itself.',
        'This way needs no recursion. It keeps [[green|a list of every pattern so far]], and each round copies the whole list twice: once with a 0 on the end, once with a 1.',
      ],
      note: 'Both write the same 8 patterns, so neither is faster. The difference is the order the work is done in.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to list every pattern',
        cards: [
          {
            title: 'Fork and recurse',
            lines: ['one pattern at a time', 'down a branch, back up', 'the main way'],
            value: 'O(n·2ⁿ)',
            tone: 'blue',
            icon: 'tree',
          },
          {
            title: 'Double the list',
            lines: ['all patterns together', 'each round: copy twice', 'a plain loop'],
            value: 'O(n·2ⁿ)',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow the doubling list.',
      },
    },
    {
      id: 'levels',
      label: 'Row by row',
      title: 'One round = one row of the tree',
      tone: 'orange',
      body: [
        'Draw the main way’s fork tree: each slot forks into + 0 and + 1. The main way walks it **down**, one branch at a time.',
        'This way builds it [[orange|row by row]]: round 1 makes the whole first row, round 2 the whole second row, and so on. After 3 rounds the bottom row is the answer.',
      ],
      note: 'To keep the page tidy, only the 0 side’s bottom row is drawn. The 1 side has 4 more.',
      scene: {
        ...tree,
        headline: 'Each round adds a whole row',
        frames: [
          {
            hint: 'Before any round, the list holds one empty string, "".',
            nodes: { '""': 'current' },
            hide: [...level1, ...level2, ...level3],
            board: [{ label: 'list', value: '1 string', tone: 'blue' }],
          },
          {
            hint: 'Round 1: "" is copied twice, + 0 and + 1. The list is now 0, 1.',
            nodes: { '""': 'visited', '0': 'frontier', '1': 'frontier' },
            hide: [...level2, ...level3],
            edges: [
              { from: '""', to: '0', tone: 'orange', style: 'bold' },
              { from: '""', to: '1', tone: 'orange', style: 'bold' },
            ],
            board: [{ label: 'list', value: '2 strings', tone: 'blue' }],
          },
          {
            hint: 'Round 2: both are copied twice. 00, 01, 10, 11: a whole row at once.',
            nodes: {
              '""': 'visited',
              '0': 'visited',
              '1': 'visited',
              '00': 'frontier',
              '01': 'frontier',
              '10': 'frontier',
              '11': 'frontier',
            },
            hide: level3,
            edges: [
              { from: '0', to: '00', tone: 'orange', style: 'bold' },
              { from: '0', to: '01', tone: 'orange', style: 'bold' },
              { from: '1', to: '10', tone: 'orange', style: 'bold' },
              { from: '1', to: '11', tone: 'orange', style: 'bold' },
            ],
            board: [{ label: 'list', value: '4 strings', tone: 'blue' }],
          },
          {
            hint: 'Round 3: 8 strings. The 0 side’s 4 are drawn; 10 and 11 make 2 more each.',
            nodes: {
              '""': 'visited',
              '0': 'visited',
              '1': 'visited',
              '00': 'visited',
              '01': 'visited',
              '10': 'visited',
              '11': 'visited',
              '000': 'done',
              '001': 'done',
              '010': 'done',
              '011': 'done',
            },
            tags: { '10': '+2', '11': '+2' },
            edges: [
              { from: '00', to: '000', tone: 'orange', style: 'bold' },
              { from: '00', to: '001', tone: 'orange', style: 'bold' },
              { from: '01', to: '010', tone: 'orange', style: 'bold' },
              { from: '01', to: '011', tone: 'orange', style: 'bold' },
            ],
            board: [{ label: 'list', value: '8 strings', tone: 'green' }],
            say: { text: 'one whole row per round', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Copy twice',
      title: 'Copy every prefix twice',
      tone: 'green',
      body: [
        'Each row of boxes is one round’s list. The [[purple|ringed]] prefix is being copied: its left child gets a [[blue|0]] on the end, its right child a [[orange|1]].',
        'Prefixes are copied in list order, so the new list comes out in counting order too.',
      ],
      note: 'When a round ends, its list replaces the old one. Only the newest list is kept.',
      scene: {
        kind: 'array',
        headline: 'strings → next, three rounds',
        rows: [
          { label: 'length 1', values: [_, _], showIndex: false },
          { label: 'length 2', values: [_, _, _, _], showIndex: false },
          { label: 'length 3', values: [_, _, _, _, _, _, _, _], showIndex: false },
        ],
        frames: [
          {
            hint: 'strings starts as one empty string "", so every row is still blank.',
            board: [{ label: 'strings', value: '[""]', tone: 'purple' }],
          },
          {
            hint: 'Round 1 copies "" twice: 0 and 1. Round 1 is done: 2 strings.',
            values: [len1, upTo(len2, 0), upTo(all8, 0)],
            marks: [{ row: 0, from: 0, to: 1, tone: 'green', style: 'done' }],
            board: [
              { label: 'prefix', value: '""', tone: 'purple' },
              { label: 'makes', value: '0, 1', tone: 'green' },
              { label: 'next size', value: '2', tone: 'blue' },
            ],
          },
          copy(
            0,
            0,
            [len1, upTo(len2, 2), upTo(all8, 0)],
            '0',
            '00, 01',
            2,
            'Round 2. Prefix 0 → 00 and 01.',
          ),
          {
            ...copy(
              0,
              1,
              [len1, len2, upTo(all8, 0)],
              '1',
              '10, 11',
              4,
              'Prefix 1 → 10 and 11. Round 2 is done: 4 strings.',
            ),
            marks: [
              { row: 0, from: 1, tone: 'purple', style: 'ring' },
              { row: 1, from: 0, to: 3, tone: 'green', style: 'done' },
            ],
          },
          copy(
            1,
            0,
            [len1, len2, upTo(all8, 2)],
            '00',
            '000, 001',
            2,
            'Round 3. Prefix 00 → 000 and 001.',
          ),
          copy(1, 1, [len1, len2, upTo(all8, 4)], '01', '010, 011', 4, 'Prefix 01 → 010 and 011.'),
          copy(1, 2, [len1, len2, upTo(all8, 6)], '10', '100, 101', 6, 'Prefix 10 → 100 and 101.'),
          {
            ...copy(
              1,
              3,
              [len1, len2, all8],
              '11',
              '110, 111',
              8,
              'Prefix 11 → 110 and 111. Round 3 is done: 8 strings.',
            ),
            marks: [
              { row: 1, from: 3, tone: 'purple', style: 'ring' },
              { row: 2, from: 0, to: 7, tone: 'green', style: 'done' },
            ],
          },
          {
            hint: 'length reached n = 3, so the loop stops. The last list is the answer.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 3, tone: 'faint', style: 'cross' },
              { row: 2, from: 0, to: 7, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'strings', value: '8 = 2 × 2 × 2', tone: 'green' }],
            say: { text: 'older lists were thrown away', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'All eight patterns',
      tone: 'pink',
      body: [
        'The list comes out in counting order: [[pink|000, 001, 010, 011, 100, 101, 110, 111]] — the same order as the main way.',
        'The first half grew from 0 and the second half from 1.',
      ],
      note: 'Answer for n = 3: those 8 strings, in any order.',
      scene: {
        kind: 'array',
        headline: 'n = 3 gives 8 strings',
        rows: [{ label: 'answer', values: all8 }],
        frames: [
          {
            hint: 'Eight strings, each 3 digits long, none repeated.',
            marks: [{ row: 0, from: 0, to: 7, tone: 'green', style: 'done' }],
            board: [{ label: 'count', value: '8 = 2 × 2 × 2', tone: 'pink' }],
          },
          {
            hint: 'Left half: the copies of 0. Right half: the copies of 1.',
            marks: [
              { row: 0, from: 0, to: 3, tone: 'blue', style: 'bracket' },
              { row: 0, from: 4, to: 7, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'start 0', value: '4', tone: 'blue' },
              { label: 'start 1', value: '4', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'memory',
      label: 'What is kept',
      title: 'What each way keeps in memory',
      tone: 'purple',
      body: [
        'The main way holds one half-built pattern and a stack of calls, n deep, plus the saved list.',
        'This way holds no call stack, but during the last round it holds [[purple|two lists]]: the old one (4 strings) and the new one (8). Both ways end up storing all 2ⁿ answers anyway.',
      ],
      note: 'next is made with room for exactly twice the old list, so it never has to grow.',
      scene: {
        kind: 'cards',
        headline: 'During the last round',
        cards: [
          {
            title: 'Fork and recurse',
            lines: ['one path being built', 'n calls deep', 'plus the saved list'],
            tone: 'blue',
            icon: 'tree',
          },
          {
            title: 'Double the list',
            lines: ['old list + new list', 'here: 4 + 8 strings', 'no call stack'],
            tone: 'green',
            icon: 'scroll',
            wins: true,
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
        'strings is the current list and next is the list being built. Each pass of the outer loop is one round: one more switch on every pattern.',
      ],
      note: 'With n = 0 the loop never runs, so the answer is one empty string.',
      scene: {
        kind: 'code',
        code: 'func genBinStrings(n int) []string {\n\tstrings := []string{""}\n\tfor length := 0; length < n; length++ {\n\t\tnext := make([]string, 0, len(strings)*2)\n\t\tfor _, prefix := range strings {\n\t\t\tnext = append(next, prefix+"0", prefix+"1")\n\t\t}\n\t\tstrings = next\n\t}\n\treturn strings\n}',
        notes: [
          {
            match: 'strings := []string{""}',
            note: 'start: one empty string',
            tone: 'orange',
            role: 'setup',
            why: 'One empty pattern is the seed: each round doubles it, and n = 0 returns just this.',
          },
          {
            match: 'for length := 0; length < n',
            note: 'one round per switch',
            tone: 'pink',
            role: 'loop',
            why: 'Each round adds one switch to every pattern, so 3 rounds give 3-digit patterns.',
          },
          {
            match: 'next := make([]string, 0, len(strings)*2)',
            note: 'room for twice as many',
            tone: 'blue',
            role: 'setup',
            why: 'Every pattern turns into exactly two, so the size is known ahead of time.',
          },
          {
            match: 'for _, prefix := range strings',
            note: 'every pattern from the last round',
            tone: 'purple',
            role: 'loop',
            why: 'The whole list is kept in memory instead of on a call stack: [0 1] in round 2.',
          },
          {
            match: 'next = append(next, prefix+"0", prefix+"1")',
            note: 'copy it twice: + 0, then + 1',
            tone: 'green',
            role: 'push',
            why: '0 → 00, 01. Adding 0 before 1 keeps the list in counting order.',
          },
          {
            match: 'strings = next',
            note: 'the new list replaces the old',
            tone: 'teal',
            role: 'update',
            why: 'The old, shorter patterns are no longer needed once they have been copied.',
          },
          {
            match: 'return strings',
            note: 'after n rounds: all 2ⁿ patterns',
            tone: 'green',
            role: 'result',
            why: '8 patterns for n = 3: 000 to 111, in counting order.',
          },
        ],
        cost: {
          time: 'round k writes 2ᵏ strings of k digits → O(n · 2ⁿ)',
          space: 'the last two lists, 2ⁿ + 2ⁿ⁻¹ strings → O(n · 2ⁿ)',
        },
      },
    },
  ],
};

export default spec;
