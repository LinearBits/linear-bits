import type { ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: s = "abcbade" → 5 (the stretch "cbade"). */

const songs = ['a', 'b', 'c', 'b', 'a', 'd', 'e'];

const spec: ScribbleSpec = {
  itemId: 'longest-substring',
  title: 'How Longest Substring w/o Repeat works',
  kicker: 'A DJ set, seven songs, and a window that never plays a song twice',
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
        footer: 'Clip = back-to-back songs, no gaps.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to look',
      title: 'Check every clip?',
      tone: 'pink',
      body: [
        'The obvious way: try every start and every end, and check each clip for repeats. 7 songs already give 28 clips, and each one needs checking.',
        'The smart way: slide a [[teal|window]] along the set. Grow its right edge one song at a time; when a song repeats, pull the left edge in just enough.',
      ],
      note: 'The window always holds a clip with no repeats.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the clip',
        cards: [
          {
            title: 'Every clip',
            lines: ['start anywhere, end anywhere', '7 songs → 28 clips', 'check each for repeats'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Stretchy window',
            lines: ['grow the right edge', 'repeat? jump the left edge', 'one pass over the songs'],
            value: '1 pass',
            tone: 'green',
            icon: 'phone',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'The notebook',
      title: 'Jump past the old copy',
      tone: 'orange',
      body: [
        'Keep a [[purple|notebook]] of where each song was **last** played. When the right edge reaches a song the window already holds, look it up.',
        'The left edge jumps to just past that old copy. Any clip that still holds the old copy plays that song twice, so nothing is lost.',
      ],
      note: 'left = (old spot of the song) + 1',
      scene: {
        kind: 'array',
        headline: 'Window a b c, and b comes again',
        rows: [{ values: songs }],
        frames: [
          {
            hint: 'The window holds a, b, c. Next song: b — the notebook says b was last at spot 1.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'teal', style: 'bracket' },
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 3, tone: 'orange', style: 'fill' },
            ],
            hops: [{ from: 3, to: 1, tone: 'purple', label: 'last b: 1' }],
            strip: { label: 'notebook', items: ['a:0', 'b:1', 'c:2'] },
          },
          {
            hint: 'So left jumps to 1 + 1 = 2, and b’s note becomes 3. The window c b has no repeats.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 3, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            hops: [{ from: 0, to: 2, tone: 'blue', label: 'left jumps' }],
            strip: { label: 'notebook', items: ['a:0', 'b:3', 'c:2'] },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Slide the window',
      title: 'Slide the window through the set',
      tone: 'green',
      body: [
        'For each song: if it is already in the window, [[blue|jump left]] past its old copy. Then write its spot in the notebook and check if the window is a new [[pink|record]].',
        'Press play and keep an eye on the second a.',
      ],
      note: 'The window length is right − left + 1.',
      scene: {
        kind: 'array',
        headline: 'Window = clip with no repeats',
        rows: [{ values: songs }],
        frames: [
          {
            hint: 'Song a: not in the notebook yet, so note a:0. Window a, length 1. Best: 1.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 0, label: 'right', tone: 'green' },
            ],
            marks: [{ from: 0, to: 0, tone: 'teal', style: 'bracket' }],
            strip: { label: 'notebook', items: ['a:0'] },
            board: [
              { label: 'last a', value: 'never', tone: 'purple' },
              { label: 'length', value: '1', tone: 'teal' },
              { label: 'best', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Song b: new, note b:1. Window a b, length 2. Best: 2.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 1, label: 'right', tone: 'green' },
            ],
            marks: [{ from: 0, to: 1, tone: 'teal', style: 'bracket' }],
            strip: { label: 'notebook', items: ['a:0', 'b:1'] },
            board: [
              { label: 'last b', value: 'never', tone: 'purple' },
              { label: 'length', value: '2', tone: 'teal' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Song c: new, note c:2. Window a b c, length 3. Best: 3.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'green' },
            ],
            marks: [{ from: 0, to: 2, tone: 'teal', style: 'bracket' }],
            strip: { label: 'notebook', items: ['a:0', 'b:1', 'c:2'] },
            board: [
              { label: 'last c', value: 'never', tone: 'purple' },
              { label: 'length', value: '3', tone: 'teal' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Song b again! Last b was at 1, inside the window → left jumps to 2. Note b:3.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 3, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            hops: [{ from: 3, to: 1, tone: 'orange', label: 'last b: 1' }],
            strip: { label: 'notebook', items: ['a:0', 'b:3', 'c:2'] },
            board: [
              { label: 'last b', value: '1 → jump', tone: 'orange' },
              { label: 'length', value: '2', tone: 'teal' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Song a: its note says 0, but 0 is left of the window — no jump. Note a:4.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 4, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            hops: [{ from: 4, to: 0, tone: 'purple', label: 'old a: 0' }],
            strip: { label: 'notebook', items: ['a:4', 'b:3', 'c:2'] },
            board: [
              { label: 'last a', value: '0 (outside)', tone: 'purple' },
              { label: 'length', value: '3', tone: 'teal' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Song d: new, note d:5. Window c b a d, length 4. New best: 4.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 5, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 5, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'notebook', items: ['a:4', 'b:3', 'c:2', 'd:5'] },
            board: [
              { label: 'last d', value: 'never', tone: 'purple' },
              { label: 'length', value: '4', tone: 'teal' },
              { label: 'best', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: 'Song e: new, note e:6. Window c b a d e, length 5. New best: 5 — the set is over.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 6, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 6, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'notebook', items: ['a:4', 'b:3', 'c:2', 'd:5', 'e:6'] },
            board: [
              { label: 'last e', value: 'never', tone: 'purple' },
              { label: 'length', value: '5', tone: 'teal' },
              { label: 'best', value: '5', tone: 'pink' },
            ],
            say: { text: 'return 5', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'old-notes',
      label: 'Old notes don’t count',
      title: 'Why “inside the window” matters',
      tone: 'purple',
      body: [
        'At the second a, the notebook still says a:0. If we obeyed it blindly, left would jump **back** to 1 — and the window b c b a would contain b twice!',
        'So the code only jumps when the old copy is [[teal|inside the window]] (spot ≥ left). Left never moves backwards.',
      ],
      note: 'An old note left of the window is just history — ignore it.',
      scene: {
        kind: 'array',
        headline: 'The second a: jump, or not?',
        rows: [{ values: songs }],
        frames: [
          {
            hint: 'Wrong: jump to 0 + 1 = 1. The window b c b a repeats song b.',
            pointers: [
              { at: 1, label: 'left?', tone: 'red' },
              { at: 4, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 1, to: 4, tone: 'red', style: 'bracket' },
              { from: 1, tone: 'red', style: 'ring' },
              { from: 3, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'notebook', items: ['a:0', 'b:3', 'c:2'] },
            say: { text: 'b twice — not allowed!', tone: 'red' },
          },
          {
            hint: 'Right: spot 0 is left of left = 2, so ignore the note. The window c b a is fine.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 4, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'notebook', items: ['a:0', 'b:3', 'c:2'] },
            say: { text: 'check: old spot ≥ left? 0 ≥ 2 is false', tone: 'teal' },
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
        'The right edge visited each song once, and the left edge only ever moved forward.',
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
            board: [{ label: 'answer', value: '5', tone: 'pink' }],
            say: { text: 'c b a d e — every song once ✓', tone: 'green' },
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
        'The notebook is a map from a song (a byte) to the spot it was last played. left and right are the two edges of the window.',
      ],
      note: 'One pass: right visits every song, and left only moves forward.',
      scene: {
        kind: 'code',
        code: 'func lengthOfLongestSubstring(s string) int {\n\tseen := make(map[byte]int)\n\tbest, left := 0, 0\n\tfor right := 0; right < len(s); right++ {\n\t\tc := s[right]\n\t\tif i, ok := seen[c]; ok && i >= left {\n\t\t\tleft = i + 1\n\t\t}\n\t\tseen[c] = right\n\t\tif right-left+1 > best {\n\t\t\tbest = right - left + 1\n\t\t}\n\t}\n\treturn best\n}\n',
        notes: [
          {
            match: 'seen := make',
            note: 'the notebook: song → last spot played',
            tone: 'purple',
            role: 'setup',
            why: 'Remembering each song’s **last** spot lets the left edge jump in one move instead of creeping.',
          },
          {
            match: 'best, left := 0, 0',
            note: 'no record yet; left edge at the start',
            tone: 'blue',
            role: 'setup',
            why: 'The window starts empty at song 0, and no clip has been measured yet.',
          },
          {
            match: 'for right := 0',
            note: 'grow the right edge, one song at a time',
            tone: 'green',
            role: 'loop',
            why: 'Every song gets to be the right end of the window once, so one walk checks every clip that matters.',
          },
          {
            match: 'c := s[right]',
            note: 'the song entering the window',
            tone: 'green',
            role: 'lookup',
            why: 'Name the new song once; the next lines ask the notebook about it.',
          },
          {
            match: 'ok && i >= left',
            note: 'played before, inside the window?',
            tone: 'orange',
            role: 'compare',
            why: 'At the second a the notebook says 0, but left is already 2 — an old copy outside the window is no repeat.',
          },
          {
            match: 'left = i + 1',
            note: 'jump left just past the old copy',
            tone: 'blue',
            role: 'move',
            why: 'Any clip still holding the old copy plays that song twice, so the window starts right after it.',
          },
          {
            match: 'seen[c] = right',
            note: 'write down: last played here',
            tone: 'purple',
            role: 'store',
            why: 'Updating the spot keeps the notebook pointing at the **newest** copy, which is the one that matters next.',
          },
          {
            match: 'right-left+1 > best',
            note: 'longer than the record? keep it',
            tone: 'pink',
            role: 'compare',
            why: 'The window right now has no repeats, so its length is a fair candidate for the record.',
          },
          {
            match: 'best = right - left + 1',
            note: 'new record length',
            tone: 'pink',
            role: 'update',
            why: 'The record grows to 5 when the window holds c b a d e.',
          },
          {
            match: 'return best',
            note: 'the longest clip: 5 songs',
            tone: 'pink',
            role: 'result',
            why: 'Every song has been the right edge once, so the record is the longest clip with no repeat: c b a d e.',
          },
        ],
        cost: {
          time: 'each song is looked at once → O(n)',
          space: 'a note per different song (Σ = all songs) → O(min(n, |Σ|))',
        },
      },
    },
  ],
};

export default spec;
