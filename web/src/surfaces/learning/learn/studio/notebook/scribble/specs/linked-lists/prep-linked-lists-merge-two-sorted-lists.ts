import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: l1 = 1 → 2 → 4, l2 = 1 → 3 → 4  →  1 → 1 → 2 → 3 → 4 → 4.
 * Instrumented trace (node a* is from l1, b* from l2):
 *   start           l1 a1, l2 b1, cur D
 *   1 vs 1 tie → l2 D.next = b1      l1 a1, l2 b3, cur b1
 *   1 vs 3 → l1     b1.next = a1     l1 a2, l2 b3, cur a1
 *   2 vs 3 → l1     a1.next = a2     l1 a4, l2 b3, cur a2
 *   4 vs 3 → l2     a2.next = b3     l1 a4, l2 b4, cur b3
 *   4 vs 4 tie → l2 b3.next = b4     l1 a4, l2 nil, cur b4
 *   leftover        b4.next = a4
 *   result D → b1 a1 a2 b3 b4 a4 = 1 1 2 3 4 4
 */

const labels = { a1: '1', a2: '2', a4: '4', b1: '1', b3: '3', b4: '4' };

const zip: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'D', x: 4, y: 45 },
    { id: 'a1', x: 32, y: 12 },
    { id: 'a2', x: 46, y: 12 },
    { id: 'a4', x: 88, y: 12 },
    { id: 'b1', x: 18, y: 78 },
    { id: 'b3', x: 60, y: 78 },
    { id: 'b4', x: 74, y: 78 },
  ],
  edges: [
    { from: 'a1', to: 'a2', hidden: true },
    { from: 'a2', to: 'a4', hidden: true },
    { from: 'b1', to: 'b3', hidden: true },
    { from: 'b3', to: 'b4', hidden: true },
    { from: 'D', to: 'b1', hidden: true },
    { from: 'b1', to: 'a1', hidden: true },
    { from: 'a2', to: 'b3', hidden: true },
    { from: 'b4', to: 'a4', hidden: true },
  ],
};

/** Keep only the hidden edges this scene's frames actually draw. */
const pick = (scene: GraphScene): GraphScene => {
  const used = new Set(
    scene.frames.flatMap((f) => (f.edges ?? []).map((e) => `${e.from}>${e.to}`)),
  );
  return { ...scene, edges: scene.edges.filter((e) => !e.hidden || used.has(`${e.from}>${e.to}`)) };
};

