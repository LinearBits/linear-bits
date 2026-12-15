import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: 4 → 2 → 1 → 3 → returns 1 → 2 → 3 → 4.
 * Instrumented trace (calls in Go order):
 *   sort 4 2 1 3: slow 4, fast 2 → slow 2, fast 3 (fast.Next nil) → cut after 2: [4 2] [1 3]
 *     sort 4 2: slow 4, fast 2 → cut after 4: [4] [2]; both base → merge [4] [2]:
 *       4 < 2? no → take 2; leftover 4 → [2 4]
 *     sort 1 3: cut after 1: [1] [3]; merge: 1 < 3 → take 1; leftover 3 → [1 3]
 *   merge [2 4] [1 3]: take 1 (b), take 2 (a), take 3 (b), leftover 4 → [1 2 3 4]
 */

const row: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '4', x: 10, y: 45 },
    { id: '2', x: 36, y: 45 },
    { id: '1', x: 62, y: 45 },
    { id: '3', x: 88, y: 45 },
  ],
  edges: [
    { from: '4', to: '2' },
    { from: '2', to: '1' },
    { from: '1', to: '3' },
  ],
};

/** The calls as a tree: each node is one call, labelled with its chain. */
const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'r', x: 50, y: 4 },
    { id: 'L', x: 25, y: 46 },
    { id: 'R', x: 75, y: 46 },
    { id: 'LL', x: 12, y: 88 },
    { id: 'LR', x: 38, y: 88 },
    { id: 'RL', x: 62, y: 88 },
    { id: 'RR', x: 88, y: 88 },
  ],
  edges: [
    { from: 'r', to: 'L' },
    { from: 'r', to: 'R' },
    { from: 'L', to: 'LL' },
    { from: 'L', to: 'LR' },
    { from: 'R', to: 'RL' },
    { from: 'R', to: 'RR' },
  ],
};
const leafLabels = { LL: '4', LR: '2', RL: '1', RR: '3' };

const zip: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'D', x: 4, y: 45 },
    { id: 'a2', x: 40, y: 12 },
    { id: 'a4', x: 76, y: 12 },
    { id: 'b1', x: 22, y: 78 },
    { id: 'b3', x: 58, y: 78 },
  ],
  edges: [
    { from: 'a2', to: 'a4', hidden: true },
    { from: 'b1', to: 'b3', hidden: true },
    { from: 'D', to: 'b1', hidden: true },
    { from: 'b1', to: 'a2', hidden: true },
    { from: 'a2', to: 'b3', hidden: true },
    { from: 'b3', to: 'a4', hidden: true },
  ],
};
const zipLabels = { a2: '2', a4: '4', b1: '1', b3: '3' };

const sorted: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '1', x: 10, y: 45 },
    { id: '2', x: 36, y: 45 },
    { id: '3', x: 62, y: 45 },
    { id: '4', x: 88, y: 45 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '2', to: '3' },
    { from: '3', to: '4' },
  ],
};

