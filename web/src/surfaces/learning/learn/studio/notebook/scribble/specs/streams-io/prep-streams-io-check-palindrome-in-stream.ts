import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the stream r, a, c, e, c, a, r → true.
 * Instrumented Go reference (Python agrees):
 *   letter() × 7 → buffer "racecar" (7 bytes)
 *   isPalindrome: left 0 / right 6: r = r · 1 / 5: a = a · 2 / 4: c = c
 *                 left 3, right 3: left < right is false → stop → true (3 checks).
 */

const _ = '';
const word = ['r', 'a', 'c', 'e', 'c', 'a', 'r'];
const upTo = (n: number) => word.map((ch, i) => (i < n ? ch : _));

const press = (ch: string, n: number) => [
  { label: 'call', value: `letter('${ch}')`, tone: 'blue' as const },
  { label: 'gives', value: '—' },
  { label: 'buffered', value: `${n} letter${n === 1 ? '' : 's'}`, tone: 'teal' as const },
];

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-check-palindrome-in-stream',
  title: 'How Palindrome in a Stream works',
  kicker: 'Letters arrive one by one; when they stop, two fingers walk inward',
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
        footer: 'The answer is about the complete stream.',
      },
    },
    {
      id: 'buttons',
      label: 'Two buttons',
      title: 'The tile machine has two buttons',
      tone: 'blue',
      body: [
        '[[blue|letter(c)]] takes the next tile off the belt. It answers nothing.',
        '[[pink|isPalindrome()]] looks at every tile taken so far and says true or false.',
      ],
      note: 'In this problem the belt runs to the end first, then isPalindrome() is pressed once.',
      scene: {
        kind: 'cards',
        headline: 'Press a button, the machine answers',
        cards: [
          {
            title: 'letter(c)',
            lines: ['take the next tile', 'keep it on the tray', 'says nothing back'],
            tone: 'blue',
            icon: 'roller',
          },
          {
            title: 'isPalindrome()',
            lines: ['look at the whole tray', 'same both ways?', 'true or false'],
            tone: 'pink',
            icon: 'scale',
          },
        ],
        footer: 'Seven letter() presses, then one isPalindrome().',
      },
    },
    {
      id: 'ideas',
      label: 'Why keep them all?',
      title: 'Why not check as tiles arrive?',
      tone: 'orange',
      body: [
        'The first tile, r, must match the **last** tile. But the last tile has not arrived yet! Nothing can be settled while the belt is still running.',
        'So keep every tile on a tray. Copying the tray backwards and comparing works too, but needs a second tray. Two fingers on one tray need nothing extra.',
      ],
      note: 'Any tile could still change the answer, so all of them must be kept until the end.',
      scene: {
        kind: 'cards',
        headline: 'When can we know the answer?',
        cards: [
          {
            title: 'Check early',
            lines: ['r pairs with last', 'not here yet'],
            value: 'can’t',
            tone: 'red',
            icon: 'clock',
          },
          {
            title: 'Reverse copy',
            lines: ['second tray', 'flip and compare'],
            value: '2 trays',
            tone: 'orange',
            icon: 'cards',
          },
          {
            title: 'Two fingers',
            lines: ['one tray', 'ends walk inward'],
            value: '1 tray',
            tone: 'green',
            icon: 'person',
            wins: true,
          },
        ],
        footer: 'Keep the tiles, then let two fingers meet in the middle.',
      },
    },
    {
      id: 'fill',
      label: 'Fill the tray',
      title: 'Seven letter() presses',
      tone: 'teal',
      body: [
        'Each [[blue|letter(c)]] press puts one tile at the end of the tray. Nothing is checked yet.',
      ],
      note: 'In Go the tray is a byte slice; append adds a tile at the end.',
      scene: {
        kind: 'array',
        headline: 'The tray, one tile per press',
        rows: [{ label: 'tray', values: upTo(0) }],
        frames: [
          {
            hint: 'An empty tray waits for the belt.',
            board: [{ label: 'buffered', value: '0 letters', tone: 'teal' }],
          },
          {
            hint: 'letter(r): r goes in slot 0.',
            values: [upTo(1)],
            marks: [{ from: 0, tone: 'teal', style: 'fill' }],
            board: press('r', 1),
          },
          {
            hint: 'letter(a): a goes in slot 1.',
            values: [upTo(2)],
            marks: [{ from: 1, tone: 'teal', style: 'fill' }],
            board: press('a', 2),
          },
          {
            hint: 'letter(c): c goes in slot 2.',
            values: [upTo(3)],
            marks: [{ from: 2, tone: 'teal', style: 'fill' }],
            board: press('c', 3),
          },
          {
            hint: 'letter(e): e goes in slot 3.',
            values: [upTo(4)],
            marks: [{ from: 3, tone: 'teal', style: 'fill' }],
            board: press('e', 4),
          },
          {
            hint: 'letter(c): c goes in slot 4.',
            values: [upTo(5)],
            marks: [{ from: 4, tone: 'teal', style: 'fill' }],
            board: press('c', 5),
          },
          {
            hint: 'letter(a): a goes in slot 5.',
            values: [upTo(6)],
            marks: [{ from: 5, tone: 'teal', style: 'fill' }],
            board: press('a', 6),
          },
          {
            hint: 'letter(r): r goes in slot 6. The belt stops.',
            values: [upTo(7)],
            marks: [{ from: 6, tone: 'teal', style: 'fill' }],
            board: press('r', 7),
            say: { text: 'tray: r a c e c a r', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'sweep',
      label: 'Two fingers',
      title: 'isPalindrome(): fingers walk inward',
      tone: 'purple',
      body: [
        'Finger [[blue|left]] starts on the first tile, finger [[orange|right]] on the last. If their tiles differ, answer **false** at once.',
        'If they match, both step one tile inward. When the fingers meet, every pair has matched: **true**.',
      ],
      note: 'The middle tile, e, has no partner. It matches itself, so it is never checked.',
      scene: {
        kind: 'array',
        headline: 'Compare mirrored pairs',
        rows: [{ label: 'tray', values: word }],
        frames: [
          {
            hint: 'The button is pressed. left = 0, right = 6.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 6, label: 'right', tone: 'orange' },
            ],
            board: [
              { label: 'call', value: 'isPalindrome()', tone: 'pink' },
              { label: 'checks', value: '0' },
            ],
          },
          {
            hint: 'Slot 0 is r and slot 6 is r: a match. Step inward.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 6, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 6, tone: 'green', label: 'r = r', both: true }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 6, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'call', value: 'isPalindrome()', tone: 'pink' },
              { label: 'checks', value: '1' },
            ],
          },
          {
            hint: 'left = 1, right = 5: a and a match. Step inward.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 5, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 1, to: 5, tone: 'green', label: 'a = a', both: true }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 5, to: 6, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'call', value: 'isPalindrome()', tone: 'pink' },
              { label: 'checks', value: '2' },
            ],
          },
          {
            hint: 'left = 2, right = 4: c and c match. Step inward.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 2, to: 4, tone: 'green', label: 'c = c', both: true }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 4, to: 6, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'call', value: 'isPalindrome()', tone: 'pink' },
              { label: 'checks', value: '3' },
            ],
          },
          {
            hint: 'left = 3 and right = 3: the fingers meet on e. left < right is false, so stop.',
            pointers: [
              { at: 3, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, tone: 'purple', style: 'ring' },
              { from: 4, to: 6, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'call', value: 'isPalindrome()', tone: 'pink' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'checks', value: '3' },
            ],
            say: { text: 'every pair matched → racecar is a palindrome', tone: 'green' },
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
        'Three mirrored pairs, three matches: [[pink|true]]. Seven tiles needed only 3 checks, because each check settles two tiles.',
        'One different tile anywhere would have stopped the fingers at that pair and answered false right there.',
      ],
      note: 'Answer: true. A tray of n tiles takes at most n ÷ 2 checks.',
      scene: {
        kind: 'array',
        headline: 'Each pair, mirrored',
        rows: [{ label: 'tray', values: word }],
        frames: [
          {
            hint: 'Pairs (0, 6), (1, 5), (2, 4) all match. The middle e stands alone.',
            hops: [
              { from: 0, to: 6, tone: 'green' },
              { from: 1, to: 5, tone: 'green' },
              { from: 2, to: 4, tone: 'green' },
            ],
            marks: [
              { from: 0, to: 6, tone: 'green', style: 'done' },
              { from: 3, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'pairs', value: '3 of 3 match', tone: 'green' },
              { label: 'answer', value: 'true', tone: 'pink' },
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
        'The tray is a byte slice. letter appends one tile; isPalindrome walks two fingers inward and bails out on the first mismatch. checkPalindromeInStream is the test: press letter for every tile, then ask once.',
      ],
      note: 'Bytes are compared exactly, so A and a count as different tiles.',
      scene: {
        kind: 'code',
        code: 'type palindromeStream struct {\n\tcharacters []byte\n}\n\nfunc newPalindromeStream() *palindromeStream {\n\treturn &palindromeStream{}\n}\n\nfunc (ps *palindromeStream) letter(ch byte) {\n\tps.characters = append(ps.characters, ch)\n}\n\nfunc (ps *palindromeStream) isPalindrome() bool {\n\tfor left, right := 0, len(ps.characters)-1; left < right; left, right = left+1, right-1 {\n\t\tif ps.characters[left] != ps.characters[right] {\n\t\t\treturn false\n\t\t}\n\t}\n\treturn true\n}\n\nfunc checkPalindromeInStream(chars []byte) bool {\n\tps := newPalindromeStream()\n\tfor _, ch := range chars {\n\t\tps.letter(ch)\n\t}\n\treturn ps.isPalindrome()\n}\n',
        notes: [
          {
            match: 'characters []byte',
            note: 'the tray',
            tone: 'teal',
            role: 'setup',
            why: 'The answer depends on the last tile too, so every tile must be kept until the check.',
          },
          {
            match: 'return &palindromeStream{}',
            note: 'a machine with an empty tray',
            tone: 'teal',
            role: 'result',
            why: 'Before the belt starts, nothing has arrived, so the tray begins empty.',
          },
          {
            match: 'ps.characters = append(ps.characters, ch)',
            note: 'one tile onto the end of the tray',
            tone: 'blue',
            role: 'push',
            why: 'letter() cannot judge anything yet — r has to wait for its partner — so it only stores.',
          },
          {
            match: 'for left, right := 0, len(ps.characters)-1',
            note: 'fingers at both ends, stop when they meet',
            tone: 'purple',
            role: 'loop',
            why: 'Mirrored pairs are slot 0 with 6, 1 with 5, 2 with 4; the middle e needs no partner.',
          },
          {
            match: 'if ps.characters[left] != ps.characters[right]',
            note: 'a mirrored pair differs?',
            tone: 'red',
            role: 'compare',
            why: 'One mismatched pair is enough to break "same both ways", so the check can stop early.',
          },
          {
            match: 'return false',
            note: 'then it is not a palindrome',
            tone: 'red',
            role: 'result',
            why: 'No later pair can fix a mismatch, so there is no point walking further inward.',
          },
          {
            match: 'return true',
            note: 'every pair matched',
            tone: 'green',
            role: 'result',
            why: 'For racecar all 3 pairs matched before the fingers met, so it reads the same both ways.',
          },
          {
            match: 'ps := newPalindromeStream()',
            note: 'build the tile machine',
            tone: 'teal',
            role: 'setup',
            why: 'The test plays the belt: a fresh machine, then one press per tile.',
          },
          {
            match: 'for _, ch := range chars',
            note: 'feed the tiles in order',
            tone: 'blue',
            role: 'loop',
            why: 'The stream gives tiles one at a time, so each is passed in with its own letter() press.',
          },
          {
            match: 'ps.letter(ch)',
            note: 'the belt: seven presses',
            tone: 'blue',
            role: 'push',
            why: 'Seven presses put r, a, c, e, c, a, r on the tray in arrival order.',
          },
          {
            match: 'return ps.isPalindrome()',
            note: 'then one check',
            tone: 'pink',
            role: 'result',
            why: 'Only after the stream stops is the answer about the complete word.',
          },
        ],
        cost: {
          time: 'letter: O(1) each; isPalindrome: n ÷ 2 checks → O(n)',
          space: 'every tile is kept on the tray → O(n)',
        },
      },
    },
  ],
};

export default spec;
