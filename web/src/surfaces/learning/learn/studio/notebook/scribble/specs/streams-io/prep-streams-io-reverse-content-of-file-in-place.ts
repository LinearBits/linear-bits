import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: a file holding "stressed" (8 bytes) → "desserts".
 * Catalog solution run on a real temp file (Go and Python agree), data after each swap:
 *   read  s t r e s s e d   (bytes 115 116 114 101 115 115 101 100)
 *   i=0 j=7  swap s,d → d t r e s s e s
 *   i=1 j=6  swap t,e → d e r e s s t s
 *   i=2 j=5  swap r,s → d e s e s r t s
 *   i=3 j=4  swap e,s → d e s s e r t s
 *   i=4 j=3  i < j fails: stop. WriteFile → the file reads "desserts".
 * Cards step, the wrong idea run on the same bytes: data[i] = data[n-1-i] for
 * every i gives "dessssed" (the front is overwritten before it is copied).
 * "é" is two bytes, 195 169, so reversing bytes splits it (step 6 note).
 */

const LETTERS = ['s', 't', 'r', 'e', 's', 's', 'e', 'd'];
const BYTES = [115, 116, 114, 101, 115, 115, 101, 100];

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-reverse-content-of-file-in-place',
  title: 'How Reverse a File in Place works',
  kicker: 'A note that says “stressed”, two fingers at its ends, and four swaps',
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
        footer: 'Same name, same size, bytes the other way round.',
      },
    },
    {
      id: 'ideas',
      label: 'Two ideas',
      title: 'Copy from the back? Careful!',
      tone: 'orange',
      body: [
        'Tempting: walk the row, and into each spot copy the byte from the mirror spot at the back. But by the time we reach the back half, the front bytes are **already overwritten**.',
        'On “stressed” that gives [[red|dessssed]]. The fix: [[green|swap]] the two mirror bytes, so neither one is lost.',
      ],
      note: 'A swap moves two bytes at once, each into the other’s spot.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to flip the row',
        cards: [
          {
            title: 'Copy over',
            lines: ['spot i ← spot n−1−i', 'front gets overwritten', 'before it is copied'],
            value: 'dessssed',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'Swap pairs',
            lines: ['swap the two ends', 'step both inward', 'stop in the middle'],
            value: 'desserts',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'Only half the row needs visiting: each swap fixes two spots.',
      },
    },
    {
      id: 'bytes',
      label: 'Read the bytes',
      title: 'A file is a row of numbers',
      tone: 'blue',
      body: [
        'os.ReadFile pulls the whole file into memory as a row of bytes. Each byte is a number from 0 to 255, and each letter here has its own number.',
        'The flipping happens in that row, in memory. The file on the disk is not touched until the very end.',
      ],
      note: 's is 115, t is 116, d is 100. These are the letters’ ASCII codes.',
      scene: {
        kind: 'array',
        headline: 'notes.txt in memory: 8 bytes',
        rows: [
          { label: 'letter', values: LETTERS },
          { label: 'byte', values: BYTES, showIndex: true },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'The 8 letters of the file, and the number each one is stored as.',
            board: [
              { label: 'len(data)', value: '8', tone: 'blue' },
              { label: 'spots', value: '0 to 7' },
            ],
          },
          {
            hint: 'The first and last bytes, 115 (s) and 100 (d), will trade places first.',
            marks: [
              { row: 0, from: 0, tone: 'blue', style: 'ring' },
              { row: 0, from: 7, tone: 'orange', style: 'ring' },
              { row: 1, from: 0, tone: 'blue', style: 'ring' },
              { row: 1, from: 7, tone: 'orange', style: 'ring' },
            ],
          },
        ],
      },
    },
    {
      id: 'partners',
      label: 'Mirror partners',
      title: 'Every byte has a mirror partner',
      tone: 'purple',
      body: [
        'Fold the row in half like paper. Spot 0 lands on spot 7, spot 1 on spot 6, and so on: spot i meets spot **n − 1 − i**.',
        'Reversing means each byte trades places with its [[purple|mirror partner]]. 8 bytes make 4 pairs, so 4 swaps.',
      ],
      note: 'Swapping a pair twice would undo it. That is why we stop at the middle.',
      scene: {
        kind: 'array',
        headline: 'Fold “stressed” in half',
        rows: [{ label: 'data', values: LETTERS }],
        frames: [
          {
            hint: 'The outer pair: spots 0 and 7.',
            hops: [{ from: 0, to: 7, tone: 'purple', both: true }],
            marks: [
              { from: 0, tone: 'purple', style: 'ring' },
              { from: 7, tone: 'purple', style: 'ring' },
            ],
          },
          {
            hint: 'All four pairs: 0↔7, 1↔6, 2↔5, 3↔4. Each byte belongs to exactly one.',
            hops: [
              { from: 0, to: 7, tone: 'purple', both: true },
              { from: 1, to: 6, tone: 'blue', both: true },
              { from: 2, to: 5, tone: 'orange', both: true },
              { from: 3, to: 4, tone: 'green', both: true },
            ],
            board: [
              { label: 'bytes', value: '8' },
              { label: 'pairs', value: '4', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Swap inward',
      title: 'Two fingers, walking inward',
      tone: 'green',
      body: [
        'Put finger [[blue|i]] on the first byte and finger [[orange|j]] on the last. Swap their bytes, then move i right and j left.',
        'Keep going while i is left of j. When they meet or cross, every byte is in its new spot.',
      ],
      note: 'With an odd length the middle byte has no partner. It stays put, which is right.',
      scene: {
        kind: 'array',
        headline: 'data, swapped in place',
        rows: [{ label: 'data', values: LETTERS }],
        frames: [
          {
            hint: 'Start: i on spot 0, j on spot 7. i < j, so swap.',
            pointers: [
              { at: 0, label: 'i', tone: 'blue' },
              { at: 7, label: 'j', tone: 'orange' },
            ],
            board: [{ label: 'swaps', value: '0' }],
          },
          {
            hint: 'Swap s and d. Spots 0 and 7 are done. i moves to 1, j to 6.',
            values: [['d', 't', 'r', 'e', 's', 's', 'e', 's']],
            hops: [{ from: 0, to: 7, tone: 'green', both: true }],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 7, tone: 'green', style: 'done' },
            ],
            pointers: [
              { at: 1, label: 'i', tone: 'blue' },
              { at: 6, label: 'j', tone: 'orange' },
            ],
            board: [{ label: 'swaps', value: '1', tone: 'green' }],
          },
          {
            hint: 'Swap t and e. i moves to 2, j to 5.',
            values: [['d', 'e', 'r', 'e', 's', 's', 't', 's']],
            hops: [{ from: 1, to: 6, tone: 'green', both: true }],
            marks: [
              { from: 0, to: 1, tone: 'green', style: 'done' },
              { from: 6, to: 7, tone: 'green', style: 'done' },
            ],
            pointers: [
              { at: 2, label: 'i', tone: 'blue' },
              { at: 5, label: 'j', tone: 'orange' },
            ],
            board: [{ label: 'swaps', value: '2', tone: 'green' }],
          },
          {
            hint: 'Swap r and s. i moves to 3, j to 4.',
            values: [['d', 'e', 's', 'e', 's', 'r', 't', 's']],
            hops: [{ from: 2, to: 5, tone: 'green', both: true }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 5, to: 7, tone: 'green', style: 'done' },
            ],
            pointers: [
              { at: 3, label: 'i', tone: 'blue' },
              { at: 4, label: 'j', tone: 'orange' },
            ],
            board: [{ label: 'swaps', value: '3', tone: 'green' }],
          },
          {
            hint: 'Swap e and s, the two middle bytes. i moves to 4, j to 3.',
            values: [['d', 'e', 's', 's', 'e', 'r', 't', 's']],
            hops: [{ from: 3, to: 4, tone: 'green', both: true }],
            marks: [{ from: 0, to: 7, tone: 'green', style: 'done' }],
            pointers: [
              { at: 4, label: 'i', tone: 'blue' },
              { at: 3, label: 'j', tone: 'orange' },
            ],
            board: [{ label: 'swaps', value: '4', tone: 'green' }],
          },
          {
            hint: 'i = 4, j = 3: i is not left of j any more. Stop. The row reads desserts.',
            marks: [{ from: 0, to: 7, tone: 'green', style: 'done' }],
            pointers: [
              { at: 4, label: 'i', tone: 'blue' },
              { at: 3, label: 'j', tone: 'orange' },
            ],
            board: [
              { label: 'swaps', value: '4 = 8 ÷ 2', tone: 'green' },
              { label: 'data', value: 'desserts', tone: 'pink' },
            ],
            say: { text: '8 bytes, 4 swaps: each swap fixes two spots', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'write-back',
      label: 'Write it back',
      title: 'Back into the same file',
      tone: 'pink',
      body: [
        'os.WriteFile writes the flipped row over the old file, under the same name. The file now holds [[pink|desserts]].',
        'Read it again and flip it again, and you get “stressed” back. Reversing twice changes nothing.',
      ],
      note: 'Careful with letters that take two bytes, like é (195 169): flipping bytes splits them, so the text can come out garbled.',
      scene: {
        kind: 'array',
        headline: 'notes.txt after WriteFile',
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
        'Three moves: read the whole file into data, swap from both ends toward the middle, write data back to the same path.',
      ],
      note: 'An empty file has j = −1, so i < j is false at once: nothing to swap, empty file written back.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"os"\n)\n\nfunc reverseContentOfFileInPlace(path string) error {\n\tdata, err := os.ReadFile(path)\n\tif err != nil {\n\t\treturn err\n\t}\n\tfor i, j := 0, len(data)-1; i < j; i, j = i+1, j-1 {\n\t\tdata[i], data[j] = data[j], data[i]\n\t}\n\treturn os.WriteFile(path, data, 0644)\n}\n',
        notes: [
          {
            match: 'data, err := os.ReadFile(path)',
            note: 'the whole file as a row of bytes',
            tone: 'blue',
            role: 'lookup',
            why: 'Swapping needs both ends at once, so notes.txt is loaded whole: 8 bytes, spots 0 to 7.',
          },
          {
            match: 'if err != nil {',
            note: 'could not read it?',
            tone: 'red',
            role: 'guard',
            why: 'Without the bytes there is nothing to flip, and writing back would wipe the file.',
          },
          {
            match: 'return err',
            note: 'no such file? report it',
            tone: 'red',
            role: 'result',
            why: 'The caller learns why nothing changed.',
          },
          {
            match: 'for i, j := 0, len(data)-1; i < j; i, j = i+1, j-1',
            note: 'i from the front, j from the back',
            tone: 'orange',
            role: 'loop',
            why: 'Each swap fixes two spots, so stopping when the fingers meet visits only half: 4 swaps.',
          },
          {
            match: 'data[i], data[j] = data[j], data[i]',
            note: 'swap the mirror pair',
            tone: 'green',
            role: 'move',
            why: 'A swap trades both bytes at once, so neither is overwritten before it is copied.',
          },
          {
            match: 'return os.WriteFile(path, data, 0644)',
            note: 'flipped row back into the same file',
            tone: 'pink',
            role: 'result',
            why: 'Same name, same 8 bytes, now reading desserts; any write error is handed back.',
          },
        ],
        cost: {
          time: 'O(n): read n bytes, n ÷ 2 swaps, write n bytes',
          space: 'O(n): the whole file sits in memory at once',
        },
      },
    },
  ],
};

export default spec;
