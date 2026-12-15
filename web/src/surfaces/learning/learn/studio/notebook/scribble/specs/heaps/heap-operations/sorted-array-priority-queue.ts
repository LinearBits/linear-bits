import type { ScribbleSpec, SpecBoardChip } from '../../../spec/scribbleSpec';

/*
 * Example script (same as the reference): insert 5, 3, 8, 1, 4, then extract,
 * extract → [1, 3]. Instrumented Go run of the sorted-array method:
 *   insert 5: line [] → spot 0, nothing slides            → [5]
 *   insert 3: peek box 0 (5 ≥ 3) → spot 0, 5 slides       → [3 5]
 *   insert 8: peek box 1 (5 < 8) → spot 2, nothing slides → [3 5 8]
 *   insert 1: peek box 1 (5 ≥ 1), box 0 (3 ≥ 1) → spot 0, 3 slide → [1 3 5 8]
 *   insert 4: peek box 2 (5 ≥ 4), box 1 (3 < 4) → spot 2, 2 slide → [1 3 4 5 8]
 *   extract: gives 1, h.a = h.a[1:] → [3 4 5 8] (no token moves)
 *   extract: gives 3, h.a = h.a[1:] → [4 5 8]
 * The peeks are sort.SearchInts' own probes (traced through sort.Search).
 * Python's pop(0) would slide the rest left instead; we draw the Go.
 */

const call = (what: string): SpecBoardChip => ({ label: 'call', value: what, tone: 'green' });

