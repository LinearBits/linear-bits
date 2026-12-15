import type { ArrayFrame, ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the file is "abcdefg"; read is pressed with n = 2, 3, 4, 1 (same as the
 * main explainer). From the instrumented Go (pending = the queue):
 *   read(2): queue ""    → read4 = 4 "abcd" → queue abcd (4 ≥ 2) → copy ab → 2, queue cd
 *   read(3): queue "cd"  → read4 = 3 "efg" → queue cdefg, 3 < 4: stop → copy cde → 3, queue fg
 *   read(4): queue "fg"  → read4 = 0 → stop → copy fg → 2, queue ""
 *   read(1): queue ""    → read4 = 0 → stop → copy 0 → 0
 * Rows: the file (letters still inside), the queue (front at box 0), buf (this call's output).
 */

const _ = '';
const letters = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
const emptyFile = [_, _, _, _, _, _, _];
const noQueue = [_, _, _, _, _, _, _];
const blank = [_, _, _, _];

type Link = NonNullable<ArrayFrame['links']>[number];

/** Arrows from boxes of one row to boxes of another, k → k + shift. */
const moves = (from: number, to: number, boxes: number[], shift: number, tone: Link['tone']) =>
  boxes.map((k): Link => ({
    from: [from, k] as [number, number],
    to: [to, k + shift] as [number, number],
    tone,
  }));

const rows: ArrayScene['rows'] = [
  { label: 'file', values: letters },
  { label: 'queue', values: noQueue },
  { label: 'buf', values: blank },
];

const spec: ScribbleSpec = {
  itemId: 'prep-design-read-n-characters-given-read4-ii-call-multiple-times',
  solution: {
    approachId: 'dynamic-pending-character-queue',
    label: 'Dynamic pending-character queue',
    file: 'variants/dynamic-pending-character-queue.go',
  },
  title: 'Read N Characters II by a letter queue',
  kicker: 'Scoop until enough letters wait in line, then hand out the front n',
  steps: [
    {
      id: 'story',
      label: 'Letters in a file',
      title: 'A bucket that scoops 4 letters',
      tone: 'teal',
      body: [
        'A secret file holds the letters [[teal|a b c d e f g]]. You can’t look inside. You only have a bucket, [[orange|read4]], that scoops out the next 4 letters (fewer near the end).',
        'Friends keep asking for n letters at a time: 2, then 3, then 4… Each friend must get exactly the next letters. None lost, none twice.',
      ],
      note: 'The bucket can’t scoop 2 or 3. It always tries for 4, so you often scoop more letters than a friend asked for.',
      scene: {
        kind: 'story',
        headline: 'Scoop 4, hand out n',
        props: [
          { icon: 'letters', label: 'File', sub: 'a b c d e f g', tone: 'teal' },
          {
            icon: 'box',
            label: 'read4 bucket',
            sub: 'up to 4 a scoop',
            tone: 'orange',
            badge: '4',
          },
          { icon: 'chain', label: 'Waiting line', sub: 'letters queue up', tone: 'purple' },
          { icon: 'person', label: 'Friend', sub: 'read(buf, n)', tone: 'blue' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'scoop', tone: 'orange' },
          { from: 1, to: 2, label: 'join', tone: 'purple' },
          { from: 2, to: 3, label: 'n letters', tone: 'blue' },
        ],
        footer: 'This time the extras wait in a line that can grow.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A 4-letter jar, or a growing line?',
      tone: 'pink',
      body: [
        'The main way keeps one **4-letter jar** between calls and hands out letters one at a time, scooping only when the jar is empty.',
        'This way keeps a [[purple|queue]]: a line of scooped letters that can grow. read scoops until at least n letters wait (or the file runs out), then hands out the front n at once.',
      ],
      note: 'Same letters, same answers. The jar never holds more than 4 letters; the queue can hold n + 3.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to keep the extras',
        cards: [
          {
            title: 'A 4-letter jar',
            lines: ['one scoop kept at a time', 'hand out letter by letter', 'the main way'],
            value: '4 letters',
            tone: 'blue',
            icon: 'bottle',
          },
          {
            title: 'A growing queue',
            lines: ['scoop until n are queued', 'hand out n at once', 'extras wait in line'],
            value: 'n + 3',
            tone: 'green',
            icon: 'letters',
            wins: true,
          },
        ],
        footer: 'Here we follow the queue.',
      },
    },
    {
      id: 'key-idea',
      label: 'The queue',
      title: 'In at the back, out at the front',
      tone: 'purple',
      body: [
        'A **queue** is a line: new things join at the [[orange|back]], and things leave from the [[blue|front]], oldest first. Nobody jumps the line.',
        'That is exactly what the letters need. Leftovers from the last friend are at the front, so they go out before any newly scooped letter.',
      ],
      note: 'The queue is kept inside the Solution, so it survives from one read to the next.',
      scene: {
        kind: 'array',
        headline: 'The queue during read(buf, 3)',
        rows: [{ label: 'queue', values: ['c', 'd', 'e', 'f', 'g'] }],
        frames: [
          {
            hint: 'Leftovers c d wait at the front. A new scoop, e f g, joins at the back.',
            pointers: [
              { at: 0, label: 'front', tone: 'blue' },
              { at: 4, label: 'back', tone: 'orange' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'purple', style: 'fill' },
              { from: 2, to: 4, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'leftovers', value: 'c d', tone: 'purple' },
              { label: 'new scoop', value: 'e f g', tone: 'orange' },
            ],
          },
          {
            hint: 'The friend wants 3: the front 3 leave, c d e. f and g stay in line for the next friend.',
            pointers: [{ at: 3, label: 'front', tone: 'blue' }],
            marks: [
              { from: 0, to: 2, tone: 'faint', style: 'cross' },
              { from: 3, to: 4, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'handed out', value: 'c d e', tone: 'blue' },
              { label: 'still queued', value: 'f g', tone: 'purple' },
            ],
            say: { text: 'first in, first out', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'walk-fill',
      label: 'Fill, then hand out',
      title: 'read(buf, 2), then read(buf, 3)',
      tone: 'green',
      body: [
        'Top row: letters still in the file. Middle: the queue, front on the left, with [[purple|waiting letters]] shaded. Bottom: buf, what this friend gets.',
        '[[orange|Orange]] arrows are a scoop joining the back. [[blue|Blue]] arrows hand letters from the front to the friend.',
      ],
      note: 'A scoop that brings fewer than 4 letters means the file is used up, so read stops scooping.',
      scene: {
        kind: 'array',
        headline: 'The file is a b c d e f g',
        rows,
        frames: [
          {
            hint: 'Constructor(): the queue starts empty. The file still holds all 7 letters.',
            board: [
              { label: 'call', value: 'Constructor()', tone: 'teal' },
              { label: 'queued', value: '0' },
            ],
          },
          {
            hint: 'read(buf, 2): 0 queued, fewer than 2, so scoop. read4 brings a b c d to the back.',
            values: [[_, _, _, _, 'e', 'f', 'g'], ['a', 'b', 'c', 'd', _, _, _], blank],
            links: moves(0, 1, [0, 1, 2, 3], 0, 'orange'),
            marks: [{ row: 1, from: 0, to: 3, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'call', value: 'read(buf, 2)', tone: 'blue' },
              { label: 'read4 gave', value: '4', tone: 'orange' },
              { label: 'queued', value: '4' },
            ],
          },
          {
            hint: '4 queued, enough for 2: stop scooping. The front 2, a b, go to buf. read gives 2.',
            values: [
              [_, _, _, _, 'e', 'f', 'g'],
              ['a', 'b', 'c', 'd', _, _, _],
              ['a', 'b', _, _],
            ],
            links: moves(1, 2, [0, 1], 0, 'blue'),
            marks: [
              { row: 1, from: 0, to: 1, tone: 'faint', style: 'cross' },
              { row: 1, from: 2, to: 3, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'read(buf, 2)', tone: 'blue' },
              { label: 'gives', value: '2 (ab)', tone: 'green' },
              { label: 'queued', value: 'c d', tone: 'purple' },
            ],
            say: { text: 'c and d wait in the queue for the next friend', tone: 'purple' },
          },
          {
            hint: 'read(buf, 3): c d moved to the front. 2 < 3, so scoop: only e f g come. Short: stop.',
            values: [emptyFile, ['c', 'd', 'e', 'f', 'g', _, _], blank],
            fresh: true,
            links: moves(0, 1, [4, 5, 6], -2, 'orange'),
            marks: [{ row: 1, from: 0, to: 4, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'call', value: 'read(buf, 3)', tone: 'blue' },
              { label: 'read4 gave', value: '3 (< 4: stop)', tone: 'orange' },
              { label: 'queued', value: '5' },
            ],
          },
          {
            hint: '5 queued, enough for 3. The front 3, c d e, go to buf. read gives 3.',
            values: [emptyFile, ['c', 'd', 'e', 'f', 'g', _, _], ['c', 'd', 'e', _]],
            links: moves(1, 2, [0, 1, 2], 0, 'blue'),
            marks: [
              { row: 1, from: 0, to: 2, tone: 'faint', style: 'cross' },
              { row: 1, from: 3, to: 4, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'read(buf, 3)', tone: 'blue' },
              { label: 'gives', value: '3 (cde)', tone: 'green' },
              { label: 'queued', value: 'f g', tone: 'purple' },
            ],
            say: { text: 'f and g wait in the queue', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk-end',
      label: 'The file runs out',
      title: 'read(buf, 4), then read(buf, 1)',
      tone: 'pink',
      body: [
        'The file is now empty, but the queue still holds [[purple|f and g]]. The next friend asks for 4.',
        'read still tries one more scoop, gets 0, and hands out what is queued: fewer than n is allowed.',
      ],
      note: 'Asking for 4 and getting 2 is not a mistake. read says how many it really copied.',
      scene: {
        kind: 'array',
        headline: 'Nothing left in the file',
        rows: [
          { label: 'file', values: emptyFile },
          { label: 'queue', values: ['f', 'g', _, _, _, _, _] },
          { label: 'buf', values: blank },
        ],
        frames: [
          {
            hint: 'read(buf, 4): 2 queued, fewer than 4, so scoop. read4 gives 0. Stop scooping.',
            pointers: [{ row: 0, at: 7, label: 'scoop', tone: 'orange' }],
            marks: [{ row: 1, from: 0, to: 1, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'call', value: 'read(buf, 4)', tone: 'blue' },
              { label: 'read4 gave', value: '0', tone: 'red' },
              { label: 'queued', value: '2' },
            ],
          },
          {
            hint: 'Only 2 queued, so hand out both: f g. read gives 2.',
            values: [emptyFile, ['f', 'g', _, _, _, _, _], ['f', 'g', _, _]],
            links: moves(1, 2, [0, 1], 0, 'blue'),
            marks: [{ row: 1, from: 0, to: 1, tone: 'faint', style: 'cross' }],
            board: [
              { label: 'call', value: 'read(buf, 4)', tone: 'blue' },
              { label: 'gives', value: '2 (fg)', tone: 'green' },
              { label: 'queued', value: '0' },
            ],
            say: { text: 'asked for 4, got 2: the file ran out', tone: 'orange' },
          },
          {
            hint: 'read(buf, 1): the queue is empty, 0 < 1, so scoop. read4 gives 0 again. Stop.',
            values: [emptyFile, noQueue, blank],
            fresh: true,
            pointers: [{ row: 0, at: 7, label: 'scoop', tone: 'orange' }],
            board: [
              { label: 'call', value: 'read(buf, 1)', tone: 'blue' },
              { label: 'read4 gave', value: '0', tone: 'red' },
              { label: 'queued', value: '0' },
            ],
          },
          {
            hint: 'Nothing queued, so 0 letters are copied. read gives 0.',
            board: [
              { label: 'call', value: 'read(buf, 1)', tone: 'blue' },
              { label: 'gives', value: '0', tone: 'red' },
            ],
            say: { text: 'an empty file and an empty queue: 0 every time', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What read said each time',
      tone: 'teal',
      body: [
        'Four presses: read(2) gave 2 (a b), read(3) gave 3 (c d e), read(4) gave only 2 (f g), and read(1) gave 0.',
        'Every letter came out exactly once, in order — the same answers as the jar way.',
      ],
      note: 'Answers: 2, 3, 2, 0.',
      scene: {
        kind: 'array',
        headline: 'Each read and its answer',
        showIndex: false,
        rows: [
          { label: 'asked n', values: [2, 3, 4, 1] },
          { label: 'gives', values: [2, 3, 2, 0] },
          { label: 'letters', values: ['ab', 'cde', 'fg', _] },
        ],
        frames: [
          {
            hint: 'read(4) gave only 2: the file ran out. After that, every read gives 0.',
            marks: [
              { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'orange', style: 'ring' },
              { row: 1, from: 3, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'all out', value: 'abcdefg ✓', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How long a line',
      title: 'The line grows with n',
      tone: 'purple',
      body: [
        'Before handing out, the queue holds at least n letters (unless the file ran out) and at most **n + 3**: up to 3 leftovers can sit in it between calls.',
        'Each letter is scooped once and copied once, so a read is quick. But a friend asking for a million letters makes [[orange|a million-letter queue]].',
      ],
      note: 'The jar way never holds more than 4 letters, however big n is.',
      scene: {
        kind: 'growth',
        headline: 'Most letters queued in one read',
        rows: [
          { left: 'n = 4', right: 'up to 7 queued' },
          { left: 'n = 1,000', right: 'up to 1,003 queued' },
          { left: 'n = 1 million', right: '~1 million queued' },
        ],
        mood: 'worried',
        footer: 'Fine for small n; the 4-letter jar wins on memory.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'pending is the queue, kept inside the Solution struct so it survives between calls. The for loop fills it; copy hands out the front; slicing keeps the rest.',
      ],
      note: 'Every scoop gets a fresh 4-letter chunk, and only its first count letters join the queue.',
      scene: {
        kind: 'code',
        code: 'var read4 func(buf4 []byte) int\n\ntype Solution struct {\n\tpending []byte\n}\n\nfunc Constructor() Solution {\n\treturn Solution{}\n}\n\nfunc (s *Solution) Read(buf []byte, n int) int {\n\tfor len(s.pending) < n {\n\t\tchunk := make([]byte, 4)\n\t\tcount := read4(chunk)\n\t\ts.pending = append(s.pending, chunk[:count]...)\n\t\tif count < 4 {\n\t\t\tbreak\n\t\t}\n\t}\n\tcount := n\n\tif len(s.pending) < count {\n\t\tcount = len(s.pending)\n\t}\n\tcopy(buf[:count], s.pending[:count])\n\ts.pending = s.pending[count:]\n\treturn count\n}\n\nfunc solution(read4In func([]byte) int) func([]byte, int) int {\n\tread4 = read4In\n\treader := Constructor()\n\treturn reader.Read\n}\n',
        notes: [
          {
            match: 'var read4 func(buf4 []byte) int',
            note: 'the bucket you are given',
            tone: 'orange',
            role: 'setup',
            why: 'The file can only be reached through this bucket, 4 letters per scoop.',
          },
          {
            match: 'pending []byte',
            note: 'the queue: scooped, not handed out',
            tone: 'purple',
            role: 'setup',
            why: "A growing line of letters, instead of the main way's fixed 4-letter jar, lets read hand out n at once.",
          },
          {
            match: 'return Solution{}',
            note: 'start with an empty queue',
            tone: 'teal',
            role: 'result',
            why: 'Nothing scooped yet, so the first read must scoop.',
          },
          {
            match: 'for len(s.pending) < n {',
            note: 'fewer than n queued? scoop more',
            tone: 'orange',
            role: 'loop',
            why: 'Scooping until n letters wait means the hand-out below is one copy, not letter by letter.',
          },
          {
            match: 'chunk := make([]byte, 4)',
            note: 'a fresh bucket for each scoop',
            tone: 'orange',
            role: 'setup',
            why: 'read4 always fills a 4-letter space, so each scoop gets one.',
          },
          {
            match: 'count := read4(chunk)',
            note: 'scoop; count = how many came',
            tone: 'orange',
            role: 'lookup',
            why: 'Near the end of the file, fewer than 4 letters come out.',
          },
          {
            match: 's.pending = append(s.pending, chunk[:count]...)',
            note: 'they join the back of the queue',
            tone: 'purple',
            role: 'push',
            why: 'New letters go behind leftovers, so letters always leave in file order.',
          },
          {
            match: 'if count < 4 {',
            note: 'short scoop: the file is used up',
            tone: 'red',
            role: 'guard',
            why: 'A short scoop means nothing more is in the file, so scooping again would get 0.',
          },
          {
            match: 'break',
            note: 'stop scooping',
            tone: 'red',
            role: 'move',
            why: 'Hand out whatever is queued, even if fewer than n.',
          },
          {
            match: 'count := n',
            note: 'hand out n letters…',
            tone: 'blue',
            role: 'setup',
            why: 'The friend asked for n letters.',
          },
          {
            match: 'if len(s.pending) < count {',
            note: '…or all of them, if fewer wait',
            tone: 'blue',
            role: 'compare',
            why: 'When the file ran out, fewer than n is allowed — read(4) got only f and g.',
          },
          {
            match: 'count = len(s.pending)',
            note: 'only what is queued',
            tone: 'blue',
            role: 'update',
            why: "The friend can't get letters the file doesn't have.",
          },
          {
            match: 'copy(buf[:count], s.pending[:count])',
            note: 'the front of the queue goes to buf',
            tone: 'blue',
            role: 'move',
            why: 'The oldest letters leave first, so no letter is lost or given twice.',
          },
          {
            match: 's.pending = s.pending[count:]',
            note: 'the rest wait for the next call',
            tone: 'purple',
            role: 'pop',
            why: 'Up to 3 leftovers stay in the queue for the next friend.',
          },
          {
            match: 'return count',
            note: 'how many letters the friend got',
            tone: 'green',
            role: 'result',
            why: '2, 3, 2, then 0 — the same answers as the jar way.',
          },
          {
            match: 'read4 = read4In',
            note: 'test glue: plug the bucket in',
            tone: 'teal',
            role: 'setup',
            why: 'The tests supply their own pretend file through this bucket.',
          },
          {
            match: 'reader := Constructor()',
            note: 'a fresh reader',
            tone: 'teal',
            role: 'setup',
            why: 'Each test starts with an empty queue.',
          },
          {
            match: 'return reader.Read',
            note: 'hand back its read button',
            tone: 'teal',
            role: 'result',
            why: 'The tests then press read as many times as they like.',
          },
        ],
        cost: {
          time: 'each letter is scooped once, copied once → O(n) per read',
          space: 'the queue can hold up to n + 3 letters → O(n)',
        },
      },
    },
  ],
};

export default spec;
