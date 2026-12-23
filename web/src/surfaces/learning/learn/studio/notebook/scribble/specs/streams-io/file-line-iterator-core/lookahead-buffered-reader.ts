import type { ArrayFrame, ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/file-line-iterator-core/lookahead-buffered-readerPart2';

/*
 * Example (same as the reference): pets.txt = "cat\ndog\nfox\n"; calls hasNext, hasNext,
 * next, next, hasNext, next, hasNext. Instrumented Go trace of
 * variants/lookahead-buffered-reader.go (fill() runs inside both buttons):
 *   hasNext → true   ReadString #1 "cat\n" → trim → nextLine cat, ready
 *   hasNext → true   fill skips (ready)
 *   next    → "cat"  fill skips; nextLine "", ready false
 *   next    → "dog"  ReadString #2 "dog\n" → parked, then handed out
 *   hasNext → true   ReadString #3 "fox\n" → parked
 *   next    → "fox"
 *   hasNext → false  ReadString #4 "" + EOF → done, nothing parked
 * Same presses on "cat\ndog\nfox" (no newline at the end): ReadString #3 gives "fox" together
 * with EOF → done = true and fox parked; next → "fox"; hasNext → false with no 4th read.
 */

const _ = '';

const reader: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  showIndex: false,
  rows: [
    { label: 'file', values: ['cat', 'dog', 'fox'] },
    { label: 'nextLine', values: [_] },
    { label: 'gave', values: [_, _, _] },
  ],
};

const read = (at: number): NonNullable<ArrayFrame['pointers']> => [
  { row: 0, at, label: 'read', tone: 'blue' },
];

const flags = (ready: boolean, done: boolean): NonNullable<ArrayFrame['board']> => [
  { label: 'ready', value: String(ready), tone: ready ? 'purple' : 'orange' },
  { label: 'done', value: String(done), tone: done ? 'red' : 'teal' },
];

