import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: a = [3, 2, 1, 5, 6, 4], k = 2 → 5 (the reference explainer's example).
 * Trace from the variant (instrumented):
 *   values = append([]int(nil), a...) → [3, 2, 1, 5, 6, 4]; a is never touched.
 *   sort.Ints(values) → [1, 2, 3, 4, 5, 6].
 *   len(values) − k = 6 − 2 = 4 → values[4] = 5. a is still [3, 2, 1, 5, 6, 4].
 *   (kthSmallest(a, 2) would read values[1] = 2.)
 */

const pile = [3, 2, 1, 5, 6, 4];
const sorted = [1, 2, 3, 4, 5, 6];

const spec: ScribbleSpec = {
  itemId: 'imp-49-kth-largest-element-in-an-array',
  solution: {
    approachId: 'sort-based-selection',
    label: 'Sort-based selection',
    file: 'variants/sort-based-selection.go',
  },
  title: 'Kth Largest by sorting a copy',
  kicker: 'Copy the six cards, sort the copy, and count back from the big end',
  steps: [
    {
      id: 'story',
      label: 'Six cards',
      title: 'Which card is the 2nd biggest?',
      tone: 'teal',
      body: [
        'Six number cards lie on the table in a jumble: **3, 2, 1, 5, 6, 4**.',
        'Find the [[pink|2nd largest]] number. If two cards had the same number, each would count on its own place in the line.',
      ],
      note: 'k = 2 here. k = 1 would mean the biggest card.',
      scene: {
        kind: 'story',
        headline: 'k = 2: the 2nd largest card',
        props: [
          { icon: 'cards', label: 'Six cards', sub: '3 2 1 5 6 4', tone: 'orange', badge: '6' },
          { icon: 'trophy', label: '2nd largest', sub: 'k = 2', tone: 'pink' },
        ],
        arrows: [{ from: 0, to: 1, label: 'pick one', tone: 'faint', dashed: true }],
        footer: 'This time: sort a copy, then count back from the end.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Pick a divider, or sort them all?',
      tone: 'pink',
      body: [
        'The main way picks a **divider** card, moves the smaller cards to its left, and keeps only the side that holds the answer. It never sorts the whole pile.',
        'This way is simpler: [[teal|copy]] the pile, [[green|sort the copy]] small to big, and read the card k spots from the end. It sorts every card, even ones we never look at. Like the main way, it works on a copy, so your pile stays as it was.',
      ],
      note: 'Same cards, same answer: one way selects one spot, the other sorts them all.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the 2nd largest',
        cards: [
          {
            title: 'Divide and drop',
            lines: ['one divider places', 'itself, then keep', 'only one side'],
            value: 'about n',
            tone: 'blue',
            icon: 'scale',
          },
          {
            title: 'Sort a copy',
            lines: ['copy all six cards', 'sort the copy', 'count back k spots'],
            value: 'n log n',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow the sort: n log n every time, no bad luck.',
      },
    },
    {
      id: 'key-idea',
      label: 'Count from the end',
      title: 'Sorted, count k spots back from the end',
      tone: 'purple',
      body: [
        'Picture the six cards in order, small to big. The biggest card is the last one. The 2nd biggest sits [[pink|one spot before it]].',
        'With 6 cards, counting from 0, that is spot **6 − 2 = 4**. In Go: values[len(values) − k].',
      ],
      note: 'k = 1 → spot 5, the last card. k = 6 → spot 0, the smallest.',
      scene: {
        kind: 'array',
        headline: 'Where the biggest cards sit once sorted',
        rows: [{ label: 'sorted', values: sorted }],
        frames: [
          {
            hint: 'Sorted small to big, the biggest card (k = 1) is the last one: spot 5.',
            pointers: [{ at: 5, label: 'k = 1', tone: 'orange' }],
            marks: [{ from: 5, tone: 'orange', style: 'ring' }],
            board: [{ label: 'k = 1', value: 'spot 6 − 1 = 5', tone: 'orange' }],
          },
          {
            hint: 'The 2nd largest (k = 2) is one spot before it: spot 6 − 2 = 4.',
            pointers: [
              { at: 4, label: 'k = 2', tone: 'pink' },
              { at: 5, label: 'k = 1', tone: 'orange' },
            ],
            marks: [
              { from: 4, tone: 'pink', style: 'ring' },
              { from: 4, to: 5, tone: 'pink', style: 'bracket' },
            ],
            board: [
              { label: 'k = 2', value: 'spot 6 − 2 = 4', tone: 'pink' },
              { label: 'top 2', value: 'spots 4 and 5' },
            ],
            say: { text: 'the 2nd largest is the smaller of the top two', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'copy-sort',
      label: 'Copy, then sort',
      title: 'Copy the pile, then sort the copy',
      tone: 'teal',
      body: [
        'append([]int(nil), a...) builds a brand-new row, [[teal|values]], holding the same six cards. Everything after this happens to the copy.',
        'sort.Ints(values) puts the copy in order: **1, 2, 3, 4, 5, 6**. The pile you were given still reads 3, 2, 1, 5, 6, 4.',
      ],
      note: 'Go’s sort.Ints does the ordering for us. We only draw where the cards end up.',
      scene: {
        kind: 'array',
        headline: 'The pile and its copy',
        rows: [
          { label: 'pile a', values: pile },
          { label: 'values', values: pile },
        ],
        frames: [
          {
            hint: 'The copy starts as the same six cards, in the same jumbled order.',
            marks: [{ row: 1, from: 0, to: 5, tone: 'teal', style: 'fill' }],
            links: [{ from: [0, 0], to: [1, 0], tone: 'teal', label: 'copy' }],
            board: [{ label: 'values', value: 'a copy of 6 cards', tone: 'teal' }],
          },
          {
            hint: 'sort.Ints rearranges the copy, small to big: 1, 2, 3, 4, 5, 6.',
            values: [pile, sorted],
            marks: [{ row: 1, from: 0, to: 5, tone: 'green', style: 'bracket' }],
            board: [{ label: 'values', value: '1 2 3 4 5 6', tone: 'green' }],
          },
          {
            hint: 'The pile itself never moved: it still reads 3, 2, 1, 5, 6, 4.',
            marks: [
              { row: 0, from: 0, to: 5, tone: 'blue', style: 'bracket' },
              { row: 1, from: 0, to: 5, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'pile a', value: 'untouched', tone: 'blue' },
              { label: 'values', value: 'sorted', tone: 'green' },
            ],
            say: { text: 'only the copy was sorted', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'count-back',
      label: 'Count back k',
      title: 'Read spot len − k of the sorted copy',
      tone: 'orange',
      body: [
        'len(values) is 6: that points one slot **past** the last card. Step back k = 2 from there and you land on spot 4.',
        'Spot 4 of the sorted copy holds [[pink|5]]. That is the 2nd largest card.',
      ],
      scene: {
        kind: 'array',
        headline: 'values[6 − 2] = values[4]',
        rows: [{ label: 'values', values: sorted }],
        frames: [
          {
            hint: 'len(values) = 6 points one slot past the last card.',
            pointers: [{ at: 6, label: 'len', tone: 'purple' }],
            board: [
              { label: 'len(values)', value: '6', tone: 'purple' },
              { label: 'k', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'Step back k = 2 spots: 6 − 2 = 4. The top two cards fill spots 4 and 5.',
            pointers: [
              { at: 4, label: 'len−k', tone: 'pink' },
              { at: 6, label: 'len', tone: 'purple' },
            ],
            marks: [{ from: 4, to: 5, tone: 'orange', style: 'bracket' }],
            board: [{ label: 'len − k', value: '6 − 2 = 4', tone: 'pink' }],
          },
          {
            hint: 'values[4] = 5: the smaller of the two biggest cards. Return 5.',
            pointers: [{ at: 4, label: 'len−k', tone: 'pink' }],
            marks: [
              { from: 4, tone: 'pink', style: 'ring' },
              { from: 4, to: 5, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'values[4]', value: '5', tone: 'pink' }],
            say: { text: 'return 5', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The 2nd largest card is 5',
      tone: 'pink',
      body: [
        'Sort the copy, step back 2 from the end, and read [[green|5]]. Only 6 is bigger.',
        'The pile you were given is still 3, 2, 1, 5, 6, 4: the code never touched it.',
      ],
      note: 'Answer: 5, the same card the main way finds. One sort, then one look.',
      scene: {
        kind: 'array',
        headline: 'The card in spot 4',
        rows: [
          { label: 'pile a', values: pile },
          { label: 'values', values: sorted },
        ],
        frames: [
          {
            hint: 'In the sorted copy, spot 4 holds 5. In the pile, that same card sits at spot 3.',
            pointers: [{ row: 1, at: 4, label: 'k = 2', tone: 'green' }],
            marks: [
              { row: 1, from: 4, tone: 'green', style: 'done' },
              { row: 1, from: 5, tone: 'orange', style: 'ring' },
              { row: 0, from: 3, tone: 'green', style: 'ring' },
            ],
            links: [{ from: [1, 4], to: [0, 3], tone: 'green', label: 'same card' }],
            board: [{ label: 'answer', value: '5', tone: 'green' }],
            say: { text: 'only the 6 is bigger ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'The price',
      title: 'Sorting does more than we need',
      tone: 'purple',
      body: [
        'Sorting n cards takes about **n × log n** steps: every card is put in its exact place, even the small ones we never read.',
        'The main way usually needs only a few times n steps. But with unlucky dividers it can take n × n, and the sort never does.',
      ],
      note: 'The sort’s promise: about n × log n, whatever order the cards come in.',
      scene: {
        kind: 'growth',
        headline: 'About how many steps sorting takes',
        rows: [
          { left: '1,000 cards', right: '≈ 10,000 steps' },
          { left: '1 million', right: '≈ 20 million steps' },
        ],
        mood: 'worried',
        footer: 'Quickselect: a few million for 1 million cards, on average.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'kthLargest copies the pile with append, sorts the copy with sort.Ints, and reads the card len − k spots in. kthSmallest is the same idea counted from the front: values[k − 1].',
      ],
      note: 'kthSmallest(a, 2) would sort its own copy and read values[1] = 2.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc kthLargest(a []int, k int) int {\n\tvalues := append([]int(nil), a...)\n\tsort.Ints(values)\n\treturn values[len(values)-k]\n}\n\nfunc kthSmallest(a []int, k int) int {\n\tvalues := append([]int(nil), a...)\n\tsort.Ints(values)\n\treturn values[k-1]\n}',
        notes: [
          {
            match: 'import "sort"',
            note: 'Go’s ready-made sorting',
            tone: 'purple',
            role: 'setup',
            why: 'This method leans on a library sort instead of a heap or quickselect.',
          },
          {
            match: 'values := append([]int(nil), a...)',
            note: 'copy the pile: a stays as it was',
            tone: 'blue',
            role: 'setup',
            why: 'Sorting a copy costs O(n) memory but leaves the caller’s [3, 2, 1, 5, 6, 4] untouched.',
          },
          {
            match: 'sort.Ints(values)',
            note: 'sort the copy small to big',
            tone: 'purple',
            role: 'sort',
            why: 'Sorting everything is O(n log n) — more work than needed, but then any rank is one look.',
          },
          {
            match: 'return values[len(values)-k]',
            note: 'step back k from the end → 5',
            tone: 'green',
            role: 'result',
            why: 'The largest is last, so the 2nd largest is at 6 − 2 = 4, which holds 5.',
          },
          {
            match: 'func kthSmallest',
            note: 'same sort, counted from the front',
            tone: 'purple',
            role: 'setup',
            why: 'Once sorted, both questions are just an index — that is what the sort buys.',
          },
          {
            match: 'values := append([]int(nil), a...)',
            note: 'copy the pile again',
            tone: 'blue',
            role: 'setup',
            why: 'The same copy-first rule keeps a unchanged.',
          },
          {
            match: 'sort.Ints(values)',
            note: 'sort small to big',
            tone: 'purple',
            role: 'sort',
            why: 'The smallest ends up at the front.',
          },
          {
            match: 'return values[k-1]',
            note: 'k-th smallest: spot k − 1',
            tone: 'green',
            role: 'result',
            why: 'Spots count from 0, so the 2nd smallest is at spot 1: 2.',
          },
        ],
        cost: {
          time: 'one sort of all n cards → O(n log n)',
          space: 'a full copy of the cards → O(n)',
        },
      },
    },
  ],
};

export default spec;
