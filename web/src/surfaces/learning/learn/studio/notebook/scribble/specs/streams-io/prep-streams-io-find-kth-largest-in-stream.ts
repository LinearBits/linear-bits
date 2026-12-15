import type { GraphFrame, GraphScene, ScribbleSpec, SpecBoardChip } from '../../spec/scribbleSpec';

/*
 * Example (the classic one): k = 3, nums = [4, 5, 8, 2], then add 3, 5, 10, 9, 4
 *   → 4, 5, 5, 8, 8.
 * Go reference, instrumented (heap array after each move):
 *   build: push 4 [4] · push 5 [4 5] · push 8 [4 5 8] · push 2 [4 5 8 2]
 *          → up [4 2 8 5] → up [2 4 8 5] · pop 2, last to root [5 4 8] → down [4 5 8]
 *   add 3:  [4 5 8 3] → up [4 3 8 5] → up [3 4 8 5] · pop 3 [5 4 8] → down [4 5 8] → 4
 *   add 5:  [4 5 8 5] (no climb) · pop 4 [5 5 8] (no sink) → 5
 *   add 10: [5 5 8 10] (no climb) · pop 5 [10 5 8] → down [5 10 8] → 5
 *   add 9:  [5 10 8 9] → up [5 9 8 10] · pop 5 [10 9 8] → down [8 9 10] → 8
 *   add 4:  [8 9 10 4] → up [8 4 10 9] → up [4 8 10 9] · pop 4 [9 8 10] → down [8 9 10] → 8
 * The catalog Python (heapq) gives the same answers. Node ids are heap slots 0–3;
 * slot 3 only exists for a moment, between a push and the pop.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 50, y: 10 },
    { id: '1', x: 30, y: 50 },
    { id: '2', x: 70, y: 50 },
    { id: '3', x: 18, y: 90 },
  ],
  edges: [
    { from: '0', to: '1' },
    { from: '0', to: '2' },
    { from: '1', to: '3' },
  ],
};

const SLOTS = ['0', '1', '2', '3'];

/** The heap array as the tree (empty slots hidden) and as the `heap` strip. */
function show(
  a: number[],
  extra: Pick<GraphFrame, 'nodes' | 'tones' | 'edges'> = {},
): Pick<GraphFrame, 'labels' | 'tags' | 'hide' | 'strip' | 'nodes' | 'tones' | 'edges'> {
  const hide = SLOTS.filter((_, i) => i >= a.length);
  const tags: Record<string, string> = a.length ? { '0': 'top' } : {};
  if (a.length === 4) tags['3'] = 'extra';
  return {
    labels: Object.fromEntries(a.map((v, i) => [String(i), String(v)])),
    tags,
    ...(hide.length ? { hide } : {}),
    strip: { label: 'heap', items: a.map(String) },
    nodes: extra.nodes ?? {},
    tones: extra.tones ?? {},
    edges: extra.edges ?? [],
  };
}

