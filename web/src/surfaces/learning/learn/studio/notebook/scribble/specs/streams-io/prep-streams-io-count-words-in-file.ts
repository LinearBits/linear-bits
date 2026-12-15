import type { ArrayFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: words.txt = "hi \tcat\n dog " (13 bytes: space, tab, newline, spaces) → 3.
 * Go reference with bufio.ScanWords, instrumented:
 *   Scan #1 → "hi"  count 1 · Scan #2 → "cat" count 2 · Scan #3 → "dog" count 3
 *   Scan #4 → false (only the trailing space was left). Answer 3, err nil.
 * Python solution (in_word flag) on the same text: words start at indices 0, 4, 9 → 3.
 * Naive checks (Python): blanks + 1 = 6; text.split(" ") = ['hi', '\tcat\n', 'dog', ''] → 4 pieces.
 */

const text = ['h', 'i', '␣', '⇥', 'c', 'a', 't', '↵', '␣', 'd', 'o', 'g', '␣'];

const scan = (
  skip: [number, number] | null,
  word: [number, number] | null,
  counted: number,
): Pick<ArrayFrame, 'marks'> => {
  const marks: NonNullable<ArrayFrame['marks']> = [];
  const starts = [0, 4, 9].slice(0, counted);
  const ends = [1, 6, 11];
  starts.forEach((from, k) => {
    const to = ends[k] ?? from;
    if (!word || word[0] !== from) marks.push({ from, to, tone: 'green', style: 'done' });
  });
  if (skip) marks.push({ from: skip[0], to: skip[1], tone: 'faint', style: 'cross' });
  if (word) marks.push({ from: word[0], to: word[1], tone: 'orange', style: 'bracket' });
  return { marks };
};

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-count-words-in-file',
  title: 'How Count Words in File works',
  kicker: 'Spaces, tabs and newlines are just gaps; count the chunks between them',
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
          { icon: 'magnifier', label: 'Scanner', sub: 'reads word by word', tone: 'orange' },
          { icon: 'trophy', label: 'Word count', sub: 'one number', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'streams', tone: 'faint' },
          { from: 1, to: 2, label: '+1 per word', tone: 'faint', dashed: true },
        ],
        footer: 'The file could be huge, so read it as a stream.',
      },
    },
    {
      id: 'blanks',
      label: 'Three kinds of gap',
      title: 'Three blanks, one meaning',
      tone: 'blue',
      body: [
        'Our file has three kinds of blank: a [[blue|space ␣]], a [[purple|tab ⇥]] and a [[orange|newline ↵]]. They look different, but they all do the same job.',
        'Each one only says: the word before me is over. Two blanks in a row are no different from one.',
      ],
      note: 'So cat and dog are separate words even though a newline, not a space, sits between them.',
      scene: {
        kind: 'cards',
        headline: 'All three just end a word',
        cards: [
          {
            title: 'space ␣',
            lines: ['after hi', 'before dog', 'at the very end'],
            value: '3 here',
            tone: 'blue',
            icon: 'letters',
          },
          {
            title: 'tab ⇥',
            lines: ['right before cat'],
            value: '1 here',
            tone: 'purple',
            icon: 'letters',
          },
          {
            title: 'newline ↵',
            lines: ['right after cat'],
            value: '1 here',
            tone: 'orange',
            icon: 'scroll',
          },
        ],
        footer: 'Five blanks in the file, but only three words.',
      },
    },
    {
      id: 'naive',
      label: 'Quick guesses',
      title: 'Count the spaces and add one?',
      tone: 'red',
      body: [
        '**Blanks + 1**: there are 5 blanks, so 6 words? Wrong, because blanks come in runs and one sits at the end.',
        '**Cut at each space**: gives hi, ⇥cat↵, dog and an empty piece: 4. Wrong too. Count the [[green|word starts]] instead: a word starts where a non-blank follows a blank, or the start of the file.',
      ],
      note: 'Runs of blanks and blanks at the ends are exactly what fool the quick guesses.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to count hi␣⇥cat↵␣dog␣',
        cards: [
          {
            title: 'Blanks + 1',
            lines: ['5 blanks + 1', 'gaps come in runs'],
            value: '6 ✗',
            tone: 'red',
            icon: 'dice',
          },
          {
            title: 'Cut at ␣',
            lines: ['hi|⇥cat↵|dog|', 'empty piece too'],
            value: '4 ✗',
            tone: 'red',
            icon: 'puzzle',
          },
          {
            title: 'Word starts',
            lines: ['h, c and d', 'each starts a run'],
            value: '3 ✓',
            tone: 'green',
            icon: 'flag',
            wins: true,
          },
        ],
        footer: 'Count the starts of the runs, not the gaps.',
      },
    },
    {
      id: 'starts',
      label: 'Word starts',
      title: 'A word starts after a gap',
      tone: 'orange',
      body: [
        'Walk the characters with one flag: [[orange|in a word?]] A blank sets it to no. A non-blank while the flag says no is a **new word**: count it and set the flag to yes.',
        'Go’s scanner does the same thing for us: each Scan() skips blanks, then grabs one whole word.',
      ],
      note: 'The flag stops "cat" from being counted three times: only c finds the flag at no.',
      scene: {
        kind: 'array',
        headline: 'The three word starts',
        rows: [{ label: 'file', values: text }],
        frames: [
          {
            hint: 'h is the very first character, c follows a tab, d follows a space.',
            marks: [
              { from: 0, tone: 'green', style: 'ring' },
              { from: 4, tone: 'green', style: 'ring' },
              { from: 9, tone: 'green', style: 'ring' },
              { from: 2, to: 3, tone: 'faint', style: 'fill' },
              { from: 7, to: 8, tone: 'faint', style: 'fill' },
              { from: 12, tone: 'faint', style: 'fill' },
            ],
            pointers: [
              { at: 0, label: 'start', tone: 'green' },
              { at: 4, label: 'start', tone: 'green' },
              { at: 9, label: 'start', tone: 'green' },
            ],
            board: [{ label: 'starts', value: '3', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Scan word by word',
      title: 'The scanner, one Scan() at a time',
      tone: 'green',
      body: [
        'Each [[orange|Scan()]] skips any blanks (crossed out), then brackets one whole word. Every true Scan() adds one to the count.',
      ],
      note: 'The scanner reads the file in chunks, so even a huge file never sits in memory all at once.',
      scene: {
        kind: 'array',
        headline: 'scanner.Split(bufio.ScanWords)',
        rows: [{ label: 'file', values: text }],
        frames: [
          {
            hint: 'The file is open and the scanner sits at the start. count = 0.',
            board: [{ label: 'count', value: '0', tone: 'pink' }],
          },
          {
            hint: 'Scan(): no blanks to skip. It grabs hi and stops at the space. count = 1.',
            ...scan(null, [0, 1], 1),
            board: [
              { label: 'Scan()', value: 'true: hi', tone: 'orange' },
              { label: 'count', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Scan(): skips the space and the tab, grabs cat, stops at the newline. count = 2.',
            ...scan([2, 3], [4, 6], 2),
            board: [
              { label: 'Scan()', value: 'true: cat', tone: 'orange' },
              { label: 'count', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Scan(): skips the newline and the space, grabs dog. count = 3.',
            ...scan([7, 8], [9, 11], 3),
            board: [
              { label: 'Scan()', value: 'true: dog', tone: 'orange' },
              { label: 'count', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Scan(): skips the last space and hits the end of the file. False: the loop stops.',
            ...scan([12, 12], null, 3),
            board: [
              { label: 'Scan()', value: 'false', tone: 'red' },
              { label: 'count', value: '3', tone: 'pink' },
            ],
            say: { text: '3 true Scans → 3 words', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three words',
      tone: 'pink',
      body: [
        'The file holds [[pink|3 words]]: hi, cat and dog. The five blanks, in runs of two, two and one, only separated them.',
        'The trailing space made a fourth Scan() return false, not a fourth word.',
      ],
      note: 'Answer: 3. An empty file, or one with only blanks, gives 0.',
      scene: {
        kind: 'array',
        headline: 'Words in green, gaps faded',
        rows: [{ label: 'file', values: text }],
        frames: [
          {
            hint: 'Three runs of non-blanks, three words.',
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 4, to: 6, tone: 'green', style: 'done' },
              { from: 9, to: 11, tone: 'green', style: 'done' },
              { from: 2, to: 3, tone: 'faint', style: 'fill' },
              { from: 7, to: 8, tone: 'faint', style: 'fill' },
              { from: 12, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'words', value: '3', tone: 'pink' },
              { label: 'blanks', value: '5' },
              { label: 'Scan calls', value: '4', tone: 'orange' },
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
        'Open the file, wrap it in a scanner, and tell the scanner to split on words. Then the loop is just: while Scan() finds another word, count++.',
      ],
      note: 'scanner.Err() reports a read error, if one stopped the loop early instead of the end of the file.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"bufio"\n\t"os"\n)\n\nfunc countWordsInFile(path string) (int, error) {\n\tf, err := os.Open(path)\n\tif err != nil {\n\t\treturn 0, err\n\t}\n\tdefer f.Close()\n\tscanner := bufio.NewScanner(f)\n\tscanner.Split(bufio.ScanWords)\n\tcount := 0\n\tfor scanner.Scan() {\n\t\tcount++\n\t}\n\treturn count, scanner.Err()\n}\n',
        notes: [
          {
            match: 'f, err := os.Open(path)',
            note: 'open words.txt as a stream',
            tone: 'teal',
            role: 'setup',
            why: 'The file could be huge, so it is opened and read piece by piece, never loaded whole.',
          },
          {
            match: 'if err != nil {',
            note: 'could not open it?',
            tone: 'red',
            role: 'guard',
            why: 'A missing file has no words to count; failing early beats reporting a fake 0.',
          },
          {
            match: 'return 0, err',
            note: 'no count, just the error',
            tone: 'red',
            role: 'result',
            why: 'The caller sees the error and knows the 0 is not a real answer.',
          },
          {
            match: 'defer f.Close()',
            note: 'give the file back when done',
            tone: 'teal',
            role: 'setup',
            why: 'defer closes the file on every way out of the function, so no handle is leaked.',
          },
          {
            match: 'scanner := bufio.NewScanner(f)',
            note: 'a scanner over the stream',
            tone: 'orange',
            role: 'setup',
            why: 'The scanner reads the file in small buffered chunks, so memory stays tiny.',
          },
          {
            match: 'scanner.Split(bufio.ScanWords)',
            note: 'skip blanks, grab one whole word per Scan',
            tone: 'orange',
            role: 'setup',
            why: 'ScanWords treats ␣, ⇥ and ↵ alike and skips whole runs, so gaps never make empty words.',
          },
          {
            match: 'count := 0',
            note: 'no words counted yet',
            tone: 'pink',
            role: 'setup',
            why: 'The count starts at 0 so an empty file correctly has no words.',
          },
          {
            match: 'for scanner.Scan()',
            note: 'true for hi, cat, dog; false at the end',
            tone: 'orange',
            role: 'loop',
            why: 'Each successful Scan() is exactly one word start, which is what we want to count.',
          },
          {
            match: 'count++',
            note: 'one more word',
            tone: 'pink',
            role: 'update',
            why: 'We never need the word itself — only how many there were — so just bump the count.',
          },
          {
            match: 'return count, scanner.Err()',
            note: '3, and no error',
            tone: 'green',
            role: 'result',
            why: 'Scan() also stops on a read error, so Err() tells a broken read apart from a real end.',
          },
        ],
        cost: {
          time: 'every character is looked at once → O(file size)',
          space: 'one buffered chunk and one word → O(longest word)',
        },
      },
    },
  ],
};

export default spec;