const spec: ScribbleSpec = {
  itemId: 'file-line-iterator-core',
  solution: {
    approachId: 'lookahead-buffered-reader',
    label: 'Lookahead buffered reader',
    file: 'variants/lookahead-buffered-reader.go',
  },
  title: 'File Line Iterator with a lookahead',
  kicker: 'Read one line ahead, keep it in a box, and hand it over on request',
  steps: [
    {
      id: 'story',
      label: 'The line reader',
      title: 'One line at a time, please',
      tone: 'teal',
      body: [
        'A file called [[teal|pets.txt]] holds three lines: cat, dog, fox. It could just as well hold a billion lines, so we never load it all at once.',
        'Build a little reader machine on top of it. Every press hands out the **next line**, without its newline, in file order.',
      ],
      note: 'A file is read from the front, like a scroll you unroll. You cannot jump back.',
      scene: {
        kind: 'story',
        headline: 'Hand out cat, then dog, then fox',
        props: [
          { icon: 'scroll', label: 'pets.txt', sub: 'cat / dog / fox', tone: 'teal', badge: '3' },
          { icon: 'robot', label: 'Line reader', sub: 'two buttons', tone: 'orange' },
          { icon: 'ticket', label: 'One line', sub: 'per next()', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'unrolls', tone: 'faint' },
          { from: 1, to: 2, label: 'next()', tone: 'faint', dashed: true },
        ],
        footer: 'This time: read up to each newline, keep the line in a box.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A scanner, or your own lookahead box?',
      tone: 'pink',
      body: [
        'The main way uses Go’s **Scanner**: it finds the line ends for you, and one parked flag says whether a scanned line is still waiting.',
        'This way uses a plain buffered **Reader**. It reads up to the next newline itself, trims it off, and keeps the line in its own [[purple|nextLine]] box with two flags: [[purple|ready]] and [[red|done]].',
      ],
      note: 'A Scanner stops on a line longer than 64 KB unless given a bigger buffer; ReadString just keeps reading.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to keep one line ready',
        cards: [
          {
            title: 'Scanner',
            lines: ['Scan() finds the line', 'one parked flag', 'the main way'],
            value: 'O(L) each',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Lookahead box',
            lines: ['ReadString up to \\n', 'trim it, keep the line', 'flags: ready and done'],
            value: 'O(L) each',
            tone: 'green',
            icon: 'box',
            wins: true,
          },
        ],
        footer: 'Here we follow the box. L = the longest line.',
      },
    },
    {
      id: 'fill',
      label: 'The fill helper',
      title: 'fill(): read only when the box is empty',
      tone: 'purple',
      body: [
        'Both buttons start by calling one helper, [[purple|fill()]]. If a line is already waiting (**ready**) or the file has ended (**done**), it does nothing.',
        'Otherwise it reads the next line into the box. That is why pressing hasNext() twice can never skip a line.',
      ],
      note: 'hasNext() = fill(), then say ready. next() = fill(), then hand out the box and empty it.',
      scene: {
        kind: 'cards',
        headline: 'What fill() does',
        cards: [
          {
            title: 'ready',
            lines: ['a line is waiting', 'do nothing'],
            value: 'skip',
            tone: 'purple',
            icon: 'box',
          },
          {
            title: 'done',
            lines: ['the file ended', 'do nothing'],
            value: 'skip',
            tone: 'red',
            icon: 'flag',
          },
          {
            title: 'neither',
            lines: ['read up to \\n', 'trim the end', 'park the line'],
            value: 'read',
            tone: 'green',
            icon: 'scroll',
          },
        ],
        footer: 'Only an empty box on an unfinished file makes it read.',
      },
    },
    {
      id: 'trim',
      label: 'Read and trim',
      title: 'Read up to the newline, then trim',
      tone: 'blue',
      body: [
        "[[blue|ReadString('\\n')]] reads characters until it has read a newline, and returns them **with** the newline on the end.",
        'So fill() cuts the trailing \\n off, and a \\r too if the file came from Windows. What is left goes in the box, and ready becomes true.',
      ],
      note: 'The newline is drawn as \\n: one character.',
      scene: {
        kind: 'array',
        headline: 'The first read on pets.txt',
        rows: [{ label: 'read', values: ['c', 'a', 't', '\\n'] }],
        frames: [
          {
            hint: 'ReadString reads c, a, t and stops right after the newline.',
            marks: [{ from: 0, to: 3, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'ReadString', value: '"cat\\n"', tone: 'blue' },
              { label: 'err', value: 'nil' },
            ],
          },
          {
            hint: 'TrimSuffix cuts the \\n. There is no \\r, so the second trim cuts nothing.',
            marks: [
              { from: 3, tone: 'red', style: 'cross' },
              { from: 0, to: 2, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'nextLine', value: '"cat"', tone: 'purple' },
              { label: 'ready', value: 'true', tone: 'purple' },
            ],
            say: { text: 'cat waits in the box', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Press the buttons',
      title: 'Seven presses on pets.txt',
      tone: 'green',
      body: [
        'Watch the [[blue|read]] arrow (the line ReadString read last), the [[purple|nextLine]] box, and the lines handed out so far.',
        'The second next() comes with no hasNext() first. It does not matter: next() calls fill() itself.',
      ],
      note: 'ReadString runs 4 times: 3 lines, plus 1 that finds the end.',
      scene: {
        ...reader,
        headline: 'Lines handed out, in order',
        frames: [
          {
            hint: 'The reader opens pets.txt. Nothing read, the box is empty.',
            pointers: read(-1),
            board: [{ label: 'call', value: 'open pets.txt' }, ...flags(false, false)],
          },
          {
            hint: 'hasNext(): the box is empty, so fill() reads cat and parks it.',
            values: [['cat', 'dog', 'fox'], ['cat'], [_, _, _]],
            pointers: read(0),
            marks: [{ row: 1, from: 0, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'true', tone: 'green' },
              ...flags(true, false),
            ],
          },
          {
            hint: 'hasNext() again: ready is true, so fill() reads nothing. Still true.',
            pointers: read(0),
            marks: [{ row: 1, from: 0, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'true', tone: 'green' },
              ...flags(true, false),
            ],
          },
          {
            hint: 'next(): fill() does nothing. Take cat from the box, empty it, ready = false.',
            values: [['cat', 'dog', 'fox'], [_], ['cat', _, _]],
            pointers: read(0),
            marks: [{ row: 2, from: 0, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'call', value: 'next()' },
              { label: 'gives', value: 'cat', tone: 'pink' },
              ...flags(false, false),
            ],
          },
          {
            hint: 'next() with no hasNext() first: its own fill() reads dog, then next() hands it out.',
            values: [['cat', 'dog', 'fox'], [_], ['cat', 'dog', _]],
            pointers: read(1),
            marks: [{ row: 2, from: 1, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'call', value: 'next()' },
              { label: 'gives', value: 'dog', tone: 'pink' },
              ...flags(false, false),
            ],
          },
          {
            hint: 'hasNext(): the box is empty, so fill() reads fox and parks it.',
            values: [['cat', 'dog', 'fox'], ['fox'], ['cat', 'dog', _]],
            pointers: read(2),
            marks: [{ row: 1, from: 0, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'true', tone: 'green' },
              ...flags(true, false),
            ],
          },
          {
            hint: 'next(): hand out fox and empty the box.',
            values: [['cat', 'dog', 'fox'], [_], ['cat', 'dog', 'fox']],
            pointers: read(2),
            marks: [{ row: 2, from: 2, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'call', value: 'next()' },
              { label: 'gives', value: 'fox', tone: 'pink' },
              ...flags(false, false),
            ],
          },
          {
            hint: 'hasNext(): fill() reads again, gets nothing and EOF. done = true, box empty: false.',
            pointers: read(3),
            marks: [{ row: 2, from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'false', tone: 'red' },
              ...flags(false, true),
            ],
            say: { text: 'next() gave cat, dog, fox', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'no-newline',
      label: 'No newline at the end',
      title: 'A last line with no newline',
      tone: 'orange',
      body: [
        'Some files end right after the last letter: [[orange|cat\\ndog\\nfox]]. Then ReadString hands back fox **and** EOF in the same call.',
        'fill() still parks fox, but also sets done. So fox is handed out, and the next hasNext() says false without reading again.',
      ],
      note: 'That is why fill() checks len(line) == 0 instead of stopping at the first EOF.',
      scene: {
        kind: 'array',
        headline: 'Same presses, no newline after fox',
        showIndex: false,
        rows: [
          { label: 'file', values: ['cat', 'dog', 'fox'] },
          { label: 'nextLine', values: [_] },
          { label: 'gave', values: ['cat', 'dog', _] },
        ],
        frames: [
          {
            hint: 'cat and dog went out just as before, after 2 reads. The box is empty.',
            pointers: read(1),
            board: [{ label: 'reads', value: '2', tone: 'blue' }, ...flags(false, false)],
          },
          {
            hint: 'hasNext(): ReadString gives "fox" and EOF together. Park fox and set done.',
            values: [['cat', 'dog', 'fox'], ['fox'], ['cat', 'dog', _]],
            pointers: read(2),
            marks: [{ row: 1, from: 0, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'true', tone: 'green' },
              ...flags(true, true),
            ],
          },
          {
            hint: 'next(): hand out fox and empty the box. done stays true.',
            values: [['cat', 'dog', 'fox'], [_], ['cat', 'dog', 'fox']],
            pointers: read(2),
            marks: [{ row: 2, from: 2, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'call', value: 'next()' },
              { label: 'gives', value: 'fox', tone: 'pink' },
              ...flags(false, true),
            ],
          },
          {
            hint: 'hasNext(): done is true, so fill() does not even try to read. false.',
            pointers: read(2),
            marks: [{ row: 2, from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'false', tone: 'red' },
              ...flags(false, true),
            ],
            say: { text: 'only 3 reads: fox kept, no wasted read', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Every line once, in file order',
      tone: 'pink',
      body: [
        'The three next() presses gave [[pink|cat, dog, fox]]: each line once, in order, with no newline on the end.',
        'The double hasNext() skipped nothing, and the box never held more than **one** line.',
      ],
      note: 'Call close() when you are done, to give the file back.',
      scene: {
        kind: 'array',
        headline: 'What next() handed out',
        rows: [{ label: 'next()', values: ['cat', 'dog', 'fox'] }],
        frames: [
          {
            hint: 'Same order as the file. Nothing missing, nothing twice.',
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'presses', value: '4 hasNext, 3 next' },
              { label: 'reads', value: '4', tone: 'blue' },
              { label: 'max in box', value: '1 line', tone: 'purple' },
            ],
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
