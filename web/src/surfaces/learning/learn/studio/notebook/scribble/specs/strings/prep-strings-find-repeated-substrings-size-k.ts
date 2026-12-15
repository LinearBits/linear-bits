import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "abababa", k = 3 → ["aba", "bab"].
 * Trace from the catalog solution (Python and Go agree):
 *   i=0 "aba" seen {aba:1}            out []
 *   i=1 "bab" seen {aba:1, bab:1}     out []
 *   i=2 "aba" seen {aba:2, bab:1}     out [aba]       (hits 2: report)
 *   i=3 "bab" seen {aba:2, bab:2}     out [aba, bab]  (hits 2: report)
 *   i=4 "aba" seen {aba:3, bab:2}     out [aba, bab]  (3 ≠ 2: no repeat report)
 *   i=5: 5 + 3 > 7, the loop stops. Five windows in all.
 */

const tape = ['a', 'b', 'a', 'b', 'a', 'b', 'a'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-find-repeated-substrings-size-k',
  title: 'How Repeated K-Substrings works',
  kicker: 'A paper strip, a 3-letter window, and a tally sheet',
  steps: [
    {
      id: 'story',
      label: 'The letter strip',
      title: 'Which 3-letter pieces show up twice?',
      tone: 'teal',
      body: [
        'A paper strip reads **a b a b a b a**. You hold a little window that shows exactly **k = 3** letters at a time.',
        'List every 3-letter piece that appears **at least twice**. Pieces may overlap, and each piece goes on the list only once.',
      ],
      note: 'If no piece repeats, the answer is an empty list.',
      scene: {
        kind: 'story',
        headline: 'Repeated pieces of length 3?',
        props: [
          {
            icon: 'scroll',
            label: 'Paper strip',
            sub: 'a b a b a b a',
            tone: 'orange',
            badge: '7',
          },
          {
            icon: 'magnifier',
            label: 'Window',
            sub: 'shows 3 letters',
            tone: 'blue',
            badge: 'k=3',
          },
          { icon: 'book', label: 'Answer list', sub: 'pieces seen twice', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'slide', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'repeat?', tone: 'faint', dashed: true },
        ],
        footer: 'Order of the answer list does not matter.',
      },
    },
    {
      id: 'slow-or-tally',
      label: 'Compare or count?',
      title: 'Comparing every pair is slow',
      tone: 'red',
      body: [
        'One way: cut out every piece, then hold each piece next to every **other** piece to look for a twin. With many pieces that is a huge pile of comparisons.',
        'Better: keep a [[green|tally sheet]]. Each piece gets one tick when the window shows it.',
      ],
      note: 'The tally sheet is a map: piece → how many times seen.',
      scene: {
        kind: 'cards',
        headline: 'How to spot a twin piece?',
        cards: [
          {
            title: 'Every pair',
            lines: ['piece vs. every other', '5 pieces: 10 checks', 'grows like n × n'],
            value: 'slow',
            tone: 'red',
          },
          {
            title: 'Tally sheet',
            lines: ['one tick per window', '5 pieces: 5 ticks', 'one pass'],
            value: 'fast',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'One slide, one tick per window.',
      },
    },
    {
      id: 'window',
      label: 'The sliding window',
      title: 'Windows may overlap',
      tone: 'blue',
      body: [
        'The window starts at the left edge and moves **one letter** at a time. A 7-letter strip has 7 − 3 + 1 = **5** windows.',
        'Windows share letters. The piece at 0 and the piece at 2 share the [[orange|a]] at slot 2, and both read **aba**. That still counts as two sightings.',
      ],
      scene: {
        kind: 'array',
        headline: 'Two windows, same piece, shared letter',
        rows: [{ label: 's', values: tape }],
        frames: [
          {
            hint: 'Window at 0 shows a b a. Window at 2 shows a b a too.',
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { from: 2, to: 4, tone: 'pink', style: 'bracket' },
              { from: 2, tone: 'orange', style: 'ring' },
            ],
            pointers: [
              { at: 0, label: 'i=0', tone: 'blue' },
              { at: 2, label: 'i=2', tone: 'pink' },
            ],
            board: [
              { label: 'k', value: '3' },
              { label: 'windows', value: '7 − 3 + 1 = 5' },
            ],
            say: { text: 'letter 2 sits in both windows', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Slide and tally',
      title: 'One tick per window',
      tone: 'green',
      body: [
        'Slide the window from [[green|i = 0]]. Read its piece and add a tick on the tally sheet.',
        'The moment a piece reaches **exactly 2** ticks, write it on the answer list.',
      ],
      note: 'The loop runs while i + k ≤ len(s): the window must fit on the strip.',
      scene: {
        kind: 'array',
        headline: 'Window, tally sheet, answer list',
        rows: [
          { label: 's', values: tape },
          { label: 'piece', values: ['', ''], showIndex: false },
          { label: 'ticks', values: [0, 0], showIndex: false },
        ],
        frames: [
          {
            hint: 'An empty tally sheet. Nothing found yet.',
            board: [{ label: 'out', value: '[ ]' }],
          },
          {
            hint: 'i = 0: the window reads aba. First sighting: one tick.',
            values: [tape, ['aba', ''], [1, 0]],
            pointers: [{ at: 0, label: 'i', tone: 'green' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'bracket' }],
            board: [{ label: 'out', value: '[ ]' }],
          },
          {
            hint: 'i = 1: the window reads bab. New piece: one tick.',
            values: [tape, ['aba', 'bab'], [1, 1]],
            pointers: [{ at: 1, label: 'i', tone: 'green' }],
            marks: [{ from: 1, to: 3, tone: 'green', style: 'bracket' }],
            board: [{ label: 'out', value: '[ ]' }],
          },
          {
            hint: 'i = 2: aba again! Its tally hits 2, so it joins the answer list.',
            values: [tape, ['aba', 'bab'], [2, 1]],
            pointers: [{ at: 2, label: 'i', tone: 'green' }],
            marks: [
              { from: 2, to: 4, tone: 'green', style: 'bracket' },
              { row: 2, from: 0, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'out', value: '[aba]', tone: 'pink' }],
          },
          {
            hint: 'i = 3: bab again! Its tally hits 2: onto the list.',
            values: [tape, ['aba', 'bab'], [2, 2]],
            pointers: [{ at: 3, label: 'i', tone: 'green' }],
            marks: [
              { from: 3, to: 5, tone: 'green', style: 'bracket' },
              { row: 2, from: 1, tone: 'pink', style: 'ring' },
            ],
            board: [{ label: 'out', value: '[aba, bab]', tone: 'pink' }],
          },
          {
            hint: 'i = 4: aba a third time. 3 is not 2, so it is not written again.',
            values: [tape, ['aba', 'bab'], [3, 2]],
            pointers: [{ at: 4, label: 'i', tone: 'green' }],
            marks: [
              { from: 4, to: 6, tone: 'green', style: 'bracket' },
              { row: 2, from: 0, tone: 'faint', style: 'ring' },
            ],
            board: [{ label: 'out', value: '[aba, bab]' }],
            say: { text: 'already on the list: no copy', tone: 'faint' },
          },
          {
            hint: 'i = 5: a window here would need letters 5, 6, 7. Only 7 letters: stop.',
            pointers: [{ at: 5, label: 'i', tone: 'red' }],
            marks: [{ from: 5, to: 6, tone: 'red', style: 'cross' }],
            board: [
              { label: 'i + k', value: '8 > 7' },
              { label: 'out', value: '[aba, bab]', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'exactly-two',
      label: 'Why exactly 2?',
      title: 'Report on the second tick only',
      tone: 'orange',
      body: [
        'Why check for **== 2** and not **≥ 2**? Because aba is seen three times.',
        'With ≥ 2, aba would be written at its 2nd **and** 3rd sighting. Each piece must appear on the list only once, and the 2nd tick happens exactly once per piece.',
      ],
      scene: {
        kind: 'cards',
        headline: 'When does a piece join the list?',
        cards: [
          {
            title: 'ticks ≥ 2',
            lines: ['aba at tick 2 and 3', 'list: aba, bab, aba', 'a duplicate'],
            value: '3 items ✗',
            tone: 'red',
          },
          {
            title: 'ticks == 2',
            lines: ['aba only at tick 2', 'list: aba, bab', 'each piece once'],
            value: '2 items ✓',
            tone: 'green',
            wins: true,
          },
        ],
        footer: 'The tally keeps counting, the list stays clean.',
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Two pieces repeat',
      tone: 'pink',
      body: [
        'The tally sheet ends with aba seen **3** times and bab seen **2** times. Both reached 2, so both are on the list.',
      ],
      note: 'Answer: ["aba", "bab"] (any order is fine).',
      scene: {
        kind: 'array',
        headline: 'The final tally sheet',
        showIndex: false,
        rows: [
          { label: 'piece', values: ['aba', 'bab'] },
          { label: 'ticks', values: [3, 2] },
        ],
        frames: [
          {
            hint: 'Both pieces were seen at least twice.',
            marks: [{ row: 0, from: 0, to: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'windows', value: '5' },
              { label: 'answer', value: '[aba, bab]', tone: 'green' },
            ],
            say: { text: 'overlapping sightings count ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'Tiny inputs',
      title: 'When no window fits',
      tone: 'purple',
      body: [
        'If **k = 0**, or the strip is **shorter** than the window, there is nothing to slide. The code returns an empty list right away.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Before sliding: does a window fit?',
        cards: [
          {
            title: 'k = 0',
            lines: ['an empty window', 'no real piece'],
            value: '[ ]',
            tone: 'purple',
          },
          {
            title: 'k > len(s)',
            lines: ['"ab", k = 3', 'window too wide'],
            value: '[ ]',
            tone: 'purple',
          },
          {
            title: 'k ≤ len(s)',
            lines: ['"abababa", k = 3', 'slide 5 times'],
            value: 'slide',
            tone: 'green',
            wins: true,
          },
        ],
        footer: 'One quick check guards the loop.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'seen is the tally sheet, sub is what the window shows, and out is the answer list. The == 2 test writes each repeated piece exactly once.',
      ],
      scene: {
        kind: 'code',
        code: 'func findRepeatedSubstringsSizeK(s string, k int) []string {\n\tif k == 0 || len(s) < k {\n\t\treturn []string{}\n\t}\n\tseen := map[string]int{}\n\tout := []string{}\n\tfor i := 0; i+k <= len(s); i++ {\n\t\tsub := s[i : i+k]\n\t\tseen[sub]++\n\t\tif seen[sub] == 2 {\n\t\t\tout = append(out, sub)\n\t\t}\n\t}\n\treturn out\n}\n',
        notes: [
          {
            match: 'if k == 0 || len(s) < k {',
            note: 'no window fits: empty list',
            tone: 'purple',
            role: 'guard',
            why: 'With k = 0 or a strip shorter than the window there is nothing to slide.',
          },
          {
            match: 'return []string{}',
            note: 'nothing to slide: empty answer',
            tone: 'purple',
            role: 'result',
            why: 'An empty list means no piece repeats, which is the right answer when none can fit.',
          },
          {
            match: 'seen := map[string]int{}',
            note: 'the tally sheet: piece → ticks',
            tone: 'blue',
            role: 'setup',
            why: 'Ticks per piece replace comparing every pair of pieces against each other.',
          },
          {
            match: 'out := []string{}',
            note: 'the answer list starts empty',
            tone: 'pink',
            role: 'setup',
            why: 'Each repeated piece is written here once, on its second tick.',
          },
          {
            match: 'for i := 0; i+k <= len(s); i++ {',
            note: 'slide while the window fits',
            tone: 'green',
            role: 'loop',
            why: 'i + k ≤ len(s) keeps all 3 letters on the strip: 5 windows for 7 letters.',
          },
          {
            match: 'sub := s[i : i+k]',
            note: 'the 3 letters in the window',
            tone: 'green',
            role: 'setup',
            why: 'Windows overlap: the pieces at 0 and 2 both read aba and count as two sightings.',
          },
          {
            match: 'seen[sub]++',
            note: 'one tick for this piece',
            tone: 'blue',
            role: 'update',
            why: 'aba ends with 3 ticks and bab with 2.',
          },
          {
            match: 'if seen[sub] == 2 {',
            note: 'second tick: write it down once',
            tone: 'pink',
            role: 'compare',
            why: "== 2 (not ≥ 2) fires exactly once per piece, so aba's third sighting is not listed again.",
          },
          {
            match: 'out = append(out, sub)',
            note: 'add the repeated piece',
            tone: 'pink',
            role: 'push',
            why: 'aba is added at i = 2 and bab at i = 3.',
          },
          {
            match: 'return out',
            note: 'the repeats: aba, bab',
            tone: 'pink',
            role: 'result',
            why: 'Both pieces reached 2 ticks, so the answer is ["aba", "bab"].',
          },
        ],
        cost: {
          time: 'n − k + 1 windows, each piece k long → O(n·k)',
          space: 'up to n − k + 1 pieces of k letters → O(n·k)',
        },
      },
    },
  ],
};

export default spec;
