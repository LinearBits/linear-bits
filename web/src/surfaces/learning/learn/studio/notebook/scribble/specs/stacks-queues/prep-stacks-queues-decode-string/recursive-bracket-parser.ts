import type { ArrayScene, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): s = "3[a2[c]]" → "accaccacc".
 * Instrumented trace of variants/recursive-parser.go (one shared index):
 *   call 1 starts at 0: '3' repeat 3; '[' at 1 → call 2 (call 1 waits: repeat 3, result "")
 *     call 2 starts at 2: 'a' result "a"; '2' repeat 2; '[' at 4 → call 3 (waits: 2, "a")
 *       call 3 starts at 5: 'c' result "c"; sees ']' at 6 → returns "c" (does not step over it)
 *     call 2 steps over ']' at 6, writes "c"×2 → result "acc", repeat 0; sees ']' at 7 → returns "acc"
 *   call 1 steps over ']' at 7, writes "acc"×3 → "accaccacc"; index 8 = end → returns it
 * The two lower rows of the walks show the calls that are waiting (call 1 left,
 * call 2 right); the running call's repeat and result are on the board.
 */

const code = ['3', '[', 'a', '2', '[', 'c', ']', ']'];
const pair = (a: SpecCell = '', b: SpecCell = ''): SpecCell[] => [a, b];

const waiting = (
  repeats: SpecCell[],
  results: SpecCell[],
): Omit<ArrayScene, 'frames' | 'headline'> => ({
  kind: 'array',
  rows: [
    { label: 's', values: code },
    { label: 'repeat', values: repeats, showIndex: false },
    { label: 'result', values: results, showIndex: false },
  ],
});

const at = (i: number): NonNullable<ArrayScene['frames'][number]['pointers']> => [
  { at: i, label: 'index', tone: 'orange' },
];

