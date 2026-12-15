import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = " a good  day " (13 bytes; two spaces between good and day) → "day  good a"
 * (the reference example). Trace of the reverse-token-chunks variant (instrumented Go, ␣ = space):
 *   trim: start 0 → 1, end 12 → 11.
 *   chunks over data[1..11]: a (1..1), ␣ (2..2), good (3..6), ␣␣ (7..8), day (9..11);
 *     index ends at 2, 3, 7, 9, 12.
 *   reversed: index 4 day, 3 ␣␣, 2 good, 1 ␣, 0 a → "day␣␣good␣a".
 */

const S = '␣';
const raw = [S, 'a', S, 'g', 'o', 'o', 'd', S, S, 'd', 'a', 'y', S];
const done = ['d', 'a', 'y', S, S, 'g', 'o', 'o', 'd', S, 'a'];
const chunks = ['a', S, 'good', S + S, 'day'];
const ends = [
  { from: 0, tone: 'faint' as const, style: 'cross' as const },
  { from: 12, tone: 'faint' as const, style: 'cross' as const },
];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-reverse-words',
  solution: {
    approachId: 'reverse-token-chunks',
    label: 'Reverse token chunks',
    file: 'variants/reverse-token-chunks.go',
  },
  title: 'Reverse Words by chunk shuffle',
  kicker: 'Cut the shelf into word and gap chunks, then lay the chunks down back to front',
  steps: [
    {
      id: 'story',
      label: 'The tile shelf',
      title: 'Turn the words around',
      tone: 'teal',
      body: [
        'Letter tiles sit on a shelf: [[teal|␣a␣good␣␣day␣]]. Each ␣ is an empty tile, a space.',
        'Make the **words** come in reverse order: day, good, a. Throw away the empty tiles at both ends, but keep every gap between words **as wide as it was**.',
      ],
      note: 'Goal: day␣␣good␣a. The double gap stays double.',
      scene: {
        kind: 'story',
        headline: 'Reverse the words, not the letters',
        props: [
          { icon: 'shelf', label: 'Tile shelf', sub: '␣a␣good␣␣day␣', tone: 'teal', badge: '13' },
          { icon: 'letters', label: 'Words', sub: 'a · good · day', tone: 'orange' },
          { icon: 'flag', label: 'Goal', sub: 'day␣␣good␣a', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'reverse', tone: 'faint', dashed: true },
        ],
        footer: 'This time: cut the shelf into chunks and reorder them.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Flip twice, or shuffle chunks?',
      tone: 'pink',
      body: [
        'The main way flips the whole shelf end to end, then flips each word back: every move is a swap on the one shelf.',
        'This way flips nothing. It [[orange|cuts]] the trimmed shelf into chunks (word, gap, word, gap, word), then lays the chunks onto a [[green|new shelf]] from last to first. A gap is a chunk too, so it keeps its width.',
      ],
      note: 'Both are O(n). This way needs room for the chunk list and the new shelf, but no letter is ever flipped backwards.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to reverse the words',
        cards: [
          {
            title: 'Two flips',
            lines: ['flip the whole shelf', 'flip each word back', 'the main way'],
            value: 'swaps',
            tone: 'blue',
            icon: 'shelf',
          },
          {
            title: 'Chunk shuffle',
            lines: ['cut into words and gaps', 'chunks back to front', 'onto a new shelf'],
            value: 'copies',
            tone: 'green',
            icon: 'cards',
            wins: true,
          },
        ],
        footer: 'Here we follow the chunk shuffle.',
      },
    },
    {
      id: 'trim',
      label: 'Trim the ends',
      title: 'First, skip the empty end tiles',
      tone: 'orange',
      body: [
        'Finger [[blue|start]] steps right past empty tiles at the front. Finger [[orange|end]] steps left past empty tiles at the back.',
        'Only tiles from start to end are used after this.',
      ],
      note: 'If every tile were empty, start would pass end and the answer would be the empty string.',
      scene: {
        kind: 'array',
        headline: 'The shelf as given',
        rows: [{ label: 'data', values: raw }],
        frames: [
          {
            hint: 'start = 0 and end = 12, the two ends of the shelf.',
            pointers: [
              { at: 0, label: 'start', tone: 'blue' },
              { at: 12, label: 'end', tone: 'orange' },
            ],
          },
          {
            hint: 'Tile 0 is empty: start steps to 1, the a.',
            pointers: [
              { at: 1, label: 'start', tone: 'blue' },
              { at: 12, label: 'end', tone: 'orange' },
            ],
            marks: [{ from: 0, tone: 'faint', style: 'cross' }],
          },
          {
            hint: 'Tile 12 is empty: end steps to 11, the y.',
            pointers: [
              { at: 1, label: 'start', tone: 'blue' },
              { at: 11, label: 'end', tone: 'orange' },
            ],
            marks: ends,
          },
          {
            hint: 'Use tiles 1 to 11: a␣good␣␣day. The double gap in the middle stays.',
            pointers: [
              { at: 1, label: 'start', tone: 'blue' },
              { at: 11, label: 'end', tone: 'orange' },
            ],
            marks: [...ends, { from: 1, to: 11, tone: 'orange', style: 'bracket' }],
            board: [{ label: 'use', value: 'tiles 1 to 11' }],
          },
        ],
      },
    },
    {
      id: 'cut',
      label: 'Cut into chunks',
      title: 'Cut the shelf into chunks',
      tone: 'purple',
      body: [
        'A chunk is a run of tiles of **one kind**: all letters (a word) or all empty (a gap). Finger [[purple|part]] marks where a chunk starts; finger [[blue|index]] runs on while the tiles stay the same kind.',
        'When the kind changes, the chunk is saved and the next one starts right there.',
      ],
      note: 'Words and gaps take turns: word, gap, word, gap, word.',
      scene: {
        kind: 'array',
        headline: 'Chunks of data[1..11]',
        rows: [{ label: 'data', values: raw }],
        frames: [
          {
            hint: 'index starts at start = 1. No chunks yet.',
            pointers: [{ at: 1, label: 'index', tone: 'blue' }],
            marks: ends,
            strip: { label: 'parts', items: [] },
          },
          {
            hint: 'Tile 1 is a letter. index runs to 2, a space: new kind. Chunk 1..1 is the word a.',
            pointers: [
              { at: 1, label: 'part', tone: 'purple' },
              { at: 2, label: 'index', tone: 'blue' },
            ],
            marks: [...ends, { from: 1, tone: 'orange', style: 'bracket' }],
            strip: { label: 'parts', items: ['a'] },
          },
          {
            hint: 'Tile 2 is a space. index runs to 3, a letter. Chunk 2..2 is a one-tile gap.',
            pointers: [
              { at: 2, label: 'part', tone: 'purple' },
              { at: 3, label: 'index', tone: 'blue' },
            ],
            marks: [
              ...ends,
              { from: 1, tone: 'orange', style: 'bracket' },
              { from: 2, tone: 'purple', style: 'bracket' },
            ],
            strip: { label: 'parts', items: ['a', S] },
          },
          {
            hint: 'Tile 3 is a letter. index runs to 7, a space. Chunk 3..6 is the word good.',
            pointers: [
              { at: 3, label: 'part', tone: 'purple' },
              { at: 7, label: 'index', tone: 'blue' },
            ],
            marks: [
              ...ends,
              { from: 1, tone: 'orange', style: 'bracket' },
              { from: 2, tone: 'purple', style: 'bracket' },
              { from: 3, to: 6, tone: 'orange', style: 'bracket' },
            ],
            strip: { label: 'parts', items: ['a', S, 'good'] },
          },
          {
            hint: 'Tiles 7 and 8 are spaces. index stops at 9, a letter. Chunk 7..8 is a double gap.',
            pointers: [
              { at: 7, label: 'part', tone: 'purple' },
              { at: 9, label: 'index', tone: 'blue' },
            ],
            marks: [
              ...ends,
              { from: 1, tone: 'orange', style: 'bracket' },
              { from: 2, tone: 'purple', style: 'bracket' },
              { from: 3, to: 6, tone: 'orange', style: 'bracket' },
              { from: 7, to: 8, tone: 'purple', style: 'bracket' },
            ],
            strip: { label: 'parts', items: ['a', S, 'good', S + S] },
          },
          {
            hint: 'Tile 9 starts a word. index runs past end = 11, to 12. Chunk 9..11 is day.',
            pointers: [
              { at: 9, label: 'part', tone: 'purple' },
              { at: 12, label: 'index', tone: 'blue' },
            ],
            marks: [
              ...ends,
              { from: 1, tone: 'orange', style: 'bracket' },
              { from: 2, tone: 'purple', style: 'bracket' },
              { from: 3, to: 6, tone: 'orange', style: 'bracket' },
              { from: 7, to: 8, tone: 'purple', style: 'bracket' },
              { from: 9, to: 11, tone: 'orange', style: 'bracket' },
            ],
            strip: { label: 'parts', items: chunks },
            say: { text: 'five chunks: three words, two gaps', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'reverse',
      label: 'Chunks back to front',
      title: 'Lay the chunks down last to first',
      tone: 'green',
      body: [
        'Now walk the chunk list [[green|backwards]], from chunk 4 down to chunk 0, and append each chunk to a new, empty shelf.',
        'The double gap was between good and day. Read backwards, it lands between day and good, still **two** tiles wide.',
      ],
      note: 'Each chunk is copied once, tile by tile, so the new shelf is built in one pass.',
      scene: {
        kind: 'array',
        headline: 'parts, read from the back',
        rows: [
          { label: 'parts', values: chunks },
          { label: 'result', values: ['', '', '', '', ''], showIndex: false },
        ],
        frames: [
          {
            hint: 'Five chunks, numbered 0 to 4. The new shelf starts empty.',
            pointers: [{ at: 4, label: 'index', tone: 'green' }],
          },
          {
            hint: 'index = 4: append day.',
            values: [chunks, ['day', '', '', '', '']],
            pointers: [{ at: 4, label: 'index', tone: 'green' }],
            links: [{ from: [0, 4], to: [1, 0], tone: 'green' }],
          },
          {
            hint: 'index = 3: append the double gap, still two tiles wide.',
            values: [chunks, ['day', S + S, '', '', '']],
            pointers: [{ at: 3, label: 'index', tone: 'green' }],
            links: [{ from: [0, 3], to: [1, 1], tone: 'green' }],
          },
          {
            hint: 'index = 2: append good.',
            values: [chunks, ['day', S + S, 'good', '', '']],
            pointers: [{ at: 2, label: 'index', tone: 'green' }],
            links: [{ from: [0, 2], to: [1, 2], tone: 'green' }],
          },
          {
            hint: 'index = 1: append the one-tile gap.',
            values: [chunks, ['day', S + S, 'good', S, '']],
            pointers: [{ at: 1, label: 'index', tone: 'green' }],
            links: [{ from: [0, 1], to: [1, 3], tone: 'green' }],
          },
          {
            hint: 'index = 0: append a. Every chunk is placed, in reverse order.',
            values: [chunks, ['day', S + S, 'good', S, 'a']],
            pointers: [{ at: 0, label: 'index', tone: 'green' }],
            links: [{ from: [0, 0], to: [1, 4], tone: 'green' }],
            marks: [{ row: 1, from: 0, to: 4, tone: 'green', style: 'done' }],
            say: { text: 'day␣␣good␣a', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'day, good, a',
      tone: 'pink',
      body: [
        'The new shelf reads [[pink|day␣␣good␣a]]. The words are in reverse order, each one reads forwards, and the double gap is still double.',
        'No tile was ever flipped: the chunks just changed places.',
      ],
      note: 'Answer: "day  good a".',
      scene: {
        kind: 'array',
        headline: 'The new shelf, tile by tile',
        rows: [{ label: 'result', values: done }],
        frames: [
          {
            hint: 'day␣␣good␣a: no spaces at the ends, gaps kept as they were.',
            marks: [
              { from: 0, to: 2, tone: 'pink', style: 'fill' },
              { from: 5, to: 8, tone: 'pink', style: 'fill' },
              { from: 10, tone: 'pink', style: 'fill' },
              { from: 3, to: 4, tone: 'faint', style: 'bracket' },
            ],
            board: [{ label: 'answer', value: 'day␣␣good␣a', tone: 'pink' }],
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
        'The first two loops are the start and end fingers. The middle loop cuts data into parts, one chunk of one kind at a time. The last loop lays the parts down from the back.',
      ],
      note: 'isSpace remembers the chunk’s kind; index keeps running while each tile matches it.',
      scene: {
        kind: 'code',
        code: "package main\n\nfunc reverseWords(s string) string {\n\tdata := []byte(s)\n\tstart := 0\n\tfor start < len(data) && data[start] == ' ' {\n\t\tstart++\n\t}\n\tend := len(data) - 1\n\tfor end >= start && data[end] == ' ' {\n\t\tend--\n\t}\n\tif start > end {\n\t\treturn \"\"\n\t}\n\tparts := make([][]byte, 0)\n\tfor index := start; index <= end; {\n\t\tpartStart := index\n\t\tisSpace := data[index] == ' '\n\t\tfor index <= end && (data[index] == ' ') == isSpace {\n\t\t\tindex++\n\t\t}\n\t\tparts = append(parts, data[partStart:index])\n\t}\n\tresult := make([]byte, 0, end-start+1)\n\tfor index := len(parts) - 1; index >= 0; index-- {\n\t\tresult = append(result, parts[index]...)\n\t}\n\treturn string(result)\n}",
        notes: [
          {
            match: 'data := []byte(s)',
            note: 'the tiles as bytes',
            tone: 'teal',
            role: 'setup',
            why: 'Working on bytes makes cutting chunks and laying them on a new shelf cheap.',
          },
          {
            match: 'start := 0',
            note: 'left finger at the front',
            tone: 'blue',
            role: 'setup',
            why: 'It will step past any spaces at the front.',
          },
          {
            match: "for start < len(data) && data[start] == ' '",
            note: 'start steps past front spaces',
            tone: 'blue',
            role: 'loop',
            why: 'Front and back spaces are trimmed away; only inner gaps are kept as chunks.',
          },
          {
            match: 'start++',
            note: 'one front space skipped',
            tone: 'blue',
            role: 'move',
            why: 'From 0 to 1 here.',
          },
          {
            match: 'end := len(data) - 1',
            note: 'right finger at the back',
            tone: 'orange',
            role: 'setup',
            why: 'It will step past spaces at the back.',
          },
          {
            match: "for end >= start && data[end] == ' '",
            note: 'end steps past back spaces',
            tone: 'orange',
            role: 'loop',
            why: 'Stops at the last real letter, the y of day.',
          },
          {
            match: 'end--',
            note: 'one back space skipped',
            tone: 'orange',
            role: 'move',
            why: 'From 12 to 11 here.',
          },
          {
            match: 'if start > end',
            note: 'all spaces: nothing to keep',
            tone: 'red',
            role: 'guard',
            why: 'The fingers crossed, so there is no word at all.',
          },
          {
            match: 'return ""',
            note: 'empty answer',
            tone: 'red',
            role: 'result',
            why: 'A string of only spaces reverses to nothing.',
          },
          {
            match: 'parts := make([][]byte, 0)',
            note: 'the list of chunks',
            tone: 'purple',
            role: 'setup',
            why: 'Gaps are kept as their own chunks, so two spaces stay two spaces after reversing.',
          },
          {
            match: 'for index := start; index <= end;',
            note: 'cut the shelf into chunks',
            tone: 'purple',
            role: 'loop',
            why: 'Each round cuts one chunk; index is moved by the inner loop.',
          },
          {
            match: 'partStart := index',
            note: 'a new chunk starts here',
            tone: 'purple',
            role: 'setup',
            why: 'Remembered so the chunk can be sliced out at the end of its run.',
          },
          {
            match: "isSpace := data[index] == ' '",
            note: 'a gap chunk or a word chunk?',
            tone: 'purple',
            role: 'compare',
            why: 'The chunk’s first tile decides its kind.',
          },
          {
            match: "for index <= end && (data[index] == ' ') == isSpace",
            note: 'run on while tiles are the same kind',
            tone: 'blue',
            role: 'loop',
            why: 'A chunk ends where space meets letter: good (3..6), then the gap (7..8).',
          },
          {
            match: 'index++',
            note: 'one more tile in the chunk',
            tone: 'blue',
            role: 'move',
            why: 'index ends just past the chunk, where the next one begins.',
          },
          {
            match: 'parts = append(parts, data[partStart:index])',
            note: 'save the chunk',
            tone: 'purple',
            role: 'push',
            why: 'Five chunks: a, gap, good, double gap, day.',
          },
          {
            match: 'result := make([]byte, 0, end-start+1)',
            note: 'the new, empty shelf',
            tone: 'green',
            role: 'setup',
            why: 'Exactly as long as the trimmed line, since every chunk is laid down once.',
          },
          {
            match: 'for index := len(parts) - 1; index >= 0; index--',
            note: 'chunks from last to first',
            tone: 'green',
            role: 'loop',
            why: 'Reversing the chunks, not the letters, keeps each word readable.',
          },
          {
            match: 'result = append(result, parts[index]...)',
            note: 'lay the chunk on the new shelf',
            tone: 'green',
            role: 'push',
            why: 'day, gap gap, good, gap, a.',
          },
          {
            match: 'return string(result)',
            note: 'day␣␣good␣a',
            tone: 'pink',
            role: 'result',
            why: 'The gaps between words keep their size; only the ends were trimmed.',
          },
        ],
        cost: {
          time: 'trim, cut, then copy each tile once → O(n)',
          space: 'the chunk list and the new shelf → O(n)',
        },
      },
    },
  ],
};

export default spec;
