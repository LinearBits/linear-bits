import type { ArrayFrame, ScribbleSpec, SpecBoardChip } from '../../../spec/scribbleSpec';

/*
 * Example (the main explainer's): k = 3, nums = [4, 5, 8, 2], then add 3, 5, 10, 9, 4
 *   → 4, 5, 5, 8, 8.
 * Instrumented Go (sort.Search peeks; the shelf after each move):
 *   build: copy [4 5 8 2] → sort best first [8 5 4 2] → keep 3 [8 5 4]
 *   add 3:  peek 1 (5 ≤ 3 no), peek 2 (4 ≤ 3 no) → spot 3 · [8 5 4 3] · cut → [8 5 4] → 4
 *   add 5:  peek 1 (5 ≤ 5 yes), peek 0 (8 ≤ 5 no) → spot 1 · slide → [8 5 5 4]
 *           · place 5 → [8 5 5 4] · cut → [8 5 5] → 5
 *   add 10: peek 1 (yes), peek 0 (8 ≤ 10 yes) → spot 0 · slide → [8 8 5 5]
 *           · place → [10 8 5 5] · cut → [10 8 5] → 5
 *   add 9:  peek 1 (8 ≤ 9 yes), peek 0 (10 ≤ 9 no) → spot 1 · slide → [10 8 8 5]
 *           · place → [10 9 8 5] · cut → [10 9 8] → 8
 *   add 4:  peek 1 (9 ≤ 4 no), peek 2 (8 ≤ 4 no) → spot 3 · [10 9 8 4] · cut → [10 9 8] → 8
 * Go puts a tied score before the old one (first slot ≤ the new score); the Python
 * version puts it after. The shelf looks the same either way.
 */

const _ = '';

const call = (v: number): SpecBoardChip => ({ label: 'call', value: `add(${v})`, tone: 'green' });
const gives = (v: number): SpecBoardChip => ({ label: 'gives', value: String(v), tone: 'pink' });
const spot = (s: number): SpecBoardChip => ({ label: 'spot', value: `slot ${s}`, tone: 'orange' });
const peek = (text: string): SpecBoardChip => ({ label: 'peek', value: text, tone: 'purple' });

