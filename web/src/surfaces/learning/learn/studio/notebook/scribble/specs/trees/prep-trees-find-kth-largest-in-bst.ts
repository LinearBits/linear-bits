import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the BST [5, 3, 6, 2, 4, null, null, 1], k = 3 → 4.
 * (5 on top; 3 left, 6 right; 2 and 4 under 3; 1 is 2's left child.)
 * Instrumented catalog solution (right subtree, node, left subtree):
 *   enter 5 (k 3) → enter 6 (k 3) → right nil → count 6: k 2
 *   back at 5 → count 5: k 1
 *   enter 3 (k 1) → enter 4 (k 1) → right nil → count 4: k 0 → ans = 4, return
 *   back at 3: k == 0 → return (3, 2, 1 never counted; 2 and 1 never entered)
 *   find_kth_largest_in_bst = 4.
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

/** Counted nodes green with their rank, the 3rd one pink; entered-but-uncounted nodes visited. */
function walk(
  counted: string[],
  entered: string[],
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: NonNullable<GraphFrame['tags']> = {};
  for (const id of entered) nodes[id] = 'visited';
  counted.forEach((id, i) => {
    nodes[id] = 'done';
    tones[id] = i === 2 ? 'pink' : 'green';
    tags[id] = `#${i + 1}`;
  });
  if (now) {
    nodes[now] = 'current';
    tones[now] = counted.includes(now) && counted.indexOf(now) === 2 ? 'pink' : 'orange';
  }
  return { nodes, tones, tags };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-find-kth-largest-in-bst',
  title: 'How Kth Largest in a BST works',
  kicker: 'A tree that keeps its numbers in order: grab the 3rd biggest, skip the rest',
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
        footer: 'A tree with this rule is a binary search tree (BST).',
      },
    },
    {
      id: 'sort-all',
      label: 'Sort everything?',
      title: 'Read every tag and sort them?',
      tone: 'pink',
      body: [
        'Easy plan: read all six tags, sort them biggest first, pick the 3rd. It works, but it reads **every** tag and keeps them all.',
        'The tree is already in order! If we can walk it biggest first, we can [[green|stop]] the moment we have counted 3.',
      ],
      note: 'In a tree of a million tags, k = 3 should not mean reading a million tags.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the 3rd biggest',
        cards: [
          {
            title: 'Read all, sort',
            lines: ['reads all 6 tags', 'stores all 6', 'sorts: 6 5 4 3 2 1'],
            value: '6 reads',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Biggest first',
            lines: ['walk the tree in order', 'count down k as you go', 'stop when k hits 0'],
            value: '3 counts',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'The tree’s rule already tells us where the big numbers are.',
      },
    },
    {
      id: 'rule',
      label: 'Bigger on the right',
      title: 'The rule at every tag',
      tone: 'blue',
      body: [
        'At tag 5: everything on its left (3, 2, 4, 1) is [[blue|smaller]]; 6 on its right is [[teal|bigger]].',
        'The rule holds at **every** tag, not just the top: under 3, the 2 is left (smaller) and the 4 is right (bigger).',
      ],
      note: 'So the biggest number of any part of the tree is as far right as you can go.',
      scene: {
        ...tree,
        headline: 'Left side smaller, right side bigger',
        frames: [
          {
            hint: 'At 5: left side 3, 2, 4, 1 are all smaller; the right side, 6, is bigger.',
            nodes: { '5': 'current' },
            tones: {
              '5': 'orange',
              '3': 'blue',
              '2': 'blue',
              '4': 'blue',
              '1': 'blue',
              '6': 'teal',
            },
            tags: { '3': '<5', '2': '<5', '4': '<5', '1': '<5', '6': '>5' },
          },
          {
            hint: 'At 3: 2 and 1 on its left are smaller, 4 on its right is bigger.',
            nodes: { '3': 'current', '5': 'dim', '6': 'dim' },
            tones: { '3': 'orange', '2': 'blue', '1': 'blue', '4': 'teal' },
            tags: { '2': '<3', '1': '<3', '4': '>3' },
          },
        ],
      },
    },
    {
      id: 'backwards',
      label: 'Right, me, left',
      title: 'Right side, then me, then left side',
      tone: 'purple',
      body: [
        'So visit each tag in this order: its **right** side first (all bigger), then the tag itself, then its **left** side (all smaller).',
        'That reads the numbers [[purple|biggest first]]: 6, 5, 4, 3, 2, 1. The tags show each number’s rank.',
      ],
      note: 'Left, me, right gives smallest first. We just walk it mirrored.',
      scene: {
        ...tree,
        headline: 'Tags = rank in right–me–left order',
        frames: [
          {
            hint: 'Right, me, left at every tag gives 6, 5, 4, 3, 2, 1. The 3rd one is 4.',
            nodes: { '4': 'done' },
            tones: {
              '6': 'purple',
              '5': 'purple',
              '4': 'pink',
              '3': 'purple',
              '2': 'purple',
              '1': 'purple',
            },
            tags: { '6': '#1', '5': '#2', '4': '#3', '3': '#4', '2': '#5', '1': '#6' },
            say: { text: 'we only need ranks #1, #2, #3', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Count down k',
      title: 'Count down k, stop at zero',
      tone: 'green',
      body: [
        'Walk right, me, left. Each time we reach a tag in order we **count** it: k goes down by 1. When k hits 0, that tag is the answer.',
        'After that, every waiting call sees [[red|k == 0]] and returns at once. Nobody else gets counted.',
      ],
      note: 'The strip lists the tags counted so far, biggest first.',
      scene: {
        ...tree,
        headline: 'Tags = how many we have counted',
        frames: [
          {
            hint: 'Start with k = 3. Enter 5, but first go to its right side: the bigger numbers.',
            ...walk([], [], '5'),
            board: [{ label: 'k', value: '3', tone: 'orange' }],
          },
          {
            hint: 'Enter 6. Its right side is empty, so 6 is the biggest. Count it: k = 2.',
            ...walk(['6'], ['5'], '6'),
            strip: { label: 'counted', items: ['6'] },
            board: [{ label: 'k', value: '2', tone: 'orange' }],
          },
          {
            hint: 'Back at 5: its right side is done. Count 5: k = 1. Not zero, so go left.',
            ...walk(['6', '5'], [], '5'),
            strip: { label: 'counted', items: ['6', '5'] },
            board: [{ label: 'k', value: '1', tone: 'orange' }],
          },
          {
            hint: 'Enter 3, and again go right first: enter 4.',
            ...walk(['6', '5'], ['3'], '4'),
            edges: [
              { from: '5', to: '3', tone: 'orange' },
              { from: '3', to: '4', tone: 'orange', style: 'bold' },
            ],
            strip: { label: 'counted', items: ['6', '5'] },
            board: [{ label: 'k', value: '1', tone: 'orange' }],
          },
          {
            hint: '4’s right side is empty. Count 4: k = 0. Found it: ans = 4, and return.',
            ...walk(['6', '5', '4'], ['3'], '4'),
            strip: { label: 'counted', items: ['6', '5', '4'] },
            board: [
              { label: 'k', value: '0', tone: 'orange' },
              { label: 'ans', value: '4', tone: 'pink' },
            ],
          },
          {
            hint: 'Back at 3: k is already 0, so it returns without counting. 2 and 1 are never entered.',
            ...walk(['6', '5', '4'], ['3'], null),
            nodes: {
              '6': 'done',
              '5': 'done',
              '4': 'done',
              '3': 'visited',
              '2': 'dim',
              '1': 'dim',
            },
            strip: { label: 'counted', items: ['6', '5', '4'] },
            board: [
              { label: 'k', value: '0', tone: 'orange' },
              { label: 'ans', value: '4', tone: 'pink' },
            ],
            say: { text: 'k == 0 → stop early, skip the rest', tone: 'red' },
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
        'Counting biggest first went 6, 5, [[pink|4]]. The 3rd count landed on 4, so the answer is 4.',
        'We counted only three tags, entered four, and never touched 2 or 1.',
      ],
      note: 'findKthLargestInBst([5, 3, 6, 2, 4, null, null, 1], 3) → 4.',
      scene: {
        ...tree,
        headline: '6, 5, 4 → the 3rd is 4',
        frames: [
          {
            hint: 'Ranks 1, 2, 3 went to 6, 5 and 4. The tags below 3 were never needed.',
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
        'One dfs that walks right, me, left. It counts k down at each tag in order, saves the tag where k reaches 0, and every call after that returns at once.',
      ],
      note: 'The second k == 0 check stops a parent from counting itself after its right side found the answer.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc findKthLargestInBst(root *TreeNode, k int) int {\n\tans := 0\n\tvar dfs func(*TreeNode)\n\tdfs = func(node *TreeNode) {\n\t\tif node == nil || k == 0 {\n\t\t\treturn\n\t\t}\n\t\tdfs(node.Right)\n\t\tif k == 0 {\n\t\t\treturn\n\t\t}\n\t\tk--\n\t\tif k == 0 {\n\t\t\tans = node.Val\n\t\t\treturn\n\t\t}\n\t\tdfs(node.Left)\n\t}\n\tdfs(root)\n\treturn ans\n}\n',
        notes: [
          {
            match: 'ans := 0',
            note: 'the answer, filled when k hits 0',
            tone: 'pink',
            role: 'setup',
            why: 'The walk stops deep inside the recursion, so the answer is kept outside it.',
          },
          {
            match: 'var dfs func(*TreeNode)',
            note: 'name the walker first',
            tone: 'purple',
            role: 'setup',
            why: 'Go needs the name declared before the walker can call itself.',
          },
          {
            match: 'dfs = func(node *TreeNode) {',
            note: 'walk right, me, left',
            tone: 'purple',
            role: 'recurse',
            why: 'This order reads the tags biggest first: 6, 5, 4…',
          },
          {
            match: 'if node == nil || k == 0 {',
            note: 'empty spot, or already found: stop',
            tone: 'yellow',
            role: 'guard',
            why: 'Once the answer is found there is no reason to keep walking.',
          },
          {
            match: 'return',
            note: 'go back',
            tone: 'yellow',
            role: 'guard',
            why: 'Nothing to count here.',
          },
          {
            match: 'dfs(node.Right)',
            note: 'bigger side first',
            tone: 'orange',
            role: 'recurse',
            why: 'Everything on the right is bigger, so it must be counted before this tag.',
          },
          {
            match: 'if k == 0 {',
            note: 'found on my right side: don’t count me',
            tone: 'red',
            role: 'guard',
            why: 'If the right side already found the answer, counting this tag would spoil k.',
          },
          {
            match: 'return',
            note: 'answer already found',
            tone: 'red',
            role: 'guard',
            why: 'Back at 3 after 4 was found, it returns without counting itself.',
          },
          {
            match: 'k--',
            note: 'count this tag: 6, 5, 4',
            tone: 'green',
            role: 'update',
            why: 'Each tag reached in biggest-first order uses up one place in the ranking.',
          },
          {
            match: 'if k == 0 {',
            note: 'is this the kth one?',
            tone: 'pink',
            role: 'compare',
            why: 'When k reaches 0 this tag is exactly the 3rd biggest.',
          },
          {
            match: 'ans = node.Val',
            note: 'k hit 0 here: ans = 4',
            tone: 'pink',
            role: 'store',
            why: 'Tag 4 is the third counted, so it is saved as the answer.',
          },
          {
            match: 'return',
            note: 'stop right here',
            tone: 'pink',
            role: 'guard',
            why: 'No need to look at the smaller side once the answer is saved.',
          },
          {
            match: 'dfs(node.Left)',
            note: 'then the smaller side',
            tone: 'blue',
            role: 'recurse',
            why: 'Smaller tags come after this one in biggest-first order.',
          },
          {
            match: 'dfs(root)',
            note: 'start at the top',
            tone: 'purple',
            role: 'recurse',
            why: 'One walk from the top counts down k.',
          },
          {
            match: 'return ans',
            note: 'the 3rd biggest: 4',
            tone: 'pink',
            role: 'result',
            why: 'The walk stopped after counting 6, 5, 4.',
          },
        ],
        cost: {
          time: 'down to the biggest, then k counts → O(h + k)',
          space: 'recursion as deep as the tree → O(h)',
        },
      },
    },
  ],
};

export default spec;
