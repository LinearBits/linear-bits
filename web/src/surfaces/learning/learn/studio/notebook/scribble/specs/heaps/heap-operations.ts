import type { GraphFrame, GraphScene, ScribbleSpec, SpecBoardChip } from '../../spec/scribbleSpec';

/*
 * Example script: insert 5, 3, 8, 1, 4, then extract, extract → [1, 3].
 * Instrumented catalog solution (array after each move):
 *   insert 5: [5]
 *   insert 3: append [5 3] → swap up [3 5]
 *   insert 8: append [3 5 8], parent 3 ≤ 8 stop
 *   insert 1: append [3 5 8 1] → swap up [3 1 8 5] → swap up [1 3 8 5]
 *   insert 4: append [1 3 8 5 4], parent 3 ≤ 4 stop
 *   extract: min 1, last 4 to root [4 3 8 5] → swap down [3 4 8 5], child 5 ≥ 4 stop → 1
 *   extract: min 3, last 5 to root [5 4 8] → swap down [4 5 8], no children → 3
 * Go run of the reference gives the same arrays. Node ids are array slots 0–4.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 50, y: 10 },
    { id: '1', x: 28, y: 50 },
    { id: '2', x: 72, y: 50 },
    { id: '3', x: 14, y: 90 },
    { id: '4', x: 42, y: 90 },
  ],
  edges: [
    { from: '0', to: '1' },
    { from: '0', to: '2' },
    { from: '1', to: '3' },
    { from: '1', to: '4' },
  ],
};

const SLOTS = ['0', '1', '2', '3', '4'];

/**
 * The heap array drawn as the tree: slot values as labels, slot numbers as
 * tags, empty slots hidden, and the same array in the `heap` strip.
 */
function show(
  a: number[],
  extra: Pick<GraphFrame, 'nodes' | 'tones'> = {},
): Pick<GraphFrame, 'labels' | 'tags' | 'hide' | 'strip' | 'nodes' | 'tones'> {
  const hide = SLOTS.filter((_, i) => i >= a.length);
  return {
    labels: Object.fromEntries(a.map((v, i) => [String(i), String(v)])),
    tags: Object.fromEntries(a.map((_, i) => [String(i), `[${i}]`])),
    ...(hide.length ? { hide } : {}),
    strip: { label: 'heap', items: a.map(String) },
    nodes: extra.nodes ?? {},
    tones: extra.tones ?? {},
  };
}

const call = (what: string): SpecBoardChip => ({ label: 'call', value: what, tone: 'green' });