/** The bronze: the last filled slot. */
const last = (at: number): NonNullable<ArrayFrame['pointers']>[number] => ({
  at,
  label: 'last',
  tone: 'pink',
});

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-find-kth-largest-in-stream',
  solution: {
    approachId: 'descending-sorted-buffer',
    label: 'Descending sorted buffer',
    file: 'variants/descending-sorted-buffer.go',
  },
  title: 'Kth Largest with a sorted shelf',
  kicker: 'Keep the top 3 in a row, best first; each new score slides into its place',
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
        footer: 'This time the shelf is a row: gold, silver, bronze.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A heap, or a row in order?',
      tone: 'pink',
      body: [
        'The main way keeps the top 3 in a **heap** with the weakest on top: a new score climbs, the top pops off.',
        'This way keeps them in a plain [[green|row, best first]]. A new score finds its place by halving the row, the weaker scores [[blue|slide right]] to make room, and the last one falls off. The bronze is always the last slot.',
      ],
      note: 'Sliding can move all k scores, while a heap only climbs about log k steps. For k = 3 that hardly matters; for a big k it does.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to keep the top 3',
        cards: [
          {
            title: 'Min-heap',
            lines: ['top 3 in a heap', 'weakest on top', 'the main way'],
            value: 'O(log k)',
            tone: 'blue',
            icon: 'trophy',
          },
          {
            title: 'Sorted row',
            lines: [
              'top 3 in a row, best first',
              'slide in each new score',
              'bronze = the last slot',
            ],
            value: 'O(k)',
            tone: 'green',
            icon: 'shelf',
            wins: true,
          },
        ],
        footer: 'Here we follow the sorted row. Cost is per add.',
      },
    },
    {
      id: 'build',
      label: 'Build the row',
      title: 'Sort best first, keep the first 3',
      tone: 'orange',
      body: [
        'Building the machine copies the starting scores and [[orange|sorts them best first]]. Then it keeps only the first 3: the rest can never win a medal.',
        'In a row sorted best first, the 3rd best is simply the [[pink|last slot]].',
      ],
      note: 'The row only ever holds the top 3 — plus one extra slot for a moment during an add.',
      scene: {
        kind: 'array',
        headline: 'build(3, [4, 5, 8, 2])',
        rows: [{ label: 'scores', values: [4, 5, 8, 2] }],
        frames: [
          {
            hint: 'Copy the starting scores: 4, 5, 8, 2.',
            board: [{ label: 'k', value: '3' }],
          },
          {
            hint: 'Sort them best first: 8, 5, 4, 2.',
            fresh: true,
            values: [[8, 5, 4, 2]],
            marks: [{ from: 0, to: 3, tone: 'orange', style: 'fill' }],
            board: [{ label: 'k', value: '3' }],
          },
          {
            hint: 'More than 3 scores, so keep only the first 3. The 2 is cut off.',
            values: [[8, 5, 4, _]],
            pointers: [last(2)],
            marks: [{ from: 2, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'k', value: '3' },
              { label: 'bronze', value: '4', tone: 'pink' },
            ],
            say: { text: 'top 3: 8, 5, 4 — the bronze is the last slot', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'first-presses',
      label: 'add 3, add 5',
      title: 'Find the spot, slide, cut the last',
      tone: 'green',
      body: [
        'Each add has three moves. **Find the spot**: the first slot whose score is ≤ the new one, by peeking at the middle. **Slide** the weaker scores right and put the new one in. **Cut**: more than 3? The last falls off.',
      ],
      note: 'The search peeks like a dictionary lookup: the middle first, then the half that is left.',
      scene: {
        kind: 'array',
        headline: 'The shelf 8, 5, 4 — then add 3 and add 5',
        rows: [{ label: 'shelf', values: [8, 5, 4, _] }],
        frames: [
          {
            hint: 'Start: the shelf holds 8, 5, 4. The last slot, 4, is the bronze.',
            pointers: [last(2)],
            board: [{ label: 'bronze', value: '4', tone: 'pink' }],
          },
          {
            hint: 'add(3): find the first score ≤ 3. Peek at the middle, slot 1: 5 ≤ 3? No, look right.',
            pointers: [{ at: 1, label: 'mid', tone: 'purple' }],
            marks: [{ from: 0, to: 2, tone: 'teal', style: 'bracket' }],
            board: [call(3), peek('slot 1: 5 ≤ 3? no')],
          },
          {
            hint: 'Slot 2: 4 ≤ 3? No. Nothing on the shelf is ≤ 3, so the spot is slot 3, the end.',
            pointers: [
              { at: 2, label: 'mid', tone: 'purple' },
              { at: 3, label: 'spot', tone: 'orange' },
            ],
            marks: [{ from: 0, to: 2, tone: 'faint', style: 'cross' }],
            board: [call(3), peek('slot 2: 4 ≤ 3? no'), spot(3)],
          },
          {
            hint: 'Open a slot at the end and put 3 in it. Nothing has to slide.',
            values: [[8, 5, 4, 3]],
            pointers: [{ at: 3, label: 'spot', tone: 'orange' }],
            marks: [{ from: 3, tone: 'orange', style: 'ring' }],
            board: [call(3), spot(3)],
          },
          {
            hint: 'Four scores is more than 3, so cut the last: 3 falls off. Bronze is still 4.',
            values: [[8, 5, 4, _]],
            pointers: [last(2)],
            marks: [{ from: 2, tone: 'pink', style: 'ring' }],
            board: [call(3), gives(4)],
          },
          {
            hint: 'add(5): peek at slot 1: 5 ≤ 5? Yes, so the spot is slot 1 or further left.',
            pointers: [{ at: 1, label: 'mid', tone: 'purple' }],
            marks: [{ from: 0, to: 2, tone: 'teal', style: 'bracket' }],
            board: [call(5), peek('slot 1: 5 ≤ 5? yes')],
          },
          {
            hint: 'Peek at slot 0: 8 ≤ 5? No. So the spot is slot 1, right after the 8.',
            pointers: [
              { at: 0, label: 'mid', tone: 'purple' },
              { at: 1, label: 'spot', tone: 'orange' },
            ],
            board: [call(5), peek('slot 0: 8 ≤ 5? no'), spot(1)],
          },
          {
            hint: 'Open a slot at the end, then slide 5 and 4 one step right to make room.',
            values: [[8, 5, 5, 4]],
            hops: [
              { from: 1, to: 2, tone: 'blue' },
              { from: 2, to: 3, tone: 'blue' },
            ],
            board: [call(5), spot(1)],
          },
          {
            hint: 'Put the new 5 in slot 1. The old 5 now sits in slot 2: two players with 5.',
            pointers: [{ at: 1, label: 'spot', tone: 'orange' }],
            marks: [{ from: 1, tone: 'orange', style: 'ring' }],
            board: [call(5), spot(1)],
          },
          {
            hint: 'Four scores again, so cut the last: 4 falls off. The bronze is now 5.',
            values: [[8, 5, 5, _]],
            pointers: [last(2)],
            marks: [{ from: 2, tone: 'pink', style: 'ring' }],
            board: [call(5), gives(5)],
            say: { text: 'the new 5 pushed the old bronze 4 off the shelf', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'more-presses',
      label: 'add 10, 9, 4',
      title: 'Three more presses',
      tone: 'blue',
      body: [
        'Same three moves every time. A big score like [[green|10]] makes everything slide; a small one like [[red|4]] lands at the end and falls straight off.',
      ],
      note: 'The extra 4th slot exists only between the slide and the cut.',
      scene: {
        kind: 'array',
        headline: 'The shelf 8, 5, 5 — then add 10, 9, 4',
        rows: [{ label: 'shelf', values: [8, 5, 5, _] }],
        frames: [
          {
            hint: 'Start: the shelf holds 8, 5, 5. Bronze 5.',
            pointers: [last(2)],
            board: [{ label: 'bronze', value: '5', tone: 'pink' }],
          },
          {
            hint: 'add(10): slot 1 is 5 ≤ 10, and slot 0 is 8 ≤ 10. The spot is slot 0, the front.',
            pointers: [{ at: 0, label: 'spot', tone: 'orange' }],
            board: [call(10), peek('slots 1, then 0'), spot(0)],
          },
          {
            hint: 'Slide 8, 5 and 5 one step right to free slot 0.',
            values: [[8, 8, 5, 5]],
            hops: [
              { from: 0, to: 1, tone: 'blue' },
              { from: 1, to: 2, tone: 'blue' },
              { from: 2, to: 3, tone: 'blue' },
            ],
            board: [call(10), spot(0)],
          },
          {
            hint: 'Put 10 in slot 0: a new gold.',
            values: [[10, 8, 5, 5]],
            pointers: [{ at: 0, label: 'spot', tone: 'orange' }],
            marks: [{ from: 0, tone: 'orange', style: 'ring' }],
            board: [call(10), spot(0)],
          },
          {
            hint: 'Cut the last: one 5 falls off. The bronze is the other 5.',
            values: [[10, 8, 5, _]],
            pointers: [last(2)],
            marks: [{ from: 2, tone: 'pink', style: 'ring' }],
            board: [call(10), gives(5)],
          },
          {
            hint: 'add(9): slot 1 is 8 ≤ 9, but slot 0 is 10 ≤ 9? No. The spot is slot 1.',
            pointers: [{ at: 1, label: 'spot', tone: 'orange' }],
            board: [call(9), peek('slots 1, then 0'), spot(1)],
          },
          {
            hint: 'Slide 8 and 5 one step right.',
            values: [[10, 8, 8, 5]],
            hops: [
              { from: 1, to: 2, tone: 'blue' },
              { from: 2, to: 3, tone: 'blue' },
            ],
            board: [call(9), spot(1)],
          },
          {
            hint: 'Put 9 in slot 1.',
            values: [[10, 9, 8, 5]],
            pointers: [{ at: 1, label: 'spot', tone: 'orange' }],
            marks: [{ from: 1, tone: 'orange', style: 'ring' }],
            board: [call(9), spot(1)],
          },
          {
            hint: 'Cut the last: 5 falls off. The bronze is now 8.',
            values: [[10, 9, 8, _]],
            pointers: [last(2)],
            marks: [{ from: 2, tone: 'pink', style: 'ring' }],
            board: [call(9), gives(8)],
          },
          {
            hint: 'add(4): slot 1 is 9 ≤ 4? No. Slot 2 is 8 ≤ 4? No. The spot is slot 3, the end.',
            pointers: [{ at: 3, label: 'spot', tone: 'orange' }],
            marks: [{ from: 0, to: 2, tone: 'faint', style: 'cross' }],
            board: [call(4), peek('slots 1, then 2'), spot(3)],
          },
          {
            hint: 'Open a slot at the end and put 4 in it.',
            values: [[10, 9, 8, 4]],
            pointers: [{ at: 3, label: 'spot', tone: 'orange' }],
            marks: [{ from: 3, tone: 'orange', style: 'ring' }],
            board: [call(4), spot(3)],
          },
          {
            hint: 'Cut the last: 4 falls straight back off. The bronze stays 8.',
            values: [[10, 9, 8, _]],
            pointers: [last(2)],
            marks: [{ from: 2, tone: 'pink', style: 'ring' }],
            board: [call(4), gives(8)],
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
        'Five presses, five bronzes: [[pink|4, 5, 5, 8, 8]]. The same answers as the heap.',
        'Check the last one: all scores are 4 5 8 2 3 5 10 9 4. The best three are 10, 9, 8, so the 3rd largest is 8.',
      ],
      note: 'The two 5s count as two players: after add(5), the shelf is 8, 5, 5.',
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
            hint: 'Ringed: scores that slid into the top 3. Crossed: they landed last and fell off.',
            marks: [
              { row: 1, from: 0, to: 4, tone: 'pink', style: 'fill' },
              { row: 0, from: 1, to: 3, tone: 'green', style: 'ring' },
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 4, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'crossed', value: 'fell off the end' },
              { label: 'ringed', value: 'slid into the top 3', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Sliding costs',
      title: 'A big k means a lot of sliding',
      tone: 'purple',
      body: [
        'Finding the spot is quick: halving the row takes about log k peeks. The **slide** is the slow part: a new best score pushes every one of the k scores one step right.',
        'With k = 3 that is at most 3 moves. With k = 1 million it can be a million moves on every add.',
      ],
      note: 'A heap of k scores is only about log k levels tall, so it never moves more than a few scores per add.',
      scene: {
        kind: 'growth',
        headline: 'Scores slid in one add, at worst',
        rows: [
          { left: 'k = 3', right: 'up to 3 slides' },
          { left: 'k = 1,000', right: 'up to 1,000 slides' },
          { left: 'k = 1 million', right: 'up to 1 million' },
        ],
        mood: 'worried',
        footer: 'A heap climbs only about 2, 10 or 20 steps instead.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'findKthLargestInStream sorts a copy of nums best first and cuts it to k. The returned function is the add button: sort.Search finds the spot, copy slides, and a cut keeps k scores.',
      ],
      note: 'values[len(values)-1] is the last slot: the bronze.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc findKthLargestInStream(k int, nums []int) func(int) int {\n\tvalues := append([]int(nil), nums...)\n\tsort.Slice(values, func(left int, right int) bool {\n\t\treturn values[left] > values[right]\n\t})\n\tif len(values) > k {\n\t\tvalues = values[:k]\n\t}\n\treturn func(value int) int {\n\t\tindex := sort.Search(len(values), func(index int) bool {\n\t\t\treturn values[index] <= value\n\t\t})\n\t\tvalues = append(values, 0)\n\t\tcopy(values[index+1:], values[index:])\n\t\tvalues[index] = value\n\t\tif len(values) > k {\n\t\t\tvalues = values[:k]\n\t\t}\n\t\treturn values[len(values)-1]\n\t}\n}\n',
        notes: [
          {
            match: 'values := append([]int(nil), nums...)',
            note: 'copy the starting scores',
            tone: 'blue',
            role: 'setup',
            why: 'Copying first means sorting never scrambles the caller’s own nums slice.',
          },
          {
            match: 'sort.Slice(values',
            note: 'sort the shelf once',
            tone: 'purple',
            role: 'sort',
            why: 'This method keeps the whole shelf in order, so the bronze is always just the last slot.',
          },
          {
            match: 'return values[left] > values[right]',
            note: 'sort best first: 8 5 4 2',
            tone: 'purple',
            role: 'compare',
            why: '"Greater first" puts the biggest scores at the front, so the k-th largest sits at index k-1.',
          },
          {
            match: 'if len(values) > k {',
            note: 'more than 3 scores?',
            tone: 'red',
            role: 'guard',
            why: 'Only the top k ever matter, so anything past them can be dropped now.',
          },
          {
            match: 'values = values[:k]',
            note: 'keep the top 3: the 2 is cut',
            tone: 'red',
            role: 'update',
            why: 'A score below the bronze can never become the answer again, so the 2 is thrown away.',
          },
          {
            match: 'return func(value int) int {',
            note: 'the add button',
            tone: 'green',
            role: 'result',
            why: 'A closure keeps the shelf between presses, so each add continues where the last one left off.',
          },
          {
            match: 'index := sort.Search(len(values)',
            note: 'halve the row to find the spot',
            tone: 'blue',
            role: 'lookup',
            why: 'The shelf is sorted, so binary search finds the spot in O(log k) peeks — add 5 needs only two.',
          },
          {
            match: 'return values[index] <= value',
            note: 'first slot with a score ≤ the new one',
            tone: 'blue',
            role: 'compare',
            why: 'Scores are falling left to right, so this is "true" from the spot onward — exactly what Search needs.',
          },
          {
            match: 'values = append(values, 0)',
            note: 'open one extra slot at the end',
            tone: 'orange',
            role: 'push',
            why: 'The shelf needs room for one more before the weaker scores can slide right.',
          },
          {
            match: 'copy(values[index+1:], values[index:])',
            note: 'slide the weaker scores right',
            tone: 'orange',
            role: 'move',
            why: 'Shifting is the cost of this method: up to k moves per add, where a heap would do O(log k).',
          },
          {
            match: 'values[index] = value',
            note: 'put the new score in its spot',
            tone: 'green',
            role: 'store',
            why: 'The shelf stays sorted best-first, like [10 8 5 5] after add 10.',
          },
          {
            match: 'if len(values) > k {',
            note: 'shelf too long now?',
            tone: 'red',
            role: 'guard',
            why: 'After an insert the shelf can hold k+1 scores; the weakest is no longer in the top k.',
          },
          {
            match: 'values = values[:k]',
            note: 'more than 3? the last falls off',
            tone: 'red',
            role: 'update',
            why: 'Cutting back to k keeps the shelf small, so every add costs O(k), not O(n).',
          },
          {
            match: 'return values[len(values)-1]',
            note: 'the last slot is the 3rd largest',
            tone: 'pink',
            role: 'result',
            why: 'Best-first with k kept means the last slot is the bronze: 4, 5, 5, 8, 8 on the example.',
          },
        ],
        cost: {
          time: 'build: sort m scores O(m log m); add: slide up to k → O(k)',
          space: 'O(m) while building, then only k scores (+1) → O(k)',
        },
      },
    },
  ],
};

export default spec;
