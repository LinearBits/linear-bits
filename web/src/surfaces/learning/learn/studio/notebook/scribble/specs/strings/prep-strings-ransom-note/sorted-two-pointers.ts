import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: note = "noon", magazine = "onion" → true (the reference example).
 * Trace of the sorted-two-pointers variant (instrumented Go):
 *   4 ≤ 5, go on. Sorted: note n n o o, magazine i n n o o.
 *   need n: skip i (idx 0 → 1); n = n at idx 1 → idx 2.
 *   need n: n at idx 2 → idx 3.  need o: o at idx 3 → idx 4.  need o: o at idx 4 → idx 5.
 *   every note letter matched → true.
 * What-if, same magazine, note = "nnn" → false:
 *   skip i; n at 1; n at 2; third n meets o at idx 3: o is not < n, and o ≠ n → false.
 */

const noteRaw = ['n', 'o', 'o', 'n'];
const magRaw = ['o', 'n', 'i', 'o', 'n'];
const note = ['n', 'n', 'o', 'o'];
const mag = ['i', 'n', 'n', 'o', 'o'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-ransom-note',
  solution: {
    approachId: 'sorted-two-pointers',
    label: 'Sorted two pointers',
    file: 'variants/sorted-two-pointers.go',
  },
  title: 'Ransom Note by sorting both piles',
  kicker: 'Line up the note’s letters and the magazine’s letters a to z, then match them',
  steps: [
    {
      id: 'story',
      label: 'Cut-out letters',
      title: 'Can the magazine spell the note?',
      tone: 'teal',
      body: [
        'You want to glue the word [[pink|noon]] onto a card, using letters cut from a magazine. The magazine only has the letters [[teal|o n i o n]].',
        'Each magazine letter can be cut out **once**. Can you spell the whole note?',
      ],
      note: 'Order does not matter: you can cut letters from anywhere in the magazine.',
      scene: {
        kind: 'story',
        headline: 'Enough letters to spell noon?',
        props: [
          { icon: 'book', label: 'Magazine', sub: 'o n i o n', tone: 'teal', badge: '5' },
          { icon: 'envelope', label: 'Note', sub: 'n o o n', tone: 'pink', badge: '4' },
          { icon: 'magnifier', label: 'Answer', sub: 'true or false', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'cut + glue', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: line both piles up in a-to-z order first.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Keep a tally, or sort both piles?',
      tone: 'pink',
      body: [
        'The main way counts the magazine into a **tally** and spends one count per note letter.',
        'This way keeps no tally. Sort the note’s letters and the magazine’s letters into [[blue|a-to-z order]], then sweep both lines with two fingers. Equal letters meet face to face; magazine letters the note doesn’t need get [[orange|skipped]].',
      ],
      note: 'Sorting is the slow part, so this way is a bit slower than the tally, and it sorts copies of both strings.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to check the letters',
        cards: [
          {
            title: 'Tally and spend',
            lines: ['count the magazine once', 'spend one per note letter', 'the main way'],
            value: 'O(a + b)',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Sort and match',
            lines: ['sort both piles a to z', 'two fingers sweep along', 'skip unneeded letters'],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'letters',
            wins: true,
          },
        ],
        footer: 'a, b = the two lengths; n = the longer one.',
      },
    },
    {
      id: 'sort',
      label: 'Sort both piles',
      title: 'Put both piles in a-to-z order',
      tone: 'purple',
      body: [
        'First a quick check: the note has 4 letters and the magazine has 5. A note [[red|longer]] than the magazine could never be spelled.',
        'Then sort each pile. noon becomes [[purple|n n o o]], and onion becomes [[purple|i n n o o]]. Same letters, new order.',
      ],
      note: 'After sorting, equal letters sit together, so matching them needs only one sweep.',
      scene: {
        kind: 'array',
        headline: 'The two piles of letters',
        rows: [
          { label: 'note', values: noteRaw },
          { label: 'magazine', values: magRaw },
        ],
        frames: [
          {
            hint: 'The letters as given: n o o n and o n i o n. 4 ≤ 5, so go on.',
            board: [
              { label: 'note', value: '4 letters' },
              { label: 'magazine', value: '5 letters' },
            ],
          },
          {
            hint: 'Sorted a to z: n n o o, and i n n o o.',
            values: [note, mag],
            fresh: true,
            marks: [
              { row: 0, from: 0, to: 3, tone: 'purple', style: 'fill' },
              { row: 1, from: 0, to: 4, tone: 'purple', style: 'fill' },
            ],
            say: { text: 'i < n < o in the alphabet', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'match',
      label: 'Match them up',
      title: 'Two fingers sweep both lines',
      tone: 'green',
      body: [
        'Finger [[green|need]] points at the next note letter. Finger [[blue|idx]] walks the magazine: while its letter comes **before** the needed one in the alphabet, skip it.',
        'Then the letters must be equal. Cut that magazine letter out, and both fingers move on.',
      ],
      note: 'idx never goes back: a skipped or used magazine letter is behind us for good.',
      scene: {
        kind: 'array',
        headline: 'Matching n n o o against i n n o o',
        rows: [
          { label: 'note', values: note },
          { label: 'magazine', values: mag },
        ],
        frames: [
          {
            hint: 'need = n, the first note letter. idx starts at the first magazine letter, an i.',
            pointers: [
              { row: 0, at: 0, label: 'need', tone: 'green' },
              { row: 1, at: 0, label: 'idx', tone: 'blue' },
            ],
          },
          {
            hint: 'i comes before n, and the note needs no i: skip it. idx moves to 1.',
            pointers: [
              { row: 0, at: 0, label: 'need', tone: 'green' },
              { row: 1, at: 1, label: 'idx', tone: 'blue' },
            ],
            marks: [{ row: 1, from: 0, tone: 'faint', style: 'cross' }],
          },
          {
            hint: 'n = n: cut it out. Both fingers move on.',
            pointers: [
              { row: 0, at: 0, label: 'need', tone: 'green' },
              { row: 1, at: 1, label: 'idx', tone: 'blue' },
            ],
            links: [{ from: [0, 0], to: [1, 1], tone: 'green' }],
            marks: [
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 1, tone: 'green', style: 'done' },
            ],
          },
          {
            hint: 'need = n, idx = 2: n = n. Cut it out.',
            pointers: [
              { row: 0, at: 1, label: 'need', tone: 'green' },
              { row: 1, at: 2, label: 'idx', tone: 'blue' },
            ],
            links: [{ from: [0, 1], to: [1, 2], tone: 'green' }],
            marks: [
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 1, to: 2, tone: 'green', style: 'done' },
            ],
          },
          {
            hint: 'need = o, idx = 3: o = o. Cut it out.',
            pointers: [
              { row: 0, at: 2, label: 'need', tone: 'green' },
              { row: 1, at: 3, label: 'idx', tone: 'blue' },
            ],
            links: [{ from: [0, 2], to: [1, 3], tone: 'green' }],
            marks: [
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 0, to: 2, tone: 'green', style: 'done' },
              { row: 1, from: 1, to: 3, tone: 'green', style: 'done' },
            ],
          },
          {
            hint: 'need = o, idx = 4: o = o. Cut the last one.',
            pointers: [
              { row: 0, at: 3, label: 'need', tone: 'green' },
              { row: 1, at: 4, label: 'idx', tone: 'blue' },
            ],
            links: [{ from: [0, 3], to: [1, 4], tone: 'green' }],
            marks: [
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 0, to: 3, tone: 'green', style: 'done' },
              { row: 1, from: 1, to: 4, tone: 'green', style: 'done' },
            ],
          },
          {
            hint: 'Every note letter found its match. The note can be spelled: true.',
            pointers: [
              { row: 0, at: 4, label: 'need', tone: 'green' },
              { row: 1, at: 5, label: 'idx', tone: 'blue' },
            ],
            marks: [
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 0, to: 3, tone: 'green', style: 'done' },
              { row: 1, from: 1, to: 4, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'return', value: 'true', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'run-out',
      label: 'Running out',
      title: 'What if the note asks for too many?',
      tone: 'red',
      body: [
        'Same magazine, but now the note is [[red|nnn]], already in order. The sorted magazine has only two n’s.',
        'The first two n’s match. For the third, idx lands on an **o**. o does not come before n, so it is not skipped, but it is not an n either: the answer is false.',
      ],
      note: 'We stop at the first missing letter. The rest of the note is never read.',
      scene: {
        kind: 'array',
        headline: 'Matching n n n against i n n o o',
        rows: [
          { label: 'note', values: ['n', 'n', 'n'] },
          { label: 'magazine', values: mag },
        ],
        frames: [
          {
            hint: '3 ≤ 5, so go on. need = n, idx on the i.',
            pointers: [
              { row: 0, at: 0, label: 'need', tone: 'green' },
              { row: 1, at: 0, label: 'idx', tone: 'blue' },
            ],
          },
          {
            hint: 'Skip the i. Then n = n at idx 1: cut it out.',
            pointers: [
              { row: 0, at: 0, label: 'need', tone: 'green' },
              { row: 1, at: 1, label: 'idx', tone: 'blue' },
            ],
            links: [{ from: [0, 0], to: [1, 1], tone: 'green' }],
            marks: [
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 1, tone: 'green', style: 'done' },
            ],
          },
          {
            hint: 'n = n at idx 2: cut the last n.',
            pointers: [
              { row: 0, at: 1, label: 'need', tone: 'green' },
              { row: 1, at: 2, label: 'idx', tone: 'blue' },
            ],
            links: [{ from: [0, 1], to: [1, 2], tone: 'green' }],
            marks: [
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 1, to: 2, tone: 'green', style: 'done' },
            ],
          },
          {
            hint: 'Third n: idx is on an o. Not before n, and not equal to n. Return false.',
            pointers: [
              { row: 0, at: 2, label: 'need', tone: 'red' },
              { row: 1, at: 3, label: 'idx', tone: 'blue' },
            ],
            marks: [
              { row: 1, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 0, to: 1, tone: 'green', style: 'done' },
              { row: 1, from: 1, to: 2, tone: 'green', style: 'done' },
              { row: 0, from: 2, tone: 'red', style: 'cross' },
              { row: 1, from: 3, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'need', value: 'n' },
              { label: 'found', value: 'o', tone: 'red' },
              { label: 'return', value: 'false', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'noon can be spelled',
      tone: 'pink',
      body: [
        'For the note **noon**, every sorted note letter met an equal magazine letter. Both n’s and both o’s were cut; the i was skipped.',
        'So the answer is [[pink|true]]. (For nnn it would be false: one n short.)',
      ],
      note: 'Answer: true.',
      scene: {
        kind: 'array',
        headline: 'The sorted magazine after the sweep',
        showIndex: false,
        rows: [
          { label: 'magazine', values: mag },
          { label: 'used for', values: ['–', 'n', 'n', 'o', 'o'] },
        ],
        frames: [
          {
            hint: 'Four letters cut for n n o o; the i was never needed.',
            marks: [
              { row: 1, from: 1, to: 4, tone: 'green', style: 'done' },
              { row: 0, from: 0, tone: 'faint', style: 'ring' },
            ],
            board: [{ label: 'answer', value: 'true', tone: 'pink' }],
            say: { text: 'a match for every note letter ✓', tone: 'green' },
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
        'note and letters are the two piles, sorted with sort.Slice. letterIndex is finger idx; the range loop is finger need. The inner for skips letters that come too early.',
      ],
      note: 'Letters are bytes, so “comes before in the alphabet” is just a < between two bytes.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc ransomNote(ransomNote, magazine string) bool {\n\tnote := []byte(ransomNote)\n\tletters := []byte(magazine)\n\tif len(note) > len(letters) {\n\t\treturn false\n\t}\n\tsort.Slice(note, func(i, j int) bool { return note[i] < note[j] })\n\tsort.Slice(letters, func(i, j int) bool { return letters[i] < letters[j] })\n\tletterIndex := 0\n\tfor _, needed := range note {\n\t\tfor letterIndex < len(letters) && letters[letterIndex] < needed {\n\t\t\tletterIndex++\n\t\t}\n\t\tif letterIndex == len(letters) || letters[letterIndex] != needed {\n\t\t\treturn false\n\t\t}\n\t\tletterIndex++\n\t}\n\treturn true\n}\n',
        notes: [
          {
            match: 'note := []byte(ransomNote)',
            note: 'the note’s letters, ready to sort',
            tone: 'pink',
            role: 'setup',
            why: 'Strings cannot change in Go, so the letters are copied into a slice the sort can move.',
          },
          {
            match: 'letters := []byte(magazine)',
            note: 'the magazine’s letters too',
            tone: 'purple',
            role: 'setup',
            why: 'Both sides are sorted, so both need their own copy.',
          },
          {
            match: 'if len(note) > len(letters)',
            note: 'note longer than magazine: no way',
            tone: 'red',
            role: 'guard',
            why: 'Each magazine letter can be cut out once, so a longer note can never fit. Skips both sorts.',
          },
          {
            match: 'return false',
            note: 'not enough letters',
            tone: 'red',
            role: 'result',
            why: 'Answered before any sorting.',
          },
          {
            match: 'sort.Slice(note',
            note: 'sort the note a to z',
            tone: 'purple',
            role: 'sort',
            why: 'noon becomes n n o o. Sorting costs n log n but needs no count table.',
          },
          {
            match: 'sort.Slice(letters',
            note: 'sort the magazine a to z',
            tone: 'purple',
            role: 'sort',
            why: 'onion becomes i n n o o, so equal letters line up in the same order as the note.',
          },
          {
            match: 'letterIndex := 0',
            note: 'finger idx on the magazine',
            tone: 'blue',
            role: 'setup',
            why: 'This finger only moves right, so the whole match is one walk.',
          },
          {
            match: 'for _, needed := range note',
            note: 'finger need on the note',
            tone: 'green',
            role: 'loop',
            why: 'Each note letter, smallest first, looks for its match.',
          },
          {
            match: 'for letterIndex < len(letters) && letters[letterIndex] < needed',
            note: 'too early in the alphabet: skip it',
            tone: 'orange',
            role: 'loop',
            why: 'A smaller magazine letter can never be used by this or any later note letter: the i is skipped.',
          },
          {
            match: 'letterIndex++',
            note: 'skip one magazine letter',
            tone: 'orange',
            role: 'move',
            why: 'Slide past the unusable letter.',
          },
          {
            match: 'if letterIndex == len(letters) || letters[letterIndex] != needed',
            note: 'out of letters, or the wrong one',
            tone: 'red',
            role: 'compare',
            why: 'nnn: the third n meets o, which is bigger, so no n is left.',
          },
          {
            match: 'return false',
            note: 'a letter is missing',
            tone: 'red',
            role: 'result',
            why: 'One missing letter means the note cannot be made.',
          },
          {
            match: 'letterIndex++',
            note: 'matched: cut it, move on',
            tone: 'green',
            role: 'move',
            why: 'Each magazine letter is used once, so the finger steps past the one just cut out.',
          },
          {
            match: 'return true',
            note: 'every note letter was matched',
            tone: 'pink',
            role: 'result',
            why: 'noon fits inside onion.',
          },
        ],
        cost: {
          time: 'two sorts, then one sweep → O(a log a + b log b)',
          space: 'sorted copies of both strings → O(a + b)',
        },
      },
    },
  ],
};

export default spec;
