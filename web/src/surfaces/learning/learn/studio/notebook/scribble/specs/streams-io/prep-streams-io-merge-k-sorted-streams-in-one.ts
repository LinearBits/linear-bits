import type {
  ArrayFrame,
  GraphFrame,
  GraphScene,
  ScribbleSpec,
  SpecTone,
} from '../../spec/scribbleSpec';

/*
 * Example (the classic one): streams A = [1, 4, 5], B = [1, 3, 4], C = [2, 6]
 *   → [1, 1, 2, 3, 4, 4, 5, 6].
 * Go reference, instrumented (heap array as value+stream, after each move):
 *   seed 1A 1B 2C
 *   pop 1A → 1B 2C, push 4A → 1B 2C 4A
 *   pop 1B → 2C 4A, push 3B → 2C 4A 3B
 *   pop 2C → 3B 4A, push 6C → 3B 4A 6C
 *   pop 3B → 4A 6C, push 4B → 4A 6C 4B
 *   pop 4A → 4B 6C, push 5A → 4B 6C 5A
 *   pop 4B → 5A 6C (B empty) · pop 5A → 6C (A empty) · pop 6C → empty (C empty)
 * Ties: 1A beats 1B and 4A beats 4B because push stops on <=, so an equal
 * newcomer never climbs over the one already there. The catalog Python (heapq on
 * (value, stream, index)) pops in the same order.
 */

const STREAMS = [
  [1, 4, 5],
  [1, 3, 4],
  [2, 6],
];
const NAMES = ['A', 'B', 'C'];
const TONE: SpecTone[] = ['blue', 'orange', 'green'];

/**
 * One frame of the walk. `taken` = how many numbers each stream has given so
 * far (after this frame's pop), `popped` = [stream, index] popped in this frame.
 * Earlier numbers are crossed, the popped one is pink, heads in the heap are
 * ringed in their stream's colour.
 */
function walk(
  hint: string,
  taken: [number, number, number],
  heap: string,
  out: number[],
  popped?: [number, number],
): ArrayFrame {
  const marks: NonNullable<ArrayFrame['marks']> = [];
  const pointers: NonNullable<ArrayFrame['pointers']> = [];
  STREAMS.forEach((s, r) => {
    const t = taken[r] ?? 0;
    for (let i = 0; i < t; i++) {
      const isPopped = popped !== undefined && popped[0] === r && popped[1] === i;
      marks.push(
        isPopped
          ? { row: r, from: i, tone: 'pink', style: 'fill' }
          : { row: r, from: i, tone: 'faint', style: 'cross' },
      );
    }
    if (t < s.length) {
      marks.push({ row: r, from: t, tone: TONE[r] ?? 'blue', style: 'ring' });
      pointers.push({ row: r, at: t, label: 'head', tone: TONE[r] ?? 'blue' });
    } else {
      pointers.push({ row: r, at: s.length, label: 'empty', tone: TONE[r] ?? 'blue' });
    }
  });
  const board: NonNullable<ArrayFrame['board']> = [];
  if (popped) {
    const v = STREAMS[popped[0]]?.[popped[1]] ?? 0;
    board.push({ label: 'pop', value: `${v} from ${NAMES[popped[0]] ?? ''}`, tone: 'pink' });
  }
  board.push({ label: 'heap', value: heap, tone: 'purple' });
  board.push({ label: 'out', value: out.length ? out.join(' ') : 'empty', tone: 'green' });
  return { hint, marks, pointers, board };
}

const heapTree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 50, y: 14 },
    { id: '1', x: 26, y: 80 },
    { id: '2', x: 74, y: 80 },
  ],
  edges: [
    { from: '0', to: '1' },
    { from: '0', to: '2' },
  ],
};

