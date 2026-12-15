import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: l1 = 1 → 2 → 4, l2 = 1 → 3 → 4  →  1 → 1 → 2 → 3 → 4 → 4 (same as the reference).
 * Instrumented trace of the recursive merge (a* = l1's links, b* = l2's):
 *   call 1  a1 vs b1: 1 < 1 false → pick b1 (l2), ask merge(a1, b3)
 *   call 2  a1 vs b3: 1 < 3       → pick a1 (l1), ask merge(a2, b3)
 *   call 3  a2 vs b3: 2 < 3       → pick a2 (l1), ask merge(a4, b3)
 *   call 4  a4 vs b3: 4 < 3 false → pick b3 (l2), ask merge(a4, b4)
 *   call 5  a4 vs b4: 4 < 4 false → pick b4 (l2), ask merge(a4, nil)
 *   call 6  l2 == nil → return a4
 *   back in 5: b4.Next = a4 → 4 4          back in 4: b3.Next = b4 (unchanged) → 3 4 4
 *   back in 3: a2.Next = b3 (was a4)       back in 2: a1.Next = a2 (unchanged)
 *   back in 1: b1.Next = a1 (was b3) → returns b1: 1 1 2 3 4 4
 */

const labels = { a1: '1', a2: '2', a4: '4', b1: '1', b3: '3', b4: '4' };

