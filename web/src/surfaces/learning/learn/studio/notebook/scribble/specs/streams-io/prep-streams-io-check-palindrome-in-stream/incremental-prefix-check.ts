import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the stream r, a, c, e, c, a, r → true (the main explainer's example).
 * Instrumented Go: every letter() appends, then checks the whole tray from both ends:
 *   letter(r) "r"       → true  (0 checks: one tile has no pair)
 *   letter(a) "ra"      → false (r ≠ a, 1 check)
 *   letter(c) "rac"     → false (r ≠ c, 1)   letter(e) "race"   → false (r ≠ e, 1)
 *   letter(c) "racec"   → false (r ≠ c, 1)   letter(a) "raceca" → false (r ≠ a, 1)
 *   letter(r) "racecar" → true  (r = r, a = a, c = c: 3 checks)
 *   checkPalindromeInStream then checks the full tray once more: true (3 checks).
 *   8 checks inside letter(), 11 in all.
 * Worst case, all one letter ("aaaa…"), counted by the Go code: 7 tiles → 12 checks,
 * 1,000 → 250,000 (= ⌊n/2⌋·⌈n/2⌉; 1 million → 250 billion by that formula).
 */

const _ = '';
const word = ['r', 'a', 'c', 'e', 'c', 'a', 'r'];
const upTo = (n: number) => word.map((ch, i) => (i < n ? ch : _));

const board = (ch: string, gives: boolean, checks: number) => [
  { label: 'call', value: `letter('${ch}')`, tone: 'blue' as const },
  { label: 'gives', value: String(gives), tone: gives ? ('green' as const) : ('red' as const) },
  { label: 'checks', value: String(checks) },
];

/** letter(word[n-1]) on a tray of n tiles whose first pair, r against the last tile, differs. */
const miss = (n: number): ArrayFrame => {
  const last = word[n - 1] ?? '';
  return {
    hint: `letter('${last}'): tray is ${word.slice(0, n).join('')}. Fingers on r and ${last}: they differ, so false.`,
    values: [upTo(n)],
    pointers: [
      { at: 0, label: 'left', tone: 'blue' },
      { at: n - 1, label: 'right', tone: 'orange' },
    ],
    hops: [{ from: 0, to: n - 1, tone: 'red', label: `r ≠ ${last}`, both: true }],
    marks: [
      { from: 0, tone: 'red', style: 'ring' },
      { from: n - 1, tone: 'red', style: 'ring' },
    ],
    board: board(last, false, 1),
  };
};

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-check-palindrome-in-stream',
  solution: {
    approachId: 'incremental-prefix-check',
    label: 'Incremental prefix check',
    file: 'variants/incremental-prefix-check.go',
  },
  title: 'Palindrome Stream, checked every tile',
  kicker: 'After every new tile, sweep the whole tray again: is it a palindrome so far?',
  steps: [
    {
      id: 'story',
      label: 'Letters on a belt',
      title: 'Does it read the same both ways?',
      tone: 'teal',
      body: [
        'Letter tiles roll in on a belt, one at a time: [[teal|r, a, c, e, c, a, r]]. You never see them all at once while they arrive.',
        'When the belt stops, say whether the whole word reads the **same forwards and backwards**. Letters must match exactly: A and a are different.',
      ],
      note: 'A word that reads the same both ways is a palindrome: racecar, level, noon.',
      scene: {
        kind: 'story',
        headline: 'Seven tiles, then: palindrome or not?',
        props: [
          { icon: 'roller', label: 'Belt', sub: 'one tile at a time', tone: 'teal', badge: '7' },
          { icon: 'box', label: 'Tray', sub: 'keeps every tile', tone: 'orange' },
          { icon: 'scale', label: 'Same both ways?', sub: 'true or false', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'letter(c)', tone: 'faint' },
          { from: 1, to: 2, label: 'check', tone: 'faint', dashed: true },
        ],
        footer: 'This time the tray is checked after every single tile.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Check once, or after every tile?',
      tone: 'pink',
      body: [
        'The main way keeps every tile and lets two fingers sweep the tray **once**, when the belt stops.',
        'This way, letter(c) does more: it adds the tile, then [[pink|sweeps the whole tray at once]] and answers whether the tiles so far make a palindrome. You get an answer after every tile, but each sweep starts from scratch.',
      ],
      note: 'Every sweep can cost up to half the tray, so n tiles can cost about n × n ÷ 4 checks in all.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to use the two fingers',
        cards: [
          {
            title: 'Check at the end',
            lines: ['keep every tile', 'one sweep, belt stopped', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'clock',
          },
          {
            title: 'Check every tile',
            lines: [
              'add a tile, then sweep',
              'the whole tray, each time',
              'an answer after each tile',
            ],
            value: 'O(n²)',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'Here we follow the sweep after every tile.',
      },
    },
    {
      id: 'idea',
      label: 'So far',
      title: 'The answer can flip back to true',
      tone: 'orange',
      body: [
        'After three tiles the tray reads **rac**: r and c differ, so not a palindrome. But four tiles later it reads **racecar**, and the answer is [[green|true]] again.',
        'An old answer tells us nothing about the next one, so every press sweeps the [[orange|whole tray]] again, from both ends.',
      ],
      note: 'Each sweep stops at the first pair that differs, so a miss on the outer pair is cheap.',
      scene: {
        kind: 'array',
        headline: 'The tray so far',
        rows: [{ label: 'tray', values: upTo(3) }],
        frames: [
          {
            hint: 'Three tiles in: r, a, c. The outer pair is r and c. Different, so false.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 2, tone: 'red', label: 'r ≠ c', both: true }],
            board: [{ label: 'so far', value: 'rac: false', tone: 'red' }],
          },
          {
            hint: 'Seven tiles in: the outer pair is r and r again. Sweep the whole tray anew.',
            values: [upTo(7)],
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 6, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 6, tone: 'green', label: 'r = r', both: true }],
            board: [{ label: 'so far', value: 'racecar: true', tone: 'green' }],
            say: { text: 'no shortcut from the old answer: sweep again', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Seven presses',
      title: 'letter(c) adds, then sweeps',
      tone: 'green',
      body: [
        'Watch each press: one new tile lands at the end, then [[blue|left]] and [[orange|right]] start at the two ends of the tray as it is right now.',
        'The first press has nothing to compare and the next five stop after one check. The seventh, racecar, walks all the way to the middle.',
      ],
      note: 'checks counts the pairs compared during that one press.',
      scene: {
        kind: 'array',
        headline: 'Each letter() press answers right away',
        rows: [{ label: 'tray', values: upTo(0) }],
        frames: [
          {
            hint: 'An empty tray waits for the belt.',
            board: [{ label: 'checks', value: '0' }],
          },
          {
            hint: "letter('r'): one tile. left and right both sit on it: no pair to compare, so true.",
            values: [upTo(1)],
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 0, label: 'right', tone: 'orange' },
            ],
            marks: [{ from: 0, tone: 'green', style: 'ring' }],
            board: board('r', true, 0),
          },
          miss(2),
          miss(3),
          miss(4),
          miss(5),
          miss(6),
          {
            hint: "letter('r'): tray is racecar. Fingers on slots 0 and 6: r and r match. Step inward.",
            values: [upTo(7)],
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 6, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 6, tone: 'green', label: 'r = r', both: true }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 6, tone: 'green', style: 'done' },
            ],
            board: board('r', true, 1),
          },
          {
            hint: 'Slots 1 and 5: a and a match. Step inward.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 5, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 1, to: 5, tone: 'green', label: 'a = a', both: true }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 5, to: 6, tone: 'green', style: 'done' },
            ],
            board: board('r', true, 2),
          },
          {
            hint: 'Slots 2 and 4: c and c match. Step inward.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 2, to: 4, tone: 'green', label: 'c = c', both: true }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 4, to: 6, tone: 'green', style: 'done' },
            ],
            board: board('r', true, 3),
          },
          {
            hint: 'The fingers meet on e at slot 3. Every pair matched, so this press says true.',
            pointers: [
              { at: 3, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, tone: 'purple', style: 'ring' },
              { from: 4, to: 6, tone: 'green', style: 'done' },
            ],
            board: board('r', true, 3),
            say: { text: 'racecar so far → true', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'racecar: true',
      tone: 'pink',
      body: [
        'Seven presses gave true, false, false, false, false, false, [[green|true]]. Only r alone and the full racecar read the same both ways.',
        'When the belt stops, the code sweeps the full tray **once more** and returns that: [[pink|true]].',
      ],
      note: 'Answer: true. 8 checks during the presses, plus 3 for the last sweep: 11 in all.',
      scene: {
        kind: 'array',
        headline: 'What each press said',
        showIndex: false,
        rows: [
          { label: 'tile', values: word },
          { label: 'so far?', values: ['yes', 'no', 'no', 'no', 'no', 'no', 'yes'] },
          { label: 'checks', values: [0, 1, 1, 1, 1, 1, 3] },
        ],
        frames: [
          {
            hint: 'Ringed: the presses that said true. The last one is the stream’s answer.',
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'ring' },
              { row: 1, from: 6, tone: 'green', style: 'ring' },
              { row: 1, from: 6, tone: 'pink', style: 'fill' },
              { row: 1, from: 1, to: 5, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'returns', value: 'true', tone: 'pink' },
              { label: 'checks', value: '8 + 3 = 11' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'The worst stream',
      title: 'All one letter: every sweep is long',
      tone: 'purple',
      body: [
        'racecar was cheap: most sweeps stopped at once. But feed in **a, a, a, a…** and every tray so far is a palindrome, so every sweep walks to the middle.',
        'Half of 1, half of 2, … half of n adds up to about [[red|n × n ÷ 4]] checks. One sweep at the end would need only n ÷ 2.',
      ],
      note: 'The extra work buys something real: an answer after every tile, not just at the end.',
      scene: {
        kind: 'growth',
        headline: 'Checks made by the letter() presses',
        rows: [
          { left: '7 tiles', right: '12 checks' },
          { left: '1,000 tiles', right: '250,000 checks' },
          { left: '1 million', right: '250 billion checks' },
        ],
        mood: 'dizzy',
        footer: 'One sweep at the end: 3, 500 or 500,000 checks.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'letter appends one tile and returns bytesArePalindrome of the whole tray: that is the sweep after every tile. checkPalindromeInStream presses letter for every tile, then sweeps once more for the final answer.',
      ],
      note: 'Bytes are compared exactly, so A and a count as different tiles.',
      scene: {
        kind: 'code',
        code: 'type palindromeStream struct {\n\tcharacters []byte\n}\n\nfunc newPalindromeStream() *palindromeStream {\n\treturn &palindromeStream{}\n}\n\nfunc (ps *palindromeStream) letter(ch byte) bool {\n\tps.characters = append(ps.characters, ch)\n\treturn bytesArePalindrome(ps.characters)\n}\n\nfunc checkPalindromeInStream(chars []byte) bool {\n\tstream := newPalindromeStream()\n\tfor _, ch := range chars {\n\t\tstream.letter(ch)\n\t}\n\treturn bytesArePalindrome(stream.characters)\n}\n\nfunc bytesArePalindrome(chars []byte) bool {\n\tfor left, right := 0, len(chars)-1; left < right; left, right = left+1, right-1 {\n\t\tif chars[left] != chars[right] {\n\t\t\treturn false\n\t\t}\n\t}\n\treturn true\n}\n',
        notes: [
          {
            match: 'characters []byte',
            note: 'the tray',
            tone: 'purple',
            role: 'setup',
            why: 'This method keeps every letter seen so far, so it can re-check the whole word at any press.',
          },
          {
            match: 'return &palindromeStream{}',
            note: 'an empty tray',
            tone: 'purple',
            role: 'result',
            why: 'Before the belt starts, no tiles have arrived.',
          },
          {
            match: 'ps.characters = append(ps.characters, ch)',
            note: 'one tile onto the end of the tray',
            tone: 'purple',
            role: 'push',
            why: 'Each new letter joins the end, so the tray always spells the stream so far, like "race".',
          },
          {
            match: 'return bytesArePalindrome(ps.characters)',
            note: 'sweep the whole tray, every press',
            tone: 'blue',
            role: 'recurse',
            why: 'Simple but costly: each press re-checks from scratch, so all-"a" streams cost about n²/4 checks.',
          },
          {
            match: 'stream := newPalindromeStream()',
            note: 'a fresh stream, empty tray',
            tone: 'purple',
            role: 'setup',
            why: 'The test drives the same machine a real stream would use.',
          },
          {
            match: 'for _, ch := range chars',
            note: 'feed the letters one by one',
            tone: 'orange',
            role: 'loop',
            why: 'The letters arrive in order, r, a, c, e, c, a, r — one press each.',
          },
          {
            match: 'stream.letter(ch)',
            note: 'the belt: seven presses',
            tone: 'orange',
            role: 'recurse',
            why: 'Each press answers "palindrome so far?"; the test only needs the last one.',
          },
          {
            match: 'return bytesArePalindrome(stream.characters)',
            note: 'one last sweep: the answer',
            tone: 'green',
            role: 'result',
            why: 'The full tray is "racecar", so one more sweep gives true.',
          },
          {
            match: 'for left, right := 0, len(chars)-1',
            note: 'fingers at both ends, stop when they meet',
            tone: 'blue',
            role: 'loop',
            why: 'A palindrome mirrors around its middle, so only ⌊n/2⌋ pairs need checking.',
          },
          {
            match: 'if chars[left] != chars[right]',
            note: 'a mirrored pair differs?',
            tone: 'red',
            role: 'compare',
            why: 'One mismatched pair is enough — "ra" fails on r ≠ a after a single check.',
          },
          {
            match: 'return false',
            note: 'then not a palindrome (so far)',
            tone: 'red',
            role: 'result',
            why: 'Stopping at the first mismatch keeps most presses down to one check here.',
          },
          {
            match: 'return true',
            note: 'every pair matched',
            tone: 'green',
            role: 'result',
            why: 'The fingers met without a mismatch, so the tray reads the same both ways.',
          },
        ],
        cost: {
          time: 'up to n ÷ 2 checks per press → O(n) each, O(n²) total',
          space: 'every tile is kept on the tray → O(n)',
        },
      },
    },
  ],
};

export default spec;
