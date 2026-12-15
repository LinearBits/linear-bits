import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "aaabbcaa" → "a3b2c1a2".
 * Trace of the run-boundary scan (Go, instrumented):
 *   start=0: end slides 1, 2 and stops at 3 (b) → write a, 3 − 0 = 3 → "a3"; start = 3.
 *   start=3: end slides 4, stops at 5 (c) → write b, 2 → "a3b2"; start = 5.
 *   start=5: end = 6 is a, not c → stops at once → write c, 1 → "a3b2c1"; start = 6.
 *   start=6: end slides 7, stops at 8 = len(s) → write a, 2 → "a3b2c1a2"; start = 8 → loop ends.
 * Also run: "" → "" (loop never runs), "zzzzzzzzzzzz" (12 z) → "z12", "abc" → "a1b1c1".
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
  solution: {
    approachId: 'run-boundary-scan',
    label: 'Run-boundary scan',
    file: 'variants/run-boundary.go',
  },
  title: 'Run Length Encoding by run boundaries',
  kicker: 'Measure each run whole: where it starts, where it stops, and the gap between',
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
        footer: 'This time: jump from one run’s edge to the next.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Keep a tally, or measure each run?',
      tone: 'pink',
      body: [
        'The main way carries a letter and a tally. It writes a pair whenever the letter changes, and once more after the loop for the last run.',
        'This way measures each run whole: [[blue|start]] sits on its first bead, [[orange|end]] slides to the first bead that is different, and the count is just [[green|end − start]].',
      ],
      note: 'Same speed and space: every bead is looked at once, and the note grows with the answer.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count the runs',
        cards: [
          {
            title: 'Tally as you go',
            lines: ['hold a letter + a tally', 'write when it changes', 'write the last run after'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'phone',
          },
          {
            title: 'Run boundaries',
            lines: [
              'start on a run’s first bead',
              'end slides to the next letter',
              'count = end − start',
            ],
            value: 'O(n)',
            tone: 'green',
            icon: 'letters',
            wins: true,
          },
        ],
        footer: 'Here we follow the run boundaries.',
      },
    },
    {
      id: 'key-idea',
      label: 'Measure a run',
      title: 'A run is the gap from start to end',
      tone: 'purple',
      body: [
        '[[blue|start]] stands on the first bead of a run. [[orange|end]] begins one bead later and slides right while its bead matches the bead at start.',
        'end stops on the first bead that is **different** (or past the last bead). Everything from start up to just before end is the run, so its length is **end − start**.',
      ],
      note: 'No tally to keep: subtracting two positions gives the count.',
      scene: {
        kind: 'array',
        headline: 'The first run of aaabbcaa',
        rows: [{ label: 'beads', values: beads }],
        frames: [
          {
            hint: 'start = 0, on the first a. end begins one bead later, at 1.',
            pointers: [
              { at: 0, label: 'start', tone: 'blue' },
              { at: 1, label: 'end', tone: 'orange' },
            ],
            marks: [{ from: 0, tone: 'blue', style: 'ring' }],
          },
          {
            hint: 'Beads 1 and 2 are a too, so end slides on. Bead 3 is b: end stops there.',
            pointers: [
              { at: 0, label: 'start', tone: 'blue' },
              { at: 3, label: 'end', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'orange', style: 'bracket' },
              { from: 3, tone: 'red', style: 'ring' },
            ],
          },
          {
            hint: 'The run is beads 0, 1, 2. Its length is end − start = 3 − 0 = 3.',
            pointers: [
              { at: 0, label: 'start', tone: 'blue' },
              { at: 3, label: 'end', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'fill' }],
            board: [{ label: 'count', value: '3 − 0 = 3', tone: 'green' }],
            say: { text: 'end is where the next run starts', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Run by run',
      title: 'Slide end, write the pair, jump',
      tone: 'blue',
      body: [
        'For each run: slide [[orange|end]] to the run’s edge, write the letter and **end − start** on the note, then make start jump straight to end.',
        'start never walks bead by bead. It lands only on the first bead of each run.',
      ],
      note: 'The bracket is the run being measured. Settled runs get a tick.',
      scene: {
        kind: 'array',
        headline: 'Beads in, note out',
        rows: [
          { label: 'beads', values: beads },
          { label: 'note', values: out0 },
        ],
        frames: [
          {
            hint: 'Start: start = 0, the note is empty.',
            pointers: [{ at: 0, label: 'start', tone: 'blue' }],
          },
          {
            hint: 'end slides from 1 past the a’s and stops at bead 3, a b. Count = 3 − 0 = 3.',
            pointers: [
              { at: 0, label: 'start', tone: 'blue' },
              { at: 3, label: 'end', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 2, tone: 'orange', style: 'bracket' }],
            board: [{ label: 'count', value: '3 − 0 = 3', tone: 'orange' }],
          },
          {
            hint: 'Write a, then 3. start jumps to end: 3.',
            values: [beads, out1],
            pointers: [{ at: 3, label: 'start', tone: 'blue' }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 1, tone: 'pink', style: 'fill' },
            ],
            board: [{ label: 'wrote', value: 'a3', tone: 'pink' }],
          },
          {
            hint: 'end slides from 4 and stops at bead 5, a c. Count = 5 − 3 = 2.',
            pointers: [
              { at: 3, label: 'start', tone: 'blue' },
              { at: 5, label: 'end', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 3, to: 4, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'count', value: '5 − 3 = 2', tone: 'orange' }],
          },
          {
            hint: 'Write b2. start jumps to 5.',
            values: [beads, out2],
            pointers: [{ at: 5, label: 'start', tone: 'blue' }],
            marks: [
              { from: 0, to: 4, tone: 'green', style: 'done' },
              { row: 1, from: 2, to: 3, tone: 'pink', style: 'fill' },
            ],
            board: [{ label: 'wrote', value: 'b2', tone: 'pink' }],
          },
          {
            hint: 'end = 6 is an a, not a c, so it stops at once. Count = 6 − 5 = 1.',
            pointers: [
              { at: 5, label: 'start', tone: 'blue' },
              { at: 6, label: 'end', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 4, tone: 'green', style: 'done' },
              { from: 5, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'count', value: '6 − 5 = 1', tone: 'orange' }],
          },
          {
            hint: 'Write c1. start jumps to 6: a brand new run of a.',
            values: [beads, out3],
            pointers: [{ at: 6, label: 'start', tone: 'blue' }],
            marks: [
              { from: 0, to: 5, tone: 'green', style: 'done' },
              { row: 1, from: 4, to: 5, tone: 'pink', style: 'fill' },
            ],
            board: [{ label: 'wrote', value: 'c1', tone: 'pink' }],
          },
          {
            hint: 'end slides to 7, then to 8: past the last bead. Count = 8 − 6 = 2.',
            pointers: [
              { at: 6, label: 'start', tone: 'blue' },
              { at: 8, label: 'end', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 5, tone: 'green', style: 'done' },
              { from: 6, to: 7, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'count', value: '8 − 6 = 2', tone: 'orange' }],
          },
          {
            hint: 'Write a2. start jumps to 8 = len(s), so the loop stops. Nothing is left over.',
            values: [beads, out4],
            pointers: [{ at: 8, label: 'start', tone: 'blue' }],
            marks: [
              { from: 0, to: 7, tone: 'green', style: 'done' },
              { row: 1, from: 6, to: 7, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'wrote', value: 'a2', tone: 'pink' },
              { label: 'note', value: 'a3b2c1a2', tone: 'green' },
            ],
            say: { text: 'the last run was written inside the loop, like the rest', tone: 'green' },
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
        'An **empty** string needs no special line here: start = 0 is not less than 0, so the loop never runs and the note stays empty.',
        'Twelve z’s are one run: end slides all the way to 12, and 12 − 0 = 12 is written as the two digits of [[blue|z12]]. And **abc** gives a1b1c1: every run is one bead long.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Each one run through the solution',
        cards: [
          {
            title: 'Empty',
            lines: ['loop never runs', 'no special case'],
            value: '""',
            tone: 'purple',
          },
          {
            title: '12 z’s',
            lines: ['end slides to 12', '12 − 0 = 12'],
            value: 'z12',
            tone: 'blue',
          },
          {
            title: 'abc',
            lines: ['end stops at once', 'three runs of 1'],
            value: 'a1b1c1',
            tone: 'orange',
          },
        ],
        footer: 'Every run, short or long, is measured the same way.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'start is the first bead of a run and end slides to its edge. append writes the run’s letter, AppendInt writes its count as digits (12 is two of them), and start = end jumps to the next run.',
      ],
      note: 'The for loop has no step part: start moves only by jumping to end.',
      scene: {
        kind: 'code',
        code: 'import "strconv"\n\nfunc runLengthEncoding(s string) string {\n\tencoded := make([]byte, 0, len(s)*2)\n\tfor start := 0; start < len(s); {\n\t\tend := start + 1\n\t\tfor end < len(s) && s[end] == s[start] {\n\t\t\tend++\n\t\t}\n\t\tencoded = append(encoded, s[start])\n\t\tencoded = strconv.AppendInt(encoded, int64(end-start), 10)\n\t\tstart = end\n\t}\n\treturn string(encoded)\n}\n',
        notes: [
          {
            match: 'encoded := make([]byte, 0, len(s)*2)',
            note: 'the note, with room for 2 per bead',
            tone: 'pink',
            role: 'setup',
            why: 'Worst case every run has one bead: a letter and a 1 each. Longer counts just grow the slice.',
          },
          {
            match: 'for start := 0; start < len(s);',
            note: 'start sits on a run’s first bead',
            tone: 'blue',
            role: 'loop',
            why: 'Jumping run to run, not bead to bead: each round writes one whole run.',
          },
          {
            match: 'end := start + 1',
            note: 'end begins one bead later',
            tone: 'orange',
            role: 'setup',
            why: 'A second finger looks for where the run stops.',
          },
          {
            match: 'for end < len(s) && s[end] == s[start]',
            note: 'slide while the bead matches',
            tone: 'orange',
            role: 'loop',
            why: 'Stops at the first different bead or the end: for aaa it stops at 3.',
          },
          {
            match: 'end++',
            note: 'one more bead in the run',
            tone: 'orange',
            role: 'move',
            why: 'end ends just past the run.',
          },
          {
            match: 'encoded = append(encoded, s[start])',
            note: 'write the run’s letter…',
            tone: 'pink',
            role: 'push',
            why: 'The letter goes first: a.',
          },
          {
            match: 'encoded = strconv.AppendInt(encoded, int64(end-start), 10)',
            note: '…then its length, end − start',
            tone: 'green',
            role: 'push',
            why: 'The run length is the gap between the fingers. AppendInt writes 12 as two digits.',
          },
          {
            match: 'start = end',
            note: 'jump to the next run',
            tone: 'blue',
            role: 'move',
            why: 'end already sits on the next run’s first bead, so no bead is read twice.',
          },
          {
            match: 'return string(encoded)',
            note: 'a3b2c1a2',
            tone: 'pink',
            role: 'result',
            why: 'The finished note.',
          },
        ],
        cost: {
          time: 'end passes every bead once → O(n)',
          space: 'the note, at most 2 bytes per bead → O(n)',
        },
      },
    },
  ],
};

export default spec;