type Edges = NonNullable<GraphFrame['edges']>;
const own = (from: string, to: string): Edges[number] => ({
  from,
  to,
  tone: 'faint',
  style: 'dashed',
});
const chain = (from: string, to: string): Edges[number] => ({ from, to, tone: 'green' });
const set = (from: string, to: string): Edges[number] => ({ from, to, tone: 'pink' });

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-sort-linked-list',
  title: 'How Sort Linked List works',
  kicker: 'Cut the chain in half, sort each half, zip the halves back together',
  steps: [
    {
      id: 'story',
      label: 'The jumbled chain',
      title: 'Put the chain in order',
      tone: 'teal',
      body: [
        'A paper chain has four numbered links in a jumble: [[orange|4 → 2 → 1 → 3]]. Re-hook the links so they read **1 → 2 → 3 → 4**.',
        'The catch: you can only walk the chain from the front, one link at a time. There is no “jump to link 3”.',
      ],
      note: 'The links are list nodes. We re-hook Next arrows; no link gets a new number.',
      scene: {
        kind: 'story',
        headline: 'Re-hook the links into order',
        props: [
          {
            icon: 'chain',
            label: 'Jumbled chain',
            sub: '4 → 2 → 1 → 3',
            tone: 'orange',
            badge: '4',
          },
          { icon: 'scale', label: 'Sort it', sub: 'small to big', tone: 'purple' },
          { icon: 'chain', label: 'Sorted chain', sub: '1 → 2 → 3 → 4', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Walk from the front only — no jumping to a position.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways',
      title: 'Swap neighbours, or split?',
      tone: 'pink',
      body: [
        'The obvious way: walk the chain and swap any two neighbours that are out of order, again and again. For a long chain that is about [[red|n × n]] steps.',
        'The smart way: cut the chain in **half**, sort each half the same way, then zip the two sorted halves together.',
      ],
      note: 'Zipping two sorted chains is easy: always hook on the smaller front link.',
      scene: {
        kind: 'cards',
        headline: 'Swapping is slow; splitting is fast',
        cards: [
          {
            title: 'Swap neighbours',
            lines: ['walk, swap, walk again', 'until nothing swaps', '1000 links → ~1,000,000'],
            value: 'n × n',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Split and zip',
            lines: ['cut in half, sort halves', 'zip the halves together', '1000 links → ~10,000'],
            value: 'n log n',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'middle',
      label: 'Find the middle',
      title: 'Slow and fast find the middle',
      tone: 'orange',
      body: [
        'We cannot count to the middle and jump there. So two fingers walk together: [[blue|slow]] steps one link, [[orange|fast]] hops two.',
        'fast starts one link ahead. When fast cannot hop any more, slow is on the **last link of the first half**. Cut right after it.',
      ],
      note: 'fast covers the chain twice as quickly, so slow ends up halfway.',
      scene: {
        ...row,
        headline: 'slow steps 1, fast hops 2',
        frames: [
          {
            hint: 'Start: slow = 4, fast = 2 (one ahead). fast.Next is 1, so keep going.',
            nodes: { '4': 'current', '2': 'frontier' },
            tags: { '4': 'slow', '2': 'fast' },
            board: [
              { label: 'slow', value: '4', tone: 'blue' },
              { label: 'fast', value: '2', tone: 'orange' },
            ],
          },
          {
            hint: 'slow steps to 2; fast hops 2 → 1 → 3. fast.Next is nil: stop.',
            nodes: { '2': 'current', '3': 'frontier' },
            tags: { '2': 'slow', '3': 'fast' },
            edges: [
              { from: '2', to: '1', tone: 'orange' },
              { from: '1', to: '3', tone: 'orange' },
            ],
            board: [
              { label: 'slow', value: '2', tone: 'blue' },
              { label: 'fast', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'mid = slow.Next = 1, then slow.Next = nil: the chain is now 4 → 2 and 1 → 3.',
            nodes: { '2': 'current', '1': 'frontier' },
            tones: { '4': 'blue', '2': 'blue', '1': 'orange', '3': 'orange' },
            tags: { '2': 'slow', '1': 'mid' },
            edges: [{ from: '2', to: '1', tone: 'red', style: 'cross' }],
            board: [
              { label: 'left', value: '4 → 2', tone: 'blue' },
              { label: 'right', value: '1 → 3', tone: 'orange' },
            ],
            say: { text: 'cut! two chains of two', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'calls',
      label: 'Split all the way',
      title: 'Split until every piece is tiny',
      tone: 'blue',
      body: [
        'Each half is sorted by the **same** function: split it, sort its halves, zip. A chain of one link is already sorted, so the splitting stops there.',
        'Each bubble below is one call. Watch the left half finish before the right half starts.',
      ],
      note: 'A bubble’s number changes when its two sorted halves are zipped: 42 becomes 24.',
      scene: {
        ...tree,
        headline: 'Each bubble is one call to sortLinkedList',
        frames: [
          {
            hint: 'sortLinkedList(4 2 1 3): more than one link, so split it.',
            hide: ['L', 'R', 'LL', 'LR', 'RL', 'RR'],
            labels: { r: '4213' },
            nodes: { r: 'current' },
          },
          {
            hint: 'The middle cut gives 4 2 and 1 3. Sort the left half first.',
            hide: ['LL', 'LR', 'RL', 'RR'],
            labels: { r: '4213', L: '42', R: '13' },
            nodes: { r: 'visited', L: 'current', R: 'frontier' },
          },
          {
            hint: 'sortLinkedList(4 2) splits into 4 and 2. One link each: already sorted.',
            hide: ['RL', 'RR'],
            labels: { r: '4213', L: '42', R: '13', LL: '4', LR: '2' },
            nodes: { r: 'visited', L: 'current', R: 'frontier', LL: 'done', LR: 'done' },
          },
          {
            hint: 'Zip 4 and 2: is 4 < 2? No → take 2, then the leftover 4. Left half = 2 4.',
            hide: ['RL', 'RR'],
            labels: { r: '4213', L: '24', R: '13', LL: '4', LR: '2' },
            nodes: { r: 'visited', L: 'done', R: 'frontier', LL: 'dim', LR: 'dim' },
            board: [{ label: 'left', value: '2 → 4', tone: 'blue' }],
          },
          {
            hint: 'Now sortLinkedList(1 3): it splits into 1 and 3, both already sorted.',
            labels: { r: '4213', L: '24', R: '13', ...leafLabels },
            nodes: {
              r: 'visited',
              L: 'done',
              R: 'current',
              LL: 'dim',
              LR: 'dim',
              RL: 'done',
              RR: 'done',
            },
            board: [{ label: 'left', value: '2 → 4', tone: 'blue' }],
          },
          {
            hint: 'Zip 1 and 3: 1 < 3 → take 1, then the leftover 3. Right half = 1 3.',
            labels: { r: '4213', L: '24', R: '13', ...leafLabels },
            nodes: {
              r: 'current',
              L: 'done',
              R: 'done',
              LL: 'dim',
              LR: 'dim',
              RL: 'dim',
              RR: 'dim',
            },
            board: [
              { label: 'left', value: '2 → 4', tone: 'blue' },
              { label: 'right', value: '1 → 3', tone: 'orange' },
            ],
            say: { text: 'both halves sorted — one zip to go', tone: 'ink' },
          },
        ],
      },
    },
    {
      id: 'zip',
      label: 'Zip the halves',
      title: 'Zip 2 → 4 with 1 → 3',
      tone: 'green',
      body: [
        'The last job of the first call: zip [[blue|2 → 4]] (top) with [[orange|1 → 3]] (bottom). A hook D holds the start; cur marks the end of the new chain.',
        'Compare the two fronts and hook on the smaller one. When one half runs out, hook on the rest of the other.',
      ],
      note: 'mergeSorted takes b when a.Val < b.Val is false — so on a tie the right half goes first.',
      scene: {
        ...zip,
        headline: 'Top: left half · bottom: right half',
        frames: [
          {
            hint: 'Start: a = 2, b = 1, cur on the hook D.',
            labels: zipLabels,
            nodes: { D: 'current' },
            tags: { D: 'cur', a2: 'a', b1: 'b' },
            edges: [own('a2', 'a4'), own('b1', 'b3')],
            board: [{ label: 'compare', value: '2 vs 1', tone: 'purple' }],
          },
          {
            hint: '2 < 1? No → hook b’s 1 after D. b steps to 3.',
            labels: zipLabels,
            nodes: { D: 'visited', b1: 'current' },
            tags: { b1: 'cur', a2: 'a', b3: 'b' },
            edges: [set('D', 'b1'), own('a2', 'a4'), own('b1', 'b3')],
            board: [
              { label: 'compare', value: '2 vs 1', tone: 'purple' },
              { label: 'take', value: 'b', tone: 'orange' },
              { label: 'chain', value: '1', tone: 'green' },
            ],
          },
          {
            hint: '2 < 3? Yes → hook a’s 2 after 1. a steps to 4.',
            labels: zipLabels,
            nodes: { D: 'visited', b1: 'visited', a2: 'current' },
            tags: { a2: 'cur', a4: 'a', b3: 'b' },
            edges: [chain('D', 'b1'), set('b1', 'a2'), own('a2', 'a4')],
            board: [
              { label: 'compare', value: '2 vs 3', tone: 'purple' },
              { label: 'take', value: 'a', tone: 'blue' },
              { label: 'chain', value: '1 2', tone: 'green' },
            ],
          },
          {
            hint: '4 < 3? No → hook b’s 3 after 2. b runs out: nil.',
            labels: zipLabels,
            nodes: { D: 'visited', b1: 'visited', a2: 'visited', b3: 'current' },
            tags: { b3: 'cur', a4: 'a' },
            edges: [chain('D', 'b1'), chain('b1', 'a2'), set('a2', 'b3')],
            board: [
              { label: 'compare', value: '4 vs 3', tone: 'purple' },
              { label: 'take', value: 'b', tone: 'orange' },
              { label: 'chain', value: '1 2 3', tone: 'green' },
            ],
          },
          {
            hint: 'b is empty, so hook the rest of a — the 4 — after 3. Zipped!',
            labels: zipLabels,
            nodes: { D: 'visited', b1: 'visited', a2: 'visited', b3: 'current', a4: 'visited' },
            tags: { b3: 'cur', a4: 'a' },
            edges: [chain('D', 'b1'), chain('b1', 'a2'), chain('a2', 'b3'), set('b3', 'a4')],
            board: [
              { label: 'leftover', value: 'a = 4', tone: 'blue' },
              { label: 'chain', value: '1 2 3 4', tone: 'green' },
            ],
            say: { text: 'return D.Next — the link holding 1', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The same four links, in order',
      tone: 'pink',
      body: [
        'The first call returns the link holding 1. Follow the arrows: [[green|1 → 2 → 3 → 4]].',
        'No link was copied and no number moved — only Next arrows were re-hooked.',
      ],
      note: 'Answer: 1 → 2 → 3 → 4.',
      scene: {
        ...sorted,
        headline: 'Re-hooked: 1 → 2 → 3 → 4',
        frames: [
          {
            hint: 'Four links, sorted. All the calls together made 3 cuts and 3 zips.',
            nodes: { '1': 'done', '2': 'done', '3': 'done', '4': 'done' },
            tags: { '1': 'head' },
            edges: [
              { from: '1', to: '2', tone: 'green' },
              { from: '2', to: '3', tone: 'green' },
              { from: '3', to: '4', tone: 'green' },
            ],
            board: [
              { label: 'splits', value: '3 cuts', tone: 'orange' },
              { label: 'zips', value: '3', tone: 'green' },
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
        'sortLinkedList is the bubble tree: find the middle with slow and fast, cut, call itself on both halves, and hand them to mergeSorted — the zip.',
      ],
      note: 'Every level of the tree walks all n links once, and halving gives about log n levels.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc sortLinkedList(head *ListNode) *ListNode {\n\tif head == nil || head.Next == nil {\n\t\treturn head\n\t}\n\tslow, fast := head, head.Next\n\tfor fast != nil && fast.Next != nil {\n\t\tslow = slow.Next\n\t\tfast = fast.Next.Next\n\t}\n\tmid := slow.Next\n\tslow.Next = nil\n\tleft := sortLinkedList(head)\n\tright := sortLinkedList(mid)\n\treturn mergeSorted(left, right)\n}\n\nfunc mergeSorted(a, b *ListNode) *ListNode {\n\tdummy := &ListNode{}\n\tcur := dummy\n\tfor a != nil && b != nil {\n\t\tif a.Val < b.Val {\n\t\t\tcur.Next = a\n\t\t\ta = a.Next\n\t\t} else {\n\t\t\tcur.Next = b\n\t\t\tb = b.Next\n\t\t}\n\t\tcur = cur.Next\n\t}\n\tif a != nil {\n\t\tcur.Next = a\n\t} else {\n\t\tcur.Next = b\n\t}\n\treturn dummy.Next\n}\n',
        notes: [
          {
            match: 'if head == nil || head.Next == nil {',
            note: '0 or 1 link: already sorted',
            tone: 'green',
            role: 'guard',
            why: 'This is where the splitting stops; without it the calls would split forever.',
          },
          {
            match: 'return head',
            note: 'hand it back as is',
            tone: 'green',
            role: 'result',
            why: 'A single link like [4] needs no work.',
          },
          {
            match: 'slow, fast := head, head.Next',
            note: 'fast starts one link ahead',
            tone: 'orange',
            role: 'setup',
            why: 'Starting one ahead makes slow stop on the last link of the left half, so 2 links split 1 + 1.',
          },
          {
            match: 'for fast != nil && fast.Next != nil {',
            note: 'fast can still hop two?',
            tone: 'orange',
            role: 'loop',
            why: "We can't count to the middle and jump; when fast runs out, slow is in the middle.",
          },
          {
            match: 'slow = slow.Next',
            note: 'slow steps one',
            tone: 'blue',
            role: 'move',
            why: 'Slow moves half as far as fast.',
          },
          {
            match: 'fast = fast.Next.Next',
            note: 'fast hops two',
            tone: 'orange',
            role: 'move',
            why: 'For 4 → 2 → 1 → 3, fast ends on 3 while slow stops on 2.',
          },
          {
            match: 'mid := slow.Next',
            note: 'the right half starts after slow',
            tone: 'orange',
            role: 'setup',
            why: 'Saved before the cut, or the right half [1 3] would be lost.',
          },
          {
            match: 'slow.Next = nil',
            note: 'cut the chain in two',
            tone: 'red',
            role: 'move',
            why: 'The left half [4 2] now ends at 2, so each half is its own chain.',
          },
          {
            match: 'left := sortLinkedList(head)',
            note: 'sort each half the same way',
            tone: 'blue',
            role: 'recurse',
            why: 'Same job on a smaller chain: [4 2] comes back as [2 4].',
          },
          {
            match: 'right := sortLinkedList(mid)',
            note: '…and the right half',
            tone: 'blue',
            role: 'recurse',
            why: '[1 3] comes back as [1 3].',
          },
          {
            match: 'return mergeSorted(left, right)',
            note: 'zip the two sorted halves',
            tone: 'green',
            role: 'recurse',
            why: 'Two sorted halves zip into one sorted chain in a single walk.',
          },
          {
            match: 'dummy := &ListNode{}',
            note: 'the hook D',
            tone: 'purple',
            role: 'setup',
            why: 'The zipped chain hangs off it, so the first link needs no special case.',
          },
          {
            match: 'cur := dummy',
            note: 'cur: end of the new chain',
            tone: 'purple',
            role: 'setup',
            why: 'Each smaller front is hooked after cur.',
          },
          {
            match: 'for a != nil && b != nil {',
            note: 'both halves still have links',
            tone: 'green',
            role: 'loop',
            why: 'Only the two fronts can be the next smallest.',
          },
          {
            match: 'if a.Val < b.Val {',
            note: 'smaller front goes on (tie → b)',
            tone: 'pink',
            role: 'compare',
            why: "2 vs 1: b's 1 goes on first.",
          },
          {
            match: 'cur.Next = a',
            note: 'hook a’s front',
            tone: 'blue',
            role: 'move',
            why: 'Re-hooks the link; no number moves.',
          },
          {
            match: 'a = a.Next',
            note: 'a’s front moves along',
            tone: 'blue',
            role: 'move',
            why: "Its next link is now a's front.",
          },
          {
            match: 'cur.Next = b',
            note: 'hook b’s front',
            tone: 'orange',
            role: 'move',
            why: "b's front is smaller or tied.",
          },
          {
            match: 'b = b.Next',
            note: 'b’s front moves along',
            tone: 'orange',
            role: 'move',
            why: "Its next link is now b's front.",
          },
          {
            match: 'cur = cur.Next',
            note: 'cur moves onto the new link',
            tone: 'purple',
            role: 'move',
            why: 'The link just hooked is the new end.',
          },
          {
            match: 'if a != nil {',
            note: 'one half ran out: hook the rest',
            tone: 'purple',
            role: 'branch',
            why: 'The leftover is sorted and bigger than all hooked links, like the last 4.',
          },
          {
            match: 'cur.Next = a',
            note: 'a’s leftover',
            tone: 'blue',
            role: 'move',
            why: "In the last zip, a's 4 hangs on at the end.",
          },
          {
            match: 'cur.Next = b',
            note: 'or b’s leftover',
            tone: 'orange',
            role: 'move',
            why: 'If a ran out first, the rest of b hangs on.',
          },
          {
            match: 'return dummy.Next',
            note: 'the real head, after the hook',
            tone: 'green',
            role: 'result',
            why: 'The first call hands back the link holding 1: 1 → 2 → 3 → 4.',
          },
        ],
        cost: {
          time: 'about log n levels, each walks n links → O(n log n)',
          space: 'no copied links; the open calls → O(log n)',
        },
      },
    },
  ],
};

export default spec;