type Edges = NonNullable<GraphFrame['edges']>;
/** A link still inside its own list. */
const own = (from: string, to: string): Edges[number] => ({
  from,
  to,
  tone: 'faint',
  style: 'dashed',
});
/** A link already in the merged chain. */
const chain = (from: string, to: string): Edges[number] => ({ from, to, tone: 'green' });
/** The link this move sets. */
const set = (from: string, to: string): Edges[number] => ({ from, to, tone: 'pink' });

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-merge-two-sorted-lists',
  title: 'How Merge Two Sorted Lists works',
  kicker: 'Two sorted chains, one hook, and always the smaller front link',
  steps: [
    {
      id: 'story',
      label: 'Two chains',
      title: 'Join two sorted chains into one',
      tone: 'teal',
      body: [
        'Two paper chains hang on the wall. Each link has a number, and each chain is already in order: [[blue|1, 2, 4]] and [[orange|1, 3, 4]].',
        'Join them into **one** chain that is still in order — by re-hooking the links you have, not by making new ones.',
      ],
      note: 'Each link only knows the link after it. That is what a linked list is.',
      scene: {
        kind: 'story',
        headline: 'Two sorted chains → one sorted chain',
        props: [
          { icon: 'chain', label: 'Chain l1', sub: '1 → 2 → 4', tone: 'blue' },
          { icon: 'chain', label: 'Chain l2', sub: '1 → 3 → 4', tone: 'orange' },
          { icon: 'chain', label: 'One chain', sub: 'all 6, in order', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Re-hook the old links. No new links allowed.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways',
      title: 'Pour into a pile and sort?',
      tone: 'pink',
      body: [
        'The obvious way: copy all six numbers into a list, sort it, and build a brand-new chain. It works, but it sorts numbers that were [[red|already in order]] and makes six new links.',
        'The smart way: only the two **front** links can be the smallest. Compare them, hook the smaller one on, repeat.',
      ],
      note: 'Each comparison places one link for good, so 6 links take at most 5 comparisons.',
      scene: {
        kind: 'cards',
        headline: 'Sorted already — use it',
        cards: [
          {
            title: 'Pile and sort',
            lines: ['copy all six numbers', 'sort them again', 'build six new links'],
            value: 'n log n',
            tone: 'red',
            icon: 'box',
          },
          {
            title: 'Zip the fronts',
            lines: ['compare the two fronts', 'hook the smaller on', 'reuse every link'],
            value: 'n + m',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'hook',
      label: 'The hook',
      title: 'Start from a hook, not a link',
      tone: 'orange',
      body: [
        'Which link starts the new chain? We do not know yet. So we nail up an empty [[purple|hook D]] and hang everything off it.',
        'A finger called [[pink|cur]] marks the end of the new chain. Every move hangs one link after cur and moves cur onto it.',
      ],
      note: 'At the end the answer is the link after the hook: dummy.Next.',
      scene: pick({
        ...zip,
        headline: 'Top: chain l1 · bottom: chain l2',
        frames: [
          {
            hint: 'The hook D holds nothing yet. cur sits on D; l1 and l2 point at the two fronts.',
            labels,
            nodes: { D: 'current' },
            tags: { D: 'cur', a1: 'l1', b1: 'l2' },
            edges: [own('a1', 'a2'), own('a2', 'a4'), own('b1', 'b3'), own('b3', 'b4')],
            board: [
              { label: 'l1', value: '1', tone: 'blue' },
              { label: 'l2', value: '1', tone: 'orange' },
              { label: 'cur', value: 'D', tone: 'pink' },
            ],
          },
        ],
      }),
    },
    {
      id: 'zip',
      label: 'Zip the fronts',
      title: 'Hook on the smaller front',
      tone: 'green',
      body: [
        'Each move compares the front of l1 with the front of l2. If l1’s is [[blue|strictly smaller]], it goes on; otherwise l2’s goes on — so a [[orange|tie goes to l2]].',
        'Then that list’s finger steps forward, and cur moves onto the link just hung.',
      ],
      note: 'Green = the merged chain so far. Pink = the hook set in this move.',
      scene: pick({
        ...zip,
        headline: 'Compare fronts, hang the smaller',
        frames: [
          {
            hint: 'Start: fronts are 1 (l1) and 1 (l2). cur is on the hook D.',
            labels,
            nodes: { D: 'current' },
            tags: { D: 'cur', a1: 'l1', b1: 'l2' },
            edges: [own('a1', 'a2'), own('a2', 'a4'), own('b1', 'b3'), own('b3', 'b4')],
            board: [
              { label: 'compare', value: '1 vs 1', tone: 'purple' },
              { label: 'chain', value: '—', tone: 'green' },
            ],
          },
          {
            hint: '1 vs 1 is a tie, and 1 < 1 is false — so l2’s 1 hangs on D. l2 steps to 3.',
            labels,
            nodes: { D: 'visited', b1: 'current' },
            tags: { b1: 'cur', a1: 'l1', b3: 'l2' },
            edges: [
              set('D', 'b1'),
              own('a1', 'a2'),
              own('a2', 'a4'),
              own('b1', 'b3'),
              own('b3', 'b4'),
            ],
            board: [
              { label: 'compare', value: '1 vs 1', tone: 'purple' },
              { label: 'take', value: 'l2 (tie)', tone: 'orange' },
              { label: 'chain', value: '1', tone: 'green' },
            ],
          },
          {
            hint: '1 vs 3: l1’s 1 is smaller. Hook it after cur. l1 steps to 2.',
            labels,
            nodes: { D: 'visited', b1: 'visited', a1: 'current' },
            tags: { a1: 'cur', a2: 'l1', b3: 'l2' },
            edges: [
              chain('D', 'b1'),
              set('b1', 'a1'),
              own('a1', 'a2'),
              own('a2', 'a4'),
              own('b3', 'b4'),
            ],
            board: [
              { label: 'compare', value: '1 vs 3', tone: 'purple' },
              { label: 'take', value: 'l1', tone: 'blue' },
              { label: 'chain', value: '1 1', tone: 'green' },
            ],
          },
          {
            hint: '2 vs 3: l1’s 2 is smaller. It was already hooked after 1, so the link stays.',
            labels,
            nodes: { D: 'visited', b1: 'visited', a1: 'visited', a2: 'current' },
            tags: { a2: 'cur', a4: 'l1', b3: 'l2' },
            edges: [
              chain('D', 'b1'),
              chain('b1', 'a1'),
              set('a1', 'a2'),
              own('a2', 'a4'),
              own('b3', 'b4'),
            ],
            board: [
              { label: 'compare', value: '2 vs 3', tone: 'purple' },
              { label: 'take', value: 'l1', tone: 'blue' },
              { label: 'chain', value: '1 1 2', tone: 'green' },
            ],
          },
          {
            hint: '4 vs 3: l2’s 3 is smaller. 2 now hooks to 3 instead of 4. l2 steps to its 4.',
            labels,
            nodes: { D: 'visited', b1: 'visited', a1: 'visited', a2: 'visited', b3: 'current' },
            tags: { b3: 'cur', a4: 'l1', b4: 'l2' },
            edges: [
              chain('D', 'b1'),
              chain('b1', 'a1'),
              chain('a1', 'a2'),
              set('a2', 'b3'),
              own('b3', 'b4'),
            ],
            board: [
              { label: 'compare', value: '4 vs 3', tone: 'purple' },
              { label: 'take', value: 'l2', tone: 'orange' },
              { label: 'chain', value: '1 1 2 3', tone: 'green' },
            ],
          },
          {
            hint: '4 vs 4: a tie again, so l2’s 4 goes on. l2 runs out: it is nil now.',
            labels,
            nodes: {
              D: 'visited',
              b1: 'visited',
              a1: 'visited',
              a2: 'visited',
              b3: 'visited',
              b4: 'current',
            },
            tags: { b4: 'cur', a4: 'l1' },
            edges: [
              chain('D', 'b1'),
              chain('b1', 'a1'),
              chain('a1', 'a2'),
              chain('a2', 'b3'),
              set('b3', 'b4'),
            ],
            board: [
              { label: 'compare', value: '4 vs 4', tone: 'purple' },
              { label: 'take', value: 'l2 (tie)', tone: 'orange' },
              { label: 'l2', value: 'nil', tone: 'orange' },
            ],
            say: { text: 'one chain is empty — the loop stops', tone: 'ink' },
          },
        ],
      }),
    },
    {
      id: 'leftover',
      label: 'The leftover',
      title: 'Hang the leftover in one go',
      tone: 'purple',
      body: [
        'l2 is empty, but l1 still has its [[blue|4]]. Everything left in a sorted chain is bigger than what is already hung, and it is in order.',
        'So there is nothing to compare: hook the **whole rest** of l1 after cur in a single move.',
      ],
      note: 'If the leftover were 4 → 7 → 9, one hook would still carry all three.',
      scene: pick({
        ...zip,
        headline: 'One list ran out: hook the rest',
        frames: [
          {
            hint: 'l1 is not nil, so cur.Next = l1: the last 4 hangs after l2’s 4.',
            labels,
            nodes: {
              D: 'visited',
              b1: 'visited',
              a1: 'visited',
              a2: 'visited',
              b3: 'visited',
              b4: 'current',
              a4: 'visited',
            },
            tags: { b4: 'cur', a4: 'l1' },
            edges: [
              chain('D', 'b1'),
              chain('b1', 'a1'),
              chain('a1', 'a2'),
              chain('a2', 'b3'),
              chain('b3', 'b4'),
              set('b4', 'a4'),
            ],
            board: [
              { label: 'l1', value: '4', tone: 'blue' },
              { label: 'l2', value: 'nil', tone: 'orange' },
              { label: 'chain', value: '1 1 2 3 4 4', tone: 'green' },
            ],
          },
        ],
      }),
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the chain after the hook',
      tone: 'pink',
      body: [
        'Follow the green links starting **after** the hook: [[green|1 → 1 → 2 → 3 → 4 → 4]].',
        'The hook D was only a helper, so the function returns dummy.Next — the first real link, l2’s 1.',
      ],
      note: 'Answer: 1 → 1 → 2 → 3 → 4 → 4, made of the same six links.',
      scene: pick({
        ...zip,
        headline: 'The zigzag is the sorted chain',
        frames: [
          {
            hint: 'From D: 1 (l2), 1 (l1), 2 (l1), 3 (l2), 4 (l2), 4 (l1).',
            labels,
            nodes: {
              D: 'dim',
              b1: 'done',
              a1: 'done',
              a2: 'done',
              b3: 'done',
              b4: 'done',
              a4: 'done',
            },
            tags: { b1: 'head' },
            edges: [
              chain('D', 'b1'),
              chain('b1', 'a1'),
              chain('a1', 'a2'),
              chain('a2', 'b3'),
              chain('b3', 'b4'),
              chain('b4', 'a4'),
            ],
            board: [
              { label: 'return', value: 'dummy.Next', tone: 'pink' },
              { label: 'chain', value: '1 1 2 3 4 4', tone: 'green' },
            ],
            say: { text: 'six links, five comparisons, no new links', tone: 'green' },
          },
        ],
      }),
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'dummy is the hook, cur is the end-of-chain finger, and the loop is the zip you just watched. The if after the loop hangs the leftover.',
      ],
      note: 'Each link is hooked once, so the work grows with the total number of links.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc mergeTwoSortedLists(l1, l2 *ListNode) *ListNode {\n\tdummy := &ListNode{}\n\tcur := dummy\n\tfor l1 != nil && l2 != nil {\n\t\tif l1.Val < l2.Val {\n\t\t\tcur.Next = l1\n\t\t\tl1 = l1.Next\n\t\t} else {\n\t\t\tcur.Next = l2\n\t\t\tl2 = l2.Next\n\t\t}\n\t\tcur = cur.Next\n\t}\n\tif l1 != nil {\n\t\tcur.Next = l1\n\t} else {\n\t\tcur.Next = l2\n\t}\n\treturn dummy.Next\n}\n',
        notes: [
          {
            match: 'dummy := &ListNode{}',
            note: 'the hook D: the chain hangs off it',
            tone: 'purple',
            role: 'setup',
            why: "We don't know which link starts the chain yet, so every link, the first too, hangs after something.",
          },
          {
            match: 'cur := dummy',
            note: 'cur starts on the hook',
            tone: 'pink',
            role: 'setup',
            why: 'cur always marks the end of the new chain, so hanging a link is one step.',
          },
          {
            match: 'for l1 != nil && l2 != nil {',
            note: 'both chains still have links',
            tone: 'green',
            role: 'loop',
            why: 'Only the two front links can be the next smallest, so we compare while both exist.',
          },
          {
            match: 'if l1.Val < l2.Val {',
            note: 'strictly smaller — a tie goes to l2',
            tone: 'orange',
            role: 'compare',
            why: "On 1 vs 1 this is false, so l2's 1 is hung first.",
          },
          {
            match: 'cur.Next = l1',
            note: 'hang l1’s front after cur',
            tone: 'blue',
            role: 'move',
            why: 'Re-hooks the link we already have; no new link is made.',
          },
          {
            match: 'l1 = l1.Next',
            note: 'l1’s finger steps forward',
            tone: 'blue',
            role: 'move',
            why: "Its next link becomes l1's new front.",
          },
          {
            match: 'cur.Next = l2',
            note: 'or hang l2’s front',
            tone: 'orange',
            role: 'move',
            why: "l2's front is smaller or tied.",
          },
          {
            match: 'l2 = l2.Next',
            note: 'l2’s finger steps forward',
            tone: 'orange',
            role: 'move',
            why: "Its next link becomes l2's new front.",
          },
          {
            match: 'cur = cur.Next',
            note: 'cur moves onto the new link',
            tone: 'pink',
            role: 'move',
            why: 'The link just hung is the new end of the chain.',
          },
          {
            match: 'if l1 != nil {',
            note: 'one ran out: hook the whole rest',
            tone: 'purple',
            role: 'branch',
            why: 'The leftover is sorted and bigger than everything hung, so no comparing is needed.',
          },
          {
            match: 'cur.Next = l1',
            note: 'l1’s leftover: the last 4',
            tone: 'blue',
            role: 'move',
            why: "l2 ran out after its 4, so l1's 4 hangs on in one move.",
          },
          {
            match: 'cur.Next = l2',
            note: 'or l2’s leftover',
            tone: 'orange',
            role: 'move',
            why: 'If l1 ran out first, the rest of l2 hangs on instead.',
          },
          {
            match: 'return dummy.Next',
            note: 'skip the hook: the real head',
            tone: 'green',
            role: 'result',
            why: "The hook was only a helper; the chain 1 → 1 → 2 → 3 → 4 → 4 starts with l2's 1.",
          },
        ],
        cost: {
          time: 'one comparison per hooked link → O(n + m)',
          space: 'just the hook and three fingers → O(1)',
        },
      },
    },
  ],
};

export default spec;
