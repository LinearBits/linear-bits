import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "aaabbcaa" → "a3b2c1a2".
 * Trace from the catalog solution (c = letter in hand, run = its tally):
 *   start c=a run=1; i=1 a → run 2; i=2 a → run 3;
 *   i=3 b differs → write a3, c=b run=1; i=4 b → run 2;
 *   i=5 c differs → write b2, c=c run=1;
 *   i=6 a differs → write c1, c=a run=1; i=7 a → run 2;
 *   loop ends → final write a2 → "a3b2c1a2".
 * Edge cases run too: "" → "", "zzzzzzzzzzzz" (12 z) → "z12", "abc" → "a1b1c1".
 */

const beads = ['a', 'a', 'a', 'b', 'b', 'c', 'a', 'a'];
const E = '';
const out0 = [E, E, E, E, E, E, E, E];
const out1 = ['a', '3', E, E, E, E, E, E];
const out2 = ['a', '3', 'b', '2', E, E, E, E];
const out3 = ['a', '3', 'b', '2', 'c', '1', E, E];
const out4 = ['a', '3', 'b', '2', 'c', '1', 'a', '2'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-run-length-encoding',
  title: 'How Run Length Encoding works',
  kicker: 'A bead string read out over the phone: “three a, two b, …”',
  steps: [
    {
      id: 'story',
      label: 'The bead string',
      title: 'Read a bead string over the phone',
      tone: 'teal',
      body: [
        'Zoe has a string of letter beads: **a a a b b c a a**. She wants to tell her friend how to copy it over the phone, without saying every bead.',
        'So she says each letter once, followed by **how many in a row**: “a 3, b 2, c 1, a 2”. Written down, that is [[pink|a3b2c1a2]].',
      ],
      note: 'A run is a group of equal beads touching each other. Each run becomes one letter plus one number.',
      scene: {
        kind: 'story',
        headline: 'Squash each run into letter + count',
        props: [
          { icon: 'letters', label: 'Bead string', sub: 'aaabbcaa', tone: 'orange', badge: '8' },
          { icon: 'phone', label: 'Read it out', sub: 'letter, then count', tone: 'blue' },
          { icon: 'scroll', label: 'The note', sub: 'a3b2c1a2', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'look', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'write', tone: 'faint', dashed: true },
        ],
        footer: 'An empty string gives an empty note.',
      },
    },
    {
      id: 'trap',
      label: 'Totals lose order',
      title: 'Counting all the a’s is not enough',
      tone: 'red',
      body: [
        'A tempting idea: count every letter in the whole string. That gives **a5 b2 c1**.',
        'But her friend would build **aaaaabbc**: the wrong string! The two groups of a are in different places, so each [[green|run]] needs its own count.',
      ],
      note: 'The note must keep the beads in order, so we count runs, not totals.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count aaabbcaa',
        cards: [
          {
            title: 'Total per letter',
            lines: ['a: 5, b: 2, c: 1', 'rebuilds aaaaabbc', 'order is lost'],
            value: 'a5b2c1 ✗',
            tone: 'red',
          },
          {
            title: 'Count each run',
            lines: ['aaa, bb, c, aa', 'rebuilds aaabbcaa', 'order is kept'],
            value: 'a3b2c1a2',
            tone: 'green',
            wins: true,
          },
        ],
        footer: 'The a at the end starts a brand new run.',
      },
    },
    {
      id: 'runs',
      label: 'Where runs end',
      title: 'A run ends where the letter changes',
      tone: 'purple',
      body: [
        'Look at each bead and the one before it. Same letter? The run keeps growing. Different letter? The old run is **finished** and a new one starts.',
        'So you only ever hold two things: the [[blue|letter c]] of the current run and its tally, [[orange|run]].',
      ],
      note: 'One look per bead, and the note is written as you go.',
      scene: {
        kind: 'array',
        headline: 'Four runs in aaabbcaa',
        rows: [{ label: 'beads', values: beads }],
        frames: [
          {
            hint: 'The letter changes 3 times (at beads 3, 5 and 6), so there are 4 runs.',
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'fill' },
              { from: 3, to: 4, tone: 'orange', style: 'fill' },
              { from: 5, tone: 'green', style: 'fill' },
              { from: 6, to: 7, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'runs', value: 'aaa bb c aa' },
              { label: 'pairs', value: 'a3 b2 c1 a2', tone: 'pink' },
            ],
            say: { text: '4 runs → 4 letter + count pairs', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the beads',
      title: 'Grow the run, or write it down',
      tone: 'blue',
      body: [
        'Pick up the first bead: c = a, run = 1. Then finger [[blue|i]] walks from bead 1 to the end.',
        'Same as c? Add one to [[orange|run]]. Different? Write c and run on the note, then pick up the new letter with run = 1.',
      ],
      note: 'The bracket shows the run in your hand. Settled runs get a tick.',
      scene: {
        kind: 'array',
        headline: 'Beads in, note out',
        rows: [
          { label: 'beads', values: beads },
          { label: 'note', values: out0 },
        ],
        frames: [
          {
            hint: 'Start: hold bead 0. c = a, run = 1. Finger i starts at bead 1.',
            pointers: [{ at: 1, label: 'i', tone: 'blue' }],
            marks: [{ from: 0, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'c', value: 'a', tone: 'blue' },
              { label: 'run', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'Bead 1 is a, same as c. The run grows to 2.',
            pointers: [{ at: 1, label: 'i', tone: 'blue' }],
            marks: [{ from: 0, to: 1, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'c', value: 'a', tone: 'blue' },
              { label: 'run', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: 'Bead 2 is a again. The run grows to 3.',
            pointers: [{ at: 2, label: 'i', tone: 'blue' }],
            marks: [{ from: 0, to: 2, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'c', value: 'a', tone: 'blue' },
              { label: 'run', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'Bead 3 is b: different! Write a3 on the note. Now c = b, run = 1.',
            values: [beads, out1],
            pointers: [{ at: 3, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, tone: 'orange', style: 'bracket' },
              { row: 1, from: 0, to: 1, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'c', value: 'b', tone: 'blue' },
              { label: 'run', value: '1', tone: 'orange' },
              { label: 'wrote', value: 'a3', tone: 'pink' },
            ],
          },
          {
            hint: 'Bead 4 is b, same as c. The run grows to 2.',
            pointers: [{ at: 4, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, to: 4, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'c', value: 'b', tone: 'blue' },
              { label: 'run', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: 'Bead 5 is c: different. Write b2. Now c = c, run = 1.',
            values: [beads, out2],
            pointers: [{ at: 5, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 4, tone: 'green', style: 'done' },
              { from: 5, tone: 'orange', style: 'bracket' },
              { row: 1, from: 2, to: 3, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'c', value: 'c', tone: 'blue' },
              { label: 'run', value: '1', tone: 'orange' },
              { label: 'wrote', value: 'b2', tone: 'pink' },
            ],
          },
          {
            hint: 'Bead 6 is a: different from c. Write c1. Now c = a, run = 1: a new run of a.',
            values: [beads, out3],
            pointers: [{ at: 6, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 5, tone: 'green', style: 'done' },
              { from: 6, tone: 'orange', style: 'bracket' },
              { row: 1, from: 4, to: 5, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'c', value: 'a', tone: 'blue' },
              { label: 'run', value: '1', tone: 'orange' },
              { label: 'wrote', value: 'c1', tone: 'pink' },
            ],
            say: { text: 'the first a’s are already written: this run starts fresh' },
          },
          {
            hint: 'Bead 7 is a, same as c. The run grows to 2.',
            pointers: [{ at: 7, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 5, tone: 'green', style: 'done' },
              { from: 6, to: 7, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'c', value: 'a', tone: 'blue' },
              { label: 'run', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: 'i runs off the end. The last run is still in your hand: write a2 too.',
            values: [beads, out4],
            pointers: [{ at: 8, label: 'i', tone: 'blue' }],
            marks: [
              { from: 0, to: 7, tone: 'green', style: 'done' },
              { row: 1, from: 6, to: 7, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'wrote', value: 'a2', tone: 'pink' },
              { label: 'note', value: 'a3b2c1a2', tone: 'green' },
            ],
            say: { text: 'no letter change at the end, so write it after the loop', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Zoe’s phone note',
      tone: 'pink',
      body: [
        'Four runs became four pairs. Her friend reads them back: three a, two b, one c, two a. That is exactly **aaabbcaa**.',
      ],
      note: 'Answer: "a3b2c1a2".',
      scene: {
        kind: 'array',
        headline: 'One letter + count per run',
        showIndex: false,
        rows: [
          { label: 'runs', values: ['aaa', 'bb', 'c', 'aa'] },
          { label: 'note', values: ['a3', 'b2', 'c1', 'a2'] },
        ],
        frames: [
          {
            hint: 'Each run on top is written as one pair underneath.',
            links: [
              { from: [0, 0], to: [1, 0], tone: 'blue' },
              { from: [0, 1], to: [1, 1], tone: 'orange' },
              { from: [0, 2], to: [1, 2], tone: 'green' },
              { from: [0, 3], to: [1, 3], tone: 'purple' },
            ],
            board: [
              { label: 's', value: 'aaabbcaa' },
              { label: 'answer', value: 'a3b2c1a2', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'Odd strings',
      title: 'Three strings worth trying',
      tone: 'orange',
      body: [
        'An **empty** string has no first bead, so the answer is empty right away.',
        'Twelve z’s in a row give [[blue|z12]]: the count is written in ordinary digits, so it can take two of them. And **abc** gives a1b1c1, which is longer than the beads! Runs only save space when they are long.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Each one run through the solution',
        cards: [
          {
            title: 'Empty',
            lines: ['no beads at all', 'return early'],
            value: '""',
            tone: 'purple',
          },
          {
            title: '12 z’s',
            lines: ['one long run', '12 = two digits'],
            value: 'z12',
            tone: 'blue',
          },
          {
            title: 'abc',
            lines: ['three runs of 1', 'note is longer'],
            value: 'a1b1c1',
            tone: 'orange',
          },
        ],
        footer: 'Every run, short or long, gets its own count.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'c and run are the bead in your hand and its tally. b is the phone note, built one byte at a time. The writing after the loop is the final a2.',
      ],
      scene: {
        kind: 'code',
        code: 'import "strconv"\n\nfunc runLengthEncoding(s string) string {\n\tif len(s) == 0 {\n\t\treturn ""\n\t}\n\tvar b []byte\n\trun, c := 1, s[0]\n\tfor i := 1; i < len(s); i++ {\n\t\tif s[i] == c {\n\t\t\trun++\n\t\t} else {\n\t\t\tb = append(b, c)\n\t\t\tb = strconv.AppendInt(b, int64(run), 10)\n\t\t\tc = s[i]\n\t\t\trun = 1\n\t\t}\n\t}\n\tb = append(b, c)\n\tb = strconv.AppendInt(b, int64(run), 10)\n\treturn string(b)\n}\n',
        notes: [
          {
            match: 'if len(s) == 0 {',
            note: 'no beads: empty note',
            tone: 'purple',
            role: 'guard',
            why: 'An empty string has no bead 0 to pick up, so s[0] below would crash.',
          },
          {
            match: 'return ""',
            note: 'nothing to read out',
            tone: 'purple',
            role: 'result',
            why: 'No beads means an empty phone note.',
          },
          {
            match: 'var b []byte',
            note: 'the phone note starts blank',
            tone: 'pink',
            role: 'setup',
            why: 'The note is built byte by byte as each run finishes.',
          },
          {
            match: 'run, c := 1, s[0]',
            note: 'hold bead 0: c = a, run = 1',
            tone: 'blue',
            role: 'setup',
            why: "We only ever hold the current run's [[blue|letter]] and its [[orange|tally]].",
          },
          {
            match: 'for i := 1; i < len(s); i++ {',
            note: 'finger i walks from bead 1',
            tone: 'blue',
            role: 'loop',
            why: 'Each bead is compared with the run in hand, so we start after bead 0.',
          },
          {
            match: 'if s[i] == c {',
            note: 'same letter as the run?',
            tone: 'blue',
            role: 'compare',
            why: 'A run ends exactly where the letter changes: a→b at 3, b→c at 5, c→a at 6.',
          },
          {
            match: 'run++',
            note: 'same letter: the run grows',
            tone: 'orange',
            role: 'update',
            why: 'The first run of a grows 1 → 2 → 3.',
          },
          {
            match: 'b = append(b, c)',
            note: 'letter changed: write the letter…',
            tone: 'pink',
            role: 'push',
            why: "The finished run's letter goes on the note: a, then b, then c.",
          },
          {
            match: 'b = strconv.AppendInt(b, int64(run), 10)',
            note: '…then its count in digits',
            tone: 'pink',
            role: 'push',
            why: "Ordinary digits, so a run of 12 z's writes two digits: z12.",
          },
          {
            match: 'c = s[i]',
            note: 'pick up the new letter',
            tone: 'blue',
            role: 'update',
            why: 'The bead that broke the run starts the next one.',
          },
          {
            match: 'run = 1',
            note: 'the new run has one bead',
            tone: 'orange',
            role: 'update',
            why: 'The new letter has been seen once so far.',
          },
          {
            match: 'b = append(b, c)',
            note: 'after the loop: write the last run',
            tone: 'pink',
            role: 'push',
            why: 'The last run (a a) never meets a new letter, so it is written here.',
          },
          {
            match: 'b = strconv.AppendInt(b, int64(run), 10)',
            note: '…and its count: a2',
            tone: 'pink',
            role: 'push',
            why: "Without these two lines the note would end at c1 and lose the last a's.",
          },
          {
            match: 'return string(b)',
            note: 'the phone note: a3b2c1a2',
            tone: 'pink',
            role: 'result',
            why: 'Four runs became four letter-count pairs.',
          },
        ],
        cost: {
          time: 'one look per bead → O(n)',
          space: 'the note itself, at most 2 bytes per bead → O(n)',
        },
      },
    },
  ],
};

export default spec;
