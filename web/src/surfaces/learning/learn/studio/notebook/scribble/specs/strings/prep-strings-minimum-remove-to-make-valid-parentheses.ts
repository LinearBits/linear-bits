import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "a)b(c)d(" → "ab(c)d".
 * Trace from the catalog solution:
 *   0 a letter          1 ')' stack empty → buf[1] = '*'   2 b letter
 *   3 '(' push 3        4 c letter                         5 ')' pop 3
 *   6 d letter          7 '(' push 7
 *   leftover stack [7] → buf[7] = '*'   buf = "a*b(c)d*"   result "ab(c)d".
 */

const text = ['a', ')', 'b', '(', 'c', ')', 'd', '('];
const marked = ['a', '*', 'b', '(', 'c', ')', 'd', '*'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-minimum-remove-to-make-valid-parentheses',
  title: 'How Fewest Brackets to Remove works',
  kicker: 'A note full of stray brackets, a pile of sticky tabs, and an eraser',
  steps: [
    {
      id: 'story',
      label: 'The messy note',
      title: 'Erase the stray brackets',
      tone: 'teal',
      body: [
        'Your friend’s note says **a)b(c)d(**. Some brackets have no partner: a **)** with no **(** before it, or a **(** that is never closed.',
        'Erase the [[pink|fewest]] brackets so every ( is closed by a ) after it. The letters always stay.',
      ],
      note: 'If several answers erase the same number, any of them is fine.',
      scene: {
        kind: 'story',
        headline: 'Fewest brackets to erase?',
        props: [
          { icon: 'envelope', label: 'The note', sub: 'a ) b ( c ) d (', tone: 'blue', badge: '8' },
          { icon: 'magnifier', label: 'Find strays', sub: 'brackets alone', tone: 'orange' },
          { icon: 'scroll', label: 'Clean note', sub: 'every ( closed', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'erase', tone: 'faint', dashed: true },
        ],
        footer: 'Return the cleaned-up note.',
      },
    },
    {
      id: 'which-one',
      label: 'Which bracket goes?',
      title: 'Counting says how many, not which',
      tone: 'red',
      body: [
        'The note has two ( and two ). Equal counts, yet it is still broken: the ) at spot 1 comes before any (, and the ( at spot 7 is never closed.',
        'We need to know **which** brackets are strays. For that, every ) must find the exact ( it closes.',
      ],
      note: 'A ) always closes the nearest ( to its left that is still open.',
      scene: {
        kind: 'cards',
        headline: 'Two ( and two ): is it fine?',
        cards: [
          {
            title: 'Count brackets',
            lines: ['2 open, 2 close', 'looks balanced', 'erases nothing'],
            value: 'broken ✗',
            tone: 'red',
            icon: 'scale',
          },
          {
            title: 'Pair them up',
            lines: [') at 1 has no partner', '( at 7 has no partner', 'erase just those two'],
            value: 'ab(c)d ✓',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'stack-idea',
      label: 'A pile of tabs',
      title: 'Open brackets wait on a pile',
      tone: 'orange',
      body: [
        'Each time you meet a (, stick a tab with its spot number on top of a [[orange|pile]]. That is a stack: the last tab on is the first one off.',
        'When you meet a ), peel the top tab: that is its partner. If the pile is **empty**, the ) is a stray. Star it ✱ for erasing.',
      ],
      note: 'The top tab is always the nearest ( that is still open.',
      scene: {
        kind: 'array',
        headline: 'A ) peels the top tab',
        rows: [{ values: text }],
        frames: [
          {
            hint: 'The ( at spot 3 waits on the pile.',
            pointers: [{ at: 3, label: 'i', tone: 'teal' }],
            marks: [{ from: 3, tone: 'orange', style: 'fill' }],
            strip: { label: 'stack', items: ['3'] },
          },
          {
            hint: 'The ) at spot 5 peels tab 3. Spots 3 and 5 are partners.',
            pointers: [{ at: 5, label: 'i', tone: 'teal' }],
            hops: [{ from: 5, to: 3, tone: 'green', label: 'partner' }],
            marks: [
              { from: 3, tone: 'green', style: 'done' },
              { from: 5, tone: 'green', style: 'done' },
            ],
            strip: { label: 'stack', items: [] },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Walk the note',
      title: 'Mark the strays as you go',
      tone: 'green',
      body: [
        'Finger [[teal|i]] walks the note once. Letters are skipped. A ( pushes its spot. A ) pops a partner, or gets a star if the pile is empty.',
      ],
      note: 'The star ✱ is the code writing a * over that spot in its copy of the note.',
      scene: {
        kind: 'array',
        headline: 'The note, with strays starred',
        rows: [{ values: text }],
        frames: [
          {
            hint: 'The pile starts empty. Spot 0 is the letter a: skip it.',
            pointers: [{ at: 0, label: 'i', tone: 'teal' }],
            strip: { label: 'stack', items: [] },
          },
          {
            hint: 'Spot 1 is ), but the pile is empty. A stray: star it.',
            values: [['a', '*', 'b', '(', 'c', ')', 'd', '(']],
            pointers: [{ at: 1, label: 'i', tone: 'teal' }],
            marks: [{ from: 1, tone: 'red', style: 'ring' }],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'starred', value: '1', tone: 'red' }],
          },
          {
            hint: 'Spot 2 is b: skip. Spot 3 is (: push tab 3.',
            pointers: [{ at: 3, label: 'i', tone: 'teal' }],
            marks: [
              { from: 1, tone: 'red', style: 'ring' },
              { from: 3, tone: 'orange', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['3'] },
            board: [{ label: 'starred', value: '1', tone: 'red' }],
          },
          {
            hint: 'Spot 4 is c: skip. Spot 5 is ): pop tab 3. Partners!',
            pointers: [{ at: 5, label: 'i', tone: 'teal' }],
            hops: [{ from: 5, to: 3, tone: 'green', label: 'partner' }],
            marks: [
              { from: 1, tone: 'red', style: 'ring' },
              { from: 3, tone: 'green', style: 'done' },
              { from: 5, tone: 'green', style: 'done' },
            ],
            strip: { label: 'stack', items: [] },
            board: [{ label: 'starred', value: '1', tone: 'red' }],
          },
          {
            hint: 'Spot 6 is d: skip. Spot 7 is (: push tab 7.',
            pointers: [{ at: 7, label: 'i', tone: 'teal' }],
            marks: [
              { from: 1, tone: 'red', style: 'ring' },
              { from: 3, tone: 'green', style: 'done' },
              { from: 5, tone: 'green', style: 'done' },
              { from: 7, tone: 'orange', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['7'] },
            board: [{ label: 'starred', value: '1', tone: 'red' }],
          },
          {
            hint: 'The note is over, but tab 7 is still on the pile. Nobody closed it: star it too.',
            values: [marked],
            marks: [
              { from: 1, tone: 'red', style: 'ring' },
              { from: 7, tone: 'red', style: 'ring' },
              { from: 3, tone: 'green', style: 'done' },
              { from: 5, tone: 'green', style: 'done' },
            ],
            strip: { label: 'stack', items: ['7'] },
            board: [{ label: 'starred', value: '2', tone: 'red' }],
          },
        ],
      },
    },
    {
      id: 'sweep',
      label: 'Erase the stars',
      title: 'Copy everything except the stars',
      tone: 'purple',
      body: [
        'Now walk the starred note once more and copy every box that is **not** a star into a fresh note.',
        'Letters and paired brackets all survive. Only the two strays are left behind.',
      ],
      note: 'Building a new note is faster than erasing from the middle of the old one again and again.',
      scene: {
        kind: 'array',
        headline: 'Starred note → clean note',
        rows: [
          { label: 'starred', values: marked },
          { label: 'clean', values: ['', '', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Spots 1 and 7 hold stars. Everything else gets copied.',
            marks: [
              { row: 0, from: 1, tone: 'red', style: 'cross' },
              { row: 0, from: 7, tone: 'red', style: 'cross' },
            ],
          },
          {
            hint: 'Copy a, skip the star, copy b ( c ) d, skip the last star.',
            values: [marked, ['a', 'b', '(', 'c', ')', 'd']],
            marks: [
              { row: 0, from: 1, tone: 'red', style: 'cross' },
              { row: 0, from: 7, tone: 'red', style: 'cross' },
              { row: 1, from: 0, to: 5, tone: 'purple', style: 'fill' },
            ],
            links: [
              { from: [0, 0], to: [1, 0], tone: 'purple' },
              { from: [0, 2], to: [1, 1], tone: 'purple' },
              { from: [0, 6], to: [1, 5], tone: 'purple' },
            ],
            board: [{ label: 'kept', value: '6 of 8', tone: 'purple' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The clean note',
      tone: 'pink',
      body: [
        'The clean note is [[pink|ab(c)d]]. Its one ( is closed by the ) after it.',
        'Only **2** brackets were erased, and both had to go: neither had a partner anywhere.',
      ],
      note: 'Answer: "ab(c)d".',
      scene: {
        kind: 'array',
        headline: 'a b ( c ) d',
        rows: [{ values: ['a', 'b', '(', 'c', ')', 'd'] }],
        frames: [
          {
            hint: 'The ( at spot 2 and the ) at spot 4 are partners. Every letter is still here.',
            marks: [{ from: 0, to: 5, tone: 'pink', style: 'bracket' }],
            hops: [{ from: 4, to: 2, tone: 'green', label: 'partner' }],
            board: [
              { label: 'erased', value: '2', tone: 'red' },
              { label: 'answer', value: 'ab(c)d', tone: 'pink' },
            ],
            say: { text: 'every ( is closed ✓', tone: 'green' },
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
        'buf is a copy of the note the code can scribble on. stack is the pile of tabs. The last loop is the sweep that skips every star.',
      ],
      note: 'The star is a * byte. The note only holds letters and brackets, so a * can only mean “erase me”.',
      scene: {
        kind: 'code',
        code: "func minRemoveToMakeValid(s string) string {\n\tbuf := []byte(s)\n\tvar stack []int\n\tfor i := 0; i < len(buf); i++ {\n\t\tif buf[i] == '(' {\n\t\t\tstack = append(stack, i)\n\t\t} else if buf[i] == ')' {\n\t\t\tif len(stack) > 0 {\n\t\t\t\tstack = stack[:len(stack)-1]\n\t\t\t} else {\n\t\t\t\tbuf[i] = '*'\n\t\t\t}\n\t\t}\n\t}\n\tfor _, idx := range stack {\n\t\tbuf[idx] = '*'\n\t}\n\tres := make([]byte, 0, len(buf))\n\tfor _, b := range buf {\n\t\tif b != '*' {\n\t\t\tres = append(res, b)\n\t\t}\n\t}\n\treturn string(res)\n}\n",
        notes: [
          {
            match: 'buf := []byte(s)',
            note: 'a copy of the note to scribble on',
            tone: 'blue',
            role: 'setup',
            why: 'Go strings cannot be changed, so we star strays in a byte copy instead.',
          },
          {
            match: 'var stack []int',
            note: 'the pile of open-bracket tabs',
            tone: 'orange',
            role: 'setup',
            why: 'Spots (not just a count) are kept so we know **which** ( to erase if it never closes.',
          },
          {
            match: 'for i := 0; i < len(buf); i++ {',
            note: 'finger i walks the note once',
            tone: 'teal',
            role: 'loop',
            why: 'One pass pairs every ) with its ( and stars the lonely ones.',
          },
          {
            match: "if buf[i] == '(' {",
            note: 'an open bracket?',
            tone: 'orange',
            role: 'branch',
            why: 'Each ( waits on the [[orange|pile]] until a ) comes to close it.',
          },
          {
            match: 'stack = append(stack, i)',
            note: 'a (: push its spot',
            tone: 'orange',
            role: 'push',
            why: 'Spots 3 and 7 go on the pile.',
          },
          {
            match: "} else if buf[i] == ')' {",
            note: 'a closing bracket?',
            tone: 'green',
            role: 'branch',
            why: 'A ) must close the nearest still-open (, which is the top tab. Letters skip both branches.',
          },
          {
            match: 'if len(stack) > 0 {',
            note: 'is any ( waiting?',
            tone: 'green',
            role: 'branch',
            why: 'At spot 1 the pile is empty, so that ) has no partner.',
          },
          {
            match: 'stack = stack[:len(stack)-1]',
            note: 'a ): peel its partner off the top',
            tone: 'green',
            role: 'pop',
            why: 'The ) at spot 5 peels tab 3: (c) is a pair.',
          },
          {
            match: "buf[i] = '*'",
            note: 'a ) with an empty pile: star it',
            tone: 'red',
            role: 'store',
            why: 'The ) at spot 1 comes before any (, so it gets a ✱ to erase.',
          },
          {
            match: 'for _, idx := range stack {',
            note: 'tabs still on the pile',
            tone: 'red',
            role: 'loop',
            why: 'Any ( left on the pile was never closed: here tab 7.',
          },
          {
            match: "buf[idx] = '*'",
            note: 'tabs left on the pile: star them',
            tone: 'red',
            role: 'store',
            why: 'The ( at spot 7 gets a ✱; the note is now a*b(c)d*.',
          },
          {
            match: 'res := make([]byte, 0, len(buf))',
            note: 'a fresh note for the clean copy',
            tone: 'purple',
            role: 'setup',
            why: 'Copying into a new note is faster than erasing from the middle again and again.',
          },
          {
            match: 'for _, b := range buf {',
            note: 'walk the starred note',
            tone: 'purple',
            role: 'loop',
            why: 'One sweep copies every box that is not a star.',
          },
          {
            match: "if b != '*' {",
            note: 'the sweep: copy all but the stars',
            tone: 'purple',
            role: 'compare',
            why: 'The note holds only letters and brackets, so a * can only mean "erase me".',
          },
          {
            match: 'res = append(res, b)',
            note: 'keep this letter or bracket',
            tone: 'purple',
            role: 'push',
            why: 'a, b, (, c, ), d survive.',
          },
          {
            match: 'return string(res)',
            note: 'the clean note: ab(c)d',
            tone: 'pink',
            role: 'result',
            why: 'Only the 2 stray brackets were left behind.',
          },
        ],
        cost: {
          time: 'one walk to mark, one to copy → O(n)',
          space: 'the copy, the pile and the result → O(n)',
        },
      },
    },
  ],
};

export default spec;