/** Heap array of tickets like "1A" → slot labels, stream tones, hidden empty slots. */
function heap(items: string[]): Pick<GraphFrame, 'labels' | 'tones' | 'hide' | 'tags'> {
  const labels: Record<string, string> = {};
  const tones: Record<string, SpecTone> = {};
  const hide: string[] = [];
  ['0', '1', '2'].forEach((id, i) => {
    const item = items[i];
    if (item === undefined) hide.push(id);
    else {
      labels[id] = item;
      tones[id] = TONE[NAMES.indexOf(item.slice(-1))] ?? 'blue';
    }
  });
  return {
    labels,
    tones,
    ...(hide.length ? { hide } : {}),
    tags: items.length ? { '0': 'top' } : {},
  };
}

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-merge-k-sorted-streams-in-one',
  title: 'How Merge K Sorted Streams works',
  kicker: 'Three sorted conveyor belts, one small heap of fronts, one long sorted belt',
  steps: [
    {
      id: 'story',
      label: 'Three belts',
      title: 'Three belts, one sorted line',
      tone: 'teal',
      body: [
        'Three conveyor belts carry numbered boxes, each belt already in order: [[blue|A: 1 4 5]], [[orange|B: 1 3 4]], [[green|C: 2 6]].',
        'Pour them all onto **one** belt that is still in order, small to big. Every box must end up on it, even repeats.',
      ],
      note: 'A belt can also be empty. It just never gives a box.',
      scene: {
        kind: 'story',
        headline: 'Merge three sorted belts',
        props: [
          { icon: 'box', label: 'Belt A', sub: '1 4 5', tone: 'blue' },
          { icon: 'box', label: 'Belt B', sub: '1 3 4', tone: 'orange' },
          { icon: 'box', label: 'Belt C', sub: '2 6', tone: 'green' },
          { icon: 'roller', label: 'Big belt', sub: 'all 8, in order', tone: 'pink', badge: '8' },
        ],
        arrows: [
          { from: 0, to: 3, tone: 'faint' },
          { from: 1, to: 3, tone: 'faint' },
          { from: 2, to: 3, tone: 'faint' },
        ],
        footer: 'Only the front box of each belt can be grabbed.',
      },
    },
    {
      id: 'ideas',
      label: 'Three ideas',
      title: 'How to pick the next box?',
      tone: 'orange',
      body: [
        'Pile everything up and sort it? That works, but a stream may be huge, and we would ignore that each belt is **already** sorted.',
        'Look at every belt’s front each time? That is k looks per box. A [[purple|heap]] of the fronts finds the smallest in a few steps, even with 1,000 belts.',
      ],
      note: 'k is the number of belts. Here k = 3 and there are 8 boxes in all.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to merge',
        cards: [
          {
            title: 'Pile + sort',
            lines: ['dump all boxes', 'sort the pile', 'ignores the order'],
            value: 'N log N',
            tone: 'red',
            icon: 'shelf',
          },
          {
            title: 'Scan fronts',
            lines: ['look at all k', 'fronts each time', 'k looks per box'],
            value: 'N × k',
            tone: 'orange',
            icon: 'magnifier',
          },
          {
            title: 'Heap fronts',
            lines: ['smallest on top', 'pop it, add next', 'log k per box'],
            value: 'N log k',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'N = all boxes together, k = number of belts.',
      },
    },
    {
      id: 'fronts',
      label: 'Only the fronts',
      title: 'The smallest box is at a front',
      tone: 'purple',
      body: [
        'Each belt is sorted, so its smallest box is its **front** box. That means the smallest box of all is one of the [[purple|fronts]].',
        'Take it, and the belt it came from shows a new front. The race is always between just one box per belt.',
      ],
      note: 'The fronts are the only boxes we ever need to compare.',
      scene: {
        kind: 'array',
        headline: 'Belts A, B, C',
        rows: [
          { label: 'A', values: STREAMS[0] ?? [] },
          { label: 'B', values: STREAMS[1] ?? [] },
          { label: 'C', values: STREAMS[2] ?? [] },
        ],
        frames: [
          {
            hint: 'Every belt is sorted, small at the front, big at the back.',
          },
          {
            hint: 'The fronts are 1, 1 and 2. The smallest box of all must be one of them: a 1.',
            marks: [
              { row: 0, from: 0, tone: 'blue', style: 'ring' },
              { row: 1, from: 0, tone: 'orange', style: 'ring' },
              { row: 2, from: 0, tone: 'green', style: 'ring' },
            ],
            pointers: [
              { row: 0, at: 0, label: 'front', tone: 'blue' },
              { row: 1, at: 0, label: 'front', tone: 'orange' },
              { row: 2, at: 0, label: 'front', tone: 'green' },
            ],
            board: [{ label: 'smallest', value: '1', tone: 'purple' }],
          },
        ],
      },
    },
    {
      id: 'heap',
      label: 'A heap of fronts',
      title: 'Keep the fronts in a heap',
      tone: 'blue',
      body: [
        'Put the fronts in a small [[purple|heap]] with the smallest on top. Each one is a tag like **1A**: the number 1, from belt A.',
        'Pop the top onto the big belt, then push the next box from the **same** belt. The heap never holds more than one box per belt.',
      ],
      note: 'Two 1s: 1A went in first, and an equal number does not climb over it. So 1A pops first.',
      scene: {
        ...heapTree,
        headline: 'The heap of fronts, as a tiny tree',
        frames: [
          {
            hint: 'Seed: 1A, 1B, 2C go in. 1A is on top: nothing is smaller than it.',
            ...heap(['1A', '1B', '2C']),
            nodes: { '0': 'current' },
          },
          {
            hint: 'Pop 1A onto the big belt. 2C jumps to the top, then 1B is smaller: swap.',
            ...heap(['1B', '2C']),
            nodes: { '0': 'current' },
            board: [{ label: 'out', value: '1', tone: 'green' }],
          },
          {
            hint: 'Belt A’s next box, 4, joins the heap. 4 is bigger than 1B, so it stays below.',
            ...heap(['1B', '2C', '4A']),
            nodes: { '2': 'current' },
            board: [{ label: 'out', value: '1', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Run the belts',
      title: 'Pop the smallest, push its next',
      tone: 'green',
      body: [
        'Each frame is one pop. The [[pink|pink]] box just went onto the big belt. Ringed boxes are the fronts sitting in the heap.',
        'When a belt runs out, nothing is pushed for it. When the heap is empty, every box has moved.',
      ],
      note: 'The heap board lists the heap’s array in order: the first tag is the top.',
      scene: {
        kind: 'array',
        headline: 'Belts A, B, C',
        rows: [
          { label: 'A', values: STREAMS[0] ?? [] },
          { label: 'B', values: STREAMS[1] ?? [] },
          { label: 'C', values: STREAMS[2] ?? [] },
        ],
        frames: [
          walk(
            'Start: each belt’s first box goes in the heap: 1A, 1B, 2C.',
            [0, 0, 0],
            '1A 1B 2C',
            [],
          ),
          walk(
            'Pop 1A, the top. Belt A’s next box, 4, goes in the heap.',
            [1, 0, 0],
            '1B 2C 4A',
            [1],
            [0, 0],
          ),
          walk(
            'Pop 1B. Belt B’s next box, 3, goes in the heap.',
            [1, 1, 0],
            '2C 4A 3B',
            [1, 1],
            [1, 0],
          ),
          walk(
            'Pop 2C. Belt C’s next box, 6, goes in the heap.',
            [1, 1, 1],
            '3B 4A 6C',
            [1, 1, 2],
            [2, 0],
          ),
          walk(
            'Pop 3B. Belt B’s next box, 4, goes in.',
            [1, 2, 1],
            '4A 6C 4B',
            [1, 1, 2, 3],
            [1, 1],
          ),
          walk(
            'Two 4s: 4A was there first, so 4A pops. Belt A’s next, 5, goes in.',
            [2, 2, 1],
            '4B 6C 5A',
            [1, 1, 2, 3, 4],
            [0, 1],
          ),
          walk(
            'Pop 4B. Belt B is empty now, so nothing new goes in.',
            [2, 3, 1],
            '5A 6C',
            [1, 1, 2, 3, 4, 4],
            [1, 2],
          ),
          walk('Pop 5A. Belt A is empty too.', [3, 3, 1], '6C', [1, 1, 2, 3, 4, 4, 5], [0, 2]),
          {
            ...walk(
              'Pop 6C. Belt C is empty, the heap is empty: done.',
              [3, 3, 2],
              'empty',
              [1, 1, 2, 3, 4, 4, 5, 6],
              [2, 1],
            ),
            say: { text: '8 pops, and the heap never held more than 3 tags', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The big belt',
      title: 'One sorted belt',
      tone: 'pink',
      body: [
        'The big belt reads [[pink|1 1 2 3 4 4 5 6]]: all 8 boxes, small to big, repeats kept.',
        'The colours show where each box came from. The belts take turns, but never out of order.',
      ],
      note: 'Answer: [1, 1, 2, 3, 4, 4, 5, 6].',
      scene: {
        kind: 'array',
        headline: 'The merged belt',
        rows: [{ label: 'out', values: [1, 1, 2, 3, 4, 4, 5, 6] }],
        frames: [
          {
            hint: 'Blue came from A, orange from B, green from C.',
            marks: [
              { from: 0, tone: 'blue', style: 'fill' },
              { from: 1, tone: 'orange', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
              { from: 3, tone: 'orange', style: 'fill' },
              { from: 4, tone: 'blue', style: 'fill' },
              { from: 5, tone: 'orange', style: 'fill' },
              { from: 6, tone: 'blue', style: 'fill' },
              { from: 7, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'A gave', value: '1 4 5', tone: 'blue' },
              { label: 'B gave', value: '1 3 4', tone: 'orange' },
              { label: 'C gave', value: '2 6', tone: 'green' },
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
        'A streamItem is a tag like 4A: the number, which belt, and where on that belt. mergeHeap is the heap of fronts, written by hand: push climbs, popMin sinks.',
      ],
      note: 'The heap compares only val, so ties go to whoever is higher in the heap already.',
      scene: {
        kind: 'code',
        code: 'type streamItem struct {\n\tval    int\n\tstream int\n\tidx    int\n}\n\ntype mergeHeap struct {\n\titems []streamItem\n}\n\nfunc (h *mergeHeap) push(it streamItem) {\n\th.items = append(h.items, it)\n\ti := len(h.items) - 1\n\tfor i > 0 {\n\t\tp := (i - 1) / 2\n\t\tif h.items[p].val <= h.items[i].val {\n\t\t\tbreak\n\t\t}\n\t\th.items[p], h.items[i] = h.items[i], h.items[p]\n\t\ti = p\n\t}\n}\n\nfunc (h *mergeHeap) popMin() streamItem {\n\ttop := h.items[0]\n\tlast := h.items[len(h.items)-1]\n\th.items = h.items[:len(h.items)-1]\n\tif len(h.items) == 0 {\n\t\treturn top\n\t}\n\th.items[0] = last\n\ti := 0\n\tfor {\n\t\tl, r := 2*i+1, 2*i+2\n\t\tsmallest := i\n\t\tif l < len(h.items) && h.items[l].val < h.items[smallest].val {\n\t\t\tsmallest = l\n\t\t}\n\t\tif r < len(h.items) && h.items[r].val < h.items[smallest].val {\n\t\t\tsmallest = r\n\t\t}\n\t\tif smallest == i {\n\t\t\tbreak\n\t\t}\n\t\th.items[i], h.items[smallest] = h.items[smallest], h.items[i]\n\t\ti = smallest\n\t}\n\treturn top\n}\n\nfunc mergeKSortedStreamsInOne(streams [][]int) []int {\n\th := &mergeHeap{}\n\tfor si, s := range streams {\n\t\tif len(s) > 0 {\n\t\t\th.push(streamItem{val: s[0], stream: si, idx: 0})\n\t\t}\n\t}\n\tout := []int{}\n\tfor len(h.items) > 0 {\n\t\tit := h.popMin()\n\t\tout = append(out, it.val)\n\t\tnext := it.idx + 1\n\t\tif next < len(streams[it.stream]) {\n\t\t\th.push(streamItem{val: streams[it.stream][next], stream: it.stream, idx: next})\n\t\t}\n\t}\n\treturn out\n}\n',
        notes: [
          {
            match: 'stream int',
            note: 'which belt the box came from',
            tone: 'blue',
            role: 'setup',
            why: 'After popping a box we must know which belt to take the next box from.',
          },
          {
            match: 'idx    int',
            note: 'its spot on that belt',
            tone: 'blue',
            role: 'setup',
            why: "The spot tells us where that belt's next box is: idx + 1.",
          },
          {
            match: 'h.items = append(h.items, it)',
            note: 'the box lands at the heap bottom',
            tone: 'purple',
            role: 'push',
            why: 'A heap fills row by row, so the next free spot is the end of the slice.',
          },
          {
            match: 'i := len(h.items) - 1',
            note: 'climb from that spot',
            tone: 'purple',
            role: 'setup',
            why: 'A small box must climb so the smallest front ends on top.',
          },
          {
            match: 'for i > 0 {',
            note: 'climb until the top',
            tone: 'purple',
            role: 'loop',
            why: 'The heap holds at most k fronts, so a climb is at most log k steps.',
          },
          {
            match: 'p := (i - 1) / 2',
            note: 'the parent spot',
            tone: 'purple',
            role: 'lookup',
            why: "In a slice heap, spot i's parent sits at (i − 1) ÷ 2.",
          },
          {
            match: 'if h.items[p].val <= h.items[i].val',
            note: 'equal? stop: the first 1 keeps the top',
            tone: 'orange',
            role: 'compare',
            why: 'The parent is not bigger, so the rule "smallest on top" already holds — 1B stays under 1A.',
          },
          {
            match: 'break',
            note: 'settled',
            tone: 'purple',
            role: 'guard',
            why: 'Nothing above can be bigger, so the climb is over.',
          },
          {
            match: 'h.items[p], h.items[i] = h.items[i], h.items[p]',
            note: 'swap up past a bigger parent',
            tone: 'purple',
            role: 'move',
            why: 'A smaller box moves up so the top stays the smallest front.',
          },
          {
            match: 'i = p',
            note: 'up one row',
            tone: 'purple',
            role: 'move',
            why: 'Keep checking from the new spot.',
          },
          {
            match: 'top := h.items[0]',
            note: 'the smallest front',
            tone: 'pink',
            role: 'lookup',
            why: 'The top of the heap is the smallest box any belt can offer right now.',
          },
          {
            match: 'last := h.items[len(h.items)-1]',
            note: 'grab the last spot',
            tone: 'purple',
            role: 'lookup',
            why: 'The last box fills the hole at the top so the tree stays packed.',
          },
          {
            match: 'h.items = h.items[:len(h.items)-1]',
            note: 'shrink the heap',
            tone: 'purple',
            role: 'pop',
            why: 'The last box was saved, so the slice drops it.',
          },
          {
            match: 'if len(h.items) == 0',
            note: 'that was the only box?',
            tone: 'purple',
            role: 'guard',
            why: 'Nothing left to sink, so hand the top straight back.',
          },
          {
            match: 'h.items[0] = last',
            note: 'last box jumps to the top',
            tone: 'purple',
            role: 'store',
            why: 'It is likely too big for the top, so it must sink.',
          },
          {
            match: 'i := 0',
            note: 'sink from the top',
            tone: 'purple',
            role: 'setup',
            why: 'Only the top can break the heap rule now.',
          },
          {
            match: 'l, r := 2*i+1, 2*i+2',
            note: 'the two children',
            tone: 'purple',
            role: 'lookup',
            why: "Spot i's children sit at 2i + 1 and 2i + 2.",
          },
          {
            match: 'smallest := i',
            note: 'assume it belongs here',
            tone: 'purple',
            role: 'setup',
            why: 'Then check if a smaller child should rise instead.',
          },
          {
            match: 'if l < len(h.items) && h.items[l].val < h.items[smallest].val',
            note: 'left child smaller?',
            tone: 'purple',
            role: 'compare',
            why: 'Bounds first: a child must exist before it is compared.',
          },
          {
            match: 'smallest = l',
            note: 'left is smaller',
            tone: 'purple',
            role: 'update',
            why: 'The smaller child should move up.',
          },
          {
            match: 'if r < len(h.items) && h.items[r].val < h.items[smallest].val',
            note: 'right child smaller still?',
            tone: 'purple',
            role: 'compare',
            why: 'This picks the smaller of the two children — after 1A pops, 1B beats 2C.',
          },
          {
            match: 'smallest = r',
            note: 'right wins',
            tone: 'purple',
            role: 'update',
            why: 'smallest now points at the child to swap with.',
          },
          {
            match: 'if smallest == i',
            note: 'no smaller child?',
            tone: 'purple',
            role: 'compare',
            why: 'The rule holds, so sinking stops.',
          },
          {
            match: 'break',
            note: 'settled',
            tone: 'purple',
            role: 'guard',
            why: 'The heap is in order again.',
          },
          {
            match: 'h.items[i], h.items[smallest] = h.items[smallest], h.items[i]',
            note: 'swap down with the smaller child',
            tone: 'purple',
            role: 'move',
            why: 'The smaller box rises, the big one sinks one row.',
          },
          {
            match: 'i = smallest',
            note: 'down one row',
            tone: 'purple',
            role: 'move',
            why: 'Keep sinking — at most log k rows.',
          },
          {
            match: 'h := &mergeHeap{}',
            note: 'an empty heap of fronts',
            tone: 'purple',
            role: 'setup',
            why: 'The heap will only ever hold one box per belt — k boxes, not all N.',
          },
          {
            match: 'for si, s := range streams',
            note: 'seed: each belt’s front',
            tone: 'purple',
            role: 'loop',
            why: 'The smallest box of all must be one of the fronts, so every front starts in the heap.',
          },
          {
            match: 'if len(s) > 0',
            note: 'an empty belt gives nothing',
            tone: 'teal',
            role: 'guard',
            why: 'An empty belt has no front box; reading s[0] would crash.',
          },
          {
            match: 'h.push(streamItem{val: s[0], stream: si, idx: 0})',
            note: "push this belt's first box",
            tone: 'purple',
            role: 'push',
            why: 'Seeding 1A, 1B, 2C — each tagged with its belt and spot 0.',
          },
          {
            match: 'out := []int{}',
            note: 'the big belt, empty',
            tone: 'green',
            role: 'setup',
            why: 'An empty (not nil) slice gives a clean [] when every belt is empty.',
          },
          {
            match: 'for len(h.items) > 0',
            note: 'until every front is used',
            tone: 'purple',
            role: 'loop',
            why: 'Each pass moves exactly one box to the big belt, so it runs N times.',
          },
          {
            match: 'it := h.popMin()',
            note: 'pop the smallest front',
            tone: 'pink',
            role: 'pop',
            why: 'The top is the smallest box still waiting anywhere, so it is next in sorted order.',
          },
          {
            match: 'out = append(out, it.val)',
            note: 'onto the big belt',
            tone: 'green',
            role: 'push',
            why: 'Boxes leave the heap in sorted order: 1, 1, 2, 3, 4, 4, 5, 6.',
          },
          {
            match: 'next := it.idx + 1',
            note: 'the spot behind it on its belt',
            tone: 'blue',
            role: 'move',
            why: 'Only that belt lost its front, so only that belt needs a new front.',
          },
          {
            match: 'if next < len(streams[it.stream])',
            note: 'same belt has more? push its next',
            tone: 'purple',
            role: 'compare',
            why: 'When C hands over 6, its belt is empty, so nothing new joins the heap.',
          },
          {
            match: 'h.push(streamItem{val: streams[it.stream][next]',
            note: "the belt's new front joins the heap",
            tone: 'purple',
            role: 'push',
            why: 'Keeping one box per belt in the heap means the top is always the true smallest.',
          },
          {
            match: 'for {',
            note: 'sink until the box settles',
            tone: 'purple',
            role: 'loop',
            why: 'How far the moved box sinks is not known up front, so the loop runs until a break — at most log k rows.',
          },
          {
            match: 'return top',
            note: 'the only box: hand it back',
            tone: 'purple',
            role: 'result',
            why: 'The heap is now empty, so there is nothing to sink.',
          },
          {
            match: 'return top',
            note: 'the smallest front, handed out',
            tone: 'pink',
            role: 'result',
            why: 'The heap is in order again before the box leaves, so the next pop is right too.',
          },
          {
            match: 'return out',
            note: '1 1 2 3 4 4 5 6',
            tone: 'green',
            role: 'result',
            why: 'Every box passed through the heap once: N pops of O(log k) each.',
          },
        ],
        cost: {
          time: 'O(N log k): N boxes, each one push and one pop',
          space: 'O(k) for the heap, plus the N-box answer',
        },
      },
    },
  ],
};

export default spec;
