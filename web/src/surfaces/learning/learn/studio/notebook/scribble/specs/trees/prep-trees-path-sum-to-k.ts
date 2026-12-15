import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: the tree [10, 5, -3, 3, 2, null, 11, 3, -2, null, 1], k = 8 → 3.
 * (10 on top; 5 and -3 under it; 3 and 2 under 5; 11 is -3's right child;
 *  3 and -2 under the first 3; 1 is 2's right child.)
 * Instrumented catalog solution (cnt shown with its non-zero entries):
 *   visit 10  sum 10  need 2   found 0   cnt {0:1}
 *   visit 5   sum 15  need 7   found 0   cnt {0:1 10:1}
 *   visit 3   sum 18  need 10  found 1   cnt {0:1 10:1 15:1}          (5 → 3)
 *   visit 3   sum 21  need 13  found 0   cnt {0:1 10:1 15:1 18:1}     leave → 21 undone
 *   visit -2  sum 16  need 8   found 0   cnt {0:1 10:1 15:1 18:1}     leave → 16 undone; leave 3 → 18 undone
 *   visit 2   sum 17  need 9   found 0   cnt {0:1 10:1 15:1}
 *   visit 1   sum 18  need 10  found 1   cnt {0:1 10:1 15:1 17:1}     (5 → 2 → 1)
 *   leave 1, 2, 5 → cnt {0:1 10:1}
 *   visit -3  sum 7   need -1  found 0   cnt {0:1 10:1}
 *   visit 11  sum 18  need 10  found 1   cnt {0:1 10:1 7:1}           (-3 → 11)
 *   leave 11, -3, 10 → cnt {0:1}; answer 3
 * Node ids are letters because the value 3 appears twice; labels show the values.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'a', x: 50, y: 4 },
    { id: 'b', x: 28, y: 32 },
    { id: 'c', x: 74, y: 32 },
    { id: 'd', x: 14, y: 60 },
    { id: 'e', x: 42, y: 60 },
    { id: 'f', x: 88, y: 60 },
    { id: 'g', x: 4, y: 90 },
    { id: 'h', x: 26, y: 90 },
    { id: 'i', x: 54, y: 90 },
  ],
  edges: [
    { from: 'a', to: 'b' },
    { from: 'a', to: 'c' },
    { from: 'b', to: 'd' },
    { from: 'b', to: 'e' },
    { from: 'c', to: 'f' },
    { from: 'd', to: 'g' },
    { from: 'd', to: 'h' },
    { from: 'e', to: 'i' },
  ],
};

const VAL = {
  a: '10',
  b: '5',
  c: '-3',
  d: '3',
  e: '2',
  f: '11',
  g: '3',
  h: '-2',
  i: '1',
};

const SUM: Record<string, string> = {
  a: '10',
  b: '15',
  c: '7',
  d: '18',
  e: '17',
  f: '18',
  g: '21',
  h: '16',
  i: '18',
};

/**
 * Stones on the current way down yellow, finished stones dim, the stone in hand
 * orange (pink when it ends a stretch that adds to 8). Tags = running sum.
 */
function walk(
  path: string[],
  left: string[],
  now: string | null,
  found = false,
): Pick<GraphFrame, 'nodes' | 'tones' | 'tags' | 'labels'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: NonNullable<GraphFrame['tags']> = {};
  for (const id of left) {
    nodes[id] = 'dim';
    tags[id] = SUM[id] ?? '';
  }
  for (const id of path) {
    nodes[id] = 'visited';
    tones[id] = 'yellow';
    tags[id] = SUM[id] ?? '';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = found ? 'pink' : 'orange';
    tags[now] = SUM[now] ?? '';
  }
  return { nodes, tones, tags, labels: VAL };
}