const zip: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'b1', x: 8, y: 78 },
    { id: 'a1', x: 24, y: 12 },
    { id: 'a2', x: 40, y: 12 },
    { id: 'b3', x: 58, y: 78 },
    { id: 'b4', x: 74, y: 78 },
    { id: 'a4', x: 92, y: 12 },
  ],
  edges: [
    { from: 'a1', to: 'a2', hidden: true },
    { from: 'a2', to: 'a4', hidden: true },
    { from: 'b1', to: 'b3', hidden: true },
    { from: 'b3', to: 'b4', hidden: true },
    { from: 'b4', to: 'a4', hidden: true },
    { from: 'a2', to: 'b3', hidden: true },
    { from: 'b1', to: 'a1', hidden: true },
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
/** A link still as it was in its own list. */
const own = (from: string, to: string): Edges[number] => ({
  from,
  to,
  tone: 'faint',
  style: 'dashed',
});
/** A link already set by a finished call. */
const chain = (from: string, to: string): Edges[number] => ({ from, to, tone: 'green' });
/** The link this call sets. */
const set = (from: string, to: string): Edges[number] => ({ from, to, tone: 'pink' });
/** The old link this call overwrites. */
const gone = (from: string, to: string): Edges[number] => ({
  from,
  to,
  tone: 'red',
  style: 'cross',
});

const untouched: Edges = [own('a1', 'a2'), own('a2', 'a4'), own('b1', 'b3'), own('b3', 'b4')];

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-merge-two-sorted-lists',
  solution: {
    approachId: 'recursive-merge',
    label: 'Recursive merge',
    file: 'variants/recursive.go',
  },
  title: 'Merge Two Sorted Lists by recursion',
  kicker: 'The smaller front link goes first, then asks for the rest to be merged',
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
        footer: 'This time: each call hooks one link and asks for the rest.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'One loop, or a call for every link?',
      tone: 'pink',
      body: [
        'The main way nails up a hook D, keeps a finger cur on the end of the new chain, and loops: hang the smaller front, step, repeat.',
        'This way has no hook and no loop. The smaller front [[green|goes first]], and what comes after it is **the same job, one link smaller** — so the function calls itself for that part, then hooks the answer on.',
      ],
      note: 'Both look at each link once. The price here: one call waits for every picked link, so memory grows with the chains.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to zip the chains',
        cards: [
          {
            title: 'Zip the fronts',
            lines: ['hook D and a finger cur', 'loop: hang the smaller', 'the main way'],
            value: 'O(1) space',
            tone: 'blue',
            icon: 'chain',
          },
          {
            title: 'Ask the rest',
            lines: [
              'smaller front goes first',
              'it asks: merge the rest',
              'hooks on what comes back',
            ],
            value: 'O(m+n) stack',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Same time, O(m + n). Here we follow the calls.',
      },
    },
    {
      id: 'idea',
      label: 'Smaller first',
      title: 'Smaller front + merge of the rest',
      tone: 'orange',
      body: [
        'Look only at the two fronts: 1 and 1. Is 1 < 1? No — so [[orange|l2’s 1]] goes first. A tie goes to l2.',
        'What comes after it? The merge of everything else: [[blue|1 → 2 → 4]] with [[orange|3 → 4]]. Same job, one link shorter. So the function just **asks itself** for that.',
      ],
      note: 'The asking stops when one chain is empty: then the answer is simply the other chain.',
      scene: pick({
        ...zip,
        headline: 'Top: chain l1 · bottom: chain l2',
        frames: [
          {
            hint: 'Fronts: 1 (l1) and 1 (l2). 1 < 1 is false, so l2’s 1 goes first.',
            labels,
            nodes: { b1: 'current' },
            tags: { a1: 'l1', b1: 'l2' },
            edges: untouched,
            board: [
              { label: 'compare', value: '1 vs 1', tone: 'purple' },
              { label: 'first', value: 'l2’s 1', tone: 'orange' },
            ],
          },
          {
            hint: 'Everything after it is merge(1 2 4, 3 4): the same puzzle, one link shorter.',
            labels,
            nodes: {
              b1: 'current',
              a1: 'frontier',
              a2: 'frontier',
              a4: 'frontier',
              b3: 'frontier',
              b4: 'frontier',
            },
            tags: { b1: 'first', a1: 'l1', b3: 'l2' },
            edges: untouched,
            board: [
              { label: 'first', value: 'l2’s 1', tone: 'orange' },
              { label: 'then', value: 'merge(1 2 4, 3 4)', tone: 'purple' },
            ],
            say: { text: 'smaller front + merge(the rest)', tone: 'ink' },
          },
        ],
      }),
    },
    {
      id: 'dive',
      label: 'Ask, ask, ask',
      title: 'Each call picks one and asks on',
      tone: 'blue',
      body: [
        'Every call compares two fronts, picks the smaller, and **waits** while a new call merges what is left.',
        'The [[purple|stack]] lists the calls still waiting, newest on the right. Nothing is re-hooked yet: every arrow is still the old one.',
      ],
      note: 'Each stack item names the link its call picked: l2:1 means l2’s first 1.',
      scene: pick({
        ...zip,
        headline: 'Every call waits for the next one',
        frames: [
          {
            hint: 'Call 1: 1 vs 1. 1 < 1 is false, so l2’s 1 is picked. It asks to merge 1 2 4 with 3 4.',
            labels,
            nodes: { b1: 'current' },
            tags: { a1: 'l1', b1: 'l2' },
            edges: untouched,
            strip: { label: 'stack', items: ['l2:1'] },
            board: [
              { label: 'compare', value: '1 vs 1', tone: 'purple' },
              { label: 'pick', value: 'l2 (tie)', tone: 'orange' },
              { label: 'asks', value: '1 2 4 + 3 4', tone: 'blue' },
            ],
          },
          {
            hint: 'Call 2: 1 vs 3. l1’s 1 is smaller, so it is picked and asks to merge 2 4 with 3 4.',
            labels,
            nodes: { b1: 'visited', a1: 'current' },
            tags: { a1: 'l1', b3: 'l2' },
            edges: untouched,
            strip: { label: 'stack', items: ['l2:1', 'l1:1'] },
            board: [
              { label: 'compare', value: '1 vs 3', tone: 'purple' },
              { label: 'pick', value: 'l1', tone: 'blue' },
              { label: 'asks', value: '2 4 + 3 4', tone: 'blue' },
            ],
          },
          {
            hint: 'Call 3: 2 vs 3. l1’s 2 is smaller, so it is picked and asks to merge 4 with 3 4.',
            labels,
            nodes: { b1: 'visited', a1: 'visited', a2: 'current' },
            tags: { a2: 'l1', b3: 'l2' },
            edges: untouched,
            strip: { label: 'stack', items: ['l2:1', 'l1:1', 'l1:2'] },
            board: [
              { label: 'compare', value: '2 vs 3', tone: 'purple' },
              { label: 'pick', value: 'l1', tone: 'blue' },
              { label: 'asks', value: '4 + 3 4', tone: 'blue' },
            ],
          },
          {
            hint: 'Call 4: 4 vs 3. 4 < 3 is false, so l2’s 3 is picked and asks to merge 4 with 4.',
            labels,
            nodes: { b1: 'visited', a1: 'visited', a2: 'visited', b3: 'current' },
            tags: { a4: 'l1', b3: 'l2' },
            edges: untouched,
            strip: { label: 'stack', items: ['l2:1', 'l1:1', 'l1:2', 'l2:3'] },
            board: [
              { label: 'compare', value: '4 vs 3', tone: 'purple' },
              { label: 'pick', value: 'l2', tone: 'orange' },
              { label: 'asks', value: '4 + 4', tone: 'blue' },
            ],
          },
          {
            hint: 'Call 5: 4 vs 4, a tie, so l2’s 4 is picked. It asks to merge 4 with nothing (nil).',
            labels,
            nodes: { b1: 'visited', a1: 'visited', a2: 'visited', b3: 'visited', b4: 'current' },
            tags: { a4: 'l1', b4: 'l2' },
            edges: untouched,
            strip: { label: 'stack', items: ['l2:1', 'l1:1', 'l1:2', 'l2:3', 'l2:4'] },
            board: [
              { label: 'compare', value: '4 vs 4', tone: 'purple' },
              { label: 'pick', value: 'l2 (tie)', tone: 'orange' },
              { label: 'asks', value: '4 + nil', tone: 'blue' },
            ],
          },
          {
            hint: 'Call 6: l2 is nil. Nothing to compare, so it returns l1 as it is: the last 4.',
            labels,
            nodes: {
              b1: 'visited',
              a1: 'visited',
              a2: 'visited',
              b3: 'visited',
              b4: 'visited',
              a4: 'current',
            },
            tags: { a4: 'l1' },
            edges: untouched,
            strip: { label: 'stack', items: ['l2:1', 'l1:1', 'l1:2', 'l2:3', 'l2:4', 'base'] },
            board: [
              { label: 'l2', value: 'nil', tone: 'orange' },
              { label: 'returns', value: 'l1’s 4', tone: 'blue' },
            ],
            say: { text: 'six calls open, no arrow changed yet', tone: 'ink' },
          },
        ],
      }),
    },
    {
      id: 'unwind',
      label: 'Hook on the way back',
      title: 'Answers come back, links hook on',
      tone: 'green',
      body: [
        'Now each waiting call gets back the merged rest and hooks it after the link it picked. Then it hands **its own link** back to the call that asked.',
        'The newest call finishes first, so the chain grows from the back: [[green|4]], then 4 4, then 3 4 4…',
      ],
      note: 'Pink = the link this call sets. Two are the same arrow as before; a crossed arrow is an old link being replaced.',
      scene: pick({
        ...zip,
        headline: 'The stack shrinks, the chain grows',
        frames: [
          {
            hint: 'Call 5 gets l1’s 4 and hooks it after l2’s 4: 4 → 4. It hands back l2’s 4.',
            labels,
            nodes: { b4: 'current', a4: 'done' },
            edges: [set('b4', 'a4'), ...untouched],
            strip: { label: 'stack', items: ['l2:1', 'l1:1', 'l1:2', 'l2:3', 'l2:4'] },
            board: [
              { label: 'set', value: 'l2’s 4 → l1’s 4', tone: 'pink' },
              { label: 'chain', value: '4 4', tone: 'green' },
            ],
          },
          {
            hint: 'Call 4 gets 4 → 4 and hooks it after 3. That arrow already pointed there.',
            labels,
            nodes: { b3: 'current', b4: 'done', a4: 'done' },
            edges: [
              chain('b4', 'a4'),
              set('b3', 'b4'),
              own('a1', 'a2'),
              own('a2', 'a4'),
              own('b1', 'b3'),
            ],
            strip: { label: 'stack', items: ['l2:1', 'l1:1', 'l1:2', 'l2:3'] },
            board: [
              { label: 'set', value: '3 → 4 (same)', tone: 'pink' },
              { label: 'chain', value: '3 4 4', tone: 'green' },
            ],
          },
          {
            hint: 'Call 3 gets 3 4 4 and hooks it after 2. The new 2 → 3 replaces the old 2 → 4.',
            labels,
            nodes: { a2: 'current', b3: 'done', b4: 'done', a4: 'done' },
            edges: [
              chain('b4', 'a4'),
              chain('b3', 'b4'),
              set('a2', 'b3'),
              gone('a2', 'a4'),
              own('a1', 'a2'),
              own('b1', 'b3'),
            ],
            strip: { label: 'stack', items: ['l2:1', 'l1:1', 'l1:2'] },
            board: [
              { label: 'set', value: '2 → 3', tone: 'pink' },
              { label: 'chain', value: '2 3 4 4', tone: 'green' },
            ],
          },
          {
            hint: 'Call 2 gets 2 3 4 4 and hooks it after l1’s 1: the same arrow as before.',
            labels,
            nodes: { a1: 'current', a2: 'done', b3: 'done', b4: 'done', a4: 'done' },
            edges: [
              chain('b4', 'a4'),
              chain('b3', 'b4'),
              chain('a2', 'b3'),
              set('a1', 'a2'),
              own('b1', 'b3'),
            ],
            strip: { label: 'stack', items: ['l2:1', 'l1:1'] },
            board: [
              { label: 'set', value: '1 → 2 (same)', tone: 'pink' },
              { label: 'chain', value: '1 2 3 4 4', tone: 'green' },
            ],
          },
          {
            hint: 'Call 1 gets 1 2 3 4 4 and hooks it after l2’s 1. The new 1 → 1 replaces 1 → 3.',
            labels,
            nodes: { b1: 'current', a1: 'done', a2: 'done', b3: 'done', b4: 'done', a4: 'done' },
            edges: [
              chain('b4', 'a4'),
              chain('b3', 'b4'),
              chain('a2', 'b3'),
              chain('a1', 'a2'),
              set('b1', 'a1'),
              gone('b1', 'b3'),
            ],
            strip: { label: 'stack', items: ['l2:1'] },
            board: [
              { label: 'set', value: '1 → 1', tone: 'pink' },
              { label: 'chain', value: '1 1 2 3 4 4', tone: 'green' },
            ],
            say: { text: 'call 1 hands back l2’s 1: the new head', tone: 'green' },
          },
        ],
      }),
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The first call hands back the head',
      tone: 'pink',
      body: [
        'Follow the green links from [[orange|l2’s first 1]]: [[green|1 → 1 → 2 → 3 → 4 → 4]].',
        'The first call hands back the link it picked, and that link **is** the head. There is no hook to skip.',
      ],
      note: 'Answer: 1 → 1 → 2 → 3 → 4 → 4, made of the same six links.',
      scene: pick({
        ...zip,
        headline: 'The zigzag is the sorted chain',
        frames: [
          {
            hint: 'From the head: 1 (l2), 1 (l1), 2 (l1), 3 (l2), 4 (l2), 4 (l1).',
            labels,
            nodes: { b1: 'done', a1: 'done', a2: 'done', b3: 'done', b4: 'done', a4: 'done' },
            tags: { b1: 'head' },
            edges: [
              chain('b1', 'a1'),
              chain('a1', 'a2'),
              chain('a2', 'b3'),
              chain('b3', 'b4'),
              chain('b4', 'a4'),
            ],
            board: [
              { label: 'returns', value: 'l2’s first 1', tone: 'pink' },
              { label: 'chain', value: '1 1 2 3 4 4', tone: 'green' },
            ],
            say: { text: 'six links, five comparisons, no new links', tone: 'green' },
          },
        ],
      }),
    },
    {
      id: 'cost',
      label: 'How deep',
      title: 'The waiting calls pile up',
      tone: 'purple',
      body: [
        'Each call does one comparison, so the time is the same as the loop: about m + n steps.',
        'But the calls **pile up** before any of them finishes — one waiting call per picked link. The loop way keeps only a hook and a finger, however long the chains are.',
      ],
      note: 'For short chains this hardly matters. For very long ones, the loop is the thriftier pick.',
      scene: {
        kind: 'growth',
        headline: 'Most calls waiting at once',
        rows: [
          { left: '6 links', right: 'up to 6 calls deep' },
          { left: '1,000 links', right: 'up to 1,000 deep' },
          { left: '1 million', right: 'up to 1 million deep' },
        ],
        mood: 'worried',
        footer: 'The loop way: one hook and one finger, always.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The first two ifs are the empty-chain answers. After that it is one comparison and one call: the picked front’s Next becomes whatever the call hands back.',
      ],
      note: 'No hook and no cur: the call stack remembers which link waits for what.',
      scene: {
        kind: 'code',
        code: 'func mergeTwoListsRecursive(l1, l2 *ListNode) *ListNode {\n\tif l1 == nil {\n\t\treturn l2\n\t}\n\tif l2 == nil {\n\t\treturn l1\n\t}\n\tif l1.Val < l2.Val {\n\t\tl1.Next = mergeTwoListsRecursive(l1.Next, l2)\n\t\treturn l1\n\t}\n\tl2.Next = mergeTwoListsRecursive(l1, l2.Next)\n\treturn l2\n}\n',
        notes: [
          {
            match: 'func mergeTwoListsRecursive',
            note: 'one call: pick a front, ask for the rest',
            tone: 'purple',
            role: 'recurse',
            why: 'Each call picks one front link and trusts a smaller call to merge the rest.',
          },
          {
            match: 'if l1 == nil',
            note: 'l1 is empty: the rest of l2 is the answer',
            tone: 'red',
            role: 'guard',
            why: 'Nothing left in l1, so the rest of l2 is already sorted.',
          },
          {
            match: 'return l2',
            note: 'hand back the rest of l2',
            tone: 'red',
            role: 'guard',
            why: 'The base case for an empty l1; never hit in the example, since l2 runs out first.',
          },
          {
            match: 'if l2 == nil',
            note: 'l2 is empty: hand back l1 as it is',
            tone: 'red',
            role: 'guard',
            why: 'The same for l2: l1’s rest needs no more work.',
          },
          {
            match: 'return l1',
            note: 'hand back the rest of l1',
            tone: 'red',
            role: 'guard',
            why: 'Call 6 has l2 empty, so it returns a4 and the recursion starts unwinding.',
          },
          {
            match: 'if l1.Val < l2.Val',
            note: 'strictly smaller — a tie goes to l2',
            tone: 'orange',
            role: 'compare',
            why: '1 < 1 is false, so the first tie picks l2’s 1.',
          },
          {
            match: 'l1.Next = mergeTwoListsRecursive',
            note: 'l1’s front waits, then hooks the rest on',
            tone: 'blue',
            role: 'recurse',
            why: 'l1’s front waits on the call stack, then hooks on the merged rest. Deep lists mean deep stacks.',
          },
          {
            match: 'return l1',
            note: 'l1’s front leads this merge',
            tone: 'blue',
            role: 'result',
            why: 'Calls 2 and 3 hand back a1 and a2, each now pointing at the merged rest.',
          },
          {
            match: 'l2.Next = mergeTwoListsRecursive',
            note: 'or l2’s front waits and hooks it on',
            tone: 'orange',
            role: 'recurse',
            why: 'Taken when l2’s front is smaller or tied: calls 1, 4 and 5 pick b1, b3 and b4, each hooking on the merged rest.',
          },
          {
            match: 'return l2',
            note: 'l2’s front leads this merge',
            tone: 'orange',
            role: 'result',
            why: 'Call 1 returns b1, the head of 1 1 2 3 4 4; calls 4 and 5 hand back b3 and b4.',
          },
        ],
        cost: {
          time: 'one call per picked link → O(m + n)',
          space: 'one waiting call per link → O(m + n) stack',
        },
      },
    },
  ],
};

export default spec;
