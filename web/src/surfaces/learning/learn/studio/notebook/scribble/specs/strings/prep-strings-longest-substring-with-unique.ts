import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "tmmzuxt" → 5 (the run "mzuxt").
 * Trace from the catalog solution (after each r):
 *   r=0 t: l=0 len 1 best 1        r=1 m: l=0 len 2 best 2
 *   r=2 m: last m = 1 ≥ l → l = 2, len 1, best 2
 *   r=3 z: len 2 best 2   r=4 u: len 3 best 3   r=5 x: len 4 best 4
 *   r=6 t: last t = 0 < l = 2 → no jump; len 5, best 5.
 *   notebook at the end: t:6 m:2 z:3 u:4 x:5.
 */

const flags = ['t', 'm', 'm', 'z', 'u', 'x', 't'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-longest-substring-with-unique',
  title: 'How Longest Unique Run works',
  kicker: 'Seven parade flags, one photo, and no letter allowed twice',
  steps: [
    {
      id: 'story',
      label: 'The flag parade',
      title: 'One photo, no letter twice',
      tone: 'teal',
      body: [
        'Seven flags march past, each with a letter: **t m m z u x t**. Two flags say m and two say t.',
        'You can take one photo of flags **side by side**. In the photo, no letter may show up twice. How many flags can the [[pink|widest photo]] hold?',
      ],
      note: 'A photo is a run of flags next to each other. You cannot skip a flag in the middle.',
      scene: {
        kind: 'story',
        headline: 'Widest photo with no repeated letter?',
        props: [
          { icon: 'flag', label: 'Flag parade', sub: 't m m z u x t', tone: 'blue', badge: '7' },
          { icon: 'camera', label: 'One photo', sub: 'flags side by side', tone: 'orange' },
          { icon: 'trophy', label: 'No letter twice', sub: 'how many flags?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Answer with the number of flags.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to look',
      title: 'Try every photo?',
      tone: 'pink',
      body: [
        'The obvious way: try every start and every end, and check each photo for a repeated letter. 7 flags already make **28** photos.',
        'The smart way: a stretchy [[teal|window]]. Its right edge takes one new flag at a time. When a letter repeats, the left edge jumps forward just enough.',
      ],
      note: 'The window always holds a photo with no repeats.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the photo',
        cards: [
          {
            title: 'Every photo',
            lines: ['every start, every end', '7 flags → 28 photos', 'check each one'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Stretchy window',
            lines: ['right edge adds a flag', 'repeat? left edge jumps', 'one walk down the line'],
            value: '1 pass',
            tone: 'green',
            icon: 'camera',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'notebook',
      label: 'The notebook',
      title: 'Jump past the old copy',
      tone: 'orange',
      body: [
        'Keep a [[purple|notebook]]: for each letter, the spot where you **last** saw it.',
        'When the new flag’s letter is already inside the window, the left edge jumps to just past the old copy. Every photo that still holds the old copy has that letter twice.',
      ],
      note: 'l = (old spot) + 1',
      scene: {
        kind: 'array',
        headline: 'Window t m, and m comes again',
        rows: [{ values: flags }],
        frames: [
          {
            hint: 'The window holds t m. The next flag is m, and the notebook says m was at spot 1.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 2, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'teal', style: 'bracket' },
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 2, tone: 'orange', style: 'fill' },
            ],
            hops: [{ from: 2, to: 1, tone: 'purple', label: 'last m: 1' }],
            strip: { label: 'notebook', items: ['t:0', 'm:1'] },
          },
          {
            hint: 'So l jumps to 1 + 1 = 2, and the note for m becomes 2. The window is just m.',
            pointers: [
              { at: 2, label: 'l', tone: 'blue' },
              { at: 2, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 2, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            hops: [{ from: 0, to: 2, tone: 'blue', label: 'l jumps' }],
            strip: { label: 'notebook', items: ['t:0', 'm:2'] },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Slide the window',
      title: 'Walk the window down the parade',
      tone: 'green',
      body: [
        'For each flag: if its letter is in the notebook **and** that spot is inside the window, [[blue|jump l]] past it. Then write the new spot down and check for a new [[pink|record]].',
        'Watch the last flag, t, closely.',
      ],
      note: 'The window length is r − l + 1.',
      scene: {
        kind: 'array',
        headline: 'Window = photo with no repeats',
        rows: [{ values: flags }],
        frames: [
          {
            hint: 'Flag t: never seen. Note t:0. Window t, length 1. Best 1.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 0, label: 'r', tone: 'green' },
            ],
            marks: [{ from: 0, tone: 'teal', style: 'bracket' }],
            strip: { label: 'notebook', items: ['t:0'] },
            board: [
              { label: 'length', value: '1', tone: 'teal' },
              { label: 'best', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Flag m: never seen. Note m:1. Window t m, length 2. Best 2.',
            pointers: [
              { at: 0, label: 'l', tone: 'blue' },
              { at: 1, label: 'r', tone: 'green' },
            ],
            marks: [{ from: 0, to: 1, tone: 'teal', style: 'bracket' }],
            strip: { label: 'notebook', items: ['t:0', 'm:1'] },
            board: [
              { label: 'length', value: '2', tone: 'teal' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Flag m again! Last m was at 1, inside the window: l jumps to 2. Note m:2.',
            pointers: [
              { at: 2, label: 'l', tone: 'blue' },
              { at: 2, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 2, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            hops: [{ from: 2, to: 1, tone: 'purple', label: 'last m: 1' }],
            strip: { label: 'notebook', items: ['t:0', 'm:2'] },
            board: [
              { label: 'length', value: '1', tone: 'teal' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Flag z: never seen. Note z:3. Window m z, length 2. Best stays 2.',
            pointers: [
              { at: 2, label: 'l', tone: 'blue' },
              { at: 3, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 3, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'notebook', items: ['t:0', 'm:2', 'z:3'] },
            board: [
              { label: 'length', value: '2', tone: 'teal' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Flag u: never seen. Note u:4. Window m z u, length 3. Best 3.',
            pointers: [
              { at: 2, label: 'l', tone: 'blue' },
              { at: 4, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 4, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'notebook', items: ['t:0', 'm:2', 'z:3', 'u:4'] },
            board: [
              { label: 'length', value: '3', tone: 'teal' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Flag x: never seen. Note x:5. Window m z u x, length 4. Best 4.',
            pointers: [
              { at: 2, label: 'l', tone: 'blue' },
              { at: 5, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 5, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'notebook', items: ['t:0', 'm:2', 'z:3', 'u:4', 'x:5'] },
            board: [
              { label: 'length', value: '4', tone: 'teal' },
              { label: 'best', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: 'Flag t: the note says 0, but 0 is left of l = 2. No jump! Note t:6. Length 5.',
            pointers: [
              { at: 2, label: 'l', tone: 'blue' },
              { at: 6, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 6, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            hops: [{ from: 6, to: 0, tone: 'purple', label: 'old t: 0' }],
            strip: { label: 'notebook', items: ['t:6', 'm:2', 'z:3', 'u:4', 'x:5'] },
            board: [
              { label: 'length', value: '5', tone: 'teal' },
              { label: 'best', value: '5', tone: 'pink' },
            ],
            say: { text: 'the parade is over: return 5', tone: 'pink' },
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
        'At the last flag the notebook still says t:0. If we obeyed it blindly, l would jump **back** to 1, and the window m m z u x t would hold m twice!',
        'So the code only jumps when the old spot is [[teal|inside the window]]: old spot ≥ l. The left edge never moves backwards.',
      ],
      note: 'A note left of the window is just history: ignore it.',
      scene: {
        kind: 'array',
        headline: 'The last t: jump, or not?',
        rows: [{ values: flags }],
        frames: [
          {
            hint: 'Wrong: jump to 0 + 1 = 1. The window m m z u x t has two m flags.',
            pointers: [
              { at: 1, label: 'l?', tone: 'red' },
              { at: 6, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 1, to: 6, tone: 'red', style: 'bracket' },
              { from: 1, tone: 'red', style: 'ring' },
              { from: 2, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'notebook', items: ['t:0', 'm:2', 'z:3', 'u:4', 'x:5'] },
            say: { text: 'm twice: not allowed!', tone: 'red' },
          },
          {
            hint: 'Right: spot 0 is left of l = 2, so ignore the note. The window m z u x t is fine.',
            pointers: [
              { at: 2, label: 'l', tone: 'blue' },
              { at: 6, label: 'r', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 6, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'notebook', items: ['t:0', 'm:2', 'z:3', 'u:4', 'x:5'] },
            say: { text: 'check: old spot ≥ l? 0 ≥ 2 is false', tone: 'teal' },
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
        'The widest photo is [[pink|m z u x t]]: five flags, every letter once.',
        'The right edge visited each flag once, and the left edge only moved forward, once.',
      ],
      note: 'Answer: 5.',
      scene: {
        kind: 'array',
        headline: 'Five flags, no repeats',
        rows: [{ values: flags }],
        frames: [
          {
            hint: 'Spots 2 to 6: m z u x t, length 6 − 2 + 1 = 5.',
            marks: [
              { from: 2, to: 6, tone: 'pink', style: 'fill' },
              { from: 2, to: 6, tone: 'pink', style: 'bracket' },
            ],
            board: [{ label: 'answer', value: '5', tone: 'pink' }],
            say: { text: 'm z u x t: every letter once ✓', tone: 'green' },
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
        'last is the notebook: a letter (a byte) → the spot it was last seen. l and r are the two edges of the window, and best is the record.',
      ],
      note: 'One pass: r visits every flag, and l only moves forward.',
      scene: {
        kind: 'code',
        code: 'func longestSubstringWithUnique(s string) int {\n\tlast := map[byte]int{}\n\tl, best := 0, 0\n\tfor r := 0; r < len(s); r++ {\n\t\tc := s[r]\n\t\tif idx, ok := last[c]; ok && idx >= l {\n\t\t\tl = idx + 1\n\t\t}\n\t\tlast[c] = r\n\t\tif r-l+1 > best {\n\t\t\tbest = r - l + 1\n\t\t}\n\t}\n\treturn best\n}\n',
        notes: [
          {
            match: 'last := map[byte]int{}',
            note: 'the notebook: letter → last spot',
            tone: 'purple',
            role: 'setup',
            why: 'Knowing where a letter was last seen tells the left edge exactly how far to jump.',
          },
          {
            match: 'l, best := 0, 0',
            note: 'left edge at the start, no record yet',
            tone: 'blue',
            role: 'setup',
            why: 'The window starts empty at flag 0 and the record starts at 0 flags.',
          },
          {
            match: 'for r := 0; r < len(s); r++ {',
            note: 'right edge takes one new flag',
            tone: 'green',
            role: 'loop',
            why: 'One pass: r visits each of the 7 flags exactly once.',
          },
          {
            match: 'c := s[r]',
            note: 'the new flag’s letter',
            tone: 'green',
            role: 'setup',
            why: 'Naming the letter keeps the notebook lookups short.',
          },
          {
            match: 'if idx, ok := last[c]; ok && idx >= l {',
            note: 'seen before, and inside the window?',
            tone: 'orange',
            role: 'compare',
            why: 'At the last t the notebook says 0, but l is 2: that old t is history, so no jump.',
          },
          {
            match: 'l = idx + 1',
            note: 'jump l just past the old copy',
            tone: 'blue',
            role: 'move',
            why: 'At the second m (r = 2) the old m was at 1, so l jumps to 2.',
          },
          {
            match: 'last[c] = r',
            note: 'write down: last seen here',
            tone: 'purple',
            role: 'store',
            why: 'The newest spot replaces the old one, so later jumps use the latest copy.',
          },
          {
            match: 'if r-l+1 > best {',
            note: 'wider than the record? keep it',
            tone: 'pink',
            role: 'compare',
            why: 'The window holds r − l + 1 flags; it reaches 5 at the last flag.',
          },
          {
            match: 'best = r - l + 1',
            note: 'new record width',
            tone: 'pink',
            role: 'update',
            why: 'The record climbs 1, 2, 2, 2, 3, 4, 5.',
          },
          {
            match: 'return best',
            note: 'the widest photo: 5',
            tone: 'pink',
            role: 'result',
            why: 'm z u x t holds five flags with every letter once.',
          },
        ],
        cost: {
          time: 'each flag is looked at once → O(n)',
          space: 'one note per different letter → O(min(n, alphabet))',
        },
      },
    },
  ],
};

export default spec;
