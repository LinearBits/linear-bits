import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "a)b(c)d(" → "ab(c)d", the main explainer's note.
 * Trace of the two sweeps (Go, instrumented):
 *   forward: a keep · ) open 0 → skip · b keep · ( open 1 · c keep · ) open 0, keep
 *            · d keep · ( open 1.  forward = "ab(c)d(", unmatchedOpen = 1
 *   backward over forward: index 6 ( with open 1 → drop, open 0 · d ) c kept
 *            · index 2 ( kept (open is 0) · b a kept.  reversed = "d)c(ba"
 *   flip: swap 0↔5 → "a)c(bd", swap 1↔4 → "abc()d", swap 2↔3 → "ab(c)d".
 */

const text = ['a', ')', 'b', '(', 'c', ')', 'd', '('];
const forward = ['a', 'b', '(', 'c', ')', 'd', '('];
const backwards = ['d', ')', 'c', '(', 'b', 'a'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-minimum-remove-to-make-valid-parentheses',
  solution: {
    approachId: 'bidirectional-balance-filter',
    label: 'Bidirectional balance filter',
    file: 'variants/bidirectional-balance-filter.go',
  },
  title: 'Brackets to Remove in two sweeps',
  kicker: 'One sweep forward drops stray ), one sweep back drops the spare (',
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
        footer: 'This time: one sweep forward, one sweep back.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Star the strays, or sweep twice?',
      tone: 'pink',
      body: [
        'The main way pushes the **spot** of every ( onto a pile of tabs, stars each stray, then copies everything that is not starred.',
        'This way needs no tabs. A [[green|forward sweep]] drops each ) with nothing open before it and counts the ( still open. A [[purple|backward sweep]] then drops exactly that many ( from the end.',
      ],
      note: 'Both are O(n) time and O(n) room for the copies. This one trades the pile of spots for one counter, but writes its answer back to front and must flip it.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to clean the note',
        cards: [
          {
            title: 'Pile of tabs',
            lines: ['push each ( spot', 'star the strays', 'the main way'],
            value: 'a pile',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Two sweeps',
            lines: ['→ drop ) with nothing open', '← drop the spare (', 'flip the result'],
            value: '1 counter',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow the two sweeps.',
      },
    },
    {
      id: 'why-two',
      label: 'Why two sweeps?',
      title: 'Forward finds stray ), backward stray (',
      tone: 'orange',
      body: [
        'Walking **forward**, a ) knows at once if it is a stray: nothing is open before it. A ( can’t know yet, because its ) might still come later.',
        'At the end, a counter says [[orange|how many]] ( stayed open. Walking **backward**, the first ( you meet have the fewest ) after them, so those are the ones to drop.',
      ],
      note: 'It is a mirror image: going backward, a ( is the bracket that can tell at once.',
      scene: {
        kind: 'array',
        headline: 'Which strays can each sweep see?',
        rows: [{ values: text }],
        frames: [
          {
            hint: 'Forward: the ) at spot 1 has nothing open before it. A stray, dropped on the spot.',
            pointers: [{ at: 1, label: 'i', tone: 'teal' }],
            marks: [{ from: 1, tone: 'red', style: 'ring' }],
            board: [{ label: 'open', value: '0', tone: 'orange' }],
          },
          {
            hint: 'The ( at spot 3 is closed at spot 5. The ( at spot 7 is still open when the note ends.',
            marks: [
              { from: 1, tone: 'faint', style: 'cross' },
              { from: 3, tone: 'green', style: 'done' },
              { from: 5, tone: 'green', style: 'done' },
              { from: 7, tone: 'orange', style: 'ring' },
            ],
            hops: [{ from: 5, to: 3, tone: 'green', label: 'closes' }],
            board: [{ label: 'open', value: '1', tone: 'orange' }],
            say: { text: 'one ( too many: the backward sweep drops it', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'forward',
      label: 'Sweep forward',
      title: 'Keep letters and matched )',
      tone: 'green',
      body: [
        'Finger [[teal|i]] walks the note and copies into **forward**. A letter is copied. A ( is copied and open goes up. A ) is copied only if open > 0, and then open goes down.',
        'A ) that meets open = 0 is a stray: [[red|skip it]].',
      ],
      note: 'Every ( is copied in this sweep, even the spare one. Only the count knows it is spare.',
      scene: {
        kind: 'array',
        headline: 'The note → forward',
        rows: [
          { label: 'note', values: text },
          { label: 'forward', values: ['', '', '', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Start: forward is empty and open = 0.',
            board: [{ label: 'open', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Spot 0 is a: letters always stay. Copy it.',
            values: [text, ['a', '', '', '', '', '', '']],
            pointers: [{ at: 0, label: 'i', tone: 'teal' }],
            links: [{ from: [0, 0], to: [1, 0], tone: 'green' }],
            board: [{ label: 'open', value: '0', tone: 'orange' }],
          },
          {
            hint: 'Spot 1 is ), and open = 0: nothing to close. A stray, so skip it.',
            pointers: [{ at: 1, label: 'i', tone: 'teal' }],
            marks: [{ row: 0, from: 1, tone: 'red', style: 'cross' }],
            board: [{ label: 'open', value: '0', tone: 'orange' }],
          },
          {
            hint: 'b: copy. Then the ( at spot 3: copy it, open = 1.',
            values: [text, ['a', 'b', '(', '', '', '', '']],
            pointers: [{ at: 3, label: 'i', tone: 'teal' }],
            marks: [
              { row: 0, from: 1, tone: 'faint', style: 'cross' },
              { row: 0, from: 3, tone: 'orange', style: 'fill' },
            ],
            links: [{ from: [0, 3], to: [1, 2], tone: 'orange' }],
            board: [{ label: 'open', value: '1', tone: 'orange' }],
          },
          {
            hint: 'c: copy. Then the ) at spot 5 closes an open (: copy it, open = 0.',
            values: [text, ['a', 'b', '(', 'c', ')', '', '']],
            pointers: [{ at: 5, label: 'i', tone: 'teal' }],
            marks: [
              { row: 0, from: 1, tone: 'faint', style: 'cross' },
              { row: 0, from: 3, tone: 'green', style: 'done' },
              { row: 0, from: 5, tone: 'green', style: 'done' },
            ],
            hops: [{ row: 0, from: 5, to: 3, tone: 'green', label: 'closes' }],
            board: [{ label: 'open', value: '0', tone: 'orange' }],
          },
          {
            hint: 'd: copy. Then the ( at spot 7: copy it, open = 1. The forward sweep is over.',
            values: [text, forward],
            pointers: [{ at: 7, label: 'i', tone: 'teal' }],
            marks: [
              { row: 0, from: 1, tone: 'faint', style: 'cross' },
              { row: 0, from: 7, tone: 'orange', style: 'fill' },
              { row: 1, from: 6, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'open', value: '1', tone: 'orange' }],
            say: { text: 'one ( too many is still in forward', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'backward',
      label: 'Sweep backward',
      title: 'Drop the spare ( from the end',
      tone: 'purple',
      body: [
        'Now walk the **forward** copy from its end, copying into a new note. While open > 0, a ( is spare: [[purple|skip it]] and lower open.',
        'Once open is 0, everything is copied, even a (. The new note comes out back to front.',
      ],
      note: 'Backward, the first ( you meet is the one with the fewest ) after it.',
      scene: {
        kind: 'array',
        headline: 'forward → reversed, walking from the end',
        rows: [
          { label: 'forward', values: forward },
          { label: 'reversed', values: ['', '', '', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Start at the last box of forward. open = 1: one ( must go.',
            pointers: [{ at: 6, label: 'i', tone: 'teal' }],
            board: [{ label: 'open', value: '1', tone: 'orange' }],
          },
          {
            hint: 'Box 6 is ( and open = 1: drop it. open = 0.',
            pointers: [{ at: 6, label: 'i', tone: 'teal' }],
            marks: [{ row: 0, from: 6, tone: 'red', style: 'cross' }],
            board: [{ label: 'open', value: '0', tone: 'orange' }],
          },
          {
            hint: 'd, ) and c: copy them. They land back to front.',
            values: [forward, ['d', ')', 'c', '', '', '']],
            pointers: [{ at: 3, label: 'i', tone: 'teal' }],
            marks: [{ row: 0, from: 6, tone: 'faint', style: 'cross' }],
            links: [
              { from: [0, 5], to: [1, 0], tone: 'purple' },
              { from: [0, 3], to: [1, 2], tone: 'purple' },
            ],
            board: [{ label: 'open', value: '0', tone: 'orange' }],
          },
          {
            hint: 'The ( in box 2: open is 0 now, so it stays. Then b and a. The sweep is over.',
            values: [forward, backwards],
            pointers: [{ at: 0, label: 'i', tone: 'teal' }],
            marks: [
              { row: 0, from: 6, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 3, tone: 'green', style: 'ring' },
            ],
            links: [{ from: [0, 2], to: [1, 3], tone: 'green' }],
            board: [{ label: 'open', value: '0', tone: 'orange' }],
            say: { text: 'reversed reads d ) c ( b a', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'flip',
      label: 'Flip it',
      title: 'Turn the note the right way round',
      tone: 'teal',
      body: [
        'The backward sweep wrote the note back to front. Two fingers start at the ends and [[teal|swap]] their boxes, stepping inwards until they meet.',
      ],
      note: 'Three swaps flip six boxes.',
      scene: {
        kind: 'array',
        headline: 'Swap the ends, step in, repeat',
        rows: [{ values: backwards }],
        frames: [
          {
            hint: 'Back to front: d ) c ( b a. left = 0, right = 5.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 5, label: 'right', tone: 'orange' },
            ],
          },
          {
            hint: 'Swap boxes 0 and 5: d and a trade places.',
            values: [['a', ')', 'c', '(', 'b', 'd']],
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 5, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 0, to: 5, tone: 'teal', both: true }],
          },
          {
            hint: 'Step in. Swap boxes 1 and 4: ) and b trade places.',
            values: [['a', 'b', 'c', '(', ')', 'd']],
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 4, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 1, to: 4, tone: 'teal', both: true }],
          },
          {
            hint: 'Step in. Swap boxes 2 and 3. The fingers meet: the note reads a b ( c ) d.',
            values: [['a', 'b', '(', 'c', ')', 'd']],
            pointers: [
              { at: 2, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
            ],
            hops: [{ from: 2, to: 3, tone: 'teal', both: true }],
            say: { text: 'the right way round again', tone: 'teal' },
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
        'Only **2** brackets were dropped: the stray ) by the forward sweep and the spare ( by the backward one. Every letter kept its order.',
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
              { label: 'dropped', value: '2', tone: 'red' },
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
        'forward is the first sweep’s copy and unmatchedOpen is the counter. reversed is the backward sweep’s copy, and the last loop flips it with two fingers.',
      ],
      note: 'The same counter is used twice: it counts the open ( forward, then counts the spare ones down backward.',
      scene: {
        kind: 'code',
        code: "func minRemoveToMakeValid(s string) string {\n\tforward := make([]byte, 0, len(s))\n\tunmatchedOpen := 0\n\tfor index := 0; index < len(s); index++ {\n\t\tcharacter := s[index]\n\t\tif character == '(' {\n\t\t\tunmatchedOpen++\n\t\t\tforward = append(forward, character)\n\t\t} else if character == ')' {\n\t\t\tif unmatchedOpen == 0 {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tunmatchedOpen--\n\t\t\tforward = append(forward, character)\n\t\t} else {\n\t\t\tforward = append(forward, character)\n\t\t}\n\t}\n\treversed := make([]byte, 0, len(forward))\n\tfor index := len(forward) - 1; index >= 0; index-- {\n\t\tcharacter := forward[index]\n\t\tif character == '(' && unmatchedOpen > 0 {\n\t\t\tunmatchedOpen--\n\t\t\tcontinue\n\t\t}\n\t\treversed = append(reversed, character)\n\t}\n\tfor left, right := 0, len(reversed)-1; left < right; left, right = left+1, right-1 {\n\t\treversed[left], reversed[right] = reversed[right], reversed[left]\n\t}\n\treturn string(reversed)\n}\n",
        notes: [
          {
            match: 'forward := make([]byte, 0, len(s))',
            note: 'the forward sweep writes here',
            tone: 'green',
            role: 'setup',
            why: 'Two sweeps with two copies, instead of one pass with a stack of spots: each sweep fixes one kind of stray.',
          },
          {
            match: 'unmatchedOpen := 0',
            note: 'how many ( are still open',
            tone: 'orange',
            role: 'setup',
            why: 'A count is enough going forward: a ) is a stray exactly when this is 0.',
          },
          {
            match: 'for index := 0; index < len(s); index++',
            note: 'sweep left to right',
            tone: 'green',
            role: 'loop',
            why: 'Reading forward finds every ) that has no ( before it.',
          },
          {
            match: 'character := s[index]',
            note: 'the next letter of the note',
            tone: 'green',
            role: 'lookup',
            why: 'Each letter is either a (, a ), or something to keep as is.',
          },
          {
            match: "if character == '('",
            note: 'an opening bracket?',
            tone: 'orange',
            role: 'compare',
            why: 'Every ( is kept for now; whether it is spare is only known at the end.',
          },
          {
            match: 'unmatchedOpen++',
            note: 'a (: one more open',
            tone: 'orange',
            role: 'update',
            why: 'It waits for a later ).',
          },
          {
            match: 'forward = append(forward, character)',
            note: 'copy the ( for now',
            tone: 'orange',
            role: 'push',
            why: 'Even the last ( is kept here; the backward sweep drops it.',
          },
          {
            match: "} else if character == ')'",
            note: 'a closing bracket?',
            tone: 'red',
            role: 'compare',
            why: 'A ) is only safe if some ( is open.',
          },
          {
            match: 'if unmatchedOpen == 0',
            note: 'a ) with nothing open: a stray',
            tone: 'red',
            role: 'compare',
            why: 'The ) at spot 1 comes before any (, so nothing can ever close it.',
          },
          {
            match: 'continue',
            note: 'skip it: never copied',
            tone: 'red',
            role: 'guard',
            why: 'Leaving it out of forward is how it gets removed.',
          },
          {
            match: 'unmatchedOpen--',
            note: 'a ) closes one open (',
            tone: 'green',
            role: 'update',
            why: 'One open ( is now closed.',
          },
          {
            match: 'forward = append(forward, character)',
            note: 'keep the matched )',
            tone: 'green',
            role: 'push',
            why: 'It has a partner, so it stays.',
          },
          {
            match: 'forward = append(forward, character)',
            note: 'letters are always kept',
            tone: 'green',
            role: 'push',
            why: 'Only brackets can be removed; a, b, c, d always stay.',
          },
          {
            match: 'reversed := make([]byte, 0, len(forward))',
            note: 'the backward sweep writes here',
            tone: 'purple',
            role: 'setup',
            why: 'The second copy is built back to front, which is why it must be flipped at the end.',
          },
          {
            match: 'for index := len(forward) - 1; index >= 0; index--',
            note: 'walk the forward copy from its end',
            tone: 'purple',
            role: 'loop',
            why: 'The spare ( are the ones with no ) after them, so the rightmost ones go first.',
          },
          {
            match: 'character := forward[index]',
            note: 'the next letter, from the back',
            tone: 'purple',
            role: 'lookup',
            why: 'Starting at index 6, the trailing (.',
          },
          {
            match: "if character == '(' && unmatchedOpen > 0",
            note: 'a spare ( while some are left over',
            tone: 'red',
            role: 'compare',
            why: 'unmatchedOpen = 1 says exactly one ( is spare; the rightmost one is safe to drop.',
          },
          {
            match: 'unmatchedOpen--',
            note: 'one fewer spare to drop',
            tone: 'red',
            role: 'update',
            why: 'After the ( at 6 is dropped, the ( at 2 is kept.',
          },
          {
            match: 'continue',
            note: 'drop it: never copied',
            tone: 'red',
            role: 'guard',
            why: 'Leaving it out of reversed removes it.',
          },
          {
            match: 'reversed = append(reversed, character)',
            note: 'keep everything else',
            tone: 'purple',
            role: 'push',
            why: 'Builds d)c(ba, the clean note backwards.',
          },
          {
            match:
              'for left, right := 0, len(reversed)-1; left < right; left, right = left+1, right-1',
            note: 'two fingers walk in from both ends',
            tone: 'teal',
            role: 'loop',
            why: 'The backward sweep wrote the note reversed, so it is flipped in place.',
          },
          {
            match: 'reversed[left], reversed[right] = reversed[right], reversed[left]',
            note: 'swap the ends: flip it round',
            tone: 'teal',
            role: 'move',
            why: 'Three swaps turn d)c(ba into ab(c)d.',
          },
          {
            match: 'return string(reversed)',
            note: 'the clean note',
            tone: 'pink',
            role: 'result',
            why: 'ab(c)d: one stray ) and one spare ( removed.',
          },
        ],
        cost: {
          time: 'forward, backward, flip: three walks → O(n)',
          space: 'two copies of the note → O(n)',
        },
      },
    },
  ],
};

export default spec;