const spec: ScribbleSpec = {
  itemId: 'heap-operations',
  solution: {
    approachId: 'sorted-array-priority-queue',
    label: 'Sorted-array priority queue',
    file: 'variants/sorted-array-priority-queue.go',
  },
  title: 'Heap operations with a sorted line',
  kicker: 'Keep the tokens in order, and the smallest always waits at the front',
  steps: [
    {
      id: 'story',
      label: 'The token pile',
      title: 'Always hand out the smallest',
      tone: 'teal',
      body: [
        'At the bakery, Sam drops number tokens into a pile: [[teal|5, 3, 8, 1, 4]]. When the baker calls, Sam must hand over the **smallest** token in the pile.',
        'The baker calls twice. Which tokens come out, and how does Sam find the smallest fast every time?',
      ],
      note: 'A pile that always gives the smallest first is called a **min-heap**.',
      scene: {
        kind: 'story',
        headline: 'Drop tokens in, take the smallest out',
        props: [
          { icon: 'person', label: 'Sam', sub: 'drops tokens', tone: 'pink' },
          { icon: 'box', label: 'Token pile', sub: 'smallest out first', tone: 'teal', badge: '5' },
          { icon: 'ticket', label: 'Baker', sub: 'calls twice', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'insert', tone: 'faint' },
          { from: 1, to: 2, label: 'extract', tone: 'faint', dashed: true },
        ],
        footer: 'This time: Sam keeps the tokens lined up in order.',
      },
    },
    {
      id: 'buttons',
      label: 'Two buttons',
      title: 'The pile has two buttons',
      tone: 'blue',
      body: [
        '[[green|insert(v)]] puts a token in the pile. [[orange|extract()]] takes the smallest token out and says what it was.',
        'The answers are what the extract calls said, in order.',
      ],
      note: 'extract is only pressed when the pile is not empty.',
      scene: {
        kind: 'cards',
        headline: 'Press a button, the pile answers',
        cards: [
          {
            title: 'insert(v)',
            lines: ['put token v in', 'answers nothing'],
            tone: 'green',
            icon: 'coin',
          },
          {
            title: 'extract()',
            lines: ['take the smallest out', 'answer its number'],
            tone: 'orange',
            icon: 'ticket',
          },
        ],
        footer: 'Five inserts, two extracts, two answers.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A heap, or a sorted line?',
      tone: 'pink',
      body: [
        'The main way keeps a **binary heap**: a tree packed into an array. Insert climbs one path, extract sinks one path: about log n swaps for each button.',
        'This way is simpler: keep every token in a [[green|sorted line]], smallest first. Extract just takes the front. But insert must [[orange|slide every bigger token]] one box right to make room.',
      ],
      note: 'Same buttons, same answers. The work just moves onto insert.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to keep the pile',
        cards: [
          {
            title: 'Binary heap',
            lines: [
              'a tree packed in an array',
              'insert: climb one path',
              'extract: sink one path',
            ],
            value: 'log n each',
            tone: 'blue',
            icon: 'tree',
          },
          {
            title: 'Sorted line',
            lines: [
              'smallest always in front',
              'insert: slide bigger ones',
              'extract: take the front',
            ],
            value: 'n in, 1 out',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'Here we follow the sorted line.',
      },
    },
    {
      id: 'idea',
      label: 'Smallest in front',
      title: 'The smallest is always in front',
      tone: 'purple',
      body: [
        'Keep the tokens in a row of boxes, [[purple|smallest first]]. Then the answer to extract is never hidden: it is always box 0.',
        'The price is paid when a token arrives: it has to squeeze into its right place, and every bigger token makes room.',
      ],
      note: 'Every token is no bigger than the one on its right.',
      scene: {
        kind: 'array',
        headline: 'The line after all five inserts',
        rows: [{ label: 'line', values: [1, 3, 4, 5, 8] }],
        frames: [
          {
            hint: 'After the five inserts the line reads 1 3 4 5 8: smallest first.',
            pointers: [{ at: 0, label: 'front', tone: 'green' }],
            marks: [{ from: 0, tone: 'green', style: 'ring' }],
            board: [{ label: 'front', value: '1 = smallest', tone: 'green' }],
          },
          {
            hint: 'Each token is no bigger than its right-hand neighbour, so no search is needed.',
            pointers: [{ at: 0, label: 'front', tone: 'green' }],
            marks: [
              { from: 0, tone: 'green', style: 'ring' },
              { from: 1, to: 4, tone: 'purple', style: 'bracket' },
            ],
            say: { text: 'extract = read box 0', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'insert',
      label: 'Insert: squeeze in',
      title: 'Insert: find the spot, slide, drop in',
      tone: 'green',
      body: [
        'To find a new token’s spot, peek at the [[purple|middle]] of the line and halve it, like looking up a word in a dictionary. The spot is the first box whose token is at least as big.',
        'Then every token from that spot on [[orange|slides one box right]], and the new token drops into the gap.',
      ],
      note: 'Halving finds the spot fast. The sliding is what can be slow.',
      scene: {
        kind: 'array',
        headline: 'insert 5, 3, 8, 1, 4',
        rows: [{ label: 'line', values: [5, '', '', '', ''] }],
        frames: [
          {
            hint: 'insert(5): the line is empty, so 5 drops straight into box 0.',
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            board: [
              call('insert(5)'),
              { label: 'spot', value: '0' },
              { label: 'slides', value: '0' },
            ],
          },
          {
            hint: 'insert(3): peek box 0: 5 ≥ 3, so the spot is 0. The 5 slides right, 3 drops in.',
            values: [[3, 5, '', '', '']],
            pointers: [{ at: 0, label: 'spot', tone: 'purple' }],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            hops: [{ from: 0, to: 1, tone: 'orange' }],
            board: [
              call('insert(3)'),
              { label: 'peek', value: 'box 0: 5 ≥ 3' },
              { label: 'slides', value: '1', tone: 'orange' },
            ],
          },
          {
            hint: 'insert(8): peek box 1: 5 < 8, so the spot is box 2, the end. Nothing slides.',
            values: [[3, 5, 8, '', '']],
            pointers: [{ at: 2, label: 'spot', tone: 'purple' }],
            marks: [{ from: 2, tone: 'green', style: 'fill' }],
            board: [
              call('insert(8)'),
              { label: 'peek', value: 'box 1: 5 < 8' },
              { label: 'slides', value: '0' },
            ],
          },
          {
            hint: 'insert(1): peek box 1 (5), then box 0 (3). Both are bigger, so the spot is box 0.',
            pointers: [
              { at: 1, label: 'peek 1', tone: 'purple' },
              { at: 0, label: 'peek 2', tone: 'purple' },
            ],
            marks: [{ from: 0, tone: 'purple', style: 'ring' }],
            board: [
              call('insert(1)'),
              { label: 'peeks', value: '5 ≥ 1, 3 ≥ 1' },
              { label: 'spot', value: '0', tone: 'purple' },
            ],
          },
          {
            hint: 'Make room: 8, 5 and 3 each slide one box right. Then 1 drops into box 0.',
            values: [[1, 3, 5, 8, '']],
            pointers: [{ at: 0, label: 'spot', tone: 'purple' }],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            hops: [
              { from: 2, to: 3, tone: 'orange' },
              { from: 1, to: 2, tone: 'orange' },
              { from: 0, to: 1, tone: 'orange' },
            ],
            board: [call('insert(1)'), { label: 'slides', value: '3', tone: 'orange' }],
            say: { text: 'a new smallest makes everyone move', tone: 'orange' },
          },
          {
            hint: 'insert(4): peek box 2 (5): big enough. Peek box 1 (3): too small. Spot = box 2.',
            pointers: [
              { at: 2, label: 'peek 1', tone: 'purple' },
              { at: 1, label: 'peek 2', tone: 'purple' },
            ],
            marks: [{ from: 2, tone: 'purple', style: 'ring' }],
            board: [
              call('insert(4)'),
              { label: 'peeks', value: '5 ≥ 4, 3 < 4' },
              { label: 'spot', value: '2', tone: 'purple' },
            ],
          },
          {
            hint: '8 and 5 slide one box right, and 4 drops into box 2. Still in order.',
            values: [[1, 3, 4, 5, 8]],
            pointers: [{ at: 2, label: 'spot', tone: 'purple' }],
            marks: [{ from: 2, tone: 'green', style: 'fill' }],
            hops: [
              { from: 3, to: 4, tone: 'orange' },
              { from: 2, to: 3, tone: 'orange' },
            ],
            board: [call('insert(4)'), { label: 'slides', value: '2', tone: 'orange' }],
            say: { text: 'line: 1 3 4 5 8', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'extract',
      label: 'Extract: the front',
      title: 'Extract: hand over the front box',
      tone: 'orange',
      body: [
        'The smallest token is box 0: that is the answer. Go does not slide the others left. It just says [[purple|the line starts one box later]], so nothing moves at all.',
      ],
      note: 'Python’s pop(0) slides every token left instead, which costs n moves.',
      scene: {
        kind: 'array',
        headline: 'extract twice from 1 3 4 5 8',
        rows: [{ label: 'line', values: [1, 3, 4, 5, 8] }],
        frames: [
          {
            hint: 'extract(): the front box holds 1, the smallest. Hand it over.',
            pointers: [{ at: 0, label: 'front', tone: 'green' }],
            marks: [{ from: 0, tone: 'orange', style: 'ring' }],
            board: [call('extract()'), { label: 'gives', value: '1', tone: 'orange' }],
          },
          {
            hint: 'The line now starts at box 1. No token moved: 3 4 5 8 stay where they are.',
            pointers: [{ at: 1, label: 'front', tone: 'green' }],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, to: 4, tone: 'purple', style: 'bracket' },
            ],
            board: [
              call('extract()'),
              { label: 'line', value: '3 4 5 8' },
              { label: 'moved', value: '0' },
            ],
          },
          {
            hint: 'extract() again: the front is now 3. Hand it over.',
            pointers: [{ at: 1, label: 'front', tone: 'green' }],
            marks: [
              { from: 0, tone: 'faint', style: 'cross' },
              { from: 1, tone: 'orange', style: 'ring' },
            ],
            board: [call('extract()'), { label: 'gives', value: '3', tone: 'orange' }],
          },
          {
            hint: 'The line starts at box 2: 4 5 8 are still in, with 4 at the front.',
            pointers: [{ at: 2, label: 'front', tone: 'green' }],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, to: 4, tone: 'purple', style: 'bracket' },
            ],
            board: [
              call('extract()'),
              { label: 'line', value: '4 5 8' },
              { label: 'moved', value: '0' },
            ],
            say: { text: 'each extract: one step, no sliding', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'The baker gets 1, then 3',
      tone: 'pink',
      body: [
        'The two extract calls said [[pink|1]] and then [[pink|3]]: the two smallest tokens, smallest first.',
        'Tokens 4, 5 and 8 are still in the line, with 4 at the front, ready for the next call.',
      ],
      note: 'Answers: [1, 3]. Same as the heap gives.',
      scene: {
        kind: 'array',
        headline: 'Tokens in, tokens out',
        showIndex: false,
        rows: [
          { label: 'inserted', values: [5, 3, 8, 1, 4] },
          { label: 'extracted', values: [1, 3] },
        ],
        frames: [
          {
            hint: 'Out came 1 and 3, the two smallest tokens, in order.',
            marks: [
              { row: 0, from: 3, tone: 'pink', style: 'ring' },
              { row: 0, from: 1, tone: 'pink', style: 'ring' },
              { row: 1, from: 0, to: 1, tone: 'pink', style: 'fill' },
            ],
            links: [
              { from: [0, 3], to: [1, 0], tone: 'pink' },
              { from: [0, 1], to: [1, 1], tone: 'pink' },
            ],
            board: [
              { label: 'answers', value: '[1, 3]', tone: 'pink' },
              { label: 'still in', value: '4 5 8' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How much sliding',
      title: 'One insert can slide every token',
      tone: 'purple',
      body: [
        'Extract is one step, however long the line is. But a new token smaller than all the others makes [[orange|every token slide]].',
        'The heap pays about log n swaps on both buttons instead: around 20 for a million tokens.',
      ],
      note: 'If tokens mostly arrive in rising order, almost nothing slides and the line is quick.',
      scene: {
        kind: 'growth',
        headline: 'Most slides for one insert',
        rows: [
          { left: '5 tokens', right: 'up to 5 slides' },
          { left: '1,000 tokens', right: 'up to 1,000 slides' },
          { left: '1 million', right: '~1 million slides' },
        ],
        mood: 'worried',
        footer: 'Extract stays one step at any size.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'h.a is the line of boxes. Insert finds the spot with sort.SearchInts, grows the line by one box, slides the tail right with copy, and drops the token in. ExtractMin reads box 0 and re-slices.',
      ],
      note: 'copy is safe even though the two ranges overlap: Go copies as if through a buffer.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\ntype MinHeap struct {\n\ta []int\n}\n\nfunc (h *MinHeap) Insert(value int) {\n\tindex := sort.SearchInts(h.a, value)\n\th.a = append(h.a, 0)\n\tcopy(h.a[index+1:], h.a[index:])\n\th.a[index] = value\n}\n\nfunc (h *MinHeap) ExtractMin() int {\n\tif len(h.a) == 0 {\n\t\treturn 0\n\t}\n\tvalue := h.a[0]\n\th.a = h.a[1:]\n\treturn value\n}\n',
        notes: [
          {
            match: 'index := sort.SearchInts(h.a, value)',
            note: 'halve the line to find the spot',
            tone: 'purple',
            role: 'lookup',
            why: 'The line is sorted, so halving finds the first token at least as big in about log n peeks.',
          },
          {
            match: 'h.a = append(h.a, 0)',
            note: 'grow the line by one box',
            tone: 'blue',
            role: 'setup',
            why: 'Makes room at the end so the bigger tokens can slide right.',
          },
          {
            match: 'copy(h.a[index+1:], h.a[index:])',
            note: 'slide the bigger tokens one box right',
            tone: 'orange',
            role: 'move',
            why: 'The price of a sorted line: inserting 1 slides 3, 5 and 8. A heap would swap only about log n.',
          },
          {
            match: 'h.a[index] = value',
            note: 'drop the new token into its spot',
            tone: 'green',
            role: 'store',
            why: 'The gap opened at index is exactly where value belongs, so the line stays smallest first: after all five inserts it reads [1 3 4 5 8].',
          },
          {
            match: 'if len(h.a) == 0 {',
            note: 'empty line: nothing to hand over',
            tone: 'red',
            role: 'guard',
            why: 'Reading box 0 of an empty line would crash.',
          },
          {
            match: 'return 0',
            note: 'say 0 instead',
            tone: 'red',
            role: 'result',
            why: 'The script never extracts from an empty pile, so 0 is just a safe stand-in.',
          },
          {
            match: 'value := h.a[0]',
            note: 'the front box is the smallest',
            tone: 'pink',
            role: 'lookup',
            why: 'Sorted smallest first, so the answer is never hidden: 1, then 3.',
          },
          {
            match: 'h.a = h.a[1:]',
            note: 'the line starts one box later',
            tone: 'purple',
            role: 'pop',
            why: 'Go just moves the start of the slice, so no token moves at all.',
          },
          {
            match: 'return value',
            note: 'hand over the smallest',
            tone: 'pink',
            role: 'result',
            why: 'The baker gets 1, then 3, the same answers as the heap.',
          },
        ],
        cost: {
          time: 'insert slides up to n tokens → O(n); extract → O(1)',
          space: 'the line of tokens itself → O(n)',
        },
      },
    },
  ],
};

export default spec;
