import type { ArrayFrame, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): a file holding "stressed" (8 bytes) → "desserts".
 * Random-access byte swap, run on a real temp file (the file re-read after every write):
 *   size 8 → left 0, right 7
 *   left 0 right 7: ReadAt → first 's', second 'd' · WriteAt(second, 0) → "dtressed"
 *                   · WriteAt(first, 7) → "dtresses"
 *   left 1 right 6: first 't', second 'e' → "deresses" → "deressts"
 *   left 2 right 5: first 'r', second 's' → "desessts" → "desesrts"
 *   left 3 right 4: first 'e', second 's' → "desssrts" → "desserts"
 *   left 4 right 3: left < right fails, stop. Sync → nil. The file reads "desserts".
 * 4 pairs × (2 reads + 2 writes) = 16 one-byte disk trips. Memory: the two 1-byte cups.
 * An empty file: size 0 → right = −1, the loop never runs. A missing file: OpenFile's error.
 */

const LETTERS = ['s', 't', 'r', 'e', 's', 's', 'e', 'd'];

/** The fingers on the pair being swapped. */
const fingers = (left: number, right: number): NonNullable<ArrayFrame['pointers']> => [
  { row: 0, at: left, label: 'left', tone: 'blue' },
  { row: 0, at: right, label: 'right', tone: 'orange' },
];