const spec: ScribbleSpec = {
  itemId: 'prep-trees-path-sum-to-k',
  title: 'How Path Sum to K works',
  kicker: 'Walk down a hill of number stones and count every stretch that adds to 8',
  steps: [
    {
      id: 'story',
      label: 'Stones on a hill',
      title: 'Count the stretches that make 8',
      tone: 'teal',
      body: [
        'Nine stepping stones run down a hill, each with a number. Some are negative, like a hole that takes points away. From any stone you may only step **down** to one of its children.',
        'A stretch is a run of stones going down, from any start to any end, even a single stone. How many stretches add up to exactly [[teal|8]]?',
      ],
      note: 'The stretch doesn’t have to start at the top or end at the bottom.',
      scene: {
        kind: 'story',
        headline: 'Tree [10, 5, -3, 3, 2, -, 11, 3, -2, -, 1]',
        props: [
          {
            icon: 'mountain',
            label: 'Stone hill',
            sub: '9 number stones',
            tone: 'teal',
            badge: '9',
          },
          { icon: 'coin', label: 'Target', sub: 'k = 8', tone: 'orange', badge: '8' },
          { icon: 'magnifier', label: 'Count', sub: 'downward stretches', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'add up to', tone: 'faint' },
          { from: 1, to: 2, label: 'how many?', tone: 'faint', dashed: true },
        ],
        footer: 'Here the answer is 3. Let’s find them.',
      },
    },
    {
      id: 'every-start',
      label: 'Try every start?',
      title: 'Starting from every stone is slow',
      tone: 'pink',
      body: [
        'The obvious way: stand on each stone in turn and walk down every way from it, adding as you go. That re-adds the same stones again and again.',
        'On a tall thin hill (a chain of n stones) that is about n × n additions. Better: walk the hill **once**, carrying a [[green|running sum]], and keep a notebook of sums seen above you.',
      ],
      note: 'Running sum = everything added up from the top stone down to here.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to count',
        cards: [
          {
            title: 'Every start',
            lines: ['stand on each stone', 'walk down adding up', 'same stones added again'],
            value: 'n × n',
            tone: 'red',
            icon: 'stairs',
          },
          {
            title: 'One walk + notes',
            lines: ['carry the running sum', 'look up sum − k in notes', 'one visit per stone'],
            value: 'n',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'n = number of stones.',
      },
    },
    {
      id: 'idea',
      label: 'Sum minus k',
      title: 'Two running sums make a stretch',
      tone: 'orange',
      body: [
        'Walk down 10 → 5 → 3 and write the running sum under each stone. A stretch in the middle adds to the **difference** of two running sums.',
        'At stone 3 the sum is 18. Is there an earlier sum equal to [[orange|18 − 8 = 10]]? Yes! So the stones after it, 5 + 3, make 8.',
      ],
      note: 'The extra box 0 is the sum before the top stone. Needing 0 means the stretch starts at the top.',
      scene: {
        kind: 'array',
        headline: 'One way down: stones and running sums',
        rows: [
          { label: 'stone', values: ['-', 10, 5, 3] },
          { label: 'sum', values: [0, 10, 15, 18] },
        ],
        frames: [
          {
            hint: 'Running sums on the way down: 0 before the top, then 10, 15, 18.',
            marks: [{ row: 1, from: 0, to: 3, tone: 'blue', style: 'fill' }],
          },
          {
            hint: 'At 3 the sum is 18. 18 − 8 = 10 is an earlier sum…',
            marks: [
              { row: 1, from: 3, tone: 'orange', style: 'ring' },
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
            ],
            hops: [{ row: 1, from: 3, to: 1, tone: 'orange', label: '18 − 8 = 10' }],
          },
          {
            hint: '…so the stones after the 10, which are 5 and 3, add to 8.',
            marks: [
              { row: 0, from: 2, to: 3, tone: 'pink', style: 'bracket' },
              { row: 1, from: 1, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'stretch', value: '5 + 3 = 8', tone: 'pink' }],
            say: { text: 'difference of two sums = one stretch', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'left',
      label: 'Walk the left side',
      title: 'Look up sum − 8, then note the sum',
      tone: 'green',
      body: [
        'At each stone: add its number to the sum. Ask the notebook **cnt** how many earlier sums equal [[orange|sum − 8]] and add that to the answer. Then write this sum in the notebook and go down.',
      ],
      note: 'Tags = running sum. Yellow = the way down to here. The notebook lists sum:times.',
      scene: {
        ...tree,
        headline: 'Tags = running sum from the top',
        frames: [
          {
            hint: 'Before the top stone the sum is 0, so the notebook starts with 0:1.',
            ...walk([], [], null),
            strip: { label: 'cnt', items: ['0:1'] },
            board: [{ label: 'ans', value: '0' }],
          },
          {
            hint: 'Stone 10: sum 10. Need 10 − 8 = 2: not in the notebook. Note 10.',
            ...walk([], [], 'a'),
            strip: { label: 'cnt', items: ['0:1', '10:1'] },
            board: [
              { label: 'need', value: '2 → 0 found' },
              { label: 'ans', value: '0' },
            ],
          },
          {
            hint: 'Stone 5: sum 15. Need 7: not there. Note 15.',
            ...walk(['a'], [], 'b'),
            edges: [{ from: 'a', to: 'b', tone: 'orange' }],
            strip: { label: 'cnt', items: ['0:1', '10:1', '15:1'] },
            board: [
              { label: 'need', value: '7 → 0 found' },
              { label: 'ans', value: '0' },
            ],
          },
          {
            hint: 'Stone 3: sum 18. Need 10: found once! The stretch 5 → 3 makes 8.',
            ...walk(['a', 'b'], [], 'd', true),
            edges: [{ from: 'b', to: 'd', tone: 'pink', style: 'bold' }],
            strip: { label: 'cnt', items: ['0:1', '10:1', '15:1', '18:1'] },
            board: [
              { label: 'need', value: '10 → 1 found', tone: 'pink' },
              { label: 'ans', value: '1', tone: 'pink' },
            ],
          },
          {
            hint: 'Bottom stone 3: sum 21. Need 13: not there. Note 21, then undo it on the way back.',
            ...walk(['a', 'b', 'd'], [], 'g'),
            edges: [{ from: 'd', to: 'g', tone: 'orange' }],
            strip: { label: 'cnt', items: ['0:1', '10:1', '15:1', '18:1', '21:1'] },
            board: [
              { label: 'need', value: '13 → 0 found' },
              { label: 'ans', value: '1' },
            ],
          },
          {
            hint: 'Stone −2: sum 16. Need 8: no earlier sum is 8. Note 16, undo it after.',
            ...walk(['a', 'b', 'd'], ['g'], 'h'),
            edges: [{ from: 'd', to: 'h', tone: 'orange' }],
            strip: { label: 'cnt', items: ['0:1', '10:1', '15:1', '18:1', '16:1'] },
            board: [
              { label: 'need', value: '8 → 0 found' },
              { label: 'ans', value: '1' },
            ],
          },
          {
            hint: 'Leaving the first 3 undoes 18. Stone 2: sum 17. Need 9: no. Note 17.',
            ...walk(['a', 'b'], ['d', 'g', 'h'], 'e'),
            edges: [{ from: 'b', to: 'e', tone: 'orange' }],
            strip: { label: 'cnt', items: ['0:1', '10:1', '15:1', '17:1'] },
            board: [
              { label: 'need', value: '9 → 0 found' },
              { label: 'ans', value: '1' },
            ],
          },
          {
            hint: 'Stone 1: sum 18. Need 10: found! The stretch 5 → 2 → 1 makes 8.',
            ...walk(['a', 'b', 'e'], ['d', 'g', 'h'], 'i', true),
            edges: [
              { from: 'b', to: 'e', tone: 'pink', style: 'bold' },
              { from: 'e', to: 'i', tone: 'pink', style: 'bold' },
            ],
            strip: { label: 'cnt', items: ['0:1', '10:1', '15:1', '17:1', '18:1'] },
            board: [
              { label: 'need', value: '10 → 1 found', tone: 'pink' },
              { label: 'ans', value: '2', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'right',
      label: 'Undo, then the right',
      title: 'Rub out sums when you climb back',
      tone: 'purple',
      body: [
        'Climbing back up past 1, 2 and 5, we [[purple|undo]] their sums: cnt[sum]−−. Those sums belong to the left side. A stretch can’t jump from the left side over to the right.',
        'Now the right side gets a notebook that only holds sums from the top stone down to here.',
      ],
      note: 'Here the undo changes no count. But if 11 were 16 (sum 23, need 15), a leftover 15 from stone 5 would fake a match.',
      scene: {
        ...tree,
        headline: 'Tags = running sum from the top',
        frames: [
          {
            hint: 'Back at stone 10. Every left-side sum is rubbed out again.',
            ...walk([], ['b', 'd', 'e', 'g', 'h', 'i'], 'a'),
            strip: { label: 'cnt', items: ['0:1', '10:1'] },
            board: [{ label: 'ans', value: '2' }],
            say: { text: 'only the top stone’s 10 stays', tone: 'purple' },
          },
          {
            hint: 'Stone −3: sum 7. Need 7 − 8 = −1: not there. Note 7.',
            ...walk(['a'], ['b', 'd', 'e', 'g', 'h', 'i'], 'c'),
            edges: [{ from: 'a', to: 'c', tone: 'orange' }],
            strip: { label: 'cnt', items: ['0:1', '10:1', '7:1'] },
            board: [
              { label: 'need', value: '-1 → 0 found' },
              { label: 'ans', value: '2' },
            ],
          },
          {
            hint: 'Stone 11: sum 18. Need 10: found! The stretch −3 → 11 makes 8.',
            ...walk(['a', 'c'], ['b', 'd', 'e', 'g', 'h', 'i'], 'f', true),
            edges: [{ from: 'c', to: 'f', tone: 'pink', style: 'bold' }],
            strip: { label: 'cnt', items: ['0:1', '10:1', '7:1', '18:1'] },
            board: [
              { label: 'need', value: '10 → 1 found', tone: 'pink' },
              { label: 'ans', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'Climb back to the top, rubbing out 18, 7 and 10. The walk is over: ans = 3.',
            ...walk([], ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'], null),
            strip: { label: 'cnt', items: ['0:1'] },
            board: [{ label: 'ans', value: '3', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three stretches make 8',
      tone: 'pink',
      body: [
        'The walk found [[pink|3]] stretches: 5 → 3, 5 → 2 → 1, and −3 → 11. Each was found at its **bottom** stone, by looking up sum − 8 in the notebook.',
      ],
      note: 'pathSumToK([10, 5, -3, 3, 2, null, 11, 3, -2, null, 1], 8) → 3.',
      scene: {
        ...tree,
        headline: 'Each stretch drawn in pink',
        frames: [
          {
            hint: '5 + 3 = 8, found at stone 3 (sum 18, earlier sum 10).',
            nodes: { b: 'done', d: 'done' },
            tones: { b: 'pink', d: 'pink' },
            labels: VAL,
            edges: [{ from: 'b', to: 'd', tone: 'pink', style: 'bold' }],
            board: [{ label: 'stretch 1', value: '5 + 3', tone: 'pink' }],
          },
          {
            hint: '5 + 2 + 1 = 8, found at stone 1 (sum 18, earlier sum 10).',
            nodes: { b: 'done', e: 'done', i: 'done' },
            tones: { b: 'pink', e: 'pink', i: 'pink' },
            labels: VAL,
            edges: [
              { from: 'b', to: 'e', tone: 'pink', style: 'bold' },
              { from: 'e', to: 'i', tone: 'pink', style: 'bold' },
            ],
            board: [{ label: 'stretch 2', value: '5 + 2 + 1', tone: 'pink' }],
          },
          {
            hint: '−3 + 11 = 8, found at stone 11 (sum 18, earlier sum 10).',
            nodes: { c: 'done', f: 'done' },
            tones: { c: 'pink', f: 'pink' },
            labels: VAL,
            edges: [{ from: 'c', to: 'f', tone: 'pink', style: 'bold' }],
            board: [
              { label: 'stretch 3', value: '-3 + 11', tone: 'pink' },
              { label: 'ans', value: '3', tone: 'green' },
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
        'One deep walk carries the running sum. The map cnt is the notebook: look up sum − k, then count this sum, walk both children, and rub it out again.',
      ],
      note: 'A Go map gives 0 for a missing key, so cnt[sum-k] is safe even when nothing matches.',
      scene: {
        kind: 'code',
        code: 'type TreeNode struct {\n\tVal         int\n\tLeft, Right *TreeNode\n}\n\nfunc pathSumToK(root *TreeNode, k int) int {\n\tcnt := map[int]int{0: 1}\n\tans := 0\n\tvar dfs func(*TreeNode, int)\n\tdfs = func(node *TreeNode, sum int) {\n\t\tif node == nil {\n\t\t\treturn\n\t\t}\n\t\tsum += node.Val\n\t\tans += cnt[sum-k]\n\t\tcnt[sum]++\n\t\tdfs(node.Left, sum)\n\t\tdfs(node.Right, sum)\n\t\tcnt[sum]--\n\t}\n\tdfs(root, 0)\n\treturn ans\n}\n',
        notes: [
          {
            match: 'cnt := map[int]int{0: 1}',
            note: 'notebook starts with the sum 0',
            tone: 'yellow',
            role: 'setup',
            why: 'The sum 0 "above the top" lets a stretch that starts at the top stone be counted too.',
          },
          {
            match: 'ans := 0',
            note: 'stretches found so far',
            tone: 'pink',
            role: 'setup',
            why: 'Each stretch is counted at its bottom stone.',
          },
          {
            match: 'var dfs func(*TreeNode, int)',
            note: 'name the walker first',
            tone: 'green',
            role: 'setup',
            why: 'Go needs the name declared before the walker can call itself.',
          },
          {
            match: 'dfs = func(node *TreeNode, sum int) {',
            note: 'walk down with the running sum',
            tone: 'green',
            role: 'recurse',
            why: 'One walk down the hill carries the sum, instead of starting again from every stone.',
          },
          {
            match: 'if node == nil {',
            note: 'no stone here?',
            tone: 'yellow',
            role: 'guard',
            why: 'Below the last stones there is nothing to add.',
          },
          {
            match: 'return',
            note: 'go back up',
            tone: 'yellow',
            role: 'guard',
            why: 'An empty spot ends no stretch.',
          },
          {
            match: 'sum += node.Val',
            note: 'running sum down to this stone',
            tone: 'blue',
            role: 'update',
            why: 'At the first 3 the sum is 10 + 5 + 3 = 18.',
          },
          {
            match: 'ans += cnt[sum-k]',
            note: 'earlier sums equal to sum − k',
            tone: 'pink',
            role: 'lookup',
            why: 'An earlier sum of 18 − 8 = 10 means the stones after it (5, 3) add to 8.',
          },
          {
            match: 'cnt[sum]++',
            note: 'note this sum for the stones below',
            tone: 'orange',
            role: 'store',
            why: 'Stones below can end a stretch that starts right after this one.',
          },
          {
            match: 'dfs(node.Left, sum)',
            note: 'walk down the left…',
            tone: 'green',
            role: 'recurse',
            why: 'Each child continues the running sum from here.',
          },
          {
            match: 'dfs(node.Right, sum)',
            note: '…and the right',
            tone: 'green',
            role: 'recurse',
            why: 'The right side uses the same notebook of sums from above.',
          },
          {
            match: 'cnt[sum]--',
            note: 'climbing back: rub it out',
            tone: 'purple',
            role: 'update',
            why: "A stretch can't jump sides, so this sum must not be seen by the other branch.",
          },
          {
            match: 'dfs(root, 0)',
            note: 'start at the top with sum 0',
            tone: 'green',
            role: 'recurse',
            why: 'Before the first stone nothing is added yet.',
          },
          {
            match: 'return ans',
            note: '3 stretches make 8',
            tone: 'pink',
            role: 'result',
            why: '5 → 3, 5 → 2 → 1 and −3 → 11.',
          },
        ],
        cost: {
          time: 'each stone visited once, one map lookup → O(n)',
          space: 'map keys (rubbed-out ones stay at 0) + recursion → O(n)',
        },
      },
    },
  ],
};

export default spec;
