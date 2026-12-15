import type { ArrayFrame, ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: pets.txt = "cat\ndog\nfox\n"; calls hasNext, hasNext, next, next,
 * hasNext, next, hasNext. Instrumented Go reference (Python agrees):
 *   hasNext → true  (Scan #1 lands on cat, parked = true)
 *   hasNext → true  (already parked: no Scan)
 *   next    → "cat" (parked = false)
 *   next    → "dog" (its own hasNext: Scan #2 lands on dog, then unpark)
 *   hasNext → true  (Scan #3 lands on fox)
 *   next    → "fox"
 *   hasNext → false (Scan #4 finds nothing; parked stays false)
 * Broken "peek and drop" reader (hasNext reads a line and throws it away), run in
 * Python on the same file: hasNext → true, hasNext → true, next → "fox", hasNext → false.
 */

const _ = '';

const reader: Omit<ArrayScene, 'frames' | 'headline'> = {
  kind: 'array',
  showIndex: false,
  rows: [
    { label: 'file', values: ['cat', 'dog', 'fox'] },
    { label: 'parked', values: ['no'] },
    { label: 'gave', values: [_, _, _] },
  ],
};

const scan = (at: number): NonNullable<ArrayFrame['pointers']> => [
  { row: 0, at, label: 'scan', tone: 'blue' },
];

const spec: ScribbleSpec = {
  itemId: 'file-line-iterator-core',
  title: 'How the File Line Iterator works',
  kicker: 'A reader that peeks at one line, parks it, and hands it over on request',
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
        footer: 'Draining the reader gives every line, in order.',
      },
    },
    {
      id: 'buttons',
      label: 'Two buttons',
      title: 'The reader has two buttons',
      tone: 'blue',
      body: [
        '[[green|hasNext()]] answers: is there another line? True or false.',
        '[[blue|next()]] hands out that line. The catch: you may press hasNext() **twice in a row**, and that must not skip a line.',
      ],
      note: 'You may also press next() without asking hasNext() first. It still has to work.',
      scene: {
        kind: 'cards',
        headline: 'Press a button, the reader answers',
        cards: [
          {
            title: 'hasNext()',
            lines: ['another line left?', 'true or false', 'ask twice: same answer'],
            tone: 'green',
            icon: 'magnifier',
          },
          {
            title: 'next()',
            lines: ['hand out the next line', 'without its newline', 'each line exactly once'],
            tone: 'blue',
            icon: 'ticket',
          },
        ],
        footer: 'Asking a question must never use up the answer.',
      },
    },
    {
      id: 'ideas',
      label: 'Three ideas',
      title: 'Three ways to build it',
      tone: 'orange',
      body: [
        '**Read it all**: load every line into a list first. Easy, but a huge file means a huge list.',
        '**Peek and drop**: hasNext() reads a line to check, then forgets it. That line is lost. **Park one**: read a line to check, then [[green|keep it parked]] until next() takes it.',
      ],
      note: 'Parking holds just one line, so the memory stays tiny however big the file is.',
      scene: {
        kind: 'cards',
        headline: 'How does hasNext() know?',
        cards: [
          {
            title: 'Read it all',
            lines: ['loads every line', 'before any press'],
            value: 'too big',
            tone: 'red',
            icon: 'shelf',
          },
          {
            title: 'Peek and drop',
            lines: ['peeks at a line', 'then forgets it'],
            value: 'skips',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'Park one',
            lines: ['peeks at a line', 'keeps it parked'],
            value: '1 line',
            tone: 'green',
            icon: 'car',
            wins: true,
          },
        ],
        footer: 'Only the parking reader is both small and correct.',
      },
    },
    {
      id: 'drop',
      label: 'Peek and drop',
      title: 'Why dropping the peek is wrong',
      tone: 'red',
      body: [
        'Watch the broken reader. Its hasNext() reads a line just to see if one exists, then [[red|throws it away]].',
        'Press hasNext() twice and next() once: you should get cat. You get fox.',
      ],
      note: 'This is exactly the bug the problem warns about: asking twice must not skip a line.',
      scene: {
        kind: 'array',
        headline: 'A reader that forgets what it peeked',
        showIndex: false,
        rows: [
          { label: 'file', values: ['cat', 'dog', 'fox'] },
          { label: 'gave', values: [_] },
        ],
        frames: [
          {
            hint: 'Nothing read yet. The read spot is before the first line.',
            pointers: scan(-1),
          },
          {
            hint: 'hasNext(): reads cat to check, says true, and throws cat away.',
            pointers: scan(0),
            marks: [{ row: 0, from: 0, tone: 'red', style: 'cross' }],
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'hasNext() again: reads dog, says true, throws dog away too.',
            pointers: scan(1),
            marks: [{ row: 0, from: 0, to: 1, tone: 'red', style: 'cross' }],
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'next(): reads the next line, fox. Cat and dog were never handed out!',
            values: [['cat', 'dog', 'fox'], ['fox']],
            pointers: scan(2),
            marks: [
              { row: 0, from: 0, to: 1, tone: 'red', style: 'cross' },
              { row: 1, from: 0, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'next()' },
              { label: 'gives', value: 'fox', tone: 'red' },
            ],
            say: { text: 'wanted cat, got fox: two lines lost', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'park',
      label: 'The parking flag',
      title: 'Scan once, then park it',
      tone: 'purple',
      body: [
        'Go’s scanner has a read spot. [[blue|Scan()]] moves it to the next line and says true, or false at the end. [[blue|Text()]] reads the line it sits on, as often as you like.',
        'One flag, **parked**, remembers: "I already scanned a line nobody has taken." hasNext() only scans when nothing is parked.',
      ],
      note: 'Text() never moves the read spot. Only Scan() does, so the parked line stays safe.',
      scene: {
        ...reader,
        headline: 'parked = a line is waiting',
        frames: [
          {
            hint: 'Fresh reader: the read spot is before the first line, and nothing is parked.',
            pointers: scan(-1),
            board: [{ label: 'parked', value: 'no' }],
          },
          {
            hint: 'parked is no: hasNext() must Scan(). The read spot moves onto cat.',
            values: [['cat', 'dog', 'fox'], ['yes'], [_, _, _]],
            pointers: scan(0),
            marks: [{ row: 1, from: 0, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'Scan()', value: 'true: on cat', tone: 'blue' },
            ],
          },
          {
            hint: 'parked is yes: hasNext() just says true. No Scan, so cat is not skipped.',
            pointers: scan(0),
            marks: [{ row: 1, from: 0, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'Scan()', value: 'not called' },
            ],
            say: { text: 'ask as often as you like: the answer waits', tone: 'purple' },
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
        'Watch the [[blue|scan]] arrow (the read spot), the **parked** flag, and the lines handed out so far.',
        'Notice the second next(): nobody asked hasNext() first, so next() asks it itself.',
      ],
      note: 'Scan() is called 4 times: 3 lines found, plus 1 that finds the end.',
      scene: {
        ...reader,
        headline: 'Lines handed out, in order',
        frames: [
          {
            hint: 'The reader opens pets.txt. Nothing scanned, nothing parked.',
            pointers: scan(-1),
            board: [
              { label: 'call', value: 'open pets.txt' },
              { label: 'gives', value: '—' },
            ],
          },
          {
            hint: 'hasNext(): nothing parked, so Scan() moves onto cat and parks it.',
            values: [['cat', 'dog', 'fox'], ['yes'], [_, _, _]],
            pointers: scan(0),
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'Scan calls', value: '1', tone: 'blue' },
            ],
          },
          {
            hint: 'hasNext() again: cat is already parked. No Scan; still true.',
            pointers: scan(0),
            marks: [{ row: 1, from: 0, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'Scan calls', value: '1', tone: 'blue' },
            ],
          },
          {
            hint: 'next(): cat is parked, so un-park it and hand out Text(): cat.',
            values: [['cat', 'dog', 'fox'], ['no'], ['cat', _, _]],
            pointers: scan(0),
            marks: [{ row: 2, from: 0, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'call', value: 'next()' },
              { label: 'gives', value: 'cat', tone: 'pink' },
              { label: 'Scan calls', value: '1', tone: 'blue' },
            ],
          },
          {
            hint: 'next() with no hasNext() first: it asks hasNext() itself, scans dog, hands it out.',
            values: [['cat', 'dog', 'fox'], ['no'], ['cat', 'dog', _]],
            pointers: scan(1),
            marks: [{ row: 2, from: 1, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'call', value: 'next()' },
              { label: 'gives', value: 'dog', tone: 'pink' },
              { label: 'Scan calls', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'hasNext(): nothing parked, so Scan() moves onto fox and parks it.',
            values: [['cat', 'dog', 'fox'], ['yes'], ['cat', 'dog', _]],
            pointers: scan(2),
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'true', tone: 'green' },
              { label: 'Scan calls', value: '3', tone: 'blue' },
            ],
          },
          {
            hint: 'next(): un-park fox and hand it out.',
            values: [['cat', 'dog', 'fox'], ['no'], ['cat', 'dog', 'fox']],
            pointers: scan(2),
            marks: [{ row: 2, from: 2, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'call', value: 'next()' },
              { label: 'gives', value: 'fox', tone: 'pink' },
              { label: 'Scan calls', value: '3', tone: 'blue' },
            ],
          },
          {
            hint: 'hasNext(): Scan() runs off the end and says false. parked stays no.',
            pointers: scan(3),
            marks: [{ row: 2, from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'call', value: 'hasNext()' },
              { label: 'gives', value: 'false', tone: 'red' },
              { label: 'Scan calls', value: '4', tone: 'blue' },
            ],
            say: { text: 'next() gave cat, dog, fox', tone: 'green' },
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
        'The double hasNext() skipped nothing, and the reader never held more than **one** line.',
      ],
      note: 'Go’s scanner also trims a trailing \\r, so Windows-style lines come out clean too.',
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
              { label: 'Scan calls', value: '4', tone: 'blue' },
              { label: 'max parked', value: '1 line', tone: 'purple' },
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
        'The machine is a scanner on the open file plus one parked flag. hasNext() scans only when nothing is parked; next() makes sure a line is parked, un-parks it, and returns Text().',
      ],
      note: 'close() lets the caller give the file back when they are done.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"bufio"\n\t"os"\n)\n\ntype fileLineIterator struct {\n\tscanner *bufio.Scanner\n\tfile    *os.File\n\tparked  bool\n\terr     error\n}\n\nfunc newFileLineIterator(path string) (*fileLineIterator, error) {\n\tf, err := os.Open(path)\n\tif err != nil {\n\t\treturn nil, err\n\t}\n\treturn &fileLineIterator{scanner: bufio.NewScanner(f), file: f}, nil\n}\n\nfunc (it *fileLineIterator) hasNext() bool {\n\tif !it.parked {\n\t\tit.parked = it.scanner.Scan()\n\t\tit.err = it.scanner.Err()\n\t}\n\treturn it.parked\n}\n\nfunc (it *fileLineIterator) next() string {\n\tif !it.hasNext() {\n\t\tpanic("fileLineIterator: no line left")\n\t}\n\tit.parked = false\n\treturn it.scanner.Text()\n}\n\nfunc (it *fileLineIterator) close() error {\n\tif it.file != nil {\n\t\treturn it.file.Close()\n\t}\n\treturn nil\n}\n',
        notes: [
          {
            match: 'parked  bool',
            note: 'the parked flag',
            tone: 'purple',
            role: 'setup',
            why: "One yes/no is the reader's whole memory: is a scanned line [[purple|parked]], waiting to be handed out?",
          },
          {
            match: 'f, err := os.Open(path)',
            note: 'open pets.txt for reading',
            tone: 'teal',
            role: 'setup',
            why: 'The reader streams from the file itself, so it needs an open handle — never the whole text in memory.',
          },
          {
            match: 'if err != nil {',
            note: 'no such file? stop right here',
            tone: 'red',
            role: 'guard',
            why: 'A missing or locked file must fail at the start, before anyone presses a button.',
          },
          {
            match: 'return nil, err',
            note: 'hand the error back, no reader',
            tone: 'red',
            role: 'result',
            why: 'The caller decides what to do; the reader never pretends a broken file is just empty.',
          },
          {
            match: 'return &fileLineIterator',
            note: 'the read spot, before the first line',
            tone: 'blue',
            role: 'result',
            why: 'A fresh reader has scanned nothing and parked nothing, so the first hasNext() is the one that reads cat.',
          },
          {
            match: 'if !it.parked',
            note: 'nothing waiting? then scan',
            tone: 'purple',
            role: 'branch',
            why: 'Only scan when no line is parked — scanning again would skip cat, like the forgetful reader did.',
          },
          {
            match: 'it.parked = it.scanner.Scan()',
            note: 'move onto the next line; false at the end',
            tone: 'blue',
            role: 'move',
            why: 'Scan() reads one line and says if it found one, so that answer is exactly "is a line now waiting?".',
          },
          {
            match: 'it.err = it.scanner.Err()',
            note: 'remember if the read broke',
            tone: 'red',
            role: 'store',
            why: 'Scan() says false both at the end and on a broken read; keeping Err() lets the caller tell the two apart.',
          },
          {
            match: 'return it.parked',
            note: 'a line is waiting → true',
            tone: 'green',
            role: 'result',
            why: 'Asking twice gives the same answer, because the flag only changes when next() takes the line.',
          },
          {
            match: 'if !it.hasNext()',
            note: 'next() asks hasNext() itself',
            tone: 'green',
            role: 'guard',
            why: 'next() works even if nobody asked first: hasNext() scans and parks a line when needed.',
          },
          {
            match: 'panic(',
            note: 'pressed next() with no lines left',
            tone: 'red',
            role: 'guard',
            why: 'After fox there is nothing to hand out, and returning "" would look like a real empty line.',
          },
          {
            match: 'it.parked = false',
            note: 'un-park: this line is taken',
            tone: 'purple',
            role: 'update',
            why: 'Clearing the flag means the next hasNext() must scan again, so each line is handed out exactly once.',
          },
          {
            match: 'return it.scanner.Text()',
            note: 'the line, without its newline',
            tone: 'pink',
            role: 'result',
            why: 'The scanner still holds the parked line, so next() just reads it — cat, then dog, then fox.',
          },
          {
            match: 'if it.file != nil',
            note: 'is a file still open?',
            tone: 'teal',
            role: 'guard',
            why: 'Only close what was opened, so close() is safe to call on any reader.',
          },
          {
            match: 'return it.file.Close()',
            note: 'give pets.txt back to the system',
            tone: 'teal',
            role: 'result',
            why: 'Open files are a limited resource; closing frees the handle and reports any last error.',
          },
          {
            match: 'return nil',
            note: 'no file: nothing to close',
            tone: 'teal',
            role: 'result',
            why: 'A reader with no open file has nothing to release, so close() simply succeeds.',
          },
        ],
        cost: {
          time: 'every line is scanned once → O(total size of the file)',
          space: 'one buffer and one parked line → O(longest line)',
        },
      },
    },
  ],
};

export default spec;
