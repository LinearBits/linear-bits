import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "tmmzuxt" → 5 (the run "mzuxt"), the main explainer's parade.
 * Trace of the set-backed window (Go, instrumented), after each move:
 *   right=0 t: not ticked → tick t, set {t}, width 1, longest 1
 *   right=1 m: not ticked → tick m, set {t m}, width 2, longest 2
 *   right=2 m: m ticked → untick s[0]=t, left 1 → m still ticked → untick s[1]=m, left 2
 *              → tick m, set {m}, width 1, longest 2
 *   right=3 z: set {m z} width 2 · right=4 u: width 3, longest 3 · right=5 x: width 4, longest 4
 *   right=6 t: t was unticked when left passed spot 0 → tick t, set {m z u x t}, width 5, longest 5
 *   return 5. The right edge moved 7 times, the left edge 2 times.
 */

const flags = ['t', 'm', 'm', 'z', 'u', 'x', 't'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-longest-substring-with-unique',
  solution: {
    approachId: 'set-window',
    label: 'Set-backed sliding window',
    file: 'variants/set-window.go',
  },
  title: 'Longest Unique Run with a tick list',
  kicker: 'Seven parade flags, a tick list, and a left edge that steps instead of jumping',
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
        footer: 'This time: a tick list says who is in the photo.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Jump the left edge, or step it?',
      tone: 'pink',
      body: [
        'The main way is a sliding window with a notebook: the **last spot** of every letter. On a repeat, the left edge [[blue|jumps]] straight past the old copy.',
        'This way keeps a [[green|tick list]] instead: which letters are inside the photo right now. On a repeat, the left edge [[orange|steps]] forward one flag at a time, unticking each flag it lets go, until the repeat is gone.',
      ],
      note: 'Both take one walk down the parade, O(n). The tick list has one box for each of the 256 byte values, so its room never grows: O(1).',
      scene: {
        kind: 'cards',
        headline: 'Two ways to keep the photo repeat-free',
        cards: [
          {
            title: 'Notebook jump',
            lines: ['letter → last spot seen', 'left edge jumps at once', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Tick list',
            lines: ['letter → in the photo?', 'left edge steps, unticks', 'each flag leaves once'],
            value: 'O(n)',
            tone: 'green',
            icon: 'camera',
            wins: true,
          },
        ],
        footer: 'Here we follow the tick list.',
      },
    },
    {
      id: 'tick-list',
      label: 'The tick list',
      title: 'A repeat waits until the old copy leaves',
      tone: 'orange',
      body: [
        'Keep a [[green|tick]] next to every letter that is inside the photo. A new flag whose letter is **already ticked** cannot join yet.',
        'So the left edge lets flags go, one at a time, and rubs out each one’s tick, until the new letter is no longer ticked. Then it joins and gets its tick.',
      ],
      note: 'The ticks are a set: they only ever hold the letters between left and right.',
      scene: {
        kind: 'array',
        headline: 'Photo t m, and m comes again',
        rows: [{ values: flags }],
        frames: [
          {
            hint: 'The photo holds t m, so t and m are ticked. The next flag is m: already ticked!',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'teal', style: 'bracket' },
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 2, tone: 'orange', style: 'fill' },
            ],
            strip: { label: 'ticked', items: ['t', 'm'] },
          },
          {
            hint: 'Let t go: rub out its tick, left = 1. m is still ticked, so keep going.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 1, tone: 'teal', style: 'bracket' },
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 2, tone: 'orange', style: 'fill' },
            ],
            strip: { label: 'ticked', items: ['m'] },
          },
          {
            hint: 'Let the old m go: left = 2. Now no m is ticked, so the new m joins and gets a tick.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 2, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'ticked', items: ['m'] },
            say: { text: 'm is ticked again, for the new m', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Slide the window',
      title: 'Step by step down the parade',
      tone: 'green',
      body: [
        'For each new flag: **while** its letter is ticked, let the leftmost flag go and rub out its tick. Then tick the new letter and check the photo for a new [[pink|record]].',
        'Watch the last flag, t, closely.',
      ],
      note: 'The photo’s length is right − left + 1.',
      scene: {
        kind: 'array',
        headline: 'Photo = window with no repeats',
        rows: [{ values: flags }],
        frames: [
          {
            hint: 'Flag t: not ticked. Tick t. Photo t, length 1. Best 1.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 0, label: 'right', tone: 'green' },
            ],
            marks: [{ from: 0, tone: 'teal', style: 'bracket' }],
            strip: { label: 'ticked', items: ['t'] },
            board: [
              { label: 'length', value: '1', tone: 'teal' },
              { label: 'best', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Flag m: not ticked. Tick m. Photo t m, length 2. Best 2.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 1, label: 'right', tone: 'green' },
            ],
            marks: [{ from: 0, to: 1, tone: 'teal', style: 'bracket' }],
            strip: { label: 'ticked', items: ['t', 'm'] },
            board: [
              { label: 'length', value: '2', tone: 'teal' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Flag m again, and m is ticked! It has to wait: the left edge must step.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'teal', style: 'bracket' },
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 2, tone: 'orange', style: 'fill' },
            ],
            strip: { label: 'ticked', items: ['t', 'm'] },
            board: [{ label: 'best', value: '2', tone: 'pink' }],
            say: { text: 'm is ticked → shrink from the left', tone: 'orange' },
          },
          {
            hint: 'Let t go: rub out its tick, left = 1. m is still ticked.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 1, tone: 'teal', style: 'bracket' },
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'orange', style: 'ring' },
              { from: 2, tone: 'orange', style: 'fill' },
            ],
            strip: { label: 'ticked', items: ['m'] },
            board: [{ label: 'best', value: '2', tone: 'pink' }],
          },
          {
            hint: 'Let the old m go: rub out its tick, left = 2. Now m is not ticked.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'orange', style: 'fill' },
            ],
            strip: { label: 'ticked', items: [] },
            board: [{ label: 'best', value: '2', tone: 'pink' }],
          },
          {
            hint: 'The new m joins: tick m. Photo m, length 1. Best stays 2.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 2, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'ticked', items: ['m'] },
            board: [
              { label: 'length', value: '1', tone: 'teal' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Flag z: not ticked. Tick z. Photo m z, length 2. Best stays 2.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 3, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'ticked', items: ['m', 'z'] },
            board: [
              { label: 'length', value: '2', tone: 'teal' },
              { label: 'best', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Flag u: not ticked. Tick u. Photo m z u, length 3. Best 3.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 4, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'ticked', items: ['m', 'z', 'u'] },
            board: [
              { label: 'length', value: '3', tone: 'teal' },
              { label: 'best', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Flag x: not ticked. Tick x. Photo m z u x, length 4. Best 4.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 5, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 5, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'ticked', items: ['m', 'z', 'u', 'x'] },
            board: [
              { label: 'length', value: '4', tone: 'teal' },
              { label: 'best', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: 'Flag t: its old tick was rubbed out when t left. So t joins: length 5. Best 5.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 6, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 6, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'ticked', items: ['m', 'z', 'u', 'x', 't'] },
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
      id: 'nothing-stale',
      label: 'Nothing to ignore',
      title: 'Leaving the photo rubs out the tick',
      tone: 'purple',
      body: [
        'The main way’s notebook still said t:0 at the last flag, so it had to check that the old spot was **inside** the window before jumping.',
        'The tick list never needs that check. When the first t left the photo, its tick was [[orange|rubbed out]]. At the last flag, t is simply not ticked.',
      ],
      note: 'The price: the left edge walks instead of jumping. It only ever walks forward, so over the whole parade it moves at most n times.',
      scene: {
        kind: 'array',
        headline: 'The first t leaves, the last t joins',
        rows: [{ values: flags }],
        frames: [
          {
            hint: 'Back at the second m: the left edge steps past spot 0, and t’s tick is rubbed out.',
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 0, tone: 'orange', style: 'ring' },
              { from: 1, tone: 'teal', style: 'bracket' },
            ],
            hops: [{ from: 0, to: 1, tone: 'blue', label: 'left steps' }],
            strip: { label: 'ticked', items: ['m'] },
            say: { text: 't is no longer ticked', tone: 'orange' },
          },
          {
            hint: 'At the last flag, t is not ticked, so it just joins. Photo m z u x t.',
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 6, label: 'right', tone: 'green' },
            ],
            marks: [
              { from: 2, to: 6, tone: 'teal', style: 'bracket' },
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 6, tone: 'green', style: 'ring' },
            ],
            strip: { label: 'ticked', items: ['m', 'z', 'u', 'x', 't'] },
            say: { text: 'no old notes to check', tone: 'teal' },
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
        'The right edge took each of the 7 flags once. The left edge stepped only twice, past t and the first m.',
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
      id: 'cost',
      label: 'How far edges walk',
      title: 'Each flag joins once, leaves once',
      tone: 'purple',
      body: [
        'The inner loop looks scary: a loop inside a loop. But the left edge never walks back, so all its steps together are at most the number of flags.',
        'So the whole walk is at most **2n** moves: n for the right edge, at most n for the left.',
      ],
      note: 'The main way’s jump does it in n moves of the right edge alone. Both are O(n).',
      scene: {
        kind: 'growth',
        headline: 'Edge moves on the parade',
        rows: [
          { left: 'right edge', right: '7 moves' },
          { left: 'left edge', right: '2 moves' },
          { left: 'n flags', right: 'at most 2n moves' },
        ],
        mood: 'happy',
        footer: 'Every flag joins the photo once and leaves it at most once.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'inWindow is the tick list: one yes/no box for each of the 256 byte values. The inner for loop is the left edge letting flags go, and longest is the record.',
      ],
      note: 'The inner loop is a for, not an if: it keeps letting flags go until the new letter is free.',
      scene: {
        kind: 'code',
        code: 'func longestSubstringWithUnique(s string) int {\n\tinWindow := [256]bool{}\n\tleft, longest := 0, 0\n\tfor right := 0; right < len(s); right++ {\n\t\tfor inWindow[s[right]] {\n\t\t\tinWindow[s[left]] = false\n\t\t\tleft++\n\t\t}\n\t\tinWindow[s[right]] = true\n\t\tif width := right - left + 1; width > longest {\n\t\t\tlongest = width\n\t\t}\n\t}\n\treturn longest\n}\n',
        notes: [
          {
            match: 'inWindow := [256]bool{}',
            note: 'the tick list: one box per byte',
            tone: 'purple',
            role: 'setup',
            why: 'A yes/no box per letter only says who is inside, not where, so the left edge must walk instead of jump.',
          },
          {
            match: 'left, longest := 0, 0',
            note: 'left edge at the start, no record yet',
            tone: 'blue',
            role: 'setup',
            why: 'The window is s[left..right]; longest is the widest clean parade seen so far.',
          },
          {
            match: 'for right := 0; right < len(s); right++',
            note: 'right edge takes one new flag',
            tone: 'green',
            role: 'loop',
            why: 'Every letter joins the window once: t, m, m, z, u, x, t.',
          },
          {
            match: 'for inWindow[s[right]]',
            note: 'new letter already ticked? shrink',
            tone: 'orange',
            role: 'loop',
            why: 'Without stored spots, the window drops letters one by one until the twin is gone: t, then m.',
          },
          {
            match: 'inWindow[s[left]] = false',
            note: 'let the leftmost flag go: rub out',
            tone: 'orange',
            role: 'store',
            why: 'The letter leaving on the left is no longer in the window, so its box is cleared.',
          },
          {
            match: 'left++',
            note: 'the left edge steps forward',
            tone: 'blue',
            role: 'move',
            why: 'Left only moves forward, 2 steps in all here, so the whole run is still O(n).',
          },
          {
            match: 'inWindow[s[right]] = true',
            note: 'tick the new letter',
            tone: 'purple',
            role: 'store',
            why: 'Now the window has no twins, so the new letter can join.',
          },
          {
            match: 'if width := right - left + 1; width > longest',
            note: 'wider than the record? keep it',
            tone: 'pink',
            role: 'compare',
            why: 'Checked after every step, since any clean window could be the longest: mzuxt reaches 5.',
          },
          {
            match: 'longest = width',
            note: 'new record',
            tone: 'pink',
            role: 'update',
            why: '1, 2, 3, 4, then 5.',
          },
          {
            match: 'return longest',
            note: 'answer: 5',
            tone: 'pink',
            role: 'result',
            why: 'mzuxt is the longest run with no repeated letter.',
          },
        ],
        cost: {
          time: 'each flag joins once, leaves at most once → O(n)',
          space: '256 tick boxes, however long the parade → O(1)',
        },
      },
    },
  ],
};

export default spec;