/** The settled outer pairs (both ends), after `pairs` swaps. */
const settled = (pairs: number): NonNullable<ArrayFrame['marks']> =>
  pairs === 0
    ? []
    : [
        { row: 0, from: 0, to: pairs - 1, tone: 'green', style: 'done' },
        { row: 0, from: 8 - pairs, to: 7, tone: 'green', style: 'done' },
      ];

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-reverse-content-of-file-in-place',
  solution: {
    approachId: 'random-access-byte-swap',
    label: 'Random-access byte swap',
    file: 'variants/random-access-byte-swap.go',
  },
  title: 'Reverse a File by swapping on disk',
  kicker: 'Never load the note: pick up one byte from each end, and put them back crosswise',
  steps: [
    {
      id: 'story',
      label: 'The backwards note',
      title: 'Flip the note around',
      tone: 'teal',
      body: [
        'A file called notes.txt holds one word: [[teal|stressed]]. Flip it so the last byte comes first and the first comes last.',
        'Read backwards, “stressed” becomes [[pink|desserts]]! The flipped bytes must go back into the **same** file. An empty file just stays empty.',
      ],
      note: 'A file is a row of bytes. Here each letter is one byte.',
      scene: {
        kind: 'story',
        headline: 'Same file, bytes in reverse order',
        props: [
          { icon: 'scroll', label: 'notes.txt', sub: 'stressed', tone: 'teal', badge: '8 B' },
          { icon: 'robot', label: 'Flipper', sub: 'read, flip, write', tone: 'purple' },
          { icon: 'scroll', label: 'notes.txt', sub: 'desserts', tone: 'pink', badge: '8 B' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'read', tone: 'faint' },
          { from: 1, to: 2, label: 'write back', tone: 'faint', dashed: true },
        ],
        footer: 'This time: fix the bytes right in the file, two at a time.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Load it all, or swap on the disk?',
      tone: 'pink',
      body: [
        'The main way reads the [[blue|whole file]] into memory, swaps the mirror pairs there, and writes it all back at the end.',
        'This way never loads the file. It opens it for reading **and** writing, picks up [[green|one byte from each end]], and puts them back crosswise, stepping inward. Memory stays tiny, even for a huge file.',
      ],
      note: 'The price: four tiny trips to the disk for every pair, instead of one big read and one big write. Usually slower, but it never runs out of memory.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to flip a file',
        cards: [
          {
            title: 'Read it all',
            lines: ['whole file into memory', 'swap pairs there', 'the main way'],
            value: 'n bytes',
            tone: 'blue',
            icon: 'folder',
          },
          {
            title: 'Swap on disk',
            lines: [
              'read 1 byte from each end',
              'write them back crosswise',
              'step both ends inward',
            ],
            value: '2 bytes',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Memory each way needs. Both visit every byte once.',
      },
    },
    {
      id: 'key-idea',
      label: 'Two little cups',
      title: 'Hold both bytes before writing',
      tone: 'orange',
      body: [
        'The code keeps two one-byte cups, [[blue|first]] and [[orange|second]]. It fills **both** before it writes anything.',
        'That order matters. The first write covers up the front byte on the disk, but its copy is safe in a cup, ready for the second write.',
      ],
      note: 'ReadAt and WriteAt jump straight to a byte’s spot in the file: that is what “random access” means.',
      scene: {
        kind: 'array',
        headline: 'notes.txt on the disk, and two cups',
        rows: [
          { label: 'file', values: LETTERS },
          { label: 'first', values: [''], showIndex: false },
          { label: 'second', values: [''], showIndex: false },
        ],
        frames: [
          {
            hint: 'The file on the disk, 8 bytes. left is on byte 0, right on byte 7. The cups are empty.',
            pointers: fingers(0, 7),
            board: [
              { label: 'size', value: '8 bytes' },
              { label: 'left', value: '0', tone: 'blue' },
              { label: 'right', value: '7', tone: 'orange' },
            ],
          },
          {
            hint: 'ReadAt copies byte 0, s, into first and byte 7, d, into second.',
            values: [LETTERS, ['s'], ['d']],
            pointers: fingers(0, 7),
            links: [
              { from: [0, 0], to: [1, 0], tone: 'blue', label: 'ReadAt' },
              { from: [0, 7], to: [2, 0], tone: 'orange', label: 'ReadAt' },
            ],
            board: [
              { label: 'first', value: 's', tone: 'blue' },
              { label: 'second', value: 'd', tone: 'orange' },
            ],
          },
          {
            hint: 'WriteAt puts second (d) at byte 0. The disk reads dtressed: two d’s, s only in a cup!',
            values: [['d', 't', 'r', 'e', 's', 's', 'e', 'd'], ['s'], ['d']],
            pointers: fingers(0, 7),
            links: [{ from: [2, 0], to: [0, 0], tone: 'orange' }],
            marks: [{ row: 1, from: 0, tone: 'blue', style: 'ring' }],
            board: [
              { label: 'file', value: 'dtressed', tone: 'red' },
              { label: 'safe in cup', value: 's', tone: 'blue' },
            ],
          },
          {
            hint: 'WriteAt puts first (s) at byte 7. Both ends are swapped, and nothing was lost.',
            values: [['d', 't', 'r', 'e', 's', 's', 'e', 's'], ['s'], ['d']],
            pointers: fingers(0, 7),
            links: [{ from: [1, 0], to: [0, 7], tone: 'blue', label: 'WriteAt' }],
            marks: settled(1),
            board: [{ label: 'file', value: 'dtresses', tone: 'green' }],
            say: { text: 'read both, then write both', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Swap inward',
      title: 'Four pairs, swapped on the disk',
      tone: 'green',
      body: [
        'Each frame is one pair: fill both cups from bytes [[blue|left]] and [[orange|right]], write them back crosswise, then both fingers step one byte inward.',
        'Keep going while left is before right. When they meet or cross, every byte is in its new spot.',
      ],
      note: 'With an odd length the middle byte has no partner. It stays put, which is right.',
      scene: {
        kind: 'array',
        headline: 'notes.txt, swapped in place on the disk',
        rows: [
          { label: 'file', values: LETTERS },
          { label: 'first', values: [''], showIndex: false },
          { label: 'second', values: [''], showIndex: false },
        ],
        frames: [
          {
            hint: 'Start: left = 0, right = 7. left < right, so swap.',
            pointers: fingers(0, 7),
            board: [{ label: 'disk trips', value: '0' }],
          },
          {
            hint: 'left 0, right 7: the cups get s and d. d goes to byte 0, s to byte 7.',
            values: [['d', 't', 'r', 'e', 's', 's', 'e', 's'], ['s'], ['d']],
            pointers: fingers(0, 7),
            hops: [{ from: 0, to: 7, tone: 'green', both: true }],
            marks: settled(1),
            board: [{ label: 'disk trips', value: '4', tone: 'green' }],
          },
          {
            hint: 'Step in to left 1, right 6: the cups get t and e. e goes to byte 1, t to byte 6.',
            values: [['d', 'e', 'r', 'e', 's', 's', 't', 's'], ['t'], ['e']],
            pointers: fingers(1, 6),
            hops: [{ from: 1, to: 6, tone: 'green', both: true }],
            marks: settled(2),
            board: [{ label: 'disk trips', value: '8', tone: 'green' }],
          },
          {
            hint: 'Step in to left 2, right 5: the cups get r and s. s goes to byte 2, r to byte 5.',
            values: [['d', 'e', 's', 'e', 's', 'r', 't', 's'], ['r'], ['s']],
            pointers: fingers(2, 5),
            hops: [{ from: 2, to: 5, tone: 'green', both: true }],
            marks: settled(3),
            board: [{ label: 'disk trips', value: '12', tone: 'green' }],
          },
          {
            hint: 'Step in to left 3, right 4, the middle pair: the cups get e and s. Swapped.',
            values: [['d', 'e', 's', 's', 'e', 'r', 't', 's'], ['e'], ['s']],
            pointers: fingers(3, 4),
            hops: [{ from: 3, to: 4, tone: 'green', both: true }],
            marks: settled(4),
            board: [{ label: 'disk trips', value: '16', tone: 'green' }],
          },
          {
            hint: 'Step in to left 4, right 3: left is not before right any more. Stop, and Sync.',
            pointers: fingers(4, 3),
            marks: settled(4),
            board: [
              { label: 'disk trips', value: '16 = 4 pairs × 4', tone: 'green' },
              { label: 'file', value: 'desserts', tone: 'pink' },
            ],
            say: { text: '8 bytes, 4 swaps, and never more than 2 bytes held', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The flipped file',
      title: 'The same file, flipped',
      tone: 'pink',
      body: [
        'notes.txt now holds [[pink|desserts]]. Same name, same size: no new file was made, and the file never sat in memory.',
        'Sync asks the computer to really put the changes on the disk before the function says “done”.',
      ],
      note: 'Careful with letters that take two bytes, like é: flipping bytes splits them, so the text can come out garbled.',
      scene: {
        kind: 'array',
        headline: 'notes.txt before and after',
        rows: [
          { label: 'before', values: LETTERS },
          { label: 'after', values: ['d', 'e', 's', 's', 'e', 'r', 't', 's'] },
        ],
        frames: [
          {
            hint: 'The byte in spot 0 now came from spot 7, spot 1 from spot 6, and so on.',
            links: [
              { from: [0, 7], to: [1, 0], tone: 'blue' },
              { from: [0, 0], to: [1, 7], tone: 'orange' },
            ],
            marks: [{ row: 1, from: 0, to: 7, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'file', value: 'desserts', tone: 'pink' },
              { label: 'size', value: '8 bytes, same' },
              { label: 'held', value: '2 bytes', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Memory needed',
      title: 'Tiny memory, even for a giant file',
      tone: 'purple',
      body: [
        'The main way needs room in memory for the **whole** file. This way only ever holds the two cups: 2 bytes, whatever the size.',
        'Both visit every byte once, so both take O(n) time. But this way makes 2 small reads and 2 small writes per pair, which is slower in practice than one big read and write.',
      ],
      note: 'An empty file has right = −1, so left < right is false at once: nothing to swap.',
      scene: {
        kind: 'growth',
        headline: 'Memory: load it all vs. two cups',
        rows: [
          { left: '8 B note', right: '8 B vs 2 B' },
          { left: '1 MB photo', right: '1 MB vs 2 B' },
          { left: '4 GB video', right: '4 GB vs 2 B' },
        ],
        mood: 'happy',
        footer: 'Trips to the disk: 4 per pair, 16 for our 8-byte note.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'Open the file for reading and writing, ask its size, put left and right on the two ends. Each loop fills the two cups with ReadAt, writes them back crosswise with WriteAt, and steps inward.',
      ],
      note: 'Every disk step can fail (a full disk, a locked file), so each one checks err and gives up early.',
      scene: {
        kind: 'code',
        code: 'import "os"\n\nfunc reverseContentOfFileInPlace(path string) error {\n\tfile, err := os.OpenFile(path, os.O_RDWR, 0)\n\tif err != nil {\n\t\treturn err\n\t}\n\tdefer file.Close()\n\tinfo, err := file.Stat()\n\tif err != nil {\n\t\treturn err\n\t}\n\tleft, right := int64(0), info.Size()-1\n\tfirst := []byte{0}\n\tsecond := []byte{0}\n\tfor left < right {\n\t\tif _, err = file.ReadAt(first, left); err != nil {\n\t\t\treturn err\n\t\t}\n\t\tif _, err = file.ReadAt(second, right); err != nil {\n\t\t\treturn err\n\t\t}\n\t\tif _, err = file.WriteAt(second, left); err != nil {\n\t\t\treturn err\n\t\t}\n\t\tif _, err = file.WriteAt(first, right); err != nil {\n\t\t\treturn err\n\t\t}\n\t\tleft++\n\t\tright--\n\t}\n\treturn file.Sync()\n}\n',
        notes: [
          {
            match: 'os.OpenFile(path, os.O_RDWR, 0)',
            note: 'open to read and write; load nothing',
            tone: 'teal',
            role: 'setup',
            why: 'Opening read-write lets this method edit bytes where they sit — the file is never loaded into memory.',
          },
          {
            match: 'if err != nil {',
            note: 'could not open it?',
            tone: 'red',
            role: 'guard',
            why: 'A missing or locked file cannot be reversed, so stop before touching anything.',
          },
          {
            match: 'return err',
            note: 'no such file? report it',
            tone: 'red',
            role: 'result',
            why: 'The caller learns why nothing changed.',
          },
          {
            match: 'defer file.Close()',
            note: 'close the file when we are done',
            tone: 'teal',
            role: 'setup',
            why: 'defer closes the handle on every way out, even the error returns.',
          },
          {
            match: 'info, err := file.Stat()',
            note: 'ask the file its size',
            tone: 'teal',
            role: 'lookup',
            why: 'The size tells where the last byte is (7 for "stressed") without reading the file.',
          },
          {
            match: 'if err != nil {',
            note: 'size unknown?',
            tone: 'red',
            role: 'guard',
            why: 'Without the size, the right finger has nowhere to start.',
          },
          {
            match: 'return err',
            note: 'size unknown? report it',
            tone: 'red',
            role: 'guard',
            why: 'Stat on the "stressed" file reports 8 bytes, so this is skipped; a failure goes straight back with nothing changed.',
          },
          {
            match: 'left, right := int64(0), info.Size()-1',
            note: 'fingers on the first and last byte',
            tone: 'blue',
            role: 'setup',
            why: 'Reversing swaps mirrored pairs, so two fingers start at the two ends: 0 and 7.',
          },
          {
            match: 'first := []byte{0}',
            note: 'cup one: holds one byte',
            tone: 'blue',
            role: 'setup',
            why: 'A 1-byte buffer is all ReadAt needs — memory stays O(1) for any file size.',
          },
          {
            match: 'second := []byte{0}',
            note: 'cup two: holds one byte',
            tone: 'orange',
            role: 'setup',
            why: 'Two cups let both bytes be held before either spot is overwritten.',
          },
          {
            match: 'for left < right',
            note: 'stop when the fingers meet',
            tone: 'purple',
            role: 'loop',
            why: 'Once the fingers cross, every pair is swapped — 4 pairs for 8 bytes; an empty file never loops.',
          },
          {
            match: 'file.ReadAt(first, left)',
            note: 'cup first ← byte at left',
            tone: 'blue',
            role: 'lookup',
            why: 'ReadAt reads at an exact spot, so no seeking back and forth is needed — s at 0.',
          },
          {
            match: 'return err',
            note: 'left byte unreadable? stop',
            tone: 'red',
            role: 'guard',
            why: 'Nothing is written yet for this pair, so stopping here leaves the file as it was after the last full swap.',
          },
          {
            match: 'file.ReadAt(second, right)',
            note: 'cup second ← byte at right',
            tone: 'orange',
            role: 'lookup',
            why: 'The mirrored byte — d at 7 — is read before anything is written.',
          },
          {
            match: 'return err',
            note: 'right byte unreadable? stop',
            tone: 'red',
            role: 'guard',
            why: 'Both reads come before any write, so a failure here still leaves this pair untouched; on "stressed" every read works.',
          },
          {
            match: 'file.WriteAt(second, left)',
            note: 'right’s byte into the left spot',
            tone: 'orange',
            role: 'store',
            why: 'Writing straight to disk turns "stressed" into "dtressed"; the cost is one disk trip per byte.',
          },
          {
            match: 'return err',
            note: 'left write failed? report it',
            tone: 'red',
            role: 'guard',
            why: 'The caller hears about a disk that refuses writes; on "stressed" all 8 writes succeed and the file ends as "desserts".',
          },
          {
            match: 'file.WriteAt(first, right)',
            note: 'left’s byte into the right spot',
            tone: 'blue',
            role: 'store',
            why: 'The saved s goes to the end: "dtresses". 16 one-byte trips in all for this file.',
          },
          {
            match: 'return err',
            note: 'right write failed? report it',
            tone: 'red',
            role: 'guard',
            why: 'A failure here leaves a half-swapped pair, like "dtressed" before its s reaches 7, so the error must go back.',
          },
          {
            match: 'left++',
            note: 'step both fingers inward',
            tone: 'blue',
            role: 'move',
            why: 'The outer pair is done, so the left finger moves to the next byte in.',
          },
          {
            match: 'right--',
            note: 'and the right one too',
            tone: 'orange',
            role: 'move',
            why: 'Both fingers move together, so they always point at a mirrored pair.',
          },
          {
            match: 'return file.Sync()',
            note: 'make sure it really is on the disk',
            tone: 'green',
            role: 'result',
            why: 'Sync flushes the writes, so "desserts" is safely saved before the function says done.',
          },
        ],
        cost: {
          time: 'O(B): 2 reads + 2 writes per pair, B ÷ 2 pairs',
          space: 'O(1): two one-byte cups, whatever the file size',
        },
      },
    },
  ],
};

export default spec;
