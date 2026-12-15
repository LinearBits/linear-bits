import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (the main explainer's): words.txt = "hi \tcat\n dog " (13 bytes) → 3.
 * Instrumented Go on a real temp file:
 *   os.ReadFile → 13 bytes "hi \tcat\n dog " in memory at once.
 *   blanks at 2 3 7 8 12; strings.Fields → ["hi" "cat" "dog"] at 0..1, 4..6, 9..11.
 *   len = 3, err nil. (A missing file → 0 and the open error.)
 * strings.Split(text, " ") for contrast gives ["hi" "\tcat\n" "dog" ""].
 */

const _ = '';
const text = ['h', 'i', '␣', '⇥', 'c', 'a', 't', '↵', '␣', 'd', 'o', 'g', '␣'];

/** Fields after cutting out `found` words (green) — `now` the word just cut, `gap` the blanks passed. */
const cut = (
  found: number,
  now: [number, number] | null,
  gap: [number, number] | null,
): Pick<ArrayFrame, 'marks'> => {
  const spans: [number, number][] = [
    [0, 1],
    [4, 6],
    [9, 11],
  ];
  const marks: NonNullable<ArrayFrame['marks']> = [];
  spans.slice(0, found).forEach(([from, to]) => {
    if (!now || now[0] !== from) marks.push({ from, to, tone: 'green', style: 'done' });
  });
  if (gap) marks.push({ from: gap[0], to: gap[1], tone: 'faint', style: 'cross' });
  if (now) marks.push({ from: now[0], to: now[1], tone: 'orange', style: 'bracket' });
  return { marks };
};

const pieces = ['hi', 'cat', 'dog'];

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-count-words-in-file',
  solution: {
    approachId: 'whole-file-field-split',
    label: 'Whole-file field split',
    file: 'variants/whole-file-field-split.go',
  },
  title: 'Count Words by reading it all',
  kicker: 'Pull the whole file into memory, cut it at the gaps, count the pieces',
  steps: [
    {
      id: 'story',
      label: 'The note',
      title: 'How many words are in the file?',
      tone: 'teal',
      body: [
        'A file called [[teal|words.txt]] holds: hi, a space, a tab, cat, a newline, a space, dog, a space. Thirteen characters in all.',
        'A **word** is a run of characters with no blank in it, as long as it can go. Count the words.',
      ],
      note: 'Blanks are spaces, tabs and newlines. Any mix of them, however long, just separates words.',
      scene: {
        kind: 'story',
        headline: 'Count the chunks between the gaps',
        props: [
          { icon: 'scroll', label: 'words.txt', sub: 'hi␣⇥cat↵␣dog␣', tone: 'teal', badge: '13' },
          { icon: 'magnifier', label: 'Word finder', sub: 'spots the words', tone: 'orange' },
          { icon: 'trophy', label: 'Word count', sub: 'one number', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'reads', tone: 'faint' },
          { from: 1, to: 2, label: '+1 per word', tone: 'faint', dashed: true },
        ],
        footer: 'This time: read the whole file in one go, then cut it up.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A word at a time, or all at once?',
      tone: 'pink',
      body: [
        'The main way streams the file through a scanner: it holds one small chunk at a time and hands out one word per Scan().',
        'This way is shorter: [[blue|read the whole file]] into memory with one call, let strings.Fields [[orange|cut it at every run of blanks]], and count the pieces. Easy for a note, but the **whole file** must fit in memory.',
      ],
      note: 'Both look at every character once. The difference is how much of the file sits in memory at the same time.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count the words',
        cards: [
          {
            title: 'Scanner stream',
            lines: ['read one chunk at a time', 'Scan() grabs one word', 'the main way'],
            value: 'a chunk',
            tone: 'blue',
            icon: 'magnifier',
          },
          {
            title: 'Read it all',
            lines: ['load the whole file', 'cut at every blank run', 'count the pieces'],
            value: 'whole file',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow read it all, then cut.',
      },
    },
    {
      id: 'read-all',
      label: 'Read it all',
      title: 'One call copies the whole file',
      tone: 'teal',
      body: [
        '[[teal|os.ReadFile]] opens the file, copies every byte into memory, and closes it again. All 13 characters arrive at once.',
        'For our note that is nothing. For a 4 GiB log file it means 4 GiB of memory before a single word is counted.',
      ],
      note: 'If the file is missing, ReadFile fails and the function answers 0 with that error.',
      scene: {
        kind: 'array',
        headline: 'Memory, before and after os.ReadFile',
        rows: [{ label: 'memory', values: text.map(() => _) }],
        frames: [
          {
            hint: 'Before: words.txt sits on the disk. Nothing of it is in memory yet.',
            board: [
              { label: 'on disk', value: '13 bytes' },
              { label: 'in memory', value: '0 bytes', tone: 'teal' },
            ],
          },
          {
            hint: 'os.ReadFile: all 13 bytes land in memory in one go, blanks and all.',
            values: [text],
            marks: [{ from: 0, to: 12, tone: 'teal', style: 'fill' }],
            board: [
              { label: 'on disk', value: '13 bytes' },
              { label: 'in memory', value: '13 bytes', tone: 'teal' },
            ],
            say: { text: 'the whole file at once', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'cut',
      label: 'Cut at the gaps',
      title: 'strings.Fields cuts out the words',
      tone: 'orange',
      body: [
        '[[orange|strings.Fields]] treats any run of blanks, however long, as one gap. It cuts the text at the gaps and throws the blank bits away.',
        'Blanks at the very start or end make no empty pieces: only real words come out.',
      ],
      note: 'Cutting at single spaces instead would give hi, ⇥cat↵, dog and an empty piece: 4. Fields gets it right.',
      scene: {
        kind: 'array',
        headline: 'strings.Fields(string(contents))',
        rows: [{ label: 'memory', values: text }],
        frames: [
          {
            hint: 'The text in memory. No pieces cut yet.',
            strip: { label: 'pieces', items: [] },
          },
          {
            hint: 'From the start: h, i, then a space. Cut out the first piece, hi.',
            ...cut(1, [0, 1], null),
            strip: { label: 'pieces', items: pieces.slice(0, 1) },
            board: [{ label: 'cut', value: 'hi', tone: 'orange' }],
          },
          {
            hint: 'Space and tab are one gap. Then c, a, t up to the newline: cut out cat.',
            ...cut(2, [4, 6], [2, 3]),
            strip: { label: 'pieces', items: pieces.slice(0, 2) },
            board: [{ label: 'cut', value: 'cat', tone: 'orange' }],
          },
          {
            hint: 'Newline and space are one gap. Then d, o, g up to the last space: cut out dog.',
            ...cut(3, [9, 11], [7, 8]),
            strip: { label: 'pieces', items: pieces },
            board: [{ label: 'cut', value: 'dog', tone: 'orange' }],
          },
          {
            hint: 'The last space ends the text. No word after it, so no fourth piece.',
            ...cut(3, null, [12, 12]),
            strip: { label: 'pieces', items: pieces },
            board: [{ label: 'pieces', value: '3', tone: 'pink' }],
            say: { text: 'Fields gives hi, cat, dog', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three pieces, three words',
      tone: 'pink',
      body: [
        'The pieces are hi, cat and dog. Their count, [[pink|len = 3]], is the answer.',
        'The five blanks, in runs of two, two and one, only separated the words.',
      ],
      note: 'Answer: 3, with no error. An empty file, or one with only blanks, gives no pieces: 0.',
      scene: {
        kind: 'array',
        headline: 'What Fields handed back',
        rows: [{ label: 'pieces', values: pieces }],
        frames: [
          {
            hint: 'Three pieces in the slice. len counts them.',
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'len', value: '3', tone: 'pink' },
              { label: 'err', value: 'nil', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'The memory bill',
      title: 'The bigger the file, the bigger the bill',
      tone: 'purple',
      body: [
        'Reading it all is quick: every byte is copied once and looked at once. But memory grows with the file: [[red|every byte]] is held at the same time.',
        'The scanner never holds more than a chunk and the current word, however big the file is.',
      ],
      note: 'In fact a bit more: string(contents) makes a second copy of the bytes as text.',
      scene: {
        kind: 'growth',
        headline: 'Memory held to count the words',
        rows: [
          { left: 'words.txt', right: '13 bytes held' },
          { left: '1 MiB book', right: '1 MiB held' },
          { left: '4 GiB log', right: '4 GiB held' },
        ],
        mood: 'worried',
        footer: 'Fine for small files. Stream the big ones.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'Two lines do the work: os.ReadFile pulls in every byte, and strings.Fields cuts the text into words. len counts them.',
      ],
      note: 'strings.Fields counts tabs, newlines and spaces all as blanks, like the scanner does.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"os"\n\t"strings"\n)\n\nfunc countWordsInFile(path string) (int, error) {\n\tcontents, err := os.ReadFile(path)\n\tif err != nil {\n\t\treturn 0, err\n\t}\n\treturn len(strings.Fields(string(contents))), nil\n}\n',
        notes: [
          {
            match: 'contents, err := os.ReadFile(path)',
            note: 'the whole file into memory at once',
            tone: 'blue',
            role: 'setup',
            why: 'Reading all 13 bytes at once keeps the code tiny, but a huge file would need that much memory — the stream way does not.',
          },
          {
            match: 'if err != nil {',
            note: 'missing or unreadable file?',
            tone: 'red',
            role: 'guard',
            why: 'A file that cannot be read has no words to count, so it must not pretend to have 0.',
          },
          {
            match: 'return 0, err',
            note: 'then 0 words and the error',
            tone: 'red',
            role: 'result',
            why: 'The error tells the caller the 0 is not a real count.',
          },
          {
            match: 'return len(strings.Fields(string(contents))), nil',
            note: 'cut at blank runs, count the pieces',
            tone: 'green',
            role: 'result',
            why: 'Fields treats any run of spaces, tabs or newlines as one gap, so "hi \\tcat\\n dog " gives 3 words, not 4.',
          },
        ],
        cost: {
          time: 'every byte copied once and checked once → O(B)',
          space: 'the whole file sits in memory → O(B)',
        },
      },
    },
  ],
};

export default spec;
