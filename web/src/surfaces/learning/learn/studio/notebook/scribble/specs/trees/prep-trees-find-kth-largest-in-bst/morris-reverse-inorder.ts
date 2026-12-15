import type { GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the BST [5, 3, 6, 2, 4, null, null, 1], k = 3 → 4 (same as the reference).
 * (5 on top; 3 left, 6 right; 2 and 4 under 3; 1 is 2's left child.)
 * Instrumented Go (morris-reverse-inorder.go):
 *   cur 5: right side, predecessor 6, 6.Left empty → thread 6→5, go right to 6
 *   cur 6: no right → count 6, k = 2, go left (thread) to 5
 *   cur 5: predecessor 6 points back → untie, count 5, k = 1, go left to 3
 *   cur 3: right side, predecessor 4, 4.Left empty → thread 4→3, go right to 4
 *   cur 4: no right → count 4, k = 0, answer = 4, go left (thread) to 3
 *   cur 3: predecessor 4 points back → untie, k already 0 (no count), go left to 2
 *   cur 2: no right, k 0, go left to 1
 *   cur 1: no right, k 0, go left to nil → loop ends
 *   answer 4; every link is back as it started.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '5', x: 50, y: 6 },
    { id: '3', x: 28, y: 36 },
    { id: '6', x: 74, y: 36 },
    { id: '2', x: 14, y: 66 },
    { id: '4', x: 42, y: 66 },
    { id: '1', x: 4, y: 94 },
  ],
  edges: [
    { from: '5', to: '3' },
    { from: '5', to: '6' },
    { from: '3', to: '2' },
    { from: '3', to: '4' },
    { from: '2', to: '1' },
  ],
};

/** The tree plus the hidden thread arrows a scene ties (each scene must show its own). */
function threaded(...links: [string, string][]): Omit<GraphScene, 'frames' | 'headline'> {
  return {
    ...tree,
    edges: [
      ...tree.edges,
      ...links.map(([from, to]) => ({ from, to, hidden: true, directed: true })),
    ],
  };
}

type Edge = NonNullable<GraphFrame['edges']>[number];
const thread = (from: string, to: string): Edge => ({ from, to, tone: 'orange', style: 'dashed' });
const untie = (from: string, to: string): Edge => ({ from, to, tone: 'red', style: 'cross' });