const call = (v: number): SpecBoardChip => ({ label: 'call', value: `add(${v})`, tone: 'green' });
const gives = (v: number): SpecBoardChip => ({ label: 'gives', value: String(v), tone: 'pink' });

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-find-kth-largest-in-stream',
  title: 'How Kth Largest in a Stream works',
  kicker: 'A trophy shelf for the top 3 scores, and the bronze that guards the door',
  steps: [
    {
      id: 'story',
      label: 'The bronze score',
      title: 'Who holds the bronze?',
      tone: 'teal',
      body: [
        'A game keeps a score board. Scores [[teal|4, 5, 8, 2]] are already in. Then new scores arrive one at a time: 3, 5, 10, 9, 4.',
        'After every new score, say the **3rd best** score so far. That is the bronze medal. Equal scores count as two different players.',
      ],
      note: 'Here k = 3, so we want the 3rd largest. The same idea works for any k.',
      scene: {
        kind: 'story',
        headline: 'A new score, then: who has bronze?',
        props: [
          { icon: 'person', label: 'Players', sub: 'new scores arrive', tone: 'pink' },
          {
            icon: 'trophy',
            label: 'Top 3 shelf',
            sub: 'gold silver bronze',
            tone: 'teal',
            badge: 'k = 3',
          },
          { icon: 'flag', label: 'Bronze score', sub: 'said after each', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'new score', tone: 'faint' },
          { from: 1, to: 2, label: 'shout', tone: 'faint', dashed: true },
        ],
        footer: 'Scores 4 5 8 2 to start, then 3 5 10 9 4.',
      },
    },
    {
      id: 'buttons',
      label: 'The machine',
      title: 'A machine with one button',
      tone: 'blue',
      body: [
        'First you build the machine: tell it [[blue|k]] and the starting scores. In Go, findKthLargestInStream(3, nums) builds it and hands back its button.',
        'The button is [[green|add(val)]]: feed it one new score, and it answers with the 3rd largest of everything seen so far.',
      ],
      note: 'The button is pressed again and again, so it must stay fast after a million scores.',
      scene: {
        kind: 'cards',
        headline: 'Build it once, then press the button',
        cards: [
          {
            title: 'build(3, nums)',
            lines: ['k = 3', 'starting scores 4 5 8 2', 'hands back add'],
            tone: 'blue',
            icon: 'box',
          },
          {
            title: 'add(val)',
            lines: ['take one new score', 'answer: the 3rd largest', 'of all scores so far'],
            tone: 'green',
            icon: 'trophy',
          },
        ],
        footer: 'Five presses: add 3, 5, 10, 9, 4.',
      },
    },
    {
      id: 'slow-way',
      label: 'The slow way',
      title: 'Sort everything, every time?',
      tone: 'red',
      body: [
        'Easy idea: keep every score, sort the whole pile after each new one, and read the 3rd from the top.',
        'But the pile only grows. After a million scores, every press sorts a million numbers — just to read **one** of them.',
      ],
      note: 'Scores below the bronze can never win a medal again: a new score only pushes the medals up.',
      scene: {
        kind: 'growth',
        headline: 'Scores sorted on each press',
        rows: [
          { left: '9 scores', right: 'sort 9' },
          { left: '1,000 scores', right: 'sort 1,000' },
          { left: '1 million', right: 'sort 1 million' },
        ],
        mood: 'worried',
        footer: 'We only care about the top 3. Throw the rest away?',
      },
    },
    {
      id: 'key-idea',
      label: 'Smallest on top',
      title: 'Keep 3 scores, weakest on top',
      tone: 'purple',
      body: [
        'Keep only the [[purple|3 best]] scores. The weakest of them is the bronze, so it is the answer — and it is also the one that gets kicked out when someone beats it.',
        'So keep the 3 in a **heap** with the smallest on top: each spot is never bigger than the spots below it.',
      ],
      note: 'Smallest on top sounds backwards for “largest”, but the top is the door: the weakest of the best guards it.',
      scene: {
        kind: 'cards',
        headline: 'Which score should sit on top?',
        cards: [
          {
            title: 'Biggest on top',
            lines: ['gold is easy to see', 'bronze is buried', 'who leaves? hard to tell'],
            value: '10',
            tone: 'red',
            icon: 'crown',
          },
          {
            title: 'Smallest on top',
            lines: ['bronze sits on top', 'it is the answer', 'and the one to kick out'],
            value: 'bronze',
            tone: 'green',
            icon: 'trophy',
            wins: true,
          },
        ],
        footer: 'Push the new score in. More than 3? Pop the top.',
      },
    },
    {
      id: 'build',
      label: 'Build the shelf',
      title: 'Building with 4, 5, 8, 2',
      tone: 'orange',
      body: [
        'Each starting score goes in at the bottom and [[orange|climbs]] while it is smaller than the spot above it. Whenever the heap holds more than 3, the top is popped off.',
        'Popping: the last spot jumps to the top, then **sinks** while a spot below it is smaller.',
      ],
      note: 'The strip shows the same heap as a row: spot 0 is the top, spots 1 and 2 hang under it.',
      scene: {
        ...tree,
        headline: 'build(3, [4, 5, 8, 2])',
        frames: [
          {
            hint: 'The heap starts empty. 4 goes in first, so it sits on top.',
            ...show([4], { nodes: { '0': 'current' } }),
          },
          {
            hint: '5 and 8 go in under the 4. Both are bigger than 4, so no climbing.',
            ...show([4, 5, 8], { nodes: { '1': 'current', '2': 'current' } }),
          },
          {
            hint: '2 goes in at the bottom, the extra 4th spot. The heap now holds 4 scores.',
            ...show([4, 5, 8, 2], { nodes: { '3': 'current' }, tones: { '3': 'orange' } }),
          },
          {
            hint: '2 is smaller than 5 above it → swap. Smaller than 4 → swap. 2 is on top.',
            ...show([2, 4, 8, 5], {
              nodes: { '0': 'current' },
              tones: { '0': 'orange' },
              edges: [
                { from: '1', to: '3', tone: 'orange' },
                { from: '0', to: '1', tone: 'orange' },
              ],
            }),
          },
          {
            hint: 'More than 3, so pop the top: 2 is out. The last spot, 5, jumps to the top.',
            ...show([5, 4, 8], { nodes: { '0': 'current' }, tones: { '0': 'red' } }),
            board: [{ label: 'popped', value: '2', tone: 'red' }],
          },
          {
            hint: '5 sinks: 4 below it is smaller → swap. Done: 4, 5, 8 with 4 on top.',
            ...show([4, 5, 8], {
              nodes: { '0': 'current' },
              tones: { '0': 'green' },
              edges: [{ from: '0', to: '1', tone: 'orange' }],
            }),
            board: [{ label: 'bronze', value: '4', tone: 'green' }],
            say: { text: 'the top 3 so far are 8, 5, 4 — bronze is 4', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Press add',
      title: 'Five presses of add',
      tone: 'green',
      body: [
        'Every press does the same two moves: [[green|push]] the new score in, then, with 4 scores, [[red|pop]] the top. What is left on top is the answer.',
        'Watch a strong score kick out the bronze, and a weak score get pushed in and straight back out.',
      ],
      note: 'The heap never holds more than 4 scores, for a moment. That is why each press stays fast.',
      scene: {
        ...tree,
        headline: 'Heap 4, 5, 8 — then add 3, 5, 10, 9, 4',
        frames: [
          {
            hint: 'Start: the shelf holds 4, 5, 8 with the bronze, 4, on top.',
            ...show([4, 5, 8], { nodes: { '0': 'current' } }),
          },
          {
            hint: '3 goes in at the bottom and climbs past 5 and past 4. It is on top.',
            ...show([3, 4, 8, 5], { nodes: { '0': 'current' }, tones: { '0': 'orange' } }),
            board: [call(3)],
          },
          {
            hint: 'Pop the top: 3 is out. 5 jumps up and sinks below 4. Bronze is still 4.',
            ...show([4, 5, 8], { nodes: { '0': 'current' }, tones: { '0': 'green' } }),
            board: [call(3), gives(4), { label: 'popped', value: '3', tone: 'red' }],
          },
          {
            hint: '5 goes in under the 5. Not smaller than its parent, so it stays put.',
            ...show([4, 5, 8, 5], { nodes: { '3': 'current' }, tones: { '3': 'orange' } }),
            board: [call(5)],
          },
          {
            hint: 'Pop 4: it lost its medal. The last 5 jumps to the top; nothing below is smaller.',
            ...show([5, 5, 8], { nodes: { '0': 'current' }, tones: { '0': 'green' } }),
            board: [call(5), gives(5), { label: 'popped', value: '4', tone: 'red' }],
          },
          {
            hint: '10 goes in at the bottom. Bigger than 5 above it, so no climbing.',
            ...show([5, 5, 8, 10], { nodes: { '3': 'current' }, tones: { '3': 'orange' } }),
            board: [call(10)],
          },
          {
            hint: 'Pop a 5. 10 jumps up and sinks below the other 5. Bronze: 5.',
            ...show([5, 10, 8], { nodes: { '0': 'current' }, tones: { '0': 'green' } }),
            board: [call(10), gives(5), { label: 'popped', value: '5', tone: 'red' }],
          },
          {
            hint: '9 goes in and climbs past 10. It stops under 5, which is smaller.',
            ...show([5, 9, 8, 10], { nodes: { '1': 'current' }, tones: { '1': 'orange' } }),
            board: [call(9)],
          },
          {
            hint: 'Pop 5. 10 jumps up and sinks below 8, the smaller child. Bronze: 8.',
            ...show([8, 9, 10], { nodes: { '0': 'current' }, tones: { '0': 'green' } }),
            board: [call(9), gives(8), { label: 'popped', value: '5', tone: 'red' }],
          },
          {
            hint: '4 goes in, climbs past 9, then past 8. The weakest score is on top.',
            ...show([4, 8, 10, 9], { nodes: { '0': 'current' }, tones: { '0': 'orange' } }),
            board: [call(4)],
          },
          {
            hint: 'Pop 4: straight back out. 9 jumps up and sinks below 8. Bronze stays 8.',
            ...show([8, 9, 10], { nodes: { '0': 'current' }, tones: { '0': 'green' } }),
            board: [call(4), gives(8), { label: 'popped', value: '4', tone: 'red' }],
            say: { text: 'answers: 4, 5, 5, 8, 8', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What add said each time',
      tone: 'pink',
      body: [
        'Five presses, five bronzes: [[pink|4, 5, 5, 8, 8]].',
        'Check the last one: all scores are 4 5 8 2 3 5 10 9 4. The best three are 10, 9, 8, so the 3rd largest is 8.',
      ],
      note: 'The two 5s count as two players: after add(5), the top 3 is 8, 5, 5.',
      scene: {
        kind: 'array',
        headline: 'Each new score and the bronze after it',
        showIndex: false,
        rows: [
          { label: 'add', values: [3, 5, 10, 9, 4] },
          { label: 'gives', values: [4, 5, 5, 8, 8] },
        ],
        frames: [
          {
            hint: 'Ringed: presses where the new score kicked the old bronze out.',
            marks: [
              { row: 1, from: 0, to: 4, tone: 'pink', style: 'fill' },
              { row: 0, from: 1, to: 3, tone: 'green', style: 'ring' },
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 4, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'crossed', value: 'pushed straight out' },
              { label: 'ringed', value: 'won a medal', tone: 'green' },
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
        'kthHeap is the shelf, written by hand: push climbs, popMin sinks. findKthLargestInStream builds the shelf from nums and hands back the add button as a function.',
      ],
      note: 'h.vals[0] is the top of the heap: the bronze.',
      scene: {
        kind: 'code',
        code: 'type kthHeap struct {\n\tvals []int\n}\n\nfunc (h *kthHeap) push(v int) {\n\th.vals = append(h.vals, v)\n\ti := len(h.vals) - 1\n\tfor i > 0 {\n\t\tp := (i - 1) / 2\n\t\tif h.vals[p] <= h.vals[i] {\n\t\t\tbreak\n\t\t}\n\t\th.vals[p], h.vals[i] = h.vals[i], h.vals[p]\n\t\ti = p\n\t}\n}\n\nfunc (h *kthHeap) popMin() int {\n\ttop := h.vals[0]\n\tlast := h.vals[len(h.vals)-1]\n\th.vals = h.vals[:len(h.vals)-1]\n\tif len(h.vals) == 0 {\n\t\treturn top\n\t}\n\th.vals[0] = last\n\ti := 0\n\tfor {\n\t\tl, r := 2*i+1, 2*i+2\n\t\tsmallest := i\n\t\tif l < len(h.vals) && h.vals[l] < h.vals[smallest] {\n\t\t\tsmallest = l\n\t\t}\n\t\tif r < len(h.vals) && h.vals[r] < h.vals[smallest] {\n\t\t\tsmallest = r\n\t\t}\n\t\tif smallest == i {\n\t\t\tbreak\n\t\t}\n\t\th.vals[i], h.vals[smallest] = h.vals[smallest], h.vals[i]\n\t\ti = smallest\n\t}\n\treturn top\n}\n\nfunc findKthLargestInStream(k int, nums []int) func(int) int {\n\th := &kthHeap{}\n\tfor _, v := range nums {\n\t\th.push(v)\n\t\tif len(h.vals) > k {\n\t\t\th.popMin()\n\t\t}\n\t}\n\treturn func(v int) int {\n\t\th.push(v)\n\t\tif len(h.vals) > k {\n\t\t\th.popMin()\n\t\t}\n\t\treturn h.vals[0]\n\t}\n}\n',
        notes: [
          {
            match: 'h.vals = append(h.vals, v)',
            note: 'new score lands in the bottom spot',
            tone: 'orange',
            role: 'push',
            why: 'A heap is filled row by row, so the next free spot is always the end of the slice.',
          },
          {
            match: 'i := len(h.vals) - 1',
            note: 'start climbing from that spot',
            tone: 'orange',
            role: 'setup',
            why: 'The new score may be smaller than its parents, so it has to climb from where it landed.',
          },
          {
            match: 'for i > 0 {',
            note: 'climb until the top',
            tone: 'orange',
            role: 'loop',
            why: 'Spot 0 has no parent, so climbing ends there at the latest — at most log k steps.',
          },
          {
            match: 'p := (i - 1) / 2',
            note: 'the parent spot',
            tone: 'orange',
            role: 'lookup',
            why: "In a slice heap, spot i's parent is always (i − 1) ÷ 2 — no pointers needed.",
          },
          {
            match: 'if h.vals[p] <= h.vals[i]',
            note: 'parent not bigger? stop climbing',
            tone: 'orange',
            role: 'compare',
            why: 'The rule is "every parent ≤ its children"; once that holds, the smallest stays on top.',
          },
          {
            match: 'break',
            note: 'settled in place',
            tone: 'orange',
            role: 'guard',
            why: 'Nothing above can be bigger than the parent, so the climb is done.',
          },
          {
            match: 'h.vals[p], h.vals[i] = h.vals[i], h.vals[p]',
            note: 'swap with the bigger parent',
            tone: 'orange',
            role: 'move',
            why: 'When 3 arrives it is smaller than 5 and 4, so it swaps up past both.',
          },
          {
            match: 'i = p',
            note: 'go up one row',
            tone: 'orange',
            role: 'move',
            why: 'Keep checking from the new spot until the new score is no smaller than its parent.',
          },
          {
            match: 'top := h.vals[0]',
            note: 'the weakest score, on top',
            tone: 'red',
            role: 'lookup',
            why: 'The top is the smallest of the shelf — exactly the one to kick out.',
          },
          {
            match: 'last := h.vals[len(h.vals)-1]',
            note: 'grab the last spot',
            tone: 'red',
            role: 'lookup',
            why: 'Removing the top leaves a hole; the last spot fills it so the tree stays packed.',
          },
          {
            match: 'h.vals = h.vals[:len(h.vals)-1]',
            note: 'shrink the shelf by one',
            tone: 'red',
            role: 'pop',
            why: 'The last spot has been saved, so the slice can drop it.',
          },
          {
            match: 'if len(h.vals) == 0',
            note: 'that was the only score?',
            tone: 'red',
            role: 'guard',
            why: 'With nothing left there is no hole to fill and nothing to sink.',
          },
          {
            match: 'h.vals[0] = last',
            note: 'pop: the last spot jumps to the top',
            tone: 'red',
            role: 'store',
            why: 'The moved score is likely too big for the top, so it must now sink down.',
          },
          {
            match: 'i := 0',
            note: 'start sinking from the top',
            tone: 'orange',
            role: 'setup',
            why: 'The only spot that can break the heap rule now is the top.',
          },
          {
            match: 'l, r := 2*i+1, 2*i+2',
            note: 'the two children spots',
            tone: 'orange',
            role: 'lookup',
            why: "Spot i's children sit at 2i + 1 and 2i + 2 in the slice.",
          },
          {
            match: 'smallest := i',
            note: 'sink toward the smaller child',
            tone: 'orange',
            role: 'setup',
            why: 'Assume the score is fine where it is, then check whether a child is smaller.',
          },
          {
            match: 'if l < len(h.vals) && h.vals[l] < h.vals[smallest]',
            note: 'left child smaller?',
            tone: 'orange',
            role: 'compare',
            why: 'The child must exist before we compare it, so the bounds check comes first.',
          },
          {
            match: 'smallest = l',
            note: 'left is the smaller one so far',
            tone: 'orange',
            role: 'update',
            why: 'Swapping with the smaller child keeps the smallest score on top.',
          },
          {
            match: 'if r < len(h.vals) && h.vals[r] < h.vals[smallest]',
            note: 'right child smaller still?',
            tone: 'orange',
            role: 'compare',
            why: 'Comparing against the current smallest picks the smaller of the two children.',
          },
          {
            match: 'smallest = r',
            note: 'right wins',
            tone: 'orange',
            role: 'update',
            why: 'Now smallest points at the child that should move up.',
          },
          {
            match: 'if smallest == i',
            note: 'no smaller child?',
            tone: 'orange',
            role: 'compare',
            why: 'Both children are at least as big, so the heap rule holds and sinking stops.',
          },
          {
            match: 'break',
            note: 'settled',
            tone: 'orange',
            role: 'guard',
            why: 'The score has found its row; the shelf is a heap again.',
          },
          {
            match: 'h.vals[i], h.vals[smallest] = h.vals[smallest], h.vals[i]',
            note: 'swap down with the smaller child',
            tone: 'orange',
            role: 'move',
            why: 'The smaller child moves up, the big score moves down one row.',
          },
          {
            match: 'i = smallest',
            note: 'go down one row',
            tone: 'orange',
            role: 'move',
            why: 'Keep sinking from the new spot — at most log k rows.',
          },
          {
            match: 'return top',
            note: 'only score: hand it straight back',
            tone: 'red',
            role: 'result',
            why: 'With one score there is no hole to fill and nothing to sink, so the old top returns at once.',
          },
          {
            match: 'h := &kthHeap{}',
            note: 'an empty top-3 shelf',
            tone: 'teal',
            role: 'setup',
            why: 'The shelf will only ever hold the k biggest scores seen so far.',
          },
          {
            match: 'for _, v := range nums',
            note: 'build the shelf from 4 5 8 2',
            tone: 'blue',
            role: 'loop',
            why: 'Starting scores go in exactly like later ones, so build reuses push and pop.',
          },
          {
            match: 'h.push(v)',
            note: 'put the score on the shelf',
            tone: 'blue',
            role: 'push',
            why: 'Push first, then trim: this keeps the code the same for every score.',
          },
          {
            match: 'if len(h.vals) > k',
            note: 'more than 3? the weakest goes',
            tone: 'red',
            role: 'compare',
            why: 'Only the top 3 matter; the smallest one cannot be bronze ever again, so 2 is thrown out.',
          },
          {
            match: 'h.popMin()',
            note: 'kick out the smallest',
            tone: 'red',
            role: 'pop',
            why: 'After this the shelf holds 4, 5, 8 and the top is the bronze.',
          },
          {
            match: 'return func(v int) int',
            note: 'the add button',
            tone: 'green',
            role: 'result',
            why: 'The returned function keeps the shelf inside it, so each press sees the scores so far.',
          },
          {
            match: 'h.push(v)',
            note: 'the new score joins the shelf',
            tone: 'green',
            role: 'push',
            why: 'Even a tiny score like 3 goes in first; the trim decides if it stays.',
          },
          {
            match: 'if len(h.vals) > k',
            note: '4 on the shelf? trim it',
            tone: 'red',
            role: 'compare',
            why: 'After a push the shelf can hold k + 1 for a moment; the extra one must leave.',
          },
          {
            match: 'h.popMin()',
            note: 'the weakest leaves',
            tone: 'red',
            role: 'pop',
            why: 'Adding 3 pushes 3 straight back out; adding 5 kicks out the old bronze 4.',
          },
          {
            match: 'return h.vals[0]',
            note: 'the top is the 3rd largest',
            tone: 'pink',
            role: 'result',
            why: 'Smallest of the top 3 is the bronze — the answer read in one look: 4, 5, 5, 8, 8.',
          },
          {
            match: 'for {',
            note: 'sink until the score settles',
            tone: 'orange',
            role: 'loop',
            why: 'How far the moved score sinks is not known up front, so the loop runs until a break — at most log k rows.',
          },
          {
            match: 'return top',
            note: 'hand back the kicked-out score',
            tone: 'red',
            role: 'result',
            why: 'The callers here ignore it, but returning the removed score makes popMin a real pop.',
          },
        ],
        cost: {
          time: 'O(log k) per add: a few climbs and sinks',
          space: 'O(k): the shelf holds k scores, plus one for a moment',
        },
      },
    },
  ],
};

export default spec;
