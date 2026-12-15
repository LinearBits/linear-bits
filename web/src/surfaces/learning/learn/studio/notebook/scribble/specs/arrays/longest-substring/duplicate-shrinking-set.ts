import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "abcbade" → 5 (the stretch "cbade").
 * The set holds the window's songs (drawn in window order; a set has none):
 *   a → {a} len 1 · b → {a b} len 2 · c → {a b c} len 3
 *   b: in the set → drop a (left 1), b still in → drop b (left 2), add b → {c b} len 2
 *   a: not in the set (dropped earlier) → {c b a} len 3 · d → len 4 · e → len 5 → return 5
 * 7 adds, 2 drops.
 */

const songs = ['a', 'b', 'c', 'b', 'a', 'd', 'e'];

const spec: ScribbleSpec = {
  itemId: 'longest-substring',
  solution: {
    approachId: 'duplicate-shrinking-set',
    label: 'Duplicate-shrinking set',
    file: 'variants/duplicate-shrinking-set.go',
  },
  title: 'Longest clip with a shrinking set',
  kicker: 'A DJ set, seven songs, and a set that shrinks from the left on a repeat',
  steps: [
    {
      id: 'story',
      label: 'The DJ set',
      title: 'No song twice',
      tone: 'teal',
      body: [
        'A DJ played seven songs. Call each song by a letter: a, b, c, b, a, d, e — so songs b and a got played twice.',
        'You want to post the [[pink|longest clip]] of back-to-back songs in which **no song repeats**. How many songs long can it be?',
      ],
      note: 'A clip is songs played one after another — you can’t skip any in the middle.',
      scene: {
        kind: 'story',
        headline: 'Longest clip with no repeated song?',
        props: [
          { icon: 'phone', label: 'The DJ set', sub: 'a b c b a d e', tone: 'blue' },
          { icon: 'letters', label: 'No repeats', sub: 'every song once', tone: 'orange' },
          { icon: 'trophy', label: 'Longest clip', sub: 'how many songs?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: keep a set of the songs inside the clip.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Jump the edge, or shrink it?',
      tone: 'pink',
      body: [
        'The main way keeps a notebook of the spot where each song was **last** played, and on a repeat the left edge [[blue|jumps]] straight past the old copy.',
        'This way keeps only a [[green|set]]: which songs are inside the window right now. On a repeat, the left edge **steps** forward, dropping one song at a time, until the repeat is gone.',
      ],
      note: 'Both are one pass, O(n): the left edge only ever moves forward. The set just never needs a spot number.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to handle a repeat',
        cards: [
          {
            title: 'Notebook jump',
            lines: ['note each song’s last spot', 'repeat? left jumps past it', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Shrinking set',
            lines: [
              'a set of the window’s songs',
              'repeat? drop from the left',
              'one song at a time',
            ],
            value: 'O(n)',
            tone: 'green',
            icon: 'letters',
            wins: true,
          },
        ],
        footer: 'Here we follow the shrinking set.',
      },
    },
    {
      id: 'idea',
      label: 'The set',
      title: 'Shrink until the repeat is gone',
      tone: 'orange',
      body: [
        'The [[purple|set]] holds exactly the songs inside the window, each written once. When the next song is already in the set, the window can’t take it yet.',
        'So the left edge drops songs **from the left**, one by one, crossing them off the set, until the new song is no longer in it.',
      ],
      note: 'A set has no order. We write it in window order so it lines up with the songs.',
      scene: {
        kind: 'array',
        headline: 'Window a b c, and b comes again',
        rows: [{ values: songs }],
        frames: [
          {
            hint: 'The window holds a, b, c. Next song: b — and b is already in the set.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'teal', style: 'bracket' },
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 3, tone: 'orange', style: 'fill' },
            ],
            strip: { label: 'set', items: ['a', 'b', 'c'] },
            say: { text: 'b is in the set → shrink first', tone: 'orange' },
          },
          {
            hint: 'Drop a, then drop b. Now the set is just c, and the new b can join.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 2, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 3, tone: 'orange', style: 'fill' },
            ],
            strip: { label: 'set', items: ['c'] },
            say: { text: 'no b left in the set ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Slide the window',
      title: 'Slide the window through the songs',
      tone: 'green',
      body: [
        'For each song: while it is already in the set, [[blue|drop the leftmost song]] and step left forward. Then add the new song and check if the window is a new [[pink|record]].',
        'Press play and count the drops.',
      ],
      note: 'The window length is right − left + 1.',
      scene: {
        kind: 'array',
        headline: 'Window = clip with no repeats',
        rows: [{ values: songs }],
        frames: [
          {
            hint: 'Song a: not in the set, so add it. Window a, length 1. Best: 1.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 0, label: 'right', tone: 'green' },
            ],
            marks: [{ from: 0, to: 0, tone: 'teal', style: 'bracket' }],
            strip: { label: 'set', items: ['a'] },
            board: [
              { label: 'length', value: '1', tone: 'teal' },
              { label: 'best', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Song b: not in the set, add it. Window a b, length 2. Best: 2.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 1, label: 'right', tone: 'green' },
            ],
            marks: [{ from: 0, to: 1, tone: 'teal', style: 'bracket' }],
            strip: { label: 'set', items: ['a', 'b'] },
            board: [
              { label: 'length', value: '2', tone: 'teal' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Song c: not in the set, add it. Window a b c, length 3. Best: 3.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'green' },
            ],
            marks: [{ from: 0, to: 2, tone: 'teal', style: 'bracket' }],
            strip: { label: 'set', items: ['a', 'b', 'c'] },
            board: [
              { label: 'length', value: '3', tone: 'teal' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Song b again! b is in the set, so the window has to shrink before b can join.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'teal', style: 'bracket' },
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 3, tone: 'orange', style: 'fill' },
            ],
            strip: { label: 'set', items: ['a', 'b', 'c'] },
            board: [
              { label: 'b in set?', value: 'yes', tone: 'orange' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Drop the leftmost song, a, from the set. left steps to 1. Is b still in the set?',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 1, to: 2, tone: 'teal', style: 'bracket' },
              { from: 0, tone: 'red', style: 'cross' },
              { from: 3, tone: 'orange', style: 'fill' },
            ],
            strip: { label: 'set', items: ['b', 'c'] },
            board: [
              { label: 'b in set?', value: 'yes', tone: 'orange' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Yes — drop the leftmost song again: the old b. left steps to 2.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 2, tone: 'teal', style: 'bracket' },
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'red', style: 'cross' },
              { from: 3, tone: 'orange', style: 'fill' },
            ],
            strip: { label: 'set', items: ['c'] },
            board: [
              { label: 'b in set?', value: 'no', tone: 'green' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'b is gone from the set, so the new b joins. Window c b, length 2. Best stays 3.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 3, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'set', items: ['c', 'b'] },
            board: [
              { label: 'length', value: '2', tone: 'teal' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Song a: not in the set — it was dropped a moment ago. Add it. Length 3.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 4, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'set', items: ['c', 'b', 'a'] },
            board: [
              { label: 'length', value: '3', tone: 'teal' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Song d: not in the set, add it. Window c b a d, length 4. New best: 4.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 5, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 5, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'set', items: ['c', 'b', 'a', 'd'] },
            board: [
              { label: 'length', value: '4', tone: 'teal' },
              { label: 'best', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: 'Song e: not in the set, add it. Window c b a d e, length 5. New best: 5. Done!',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 6, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 6, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'set', items: ['c', 'b', 'a', 'd', 'e'] },
            board: [
              { label: 'length', value: '5', tone: 'teal' },
              { label: 'best', value: '5', tone: 'pink' },
            ],
            say: { text: 'return 5', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'second-a',
      label: 'Nothing stale',
      title: 'The second a: nothing to double-check',
      tone: 'purple',
      body: [
        'The notebook way still remembers a:0 when the second a arrives, so it must check that spot 0 is left of the window and ignore it.',
        'The set can’t hold anything stale: the first a was [[purple|crossed off]] when the window shrank. So the only question is the simple one — [[teal|is a in the set?]] No. Add it.',
      ],
      note: 'Everything in the set is inside the window, always.',
      scene: {
        kind: 'array',
        headline: 'The second a arrives',
        rows: [{ values: songs }],
        frames: [
          {
            hint: 'The set is c, b. The first a was dropped with the shrink, so a is not in it.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 3, tone: 'teal', style: 'bracket' },
              { from: 0, tone: 'purple', style: 'cross' },
              { from: 1, tone: 'faint', style: 'cross' },
              { from: 4, tone: 'teal', style: 'fill' },
            ],
            strip: { label: 'set', items: ['c', 'b'] },
            say: { text: 'a in the set? no → just add it', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'The longest clip is [[pink|c b a d e]]: five songs, none repeated.',
        'The right edge visited each song once. The left edge stepped forward only twice, dropping a and b.',
      ],
      note: 'Answer: 5.',
      scene: {
        kind: 'array',
        headline: 'Five songs, no repeats',
        rows: [{ values: songs }],
        frames: [
          {
            hint: 'Spots 2 to 6: c b a d e, length 6 − 2 + 1 = 5.',
            marks: [
              { from: 2, to: 6, tone: 'pink', style: 'fill' },
              { from: 2, to: 6, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'answer', value: '5', tone: 'pink' },
              { label: 'adds', value: '7', tone: 'green' },
              { label: 'drops', value: '2', tone: 'blue' },
            ],
            say: { text: 'c b a d e — every song once ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'In once, out once',
      title: 'Why the inner loop isn’t slow',
      tone: 'teal',
      body: [
        'The shrinking loop sits inside the main loop, which looks slow. But every song [[green|joins]] the set once and [[blue|leaves]] it at most once, because left never moves back.',
        'So all the shrinking together is at most n steps, on top of the n steps of the right edge.',
      ],
      note: 'The set holds at most one entry per different song — never more than the alphabet.',
      scene: {
        kind: 'growth',
        headline: 'Set moves: each song in once, out once',
        rows: [
          { left: '7 songs', right: '7 adds + 2 drops' },
          { left: '1,000 songs', right: '≤ 1,000 + 1,000 moves' },
          { left: '1 million', right: '≤ 2 million moves' },
        ],
        mood: 'happy',
        footer: 'Twice n is still O(n).',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The set is a map from a song (a byte) to true. left and right are the two edges of the window; the inner loop is the shrink.',
      ],
      note: 'delete removes a song from the set; window[c] is false for any song not in it.',
      scene: {
        kind: 'code',
        code: 'func lengthOfLongestSubstring(s string) int {\n\twindow := make(map[byte]bool)\n\tleft, best := 0, 0\n\tfor right := 0; right < len(s); right++ {\n\t\tfor window[s[right]] {\n\t\t\tdelete(window, s[left])\n\t\t\tleft++\n\t\t}\n\t\twindow[s[right]] = true\n\t\tlength := right - left + 1\n\t\tif length > best {\n\t\t\tbest = length\n\t\t}\n\t}\n\treturn best\n}',
        notes: [
          {
            match: 'window := make(map[byte]bool)',
            note: 'the set: songs inside the window',
            tone: 'purple',
            role: 'setup',
            why: 'A set only answers "is this song inside?" — no old positions are kept, so nothing can go stale.',
          },
          {
            match: 'left, best := 0, 0',
            note: 'left edge at the start; no record yet',
            tone: 'blue',
            role: 'setup',
            why: 'The window starts empty at the front, and an empty clip is the record to beat.',
          },
          {
            match: 'right := 0; right < len(s)',
            note: 'grow the right edge, one song at a time',
            tone: 'green',
            role: 'loop',
            why: 'Every song gets one turn to join the window, so the right edge visits each song once.',
          },
          {
            match: 'for window[s[right]]',
            note: 'new song already in the set?',
            tone: 'orange',
            role: 'loop',
            why: 'Instead of jumping past the old copy, this way **shrinks** one song at a time until the repeat is gone.',
          },
          {
            match: 'delete(window, s[left])',
            note: 'drop the leftmost song from the set',
            tone: 'blue',
            role: 'store',
            why: 'Crossing the song off keeps the set equal to exactly what is inside the window.',
          },
          {
            match: 'left++',
            note: 'left edge steps forward',
            tone: 'blue',
            role: 'move',
            why: 'left never moves back, so in total it steps at most n times — that keeps the whole walk O(n).',
          },
          {
            match: 'window[s[right]] = true',
            note: 'the new song joins the set',
            tone: 'purple',
            role: 'store',
            why: 'Now the repeat is gone, so the new song can safely join the window.',
          },
          {
            match: 'length := right - left + 1',
            note: 'the window’s length',
            tone: 'teal',
            role: 'update',
            why: 'Both edges are inside the window, so its size is the gap between them plus one.',
          },
          {
            match: 'if length > best',
            note: 'longer than the record? keep it',
            tone: 'pink',
            role: 'compare',
            why: 'Any window here has no repeats, so the longest one seen so far is the answer so far.',
          },
          {
            match: 'best = length',
            note: 'new record clip',
            tone: 'pink',
            role: 'update',
            why: 'On "abcbade" the record climbs to 5 when the window holds c b a d e.',
          },
          {
            match: 'return best',
            note: 'the longest clip: 5 songs',
            tone: 'pink',
            role: 'result',
            why: 'After the right edge has visited every song, the record is the longest clip with no repeat.',
          },
        ],
        cost: {
          time: 'each song joins once and leaves at most once → O(n)',
          space: 'one entry per different song → O(min(n, alphabet))',
        },
      },
    },
  ],
};

export default spec;