const spec: ScribbleSpec = {
  itemId: 'heap-operations',
  title: 'How heap insert and extract work',
  kicker: 'A pile of number tokens where the smallest always sits on top',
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
          { icon: 'box', label: 'Token pile', sub: 'smallest on top', tone: 'teal', badge: '5' },
          { icon: 'ticket', label: 'Baker', sub: 'calls twice', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'insert', tone: 'faint' },
          { from: 1, to: 2, label: 'extract', tone: 'faint', dashed: true },
        ],
        footer: 'Script: insert 5, 3, 8, 1, 4, then extract twice.',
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
      id: 'slow-way',
      label: 'Simple piles',
      title: 'A messy list or a sorted list?',
      tone: 'red',
      body: [
        'A **messy list** takes tokens instantly, but every extract must look at all of them. A **sorted list** gives the smallest instantly, but every insert must slide tokens over.',
        'A heap does a little work on both buttons: only one path from top to bottom, about [[green|log n]] steps.',
      ],
      note: 'A heap of a million tokens is only about 20 levels tall.',
      scene: {
        kind: 'cards',
        headline: 'Work for the slow button, n tokens',
        cards: [
          {
            title: 'Messy list',
            lines: ['insert: drop in', 'extract: scan all'],
            value: 'n',
            tone: 'red',
            icon: 'box',
          },
          {
            title: 'Sorted list',
            lines: ['extract: take 1st', 'insert: slide all'],
            value: 'n',
            tone: 'orange',
            icon: 'shelf',
          },
          {
            title: 'Heap',
            lines: ['both buttons:', 'one path up/down'],
            value: 'log n',
            tone: 'green',
            icon: 'tree',
            wins: true,
          },
        ],
        footer: 'So Sam keeps the tokens in a heap.',
      },
    },
    {
      id: 'idea',
      label: 'Tree in an array',
      title: 'A tree packed into an array',
      tone: 'purple',
      body: [
        'The heap is a tree filled level by level, left to right, so it fits in a plain array. The children of slot i are slots [[purple|2i+1]] and [[purple|2i+2]]; its parent is slot [[purple|(i−1)/2]].',
        'One rule: every parent is **no bigger** than its children. So the smallest token is always in slot 0, the top.',
      ],
      note: 'The rule only compares parents and children. Brothers and cousins can be in any order.',
      scene: {
        ...tree,
        headline: 'The heap after all five inserts',
        frames: [
          {
            hint: 'Each parent is no bigger than its children: 1 ≤ 3 and 8, 3 ≤ 5 and 4.',
            ...show([1, 3, 8, 5, 4], { nodes: { '0': 'current' }, tones: { '0': 'green' } }),
            board: [{ label: 'top', value: '1 = smallest', tone: 'green' }],
          },
          {
            hint: 'Slot 1’s children are slots 3 and 4 (2·1+1 and 2·1+2). Their parent is slot 1.',
            ...show([1, 3, 8, 5, 4], {
              nodes: { '1': 'current', '3': 'frontier', '4': 'frontier' },
              tones: { '1': 'purple', '3': 'purple', '4': 'purple' },
            }),
            edges: [
              { from: '1', to: '3', tone: 'purple', style: 'bold' },
              { from: '1', to: '4', tone: 'purple', style: 'bold' },
            ],
            board: [
              { label: 'children', value: '2i+1, 2i+2', tone: 'purple' },
              { label: 'parent', value: '(i−1)/2', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'insert',
      label: 'Insert: climb up',
      title: 'Insert: add at the end, climb up',
      tone: 'green',
      body: [
        'A new token goes in the **first empty slot**, the end of the array. Then it climbs: while it is smaller than its parent, they [[green|swap]].',
        'It stops when its parent is no bigger, or when it reaches the top.',
      ],
      note: 'Climbing only follows one path, slot → parent → parent, so it is short.',
      scene: {
        ...tree,
        headline: 'insert 5, 3, 8, 1, 4',
        frames: [
          {
            hint: 'insert(5): the pile is empty, so 5 goes in slot 0. It is the top.',
            ...show([5], { nodes: { '0': 'current' }, tones: { '0': 'green' } }),
            board: [call('insert(5)'), { label: 'gives', value: 'nothing' }],
          },
          {
            hint: 'insert(3): 3 goes at the end, slot 1. Its parent is slot 0, holding 5.',
            ...show([5, 3], { nodes: { '1': 'current' }, tones: { '1': 'green' } }),
            board: [call('insert(3)'), { label: 'compare', value: '3 < 5' }],
          },
          {
            hint: '3 is smaller than its parent 5: swap. 3 is on top now.',
            ...show([3, 5], { nodes: { '0': 'current' }, tones: { '0': 'green' } }),
            edges: [{ from: '0', to: '1', tone: 'green', style: 'bold' }],
            board: [call('insert(3)'), { label: 'swap', value: '3 ↔ 5', tone: 'green' }],
          },
          {
            hint: 'insert(8): slot 2. Its parent 3 is smaller, so 8 stays put.',
            ...show([3, 5, 8], { nodes: { '2': 'current' }, tones: { '2': 'green' } }),
            board: [call('insert(8)'), { label: 'compare', value: '8 ≥ 3: stop' }],
          },
          {
            hint: 'insert(1): slot 3, under slot 1. Its parent there holds 5.',
            ...show([3, 5, 8, 1], { nodes: { '3': 'current' }, tones: { '3': 'green' } }),
            board: [call('insert(1)'), { label: 'compare', value: '1 < 5' }],
          },
          {
            hint: '1 is smaller than 5: swap. Now 1 sits in slot 1, under the 3.',
            ...show([3, 1, 8, 5], { nodes: { '1': 'current' }, tones: { '1': 'green' } }),
            edges: [{ from: '1', to: '3', tone: 'green', style: 'bold' }],
            board: [call('insert(1)'), { label: 'swap', value: '1 ↔ 5', tone: 'green' }],
          },
          {
            hint: '1 is smaller than 3: swap again. 1 reaches the top and stops.',
            ...show([1, 3, 8, 5], { nodes: { '0': 'current' }, tones: { '0': 'green' } }),
            edges: [{ from: '0', to: '1', tone: 'green', style: 'bold' }],
            board: [call('insert(1)'), { label: 'swap', value: '1 ↔ 3', tone: 'green' }],
          },
          {
            hint: 'insert(4): slot 4, under slot 1. Its parent 3 is smaller: 4 stays.',
            ...show([1, 3, 8, 5, 4], { nodes: { '4': 'current' }, tones: { '4': 'green' } }),
            board: [call('insert(4)'), { label: 'compare', value: '4 ≥ 3: stop' }],
            say: { text: 'heap array: 1 3 8 5 4', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'extract',
      label: 'Extract: sink down',
      title: 'Extract: take the top, sink down',
      tone: 'orange',
      body: [
        'The smallest is in slot 0: that is the answer. To fill the hole, the **last** token jumps to the top and the array gets one shorter.',
        'Then it sinks: while a child is smaller, swap with the [[orange|smaller child]]. It stops when no child is smaller.',
      ],
      note: 'Swapping with the smaller child keeps that child no bigger than its new brother.',
      scene: {
        ...tree,
        headline: 'extract twice from 1 3 8 5 4',
        frames: [
          {
            hint: 'extract(): the top token is 1, the smallest. That is the answer.',
            ...show([1, 3, 8, 5, 4], { nodes: { '0': 'current' }, tones: { '0': 'orange' } }),
            board: [call('extract()'), { label: 'gives', value: '1', tone: 'orange' }],
          },
          {
            hint: 'The last token, 4, jumps into slot 0. The array is one shorter.',
            ...show([4, 3, 8, 5], { nodes: { '0': 'current' }, tones: { '0': 'red' } }),
            edges: [
              { from: '0', to: '1', tone: 'faint' },
              { from: '0', to: '2', tone: 'faint' },
            ],
            board: [call('extract()'), { label: 'children', value: '3 and 8' }],
          },
          {
            hint: 'The smaller child, 3, is smaller than 4: swap. 4 sinks to slot 1.',
            ...show([3, 4, 8, 5], { nodes: { '1': 'current' }, tones: { '1': 'red' } }),
            edges: [{ from: '0', to: '1', tone: 'orange', style: 'bold' }],
            board: [call('extract()'), { label: 'swap', value: '4 ↔ 3', tone: 'orange' }],
          },
          {
            hint: 'At slot 1 the only child is 5 (slot 3). 5 is not smaller than 4: stop.',
            ...show([3, 4, 8, 5], { nodes: { '1': 'done' }, tones: { '1': 'green' } }),
            edges: [{ from: '1', to: '3', tone: 'faint' }],
            board: [call('extract()'), { label: 'compare', value: '5 ≥ 4: stop' }],
            say: { text: 'first extract gave 1', tone: 'orange' },
          },
          {
            hint: 'extract() again: the top is 3. The last token, 5, jumps to the top.',
            ...show([5, 4, 8], { nodes: { '0': 'current' }, tones: { '0': 'red' } }),
            board: [call('extract()'), { label: 'gives', value: '3', tone: 'orange' }],
          },
          {
            hint: 'Children 4 and 8: 4 is smaller than 5, swap. Slot 1 has no children: stop.',
            ...show([4, 5, 8], { nodes: { '1': 'done' }, tones: { '1': 'green' } }),
            edges: [{ from: '0', to: '1', tone: 'orange', style: 'bold' }],
            board: [call('extract()'), { label: 'swap', value: '5 ↔ 4', tone: 'orange' }],
            say: { text: 'second extract gave 3; 4 is the new top', tone: 'orange' },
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
        'Tokens 4, 5 and 8 are still in the pile, with 4 on top, ready for the next call.',
      ],
      note: 'Answers: [1, 3].',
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
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The heap is just the slice a. Insert appends and calls siftUp; ExtractMin moves the last token to the top and calls siftDown.',
      ],
      note: 'Go’s integer division rounds down, so (i−1)/2 is the parent of both 2i+1 and 2i+2.',
      scene: {
        kind: 'code',
        code: 'type MinHeap struct{ a []int }\n\nfunc (h *MinHeap) Insert(v int) {\n\th.a = append(h.a, v)\n\th.siftUp(len(h.a) - 1)\n}\n\nfunc (h *MinHeap) ExtractMin() int {\n\tif len(h.a) == 0 {\n\t\treturn 0\n\t}\n\tmin := h.a[0]\n\tlast := len(h.a) - 1\n\th.a[0] = h.a[last]\n\th.a = h.a[:last]\n\tif len(h.a) > 0 {\n\t\th.siftDown(0)\n\t}\n\treturn min\n}\n\nfunc (h *MinHeap) siftUp(i int) {\n\tfor i > 0 {\n\t\tp := (i - 1) / 2\n\t\tif h.a[i] >= h.a[p] {\n\t\t\treturn\n\t\t}\n\t\th.a[i], h.a[p] = h.a[p], h.a[i]\n\t\ti = p\n\t}\n}\n\nfunc (h *MinHeap) siftDown(i int) {\n\tn := len(h.a)\n\tfor {\n\t\tl, r, smallest := 2*i+1, 2*i+2, i\n\t\tif l < n && h.a[l] < h.a[smallest] {\n\t\t\tsmallest = l\n\t\t}\n\t\tif r < n && h.a[r] < h.a[smallest] {\n\t\t\tsmallest = r\n\t\t}\n\t\tif smallest == i {\n\t\t\treturn\n\t\t}\n\t\th.a[i], h.a[smallest] = h.a[smallest], h.a[i]\n\t\ti = smallest\n\t}\n}\n',
        notes: [
          {
            match: 'h.a = append(h.a, v)',
            note: 'new token at the end of the array',
            tone: 'green',
            role: 'push',
            why: 'A new token always takes the first empty slot, so the tree stays filled level by level with no gaps.',
          },
          {
            match: 'h.siftUp(len(h.a) - 1)',
            note: 'then let it climb from the end',
            tone: 'green',
            role: 'recurse',
            why: 'The new token may be smaller than its parent, like 1 under 5, so it must climb to keep the **parent ≤ child** rule.',
          },
          {
            match: 'if len(h.a) == 0 {',
            note: 'empty pile: nothing to hand out',
            tone: 'orange',
            role: 'guard',
            why: 'Reading slot 0 of an empty slice would crash, so an empty pile just answers 0.',
          },
          {
            match: 'return 0',
            note: 'answer 0 for an empty pile',
            tone: 'orange',
            role: 'result',
            why: 'A safe fallback value; the script never extracts from an empty pile, so it never shows up.',
          },
          {
            match: 'min := h.a[0]',
            note: 'the top is the smallest: the answer',
            tone: 'orange',
            role: 'lookup',
            why: 'The rule keeps the smallest token in slot 0, so the answer is ready before any work: [[orange|1]] on the first call.',
          },
          {
            match: 'last := len(h.a) - 1',
            note: 'slot of the last token',
            tone: 'red',
            role: 'setup',
            why: 'The last token is the only one that can leave without opening a hole in the middle of the tree.',
          },
          {
            match: 'h.a[0] = h.a[last]',
            note: 'last token jumps to the top',
            tone: 'red',
            role: 'move',
            why: 'Moving the last token (4) into the hole at the top keeps the tree complete; it is just in the wrong spot for now.',
          },
          {
            match: 'h.a = h.a[:last]',
            note: 'the array gets one shorter',
            tone: 'red',
            role: 'update',
            why: 'Cutting off the last slot drops the old copy of the moved token, so the pile really holds one token fewer.',
          },
          {
            match: 'if len(h.a) > 0 {',
            note: 'anyone left to sink?',
            tone: 'orange',
            role: 'guard',
            why: 'If that extract emptied the pile there is no top token left, so there is nothing to sink.',
          },
          {
            match: 'h.siftDown(0)',
            note: 'let the new top sink',
            tone: 'orange',
            role: 'recurse',
            why: 'The token that jumped up is usually too big (4 above 3), so it must sink to make the rule true again.',
          },
          {
            match: 'return min',
            note: 'hand back the saved smallest',
            tone: 'orange',
            role: 'result',
            why: 'min was saved before the top was overwritten, so the caller still gets 1, then 3.',
          },
          {
            match: 'for i > 0 {',
            note: 'climb until the top at most',
            tone: 'green',
            role: 'loop',
            why: 'Slot 0 has no parent, so the climb stops there at the latest: 1 climbed all the way up.',
          },
          {
            match: 'p := (i - 1) / 2',
            note: 'the parent slot',
            tone: 'purple',
            role: 'lookup',
            why: 'Integer division makes (i−1)/2 the parent of both 2i+1 and 2i+2, so the array needs no tree pointers.',
          },
          {
            match: 'if h.a[i] >= h.a[p] {',
            note: 'parent no bigger: stop climbing',
            tone: 'green',
            role: 'compare',
            why: 'Once the parent is no bigger, everything above is already in order: 8 under 3 stopped at once.',
          },
          {
            match: 'return',
            note: 'done climbing',
            tone: 'green',
            role: 'guard',
            why: 'Nothing above can be out of order now, so the climb ends right here.',
          },
          {
            match: 'h.a[i], h.a[p] = h.a[p], h.a[i]',
            note: 'swap up one level',
            tone: 'green',
            role: 'move',
            why: 'Swapping puts the smaller token above the bigger one, fixing the rule for this parent and child.',
          },
          {
            match: 'i = p',
            note: 'follow the token to its new slot',
            tone: 'green',
            role: 'move',
            why: 'The token now sits in the parent slot, so the next round compares it with its new parent.',
          },
          {
            match: 'n := len(h.a)',
            note: 'how many tokens are left',
            tone: 'orange',
            role: 'setup',
            why: 'A child slot at or past n is empty, so n tells which children really exist.',
          },
          {
            match: 'for {',
            note: 'sink until the token fits',
            tone: 'orange',
            role: 'loop',
            why: 'The stop test needs both children, so it sits inside: on the first extract 4 sank once, then child 5 stopped it.',
          },
          {
            match: 'l, r, smallest := 2*i+1, 2*i+2, i',
            note: 'the two child slots',
            tone: 'purple',
            role: 'setup',
            why: 'smallest starts as the sinking token itself and changes only if a child beats it.',
          },
          {
            match: 'if l < n && h.a[l] < h.a[smallest] {',
            note: 'left child smaller?',
            tone: 'orange',
            role: 'compare',
            why: 'l < n checks the left child exists before reading it; slot 1 holding 4 had only a left child, 5.',
          },
          {
            match: 'smallest = l',
            note: 'left child wins so far',
            tone: 'orange',
            role: 'update',
            why: 'Remember the left child, so the right child has to beat it, not just the sinking token.',
          },
          {
            match: 'if r < n && h.a[r] < h.a[smallest] {',
            note: 'right child smaller still?',
            tone: 'orange',
            role: 'compare',
            why: 'Checking the right child against the best so far picks the **smaller child**: 3 beat 8 on the first extract.',
          },
          {
            match: 'smallest = r',
            note: 'right child wins',
            tone: 'orange',
            role: 'update',
            why: 'The right child is the smallest of the three, so it is the one to swap with.',
          },
          {
            match: 'if smallest == i {',
            note: 'no smaller child: stop sinking',
            tone: 'orange',
            role: 'compare',
            why: 'If no child is smaller, the sinking token is no bigger than its children and the rule holds again.',
          },
          {
            match: 'return',
            note: 'done sinking',
            tone: 'orange',
            role: 'guard',
            why: 'The heap is fixed, so siftDown can stop without walking further down.',
          },
          {
            match: 'h.a[i], h.a[smallest] = h.a[smallest], h.a[i]',
            note: 'swap with the smaller child',
            tone: 'orange',
            role: 'move',
            why: 'Swapping with the smaller child keeps that child no bigger than its new brother.',
          },
          {
            match: 'i = smallest',
            note: 'follow the token down',
            tone: 'orange',
            role: 'move',
            why: 'The token now sits one level lower, so the next round checks its new children.',
          },
        ],
        cost: {
          time: 'insert and extract: one path, O(log n) swaps each',
          space: 'the array itself: O(n), no extra',
        },
      },
    },
  ],
};

export default spec;