/** Counted tags green with their rank (the 3rd pink); passed-with-k-0 tags yellow "skip". */
function morris(
  counted: string[],
  skipped: string[],
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: NonNullable<GraphFrame['tags']> = {};
  counted.forEach((id, i) => {
    nodes[id] = 'done';
    tones[id] = i === 2 ? 'pink' : 'green';
    tags[id] = `#${i + 1}`;
  });
  for (const id of skipped) {
    nodes[id] = 'visited';
    tones[id] = 'yellow';
    tags[id] = 'skip';
  }
  if (now) {
    nodes[now] = 'current';
    if (!tones[now]) tones[now] = 'orange';
  }
  return { nodes, tones, tags };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-find-kth-largest-in-bst',
  solution: {
    approachId: 'morris-reverse-inorder',
    label: 'Morris reverse inorder',
    file: 'variants/morris-reverse-inorder.go',
  },
  title: 'Kth Largest by Morris threads',
  kicker: 'Walk the number tree biggest first with no stack: tie threads, then untie them',
  steps: [
    {
      id: 'story',
      label: 'The number tree',
      title: 'Find the 3rd biggest number',
      tone: 'teal',
      body: [
        'Six numbered tags hang in a tree with a strict rule: everything down the **left** of a tag is smaller, everything down the **right** is bigger.',
        'We want the [[pink|3rd biggest]] number (k = 3). Biggest is 1st, next is 2nd, then 3rd.',
      ],
      note: 'All the numbers are different, and k is never more than the number of tags.',
      scene: {
        kind: 'story',
        headline: 'BST [5, 3, 6, 2, 4, -, -, 1], k = 3',
        props: [
          { icon: 'tree', label: 'Number tree', sub: '6 tags', tone: 'teal', badge: '6' },
          { icon: 'scale', label: 'The rule', sub: 'left < me < right', tone: 'blue' },
          { icon: 'trophy', label: '3rd biggest', sub: 'k = 3', tone: 'pink', badge: 'k=3' },
        ],
        arrows: [
          { from: 0, to: 2, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: borrowed threads show the way back up.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Remember the way, or leave threads?',
      tone: 'pink',
      body: [
        'The main way reads right side, me, left side with recursion and stops the moment k reaches 0. Go remembers the way back up, one waiting call per level: O(h) memory.',
        'Morris reads the same order with [[orange|no extra memory]]: it ties empty left links as threads back up. The catch: it must finish the whole walk to untie every thread, so it always costs O(n).',
      ],
      note: 'Same tree, same order (6, 5, 4…), same answer: 4.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to read biggest first',
        cards: [
          {
            title: 'Reverse inorder',
            lines: ['right, me, left (recursion)', 'stops early: O(h + k)', 'the main way'],
            value: 'O(h) stack',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Morris threads',
            lines: ['same order, no call stack', 'threads lead back up', 'walks all: O(n)'],
            value: 'O(1) extra',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
        footer: 'Here we follow the threads.',
      },
    },
    {
      id: 'thread',
      label: 'Tie a thread',
      title: 'Before going right, tie a thread back',
      tone: 'orange',
      body: [
        'Reading biggest first, the tag read just before 5 is the **smallest** on 5’s right side: step right once, then left as far as you can. Here that is [[orange|6]].',
        '6’s left link is empty, so borrow it: point it back at 5. After 6 is counted, “go left” from 6 lands right back on 5. No stack needed.',
      ],
      note: 'An empty left link is borrowed only for a while; the walk unties it on the way back.',
      scene: {
        ...threaded(['6', '5']),
        headline: 'The thread from 6 back to 5',
        frames: [
          {
            hint: 'At 5. Its right side is read first; the last tag read there is its leftmost: 6.',
            nodes: { '5': 'current', '6': 'frontier' },
            tones: { '5': 'orange', '6': 'orange' },
            edges: [{ from: '5', to: '6', tone: 'orange', style: 'bold' }],
          },
          {
            hint: '6’s left link is empty. Tie it back to 5: that is the thread.',
            nodes: { '5': 'current', '6': 'frontier' },
            tones: { '5': 'orange', '6': 'orange' },
            edges: [thread('6', '5')],
            board: [{ label: '6.Left', value: 'empty → 5', tone: 'orange' }],
            say: { text: 'the thread is the way back up', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Count down k',
      title: 'Thread, count, untie, all the way down',
      tone: 'green',
      body: [
        'At each tag: no right side? Then it is the biggest one not yet read, so **count** it (k goes down) and go left. A right side? Look at its leftmost tag. No thread yet: tie one and go right. A thread already: we are back, so [[red|untie]] it, count, go left.',
      ],
      note: 'The strip lists the tags counted so far, biggest first.',
      scene: {
        ...threaded(['6', '5'], ['4', '3']),
        headline: 'Dashed arrows are threads',
        frames: [
          {
            hint: 'Start: current = 5, k = 3. 5 has a right side, so bigger tags are waiting there.',
            ...morris([], [], '5'),
            strip: { label: 'counted', items: [] },
            board: [{ label: 'k', value: '3', tone: 'orange' }],
          },
          {
            hint: 'The leftmost of 5’s right side is 6. Its left is empty: thread 6 → 5, go right.',
            ...morris([], [], '5'),
            nodes: { '5': 'current', '6': 'frontier' },
            tones: { '5': 'orange', '6': 'orange' },
            edges: [thread('6', '5')],
            strip: { label: 'counted', items: [] },
            board: [{ label: 'k', value: '3', tone: 'orange' }],
          },
          {
            hint: '6 has no right side: count it, k = 2. Going left follows the thread back to 5.',
            ...morris(['6'], [], '6'),
            edges: [thread('6', '5')],
            strip: { label: 'counted', items: ['6'] },
            board: [{ label: 'k', value: '2', tone: 'orange' }],
          },
          {
            hint: '6’s thread already points at 5: its right side is done. Untie it, count 5: k = 1.',
            ...morris(['6', '5'], [], '5'),
            edges: [untie('6', '5')],
            strip: { label: 'counted', items: ['6', '5'] },
            board: [{ label: 'k', value: '1', tone: 'orange' }],
          },
          {
            hint: 'Go left to 3. The leftmost of its right side is 4: thread 4 → 3, go right to 4.',
            ...morris(['6', '5'], [], '3'),
            nodes: { '6': 'done', '5': 'done', '3': 'current', '4': 'frontier' },
            tones: { '6': 'green', '5': 'green', '3': 'orange', '4': 'orange' },
            edges: [thread('4', '3')],
            strip: { label: 'counted', items: ['6', '5'] },
            board: [{ label: 'k', value: '1', tone: 'orange' }],
          },
          {
            hint: '4 has no right side: count it, k = 0. Answer = 4! Going left follows the thread to 3.',
            ...morris(['6', '5', '4'], [], '4'),
            edges: [thread('4', '3')],
            strip: { label: 'counted', items: ['6', '5', '4'] },
            board: [
              { label: 'k', value: '0', tone: 'orange' },
              { label: 'answer', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: '4’s thread points at 3: untie it. k is already 0, so 3 is not counted. Go left.',
            ...morris(['6', '5', '4'], ['3'], '3'),
            edges: [untie('4', '3')],
            strip: { label: 'counted', items: ['6', '5', '4'] },
            board: [
              { label: 'k', value: '0', tone: 'orange' },
              { label: 'answer', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: '2 has no right side, but k is 0: no count. Go left to 1.',
            ...morris(['6', '5', '4'], ['3', '2'], '2'),
            strip: { label: 'counted', items: ['6', '5', '4'] },
            board: [
              { label: 'k', value: '0', tone: 'orange' },
              { label: 'answer', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: '1: no right side, no count. Its left is empty, so current = nil and the loop ends.',
            ...morris(['6', '5', '4'], ['3', '2', '1'], '1'),
            strip: { label: 'counted', items: ['6', '5', '4'] },
            board: [
              { label: 'k', value: '0', tone: 'orange' },
              { label: 'answer', value: '4', tone: 'pink' },
            ],
            say: { text: 'loop over: no threads left', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'tidy',
      label: 'Untie everything',
      title: 'Why not stop as soon as k is 0?',
      tone: 'red',
      body: [
        'When k hits 0 at tag 4, the thread 4 → 3 is still tied. Return then and 4 would keep 3 as a fake left child: anyone walking the tree later would go round 3 → 4 → 3 → 4 forever.',
        'So Morris walks on until current runs out, untying every thread. That is why it costs [[red|O(n)]] even when k is small.',
      ],
      note: 'The k > 0 checks let the walk keep going without counting anything else.',
      scene: {
        ...threaded(['4', '3']),
        headline: 'At the answer, and at the end',
        frames: [
          {
            hint: 'k just hit 0 at 4, and the thread 4 → 3 is still in the tree.',
            nodes: { '4': 'current', '3': 'frontier' },
            tones: { '4': 'pink', '3': 'red' },
            edges: [{ from: '4', to: '3', tone: 'red', style: 'dashed' }],
            board: [
              { label: 'answer', value: '4', tone: 'pink' },
              { label: 'threads tied', value: '1', tone: 'red' },
            ],
            say: { text: 'returning here would leave a loop', tone: 'red' },
          },
          {
            hint: 'Walking on unties it, then passes 3, 2 and 1. Every link is back as it began.',
            nodes: { '5': 'done', '3': 'done', '6': 'done', '2': 'done', '4': 'done', '1': 'done' },
            tones: {
              '5': 'green',
              '3': 'green',
              '6': 'green',
              '2': 'green',
              '4': 'green',
              '1': 'green',
            },
            board: [
              { label: 'answer', value: '4', tone: 'pink' },
              { label: 'threads tied', value: '0', tone: 'green' },
            ],
            say: { text: 'the tree is just as we found it', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The 3rd biggest is 4',
      tone: 'pink',
      body: [
        'Counting biggest first went 6, 5, [[pink|4]]. The third count landed on 4, so the answer is 4.',
        'Two threads were tied and both were untied. The only extra memory was a few pointers.',
      ],
      note: 'findKthLargestInBst([5, 3, 6, 2, 4, null, null, 1], 3) → 4.',
      scene: {
        ...tree,
        headline: '6, 5, 4 → the 3rd is 4',
        frames: [
          {
            hint: 'Ranks 1, 2, 3 went to 6, 5 and 4. Tags 3, 2 and 1 were passed but never counted.',
            nodes: { '6': 'done', '5': 'done', '4': 'done', '3': 'dim', '2': 'dim', '1': 'dim' },
            tones: { '6': 'green', '5': 'green', '4': 'pink' },
            tags: { '6': '#1', '5': '#2', '4': '#3' },
            board: [
              { label: 'k', value: '3' },
              { label: 'answer', value: '4', tone: 'pink' },
            ],
            say: { text: '3rd biggest = 4', tone: 'pink' },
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
        'One loop moves current around. No right side: count and go left. Otherwise find the leftmost tag of the right side: tie a thread and go right, or untie it, count, and go left.',
      ],
      note: 'Going left after counting may follow a thread: that is how the walk climbs back up.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc findKthLargestInBst(root *TreeNode, k int) int {\n\tanswer := 0\n\tcurrent := root\n\tfor current != nil {\n\t\tif current.Right == nil {\n\t\t\tif k > 0 {\n\t\t\t\tk--\n\t\t\t\tif k == 0 {\n\t\t\t\t\tanswer = current.Val\n\t\t\t\t}\n\t\t\t}\n\t\t\tcurrent = current.Left\n\t\t\tcontinue\n\t\t}\n\t\tpredecessor := current.Right\n\t\tfor predecessor.Left != nil && predecessor.Left != current {\n\t\t\tpredecessor = predecessor.Left\n\t\t}\n\t\tif predecessor.Left == nil {\n\t\t\tpredecessor.Left = current\n\t\t\tcurrent = current.Right\n\t\t\tcontinue\n\t\t}\n\t\tpredecessor.Left = nil\n\t\tif k > 0 {\n\t\t\tk--\n\t\t\tif k == 0 {\n\t\t\t\tanswer = current.Val\n\t\t\t}\n\t\t}\n\t\tcurrent = current.Left\n\t}\n\treturn answer\n}',
        notes: [
          {
            match: 'answer := 0',
            note: 'the tag we are hunting',
            tone: 'pink',
            role: 'setup',
            why: 'The answer is saved here, because the walk can’t return early: it must untie every thread first.',
          },
          {
            match: 'current := root',
            note: 'start at the top, k = 3',
            tone: 'blue',
            role: 'setup',
            why: 'One pointer moves around the tree; Morris needs no stack.',
          },
          {
            match: 'for current != nil {',
            note: 'walk until current runs out',
            tone: 'blue',
            role: 'loop',
            why: 'The walk ends only after the smallest tag, which is why Morris always costs O(n).',
          },
          {
            match: 'if current.Right == nil {',
            note: 'no bigger side: read this tag now',
            tone: 'green',
            role: 'branch',
            why: 'Nothing bigger hangs to the right, so this is the biggest tag not yet read.',
          },
          {
            match: 'if k > 0 {',
            note: 'still counting?',
            tone: 'yellow',
            role: 'guard',
            why: 'Once k hits 0 the walk goes on only to untie threads, so later tags are not counted.',
          },
          {
            match: 'k--',
            note: 'count it: 6, then 4',
            tone: 'green',
            role: 'update',
            why: 'Counting down: k is how many more tags until the answer.',
          },
          {
            match: 'if k == 0 {',
            note: 'was that the 3rd?',
            tone: 'pink',
            role: 'compare',
            why: 'The tag that brings k to 0 is the k-th biggest.',
          },
          {
            match: 'answer = current.Val',
            note: 'k hit 0: answer = 4',
            tone: 'pink',
            role: 'store',
            why: 'Saved instead of returned, so the thread 4 → 3 can still be untied.',
          },
          {
            match: 'current = current.Left',
            note: 'go left (maybe along a thread)',
            tone: 'teal',
            role: 'move',
            why: 'From 6, the left link is a thread, so “go left” climbs back up to 5.',
          },
          {
            match: 'continue',
            note: 'next tag',
            tone: 'teal',
            role: 'guard',
            why: 'This tag is done; skip the thread-tying part.',
          },
          {
            match: 'predecessor := current.Right',
            note: 'the tag read just before me…',
            tone: 'orange',
            role: 'setup',
            why: 'Reading biggest first, the tag just before me is the smallest one of my right side.',
          },
          {
            match: 'for predecessor.Left != nil && predecessor.Left != current {',
            note: '…is the leftmost of my right side',
            tone: 'orange',
            role: 'loop',
            why: 'Stopping at a link back to me tells the second visit apart from the first.',
          },
          {
            match: 'predecessor = predecessor.Left',
            note: 'one step further left',
            tone: 'orange',
            role: 'move',
            why: 'Keep going left to reach the smallest tag on that side.',
          },
          {
            match: 'if predecessor.Left == nil {',
            note: 'no thread yet? first visit',
            tone: 'orange',
            role: 'branch',
            why: 'The empty left link is the only memory that says we have not been here yet.',
          },
          {
            match: 'predecessor.Left = current',
            note: 'tie a thread: 6 → 5, 4 → 3',
            tone: 'orange',
            role: 'move',
            why: 'The thread is the way back up after the right side is read, so no stack is needed.',
          },
          {
            match: 'current = current.Right',
            note: 'then go to the bigger side',
            tone: 'purple',
            role: 'move',
            why: 'Bigger tags must be counted before me.',
          },
          {
            match: 'continue',
            note: 'read the right side first',
            tone: 'purple',
            role: 'guard',
            why: 'This tag is counted later, when the thread brings us back.',
          },
          {
            match: 'predecessor.Left = nil',
            note: 'back again: untie the thread',
            tone: 'red',
            role: 'move',
            why: 'Untying hands the tree back unchanged; skipping it would leave a loop 3 → 4 → 3.',
          },
          {
            match: 'if k > 0 {',
            note: 'still counting?',
            tone: 'yellow',
            role: 'guard',
            why: 'At 3, k is already 0, so it is untied but not counted.',
          },
          {
            match: 'k--',
            note: 'count me: 5',
            tone: 'green',
            role: 'update',
            why: 'My whole right side is read, so now it is my turn.',
          },
          {
            match: 'if k == 0 {',
            note: 'was that the k-th?',
            tone: 'pink',
            role: 'compare',
            why: 'A tag with a right side can be the answer too, like 5 when k = 2.',
          },
          {
            match: 'answer = current.Val',
            note: 'save the answer',
            tone: 'pink',
            role: 'store',
            why: 'Saved, not returned: there may still be threads to untie.',
          },
          {
            match: 'current = current.Left',
            note: 'go on to the smaller side',
            tone: 'teal',
            role: 'move',
            why: 'After me come the smaller tags on my left.',
          },
          {
            match: 'return answer',
            note: 'all threads untied: 4',
            tone: 'pink',
            role: 'result',
            why: 'The walk is over and the tree is as it started; the third biggest was 4.',
          },
        ],
        cost: {
          time: 'every tag visited, each thread walked twice → O(n)',
          space: 'a few pointers; threads reuse empty links → O(1)',
        },
      },
    },
  ],
};

export default spec;
