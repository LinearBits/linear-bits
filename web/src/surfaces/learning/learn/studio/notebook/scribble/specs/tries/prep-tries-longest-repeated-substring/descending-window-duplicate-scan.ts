import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: str = "banana" → "ana".
 * Instrumented variant (a fresh seen set per width):
 *   width 5: start 0 banan new · start 1 anana new         → no repeat
 *   width 4: start 0 bana new · 1 anan new · 2 nana new     → no repeat
 *   width 3: start 0 ban new · 1 ana new · 2 nan new · 3 ana SEEN → return "ana"
 *   9 windows checked in all. Width 6 is never tried (one copy of the whole word).
 * Worst case (cost step): nothing repeats, e.g. "abcdef": all 20 windows of
 * widths 5..1, 50 letters hashed; n letters → (n−1)(n+2)/2 windows.
 */

const word = ['b', 'a', 'n', 'a', 'n', 'a'];

const start = (at: number) => ({ at, label: 'start', tone: 'orange' as const });

const spec: ScribbleSpec = {
  itemId: 'prep-tries-longest-repeated-substring',
  solution: {
    approachId: 'descending-window-duplicate-scan',
    label: 'Descending-window duplicate scan',
    file: 'variants/descending-window-duplicate-scan.go',
  },
  title: 'Longest repeat, widest window first',
  kicker: 'Slide a window along banana, widest first, and stop at the first repeat',
  steps: [
    {
      id: 'story',
      label: 'The echo',
      title: 'Which piece of banana echoes?',
      tone: 'teal',
      body: [
        'Nina writes [[teal|banana]] on a strip of paper. She wants the **longest** run of neighbouring letters that shows up at least twice.',
        '“an” shows up twice. So does “na”. Is there anything longer? The two copies are allowed to overlap.',
      ],
      note: 'If no piece shows up twice, the answer is the empty string "".',
      scene: {
        kind: 'story',
        headline: 'The longest piece that appears twice',
        props: [
          { icon: 'letters', label: 'banana', sub: '6 letters', tone: 'teal', badge: '6' },
          { icon: 'magnifier', label: 'Look twice', sub: 'same piece again', tone: 'orange' },
          { icon: 'trophy', label: 'Longest echo', sub: 'copies may overlap', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'cut pieces', tone: 'faint' },
          { from: 1, to: 2, label: 'keep longest', tone: 'faint', dashed: true },
        ],
        footer: 'This time: try the longest pieces first, then shorter.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Sort the tails, or slide a window?',
      tone: 'pink',
      body: [
        'The main way cuts banana into its six tails, sorts them like a dictionary, and compares each tail with its neighbour.',
        'This way is plainer: slide a [[orange|window]] of one width along the word and keep a list of every piece it shows. A piece already on the list is a [[green|repeat]]. Start with the widest window and shrink it.',
      ],
      note: 'Simpler, but slower: every width scans the whole word again and hashes each piece, O(n³) in the worst case.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the longest echo',
        cards: [
          {
            title: 'Sorted tails',
            lines: ['sort all the tails', 'compare next-door pairs', 'the main way'],
            value: 'O(n² log n)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Widest first',
            lines: ['one window width at a time', 'list every piece seen', 'first repeat wins'],
            value: 'O(n³)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the shrinking window.',
      },
    },
    {
      id: 'widest-first',
      label: 'Widest first',
      title: 'Why the first repeat is the answer',
      tone: 'orange',
      body: [
        'A window as wide as the whole word fits only once, so it can never repeat. The widest width worth trying is [[orange|one letter less]]: 5 for banana.',
        'If no piece repeats at width 5, shrink to 4, then 3… Every wider width has already failed, so the [[green|first repeat]] found is the longest one. Stop right there.',
      ],
      note: 'Each width gets its own fresh list: a piece only repeats if it is seen twice at the same width.',
      scene: {
        kind: 'array',
        headline: 'Widths to try in banana',
        rows: [{ label: 'word', values: word }],
        frames: [
          {
            hint: 'Width 6 is all of banana. Only one copy fits, so it can never show up twice.',
            marks: [{ from: 0, to: 5, tone: 'red', style: 'bracket' }],
            board: [
              { label: 'width', value: '6' },
              { label: 'windows', value: '1 → skip', tone: 'red' },
            ],
          },
          {
            hint: 'Width 5 fits twice, from spot 0 and from spot 1. That is where the search starts.',
            pointers: [start(0)],
            marks: [{ from: 0, to: 4, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'width', value: '5', tone: 'orange' },
              { label: 'windows', value: '2' },
            ],
          },
          {
            hint: 'No repeat? Shrink by one and scan again: 4, then 3, then 2, then 1.',
            pointers: [start(0)],
            marks: [{ from: 0, to: 3, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'width', value: '4', tone: 'orange' },
              { label: 'then', value: '3, 2, 1' },
            ],
            say: { text: 'the first repeat found is the longest one', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'widths-5-4',
      label: 'Widths 5 and 4',
      title: 'Widths 5 and 4: nothing repeats',
      tone: 'blue',
      body: [
        'At each spot, read the piece in the window. Is it [[purple|on the list]] already? Not yet: write it down and slide one spot on.',
        'When the window reaches the end with no repeat, throw the list away and try one letter narrower.',
      ],
      note: 'banan and anana are different, and so are bana, anan and nana.',
      scene: {
        kind: 'array',
        headline: 'banana, widths 5 and 4',
        rows: [{ label: 'word', values: word }],
        frames: [
          {
            hint: 'Width 5. The list starts empty.',
            board: [
              { label: 'width', value: '5', tone: 'orange' },
              { label: 'seen', value: '—', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 0: banan. Not on the list yet, so write it down.',
            pointers: [start(0)],
            marks: [{ from: 0, to: 4, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'width', value: '5', tone: 'orange' },
              { label: 'piece', value: 'banan' },
              { label: 'seen', value: 'banan', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 1: anana. New too. The window can’t slide further: no repeat at width 5.',
            pointers: [start(1)],
            marks: [{ from: 1, to: 5, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'width', value: '5', tone: 'orange' },
              { label: 'piece', value: 'anana' },
              { label: 'seen', value: 'banan, anana', tone: 'purple' },
            ],
            say: { text: 'no repeat → shrink to width 4', tone: 'red' },
          },
          {
            hint: 'Width 4, with a fresh empty list. Spot 0: bana. New.',
            pointers: [start(0)],
            marks: [{ from: 0, to: 3, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'width', value: '4', tone: 'orange' },
              { label: 'piece', value: 'bana' },
              { label: 'seen', value: 'bana', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 1: anan. New.',
            pointers: [start(1)],
            marks: [{ from: 1, to: 4, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'width', value: '4', tone: 'orange' },
              { label: 'piece', value: 'anan' },
              { label: 'seen', value: 'bana, anan', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 2: nana. New as well. The window is at the end: no repeat at width 4.',
            pointers: [start(2)],
            marks: [{ from: 2, to: 5, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'width', value: '4', tone: 'orange' },
              { label: 'piece', value: 'nana' },
              { label: 'seen', value: 'bana, anan, nana', tone: 'purple' },
            ],
            say: { text: 'no repeat → shrink to width 3', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'width-3',
      label: 'Width 3',
      title: 'Width 3: ana shows up again',
      tone: 'green',
      body: [
        'Width 3 starts with a fresh list too. ban, ana and nan are all new.',
        'Then the window at spot 3 shows [[green|ana]], and ana is already on the list. A repeat! The code returns it at once and never looks at width 2.',
      ],
      note: 'The two copies of ana overlap on spot 3. That is allowed: they start at different spots.',
      scene: {
        kind: 'array',
        headline: 'banana, width 3',
        rows: [{ label: 'word', values: word }],
        frames: [
          {
            hint: 'Width 3, with a fresh empty list. Spot 0: ban. New.',
            pointers: [start(0)],
            marks: [{ from: 0, to: 2, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'width', value: '3', tone: 'orange' },
              { label: 'piece', value: 'ban' },
              { label: 'seen', value: 'ban', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 1: ana. New: write it down.',
            pointers: [start(1)],
            marks: [{ from: 1, to: 3, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'width', value: '3', tone: 'orange' },
              { label: 'piece', value: 'ana' },
              { label: 'seen', value: 'ban, ana', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 2: nan. New.',
            pointers: [start(2)],
            marks: [{ from: 2, to: 4, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'width', value: '3', tone: 'orange' },
              { label: 'piece', value: 'nan' },
              { label: 'seen', value: 'ban, ana, nan', tone: 'purple' },
            ],
          },
          {
            hint: 'Spot 3: ana. It is already on the list from spot 1: a repeat! Return ana.',
            pointers: [start(3)],
            marks: [
              { from: 1, to: 3, tone: 'blue', style: 'fill' },
              { from: 3, to: 5, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'width', value: '3', tone: 'orange' },
              { label: 'piece', value: 'ana', tone: 'green' },
              { label: 'seen', value: 'ban, ana, nan', tone: 'purple' },
            ],
            say: { text: 'ana seen twice → return "ana"', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The longest echo is ana',
      tone: 'pink',
      body: [
        'The answer is [[pink|ana]]: the window found it at spot 1 and again at spot 3. The two copies overlap on the middle a, which is allowed.',
        'an and na repeat too, but width 2 was never reached: a 3-letter repeat came first.',
      ],
      note: 'longestRepeatedSubstring("banana") → "ana", after checking 9 windows.',
      scene: {
        kind: 'array',
        headline: 'ana inside banana',
        rows: [{ label: 'word', values: word }],
        frames: [
          {
            hint: 'The first ana: spots 1 to 3, put on the list by the window at spot 1.',
            pointers: [{ at: 1, label: 'from 1', tone: 'orange' }],
            marks: [{ from: 1, to: 3, tone: 'orange', style: 'bracket' }],
            board: [{ label: 'copy 1', value: 'spots 1–3', tone: 'orange' }],
          },
          {
            hint: 'The second ana: spots 3 to 5, the repeat. Spot 3 is in both copies.',
            pointers: [{ at: 3, label: 'from 3', tone: 'blue' }],
            marks: [
              { from: 3, to: 5, tone: 'blue', style: 'bracket' },
              { from: 3, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'copy 2', value: 'spots 3–5', tone: 'blue' },
              { label: 'answer', value: 'ana', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'When nothing repeats',
      title: 'The worst case: no repeat at all',
      tone: 'purple',
      body: [
        'banana was lucky: a repeat turned up at width 3. If nothing repeats, like in abcdef, the window must try **every** width down to 1 before giving up with "".',
        'And every window’s piece is hashed for the list, letter by letter. That is why this way is O(n³).',
      ],
      note: 'abcdef: 20 windows and 50 letters hashed, just to answer "".',
      scene: {
        kind: 'growth',
        headline: 'Windows to check when nothing repeats',
        rows: [
          { left: '6 letters', right: '20 windows' },
          { left: '1,000 letters', right: '~500,000 windows' },
          { left: '1 million', right: '~500 billion windows' },
        ],
        mood: 'dizzy',
        footer: 'The sorted-tails way: one sort, then n − 1 neighbour checks.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The outer loop shrinks the width from len − 1 down to 1. The inner loop slides the window, checks the seen map, and returns the first piece it meets twice.',
      ],
      note: 'In Go a piece text[start:start+width] shares banana’s bytes; the map still has to hash its letters.',
      scene: {
        kind: 'code',
        code: 'func longestRepeatedSubstring(text string) string {\n\tfor width := len(text) - 1; width >= 1; width-- {\n\t\tseen := make(map[string]bool)\n\t\tfor start := 0; start+width <= len(text); start++ {\n\t\t\tcandidate := text[start : start+width]\n\t\t\tif seen[candidate] {\n\t\t\t\treturn candidate\n\t\t\t}\n\t\t\tseen[candidate] = true\n\t\t}\n\t}\n\treturn ""\n}\n',
        notes: [
          {
            match: 'for width := len(text) - 1; width >= 1; width-- {',
            note: 'widest first: 5, then 4, then 3',
            tone: 'orange',
            role: 'loop',
            why: 'Every wider width already failed, so the first repeat found is the longest. Width 6 fits once and can’t repeat.',
          },
          {
            match: 'seen := make(map[string]bool)',
            note: 'a fresh list for each width',
            tone: 'purple',
            role: 'setup',
            why: 'Only pieces of the same width are compared, so the list starts empty each time.',
          },
          {
            match: 'for start := 0; start+width <= len(text); start++ {',
            note: 'slide the window one spot',
            tone: 'orange',
            role: 'loop',
            why: 'Width 3 fits at spots 0 to 3 of banana.',
          },
          {
            match: 'candidate := text[start : start+width]',
            note: 'the piece in the window',
            tone: 'blue',
            role: 'lookup',
            why: 'ban, ana, nan, then ana again.',
          },
          {
            match: 'if seen[candidate] {',
            note: 'on the list already? a repeat',
            tone: 'green',
            role: 'lookup',
            why: 'A piece already on this width’s list shows up twice: the ana at spot 3 matches the ana written down at spot 1.',
          },
          {
            match: 'return candidate',
            note: 'first repeat = longest: ana',
            tone: 'pink',
            role: 'result',
            why: 'Found at spot 3 after 9 windows; width 2 is never tried.',
          },
          {
            match: 'seen[candidate] = true',
            note: 'new piece: write it down',
            tone: 'purple',
            role: 'store',
            why: 'So a later window with the same letters is spotted.',
          },
          {
            match: 'return ""',
            note: 'nothing repeats at all',
            tone: 'red',
            role: 'result',
            why: 'Like abcdef: every width down to 1 is tried first, which is the O(n³) worst case.',
          },
        ],
        cost: {
          time: 'each width rescans and hashes its pieces → O(n³)',
          space: 'one width’s pieces at a time → O(n) set entries',
        },
      },
    },
  ],
};

export default spec;