const spec: ScribbleSpec = {
  itemId: 'prep-stacks-queues-decode-string',
  solution: {
    approachId: 'recursive-bracket-parser',
    label: 'Recursive bracket parser',
    file: 'variants/recursive-parser.go',
  },
  title: 'Decode String by calling itself',
  kicker: 'Each bracket gets a helper who unzips the inside and hands it back',
  steps: [
    {
      id: 'story',
      label: 'The zipped note',
      title: 'A secret note, zipped up',
      tone: 'teal',
      body: [
        'A friend passes you a [[teal|squashed note]] (in the picture). The rule: k[text] means “write text k times”, so 2[c] is cc.',
        'Groups can sit **inside** groups. Unzip the whole note. What does it really say?',
      ],
      note: 'The repeat count can have more than one digit, like 12[x].',
      scene: {
        kind: 'story',
        headline: 'What does 3[a2[c]] unzip to?',
        props: [
          { icon: 'envelope', label: 'Zipped note', sub: '3[a2[c]]', tone: 'teal' },
          { icon: 'robot', label: 'Unzipper', sub: 'k[text] → k times', tone: 'blue' },
          { icon: 'scroll', label: 'Full message', sub: 'what is it?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'unzip', tone: 'faint', dashed: true },
        ],
        footer: 'This time: each [ hands its inside to a fresh helper.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Two stacks, or a helper per bracket?',
      tone: 'pink',
      body: [
        'The main way walks the note once with two [[purple|stacks]]: at a [ it saves the count and the text so far, and at a ] it pops them and glues.',
        'This way lets the function do the saving. At a [ it [[green|calls itself]] on the inside. That call stops at the closing ], hands back the inside unzipped, and the caller writes it k times.',
      ],
      note: 'Same note, same answer. The calls that are waiting remember what the two stacks remembered.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to unzip 3[a2[c]]',
        cards: [
          {
            title: 'Two stacks',
            lines: ['[ : save count and text', '] : repeat, glue back', 'the main way'],
            value: 'O(n·L)',
            tone: 'blue',
            icon: 'robot',
          },
          {
            title: 'Calls itself',
            lines: ['[ : decode the inside', '] : stop, hand it back', 'caller writes it k times'],
            value: 'O(n·L)',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'Same cost (L = message length). Here we follow the calls.',
      },
    },
    {
      id: 'smaller-job',
      label: 'A smaller job',
      title: 'Each [ starts a smaller job',
      tone: 'yellow',
      body: [
        'What sits between a [ and its ] is a whole little note of its own: inside the 3[…] group is a2[c], and inside that is just c.',
        'So decode() needs no stacks. When it meets a [, it [[green|calls decode() again]] for the inside, and that call stops at the ] that closes it.',
      ],
      note: 'All the calls share one reading spot, index. A call stops at a ] but does not step over it — its caller does.',
      scene: {
        kind: 'array',
        headline: 'Three calls, one inside the other',
        rows: [{ label: 's', values: code }],
        frames: [
          {
            hint: 'Call 1 reads the whole note, starting at index 0.',
            marks: [{ from: 0, to: 7, tone: 'blue', style: 'bracket' }],
            board: [{ label: 'call 1', value: 'the whole note', tone: 'blue' }],
          },
          {
            hint: 'The [ at index 1 hands the inside, index 2 to 6, to call 2.',
            marks: [
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 2, to: 6, tone: 'purple', style: 'bracket' },
            ],
            board: [{ label: 'call 2', value: 'a2[c]', tone: 'purple' }],
          },
          {
            hint: 'Inside call 2, the [ at index 4 hands just the c at index 5 to call 3.',
            marks: [
              { from: 2, to: 6, tone: 'faint', style: 'bracket' },
              { from: 4, tone: 'orange', style: 'ring' },
              { from: 5, tone: 'green', style: 'bracket' },
            ],
            board: [{ label: 'call 3', value: 'c', tone: 'green' }],
            say: { text: 'the deepest call finishes first', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'going-in',
      label: 'Going in',
      title: 'Down into the brackets',
      tone: 'green',
      body: [
        'A digit grows [[orange|repeat]]. A letter goes on the end of [[blue|result]]. A [ pauses the running call and starts a new one for the inside.',
        'A paused call keeps its own repeat and result while it waits — nobody has to push them anywhere.',
      ],
      note: 'Lower rows: the calls that are **waiting**, call 1 on the left. The board shows the call that is running.',
      scene: {
        ...waiting(pair(), pair()),
        headline: 'Every [ starts one more call',
        frames: [
          {
            hint: 'Call 1 starts at index 0 with repeat 0 and an empty result. Nobody is waiting.',
            pointers: at(0),
            board: [
              { label: 'running', value: 'call 1', tone: 'blue' },
              { label: 'repeat', value: '0', tone: 'orange' },
              { label: 'result', value: '""', tone: 'blue' },
            ],
          },
          {
            hint: 'index 0 is 3, a digit: repeat = 3.',
            pointers: at(0),
            board: [
              { label: 'running', value: 'call 1', tone: 'blue' },
              { label: 'repeat', value: '3', tone: 'orange' },
              { label: 'result', value: '""', tone: 'blue' },
            ],
          },
          {
            hint: 'index 1 is [: call 1 waits with repeat 3 and result “”. Call 2 starts at index 2.',
            values: [code, pair(3), pair('""')],
            pointers: at(1),
            marks: [
              { row: 1, from: 0, tone: 'purple', style: 'fill' },
              { row: 2, from: 0, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'running', value: 'call 2', tone: 'blue' },
              { label: 'repeat', value: '0', tone: 'orange' },
              { label: 'result', value: '""', tone: 'blue' },
            ],
          },
          {
            hint: 'index 2 is a, a letter: call 2 writes it. result = “a”.',
            pointers: at(2),
            board: [
              { label: 'running', value: 'call 2', tone: 'blue' },
              { label: 'repeat', value: '0', tone: 'orange' },
              { label: 'result', value: 'a', tone: 'blue' },
            ],
          },
          {
            hint: 'index 3 is 2, a digit: call 2’s repeat = 2.',
            pointers: at(3),
            board: [
              { label: 'running', value: 'call 2', tone: 'blue' },
              { label: 'repeat', value: '2', tone: 'orange' },
              { label: 'result', value: 'a', tone: 'blue' },
            ],
          },
          {
            hint: 'index 4 is [: call 2 waits with repeat 2 and result “a”. Call 3 starts at index 5.',
            values: [code, pair(3, 2), pair('""', 'a')],
            pointers: at(4),
            marks: [
              { row: 1, from: 1, tone: 'purple', style: 'fill' },
              { row: 2, from: 1, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'running', value: 'call 3', tone: 'blue' },
              { label: 'repeat', value: '0', tone: 'orange' },
              { label: 'result', value: '""', tone: 'blue' },
            ],
          },
          {
            hint: 'index 5 is c: call 3 writes it. result = “c”.',
            pointers: at(5),
            board: [
              { label: 'running', value: 'call 3', tone: 'blue' },
              { label: 'repeat', value: '0', tone: 'orange' },
              { label: 'result', value: 'c', tone: 'blue' },
            ],
            say: { text: 'two calls waiting, one running', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'coming-out',
      label: 'Coming back out',
      title: 'Hand back, repeat, carry on',
      tone: 'orange',
      body: [
        'A ] ends the running call: it [[green|hands back]] its result. The waiting call wakes up, steps over that ], and writes what came back **repeat** times.',
        'Then it carries on reading, until it meets its own ] — or the end of the note.',
      ],
      note: 'The ] is stepped over by the caller, so each call stops on the ] that belongs to it.',
      scene: {
        ...waiting(pair(3, 2), pair('""', 'a')),
        headline: 'Each ] sends one result back up',
        frames: [
          {
            hint: 'index 6 is ]: call 3 stops (without stepping over it) and hands back “c”.',
            pointers: at(6),
            marks: [{ from: 5, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'running', value: 'call 3', tone: 'blue' },
              { label: 'hands back', value: 'c', tone: 'green' },
            ],
          },
          {
            hint: 'Call 2 wakes up, steps over the ], and writes “c” 2 times after its “a”.',
            values: [code, pair(3), pair('""')],
            pointers: at(6),
            marks: [{ from: 4, to: 6, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'running', value: 'call 2', tone: 'blue' },
              { label: 'writes', value: 'c × 2', tone: 'green' },
              { label: 'result', value: 'a + cc = acc', tone: 'blue' },
            ],
          },
          {
            hint: 'index 7 is ]: call 2 stops and hands back “acc”.',
            pointers: at(7),
            marks: [{ from: 2, to: 6, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'running', value: 'call 2', tone: 'blue' },
              { label: 'hands back', value: 'acc', tone: 'green' },
            ],
          },
          {
            hint: 'Call 1 wakes up, steps over the last ], and writes “acc” 3 times.',
            values: [code, pair(), pair()],
            pointers: at(7),
            marks: [{ from: 1, to: 7, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'running', value: 'call 1', tone: 'blue' },
              { label: 'writes', value: 'acc × 3', tone: 'green' },
              { label: 'result', value: 'accaccacc', tone: 'blue' },
            ],
          },
          {
            hint: 'index 8 is past the end, so call 1 stops reading and returns its result.',
            pointers: at(8),
            marks: [{ from: 0, to: 7, tone: 'green', style: 'done' }],
            board: [
              { label: 'running', value: 'call 1', tone: 'blue' },
              { label: 'returns', value: 'accaccacc', tone: 'pink' },
            ],
            say: { text: 'no stacks of our own: the waiting calls did it', tone: 'green' },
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
        'Call 3 gave “c”. Call 2 put its “a” first and then “c” twice: “acc”. Call 1 wrote “acc” three times: [[pink|accaccacc]].',
        'Each call only had to unzip its own group. The deepest one finished first.',
      ],
      note: 'Answer: "accaccacc".',
      scene: {
        kind: 'array',
        headline: 'What each call handed back',
        showIndex: false,
        rows: [
          { label: 'call 3', values: ['c'] },
          { label: 'call 2', values: ['a', 'c', 'c'] },
          { label: 'call 1', values: ['a', 'c', 'c', 'a', 'c', 'c', 'a', 'c', 'c'] },
        ],
        frames: [
          {
            hint: 'Call 2 = its own “a”, then call 3’s “c” written 2 times.',
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'ring' },
              { row: 1, from: 1, to: 2, tone: 'green', style: 'fill' },
            ],
            links: [
              { from: [0, 0], to: [1, 1], tone: 'green' },
              { from: [0, 0], to: [1, 2], tone: 'green' },
            ],
            board: [{ label: 'call 2', value: 'a + c×2 = acc', tone: 'green' }],
          },
          {
            hint: 'Call 1 = call 2’s “acc” written 3 times. That is the whole message.',
            marks: [
              { row: 1, from: 0, to: 2, tone: 'purple', style: 'ring' },
              { row: 2, from: 0, to: 2, tone: 'teal', style: 'bracket' },
              { row: 2, from: 3, to: 5, tone: 'purple', style: 'bracket' },
              { row: 2, from: 6, to: 8, tone: 'orange', style: 'bracket' },
            ],
            links: [
              { from: [1, 0], to: [2, 0], tone: 'teal' },
              { from: [1, 0], to: [2, 3], tone: 'purple' },
              { from: [1, 0], to: [2, 6], tone: 'orange' },
            ],
            board: [{ label: 'answer', value: 'accaccacc', tone: 'pink' }],
            say: { text: 'return decode() ✓', tone: 'green' },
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
        'decode() is one call: it reads until a ] or the end. Its loop handles a digit, a [ (call decode() again) and a letter. index is shared by every call.',
      ],
      note: 'strings.Repeat writes the inside k times in a row.',
      scene: {
        kind: 'code',
        code: "import \"strings\"\n\nfunc decodeString(s string) string {\n\tindex := 0\n\tvar decode func() string\n\tdecode = func() string {\n\t\tvar result strings.Builder\n\t\trepeat := 0\n\t\tfor index < len(s) && s[index] != ']' {\n\t\t\tcharacter := s[index]\n\t\t\tif character >= '0' && character <= '9' {\n\t\t\t\trepeat = repeat*10 + int(character-'0')\n\t\t\t\tindex++\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tif character == '[' {\n\t\t\t\tindex++\n\t\t\t\tinner := decode()\n\t\t\t\tif index < len(s) && s[index] == ']' {\n\t\t\t\t\tindex++\n\t\t\t\t}\n\t\t\t\tresult.WriteString(strings.Repeat(inner, repeat))\n\t\t\t\trepeat = 0\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tresult.WriteByte(character)\n\t\t\tindex++\n\t\t}\n\t\treturn result.String()\n\t}\n\treturn decode()\n}\n",
        notes: [
          {
            match: 'index := 0',
            note: 'one reading spot, shared by all calls',
            tone: 'orange',
            role: 'setup',
            why: 'When a helper returns, the caller continues exactly where the helper stopped reading.',
          },
          {
            match: 'var decode func() string',
            note: 'name the helper first…',
            tone: 'purple',
            role: 'setup',
            why: 'Declaring it first lets the function call itself for each bracket.',
          },
          {
            match: 'decode = func() string',
            note: 'one call = one bracket group',
            tone: 'purple',
            role: 'setup',
            why: 'Each call keeps its own result and repeat count, so no stacks of strings and counts are needed.',
          },
          {
            match: 'var result strings.Builder',
            note: 'this group’s text so far',
            tone: 'blue',
            role: 'setup',
            why: 'A builder grows text without copying it on every letter.',
          },
          {
            match: 'repeat := 0',
            note: 'the count before the next [',
            tone: 'orange',
            role: 'setup',
            why: 'Each call starts with no count; digits build it up.',
          },
          {
            match: "for index < len(s) && s[index] != ']'",
            note: 'stop at the ] that closes this group',
            tone: 'red',
            role: 'loop',
            why: 'The ] belongs to the caller, which steps over it, so the helper stops just before it.',
          },
          {
            match: 'character := s[index]',
            note: 'the character at the reading spot',
            tone: 'blue',
            role: 'lookup',
            why: 'It is a digit, a [, or a letter; each gets its own branch.',
          },
          {
            match: "if character >= '0'",
            note: 'a digit?',
            tone: 'orange',
            role: 'branch',
            why: 'Digits form the repeat count for the bracket that follows.',
          },
          {
            match: 'repeat = repeat*10',
            note: 'grow the count digit by digit',
            tone: 'orange',
            role: 'update',
            why: 'Shifting and adding lets counts like 12 work, not just 3.',
          },
          {
            match: 'index++',
            note: 'next character',
            tone: 'orange',
            role: 'move',
            why: 'Move the shared spot past the digit.',
          },
          {
            match: 'continue',
            note: 'keep reading',
            tone: 'orange',
            role: 'guard',
            why: 'A digit is never written into the text.',
          },
          {
            match: "if character == '['",
            note: 'an opening bracket?',
            tone: 'green',
            role: 'branch',
            why: 'Whatever is inside must be decoded before it can be repeated.',
          },
          {
            match: 'index++',
            note: 'step inside',
            tone: 'green',
            role: 'move',
            why: 'The helper starts reading just after the [.',
          },
          {
            match: 'inner := decode()',
            note: '[ : unzip the inside first',
            tone: 'green',
            role: 'recurse',
            why: 'This call waits, holding its own repeat and text, while a helper decodes the inside.',
          },
          {
            match: "if index < len(s) && s[index] == ']'",
            note: 'step over the ] the call stopped at',
            tone: 'purple',
            role: 'guard',
            why: 'The helper left the ] in place; the guard also keeps a missing ] from reading past the end.',
          },
          {
            match: 'index++',
            note: 'past the ]',
            tone: 'purple',
            role: 'move',
            why: 'Now this call carries on after its bracket group.',
          },
          {
            match: 'result.WriteString(strings.Repeat',
            note: 'write the inside repeat times',
            tone: 'green',
            role: 'push',
            why: 'Call 2 writes "c" twice to get "acc"; call 1 writes "acc" three times.',
          },
          {
            match: 'repeat = 0',
            note: 'count used up',
            tone: 'orange',
            role: 'update',
            why: 'A later bracket in the same group needs its own fresh count.',
          },
          {
            match: 'continue',
            note: 'keep reading',
            tone: 'green',
            role: 'guard',
            why: 'The bracket is done; go back to the loop test.',
          },
          {
            match: 'result.WriteByte(character)',
            note: 'a letter: write it',
            tone: 'blue',
            role: 'push',
            why: 'Plain letters go straight into this group’s text, like the a in call 2.',
          },
          {
            match: 'index++',
            note: 'next character',
            tone: 'blue',
            role: 'move',
            why: 'Move past the letter just written.',
          },
          {
            match: 'return result.String()',
            note: 'hand this group’s text back',
            tone: 'purple',
            role: 'result',
            why: 'Call 3 returns "c", call 2 returns "acc" to the caller waiting on it.',
          },
          {
            match: 'return decode()',
            note: 'call 1 reads the whole note',
            tone: 'pink',
            role: 'result',
            why: 'The outer call is the whole string as one group: "accaccacc".',
          },
        ],
        cost: {
          time: 'each level copies its text again → O(n·L), L = output',
          space: 'one waiting call per open [ plus the text → O(n + L)',
        },
      },
    },
  ],
};

export default spec;
