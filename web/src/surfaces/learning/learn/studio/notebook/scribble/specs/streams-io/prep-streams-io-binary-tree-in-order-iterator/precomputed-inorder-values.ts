import type { ArrayFrame, GraphFrame, GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: the tree [1, 2, 3, 4, 5] (1 on top; 2 and 3 under it; 4 and 5 under 2),
 * the same as the main explainer. The test calls next() while hasNext().
 * Instrumented Go (Python agrees):
 *   build: enter 1 → enter 2 → enter 4 → write 4 → write 2 → enter 5 → write 5
 *          → write 1 → enter 3 → write 3.   values = [4 2 5 1 3], index = 0.
 *          At most 3 node calls open at once (1 → 2 → 4, then 1 → 2 → 5).
 *   hasNext (0 < 5) true · next → 4, index 1 · … · next → 3, index 5
 *   hasNext (5 < 5) false.   Values: 4, 2, 5, 1, 3.
 */

const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 50, y: 8 },
    { id: '2', x: 28, y: 46 },
    { id: '3', x: 72, y: 46 },
    { id: '4', x: 14, y: 86 },
    { id: '5', x: 42, y: 86 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '4' },
    { from: '2', to: '5' },
  ],
};

/** Written tags green, tags still waiting for their left side yellow, the tag just written orange. */
function build(
  written: string[],
  waiting: string[],
  now: string | null,
): Pick<GraphFrame, 'nodes' | 'tones' | 'strip'> {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  for (const id of written) {
    nodes[id] = 'done';
    tones[id] = 'green';
  }
  for (const id of waiting) {
    nodes[id] = 'frontier';
    tones[id] = 'yellow';
  }
  if (now) {
    nodes[now] = 'current';
    tones[now] = 'orange';
  }
  return {
    nodes,
    tones,
    strip: { label: 'list', items: [...written, ...(now ? [now] : [])] },
  };
}

const list = [4, 2, 5, 1, 3];

/** The bookmark at `index`; slots before it handed out (green), `read` = the slot just read. */
function bookmark(index: number, read: number | null): Pick<ArrayFrame, 'pointers' | 'marks'> {
  const marks: NonNullable<ArrayFrame['marks']> = [];
  const doneTo = read === null ? index - 1 : read - 1;
  if (doneTo >= 0) marks.push({ from: 0, to: doneTo, tone: 'green', style: 'done' });
  if (read !== null) {
    marks.push({ from: read, tone: 'orange', style: 'fill' });
    marks.push({ from: read, tone: 'orange', style: 'ring' });
  }
  return { pointers: [{ at: index, label: 'index', tone: 'blue' }], marks };
}

const hasNext = (index: number): ArrayFrame => ({
  hint:
    index < 5
      ? `hasNext(): index ${index} is before the end (5), so true.`
      : 'hasNext(): index 5 is not before the end, so false. The test stops pressing.',
  ...bookmark(index, null),
  board: [
    { label: 'call', value: 'hasNext()' },
    { label: 'gives', value: index < 5 ? 'true' : 'false', tone: index < 5 ? 'green' : 'red' },
    { label: 'check', value: `${index} < 5`, tone: 'blue' },
  ],
});

const next = (index: number, extra = ''): ArrayFrame => ({
  hint: `next(): read slot ${index}, which holds ${list[index]}. index moves on to ${index + 1}.${extra}`,
  ...bookmark(index + 1, index),
  board: [
    { label: 'call', value: 'next()' },
    { label: 'gives', value: String(list[index]), tone: 'orange' },
    { label: 'index', value: `${index} → ${index + 1}`, tone: 'blue' },
  ],
});

const spec: ScribbleSpec = {
  itemId: 'prep-streams-io-binary-tree-in-order-iterator',
  solution: {
    approachId: 'precomputed-inorder-values',
    label: 'Precomputed inorder values',
    file: 'variants/precomputed-inorder-values.go',
  },
  title: 'In-Order Iterator from a written list',
  kicker: 'Write every tag down once, then each press just reads the next line',
  steps: [
    {
      id: 'story',
      label: 'The tag machine',
      title: 'Left side, then me, then right side',
      tone: 'teal',
      body: [
        'Five number tags hang on a [[teal|tree]]. In-order means: for every tag, first everything on its **left**, then the tag itself, then everything on its **right**.',
        'For this tree that order is 4, 2, 5, 1, 3. Build a machine that hands out one tag per press, in that order.',
      ],
      note: 'This is a plain tree, not a search tree, so in-order is not sorted. It is just left, middle, right.',
      scene: {
        kind: 'story',
        headline: 'Hand out 4, 2, 5, 1, 3 in order',
        props: [
          { icon: 'tree', label: 'Tree', sub: 'root 1', tone: 'teal', badge: '5' },
          { icon: 'robot', label: 'Machine', sub: 'two buttons', tone: 'orange' },
          { icon: 'ticket', label: 'Next tag', sub: 'left, me, right', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'reads', tone: 'faint' },
          { from: 1, to: 2, label: 'next()', tone: 'faint', dashed: true },
        ],
        footer: 'This time the machine writes all the tags down first.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A path of tags, or the whole list?',
      tone: 'pink',
      body: [
        'The main way keeps a small [[yellow|stack]]: only the tags on one path down the tree. Each press pops one and stacks a few more.',
        'This way is simpler: when the machine is built, walk the whole tree once and [[green|write every tag on a list]]. After that, next() just reads the next line and hasNext() asks if any lines are left.',
      ],
      note: 'The price: the list holds all n tags before the first press, and building it visits every tag even if you only press twice.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to hand out the tags',
        cards: [
          {
            title: 'Left-path stack',
            lines: ['stack the left path', 'pop one, dive right', 'the main way'],
            value: 'h slots',
            tone: 'blue',
            icon: 'plates',
          },
          {
            title: 'Written list',
            lines: ['visit every tag first', 'write them on a list', 'each press reads 1 line'],
            value: 'n slots',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
        footer: 'Here we follow the written list. n = tags, h = tree height.',
      },
    },
    {
      id: 'idea',
      label: 'Left, me, right',
      title: 'A visit writes left side, me, right side',
      tone: 'orange',
      body: [
        'To write the list, use one rule for every tag: **visit** its left side, then [[orange|write the tag]], then visit its right side.',
        'The left side is a smaller tree, so visiting it uses the very same rule. A missing child is an empty side: nothing to write.',
      ],
      note: 'A rule that calls itself on a smaller piece is called recursion.',
      scene: {
        ...tree,
        headline: 'visit(tag): left side, write tag, right side',
        frames: [
          {
            hint: 'visit(2): first its left side (4), then write 2, then its right side (5).',
            nodes: { '4': 'frontier', '2': 'current', '5': 'frontier' },
            tones: { '4': 'blue', '2': 'orange', '5': 'purple' },
            tags: { '4': 'left', '2': 'me', '5': 'right' },
            edges: [
              { from: '2', to: '4', tone: 'blue', style: 'bold' },
              { from: '2', to: '5', tone: 'purple', style: 'bold' },
            ],
            say: { text: 'visit(2) writes 4, 2, 5', tone: 'orange' },
          },
          {
            hint: 'visit(1): its left side is the whole 2-4-5 tree, then 1, then its right side (3).',
            nodes: {
              '4': 'frontier',
              '2': 'frontier',
              '5': 'frontier',
              '1': 'current',
              '3': 'frontier',
            },
            tones: { '4': 'blue', '2': 'blue', '5': 'blue', '1': 'orange', '3': 'purple' },
            tags: { '2': 'left', '1': 'me', '3': 'right' },
            edges: [
              { from: '1', to: '2', tone: 'blue', style: 'bold' },
              { from: '1', to: '3', tone: 'purple', style: 'bold' },
            ],
            say: { text: 'visit(1) writes 4, 2, 5, then 1, then 3', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'build',
      label: 'Write the list',
      title: 'Building the machine fills the list',
      tone: 'green',
      body: [
        'The constructor calls visit(1) and lets the rule run. Yellow tags are still waiting for their left side, orange is the tag just written, green tags are on the [[green|list]] already.',
      ],
      note: 'The calls chip is the chain of visits still open, like a trail of breadcrumbs from the root.',
      scene: {
        ...tree,
        headline: 'new(root 1) → visit(1)',
        frames: [
          {
            hint: 'Build starts: the list is empty and visit(1) is called.',
            ...build([], ['1'], null),
            board: [
              { label: 'call', value: 'new(root 1)' },
              { label: 'calls', value: '1' },
            ],
          },
          {
            hint: 'Before writing 1, visit its left side: visit(2). Before writing 2: visit(4).',
            ...build([], ['1', '2', '4'], null),
            edges: [
              { from: '1', to: '2', tone: 'yellow', style: 'bold' },
              { from: '2', to: '4', tone: 'yellow', style: 'bold' },
            ],
            board: [
              { label: 'call', value: 'new(root 1)' },
              { label: 'calls', value: '1 → 2 → 4' },
            ],
          },
          {
            hint: '4 has no left child, so nothing comes before it: write 4. No right child either.',
            ...build([], ['1', '2'], '4'),
            board: [
              { label: 'call', value: 'new(root 1)' },
              { label: 'calls', value: '1 → 2 → 4' },
            ],
          },
          {
            hint: 'Back in visit(2): its left side is done, so write 2. Then its right side, 5.',
            ...build(['4'], ['1'], '2'),
            board: [
              { label: 'call', value: 'new(root 1)' },
              { label: 'calls', value: '1 → 2' },
            ],
          },
          {
            hint: 'visit(5): no left child, so write 5. No right child: visit(5) and visit(2) end.',
            ...build(['4', '2'], ['1'], '5'),
            edges: [{ from: '2', to: '5', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'call', value: 'new(root 1)' },
              { label: 'calls', value: '1 → 2 → 5' },
            ],
          },
          {
            hint: 'Back in visit(1): its whole left side 4, 2, 5 is written, so write 1.',
            ...build(['4', '2', '5'], [], '1'),
            board: [
              { label: 'call', value: 'new(root 1)' },
              { label: 'calls', value: '1' },
            ],
          },
          {
            hint: 'Its right side: visit(3). No left child, so write 3. Every call now ends.',
            ...build(['4', '2', '5', '1'], [], '3'),
            edges: [{ from: '1', to: '3', tone: 'orange', style: 'bold' }],
            board: [
              { label: 'call', value: 'new(root 1)' },
              { label: 'calls', value: '1 → 3' },
            ],
          },
          {
            hint: 'Built: the list is 4, 2, 5, 1, 3 and the bookmark index starts at 0.',
            ...build(['4', '2', '5', '1', '3'], [], null),
            board: [
              { label: 'call', value: 'new(root 1)' },
              { label: 'index', value: '0', tone: 'blue' },
            ],
            say: { text: 'every tag written before the first press', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'press',
      label: 'Press the buttons',
      title: 'Each press reads one line',
      tone: 'blue',
      body: [
        'Now the tree is never looked at again. The machine only keeps the list and a [[blue|bookmark]] called index: the slot to read next.',
        'next() reads the slot under the bookmark and moves it one step. hasNext() asks: is the bookmark still before the end?',
      ],
      note: 'Green slots are handed out; orange is the slot just read.',
      scene: {
        kind: 'array',
        headline: 'next() while hasNext()',
        rows: [{ label: 'list', values: list }],
        frames: [
          hasNext(0),
          next(0),
          hasNext(1),
          next(1),
          hasNext(2),
          next(2),
          hasNext(3),
          next(3),
          hasNext(4),
          next(4, ' Every slot is read.'),
          { ...hasNext(5), say: { text: 'next() gave 4, 2, 5, 1, 3', tone: 'green' } },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Every tag once, left before right',
      tone: 'pink',
      body: [
        'The five next() presses gave [[pink|4, 2, 5, 1, 3]]: the list, read top to bottom. Six hasNext() presses said true, true, true, true, true, false.',
        'Each press did one tiny step. All the walking happened once, while the machine was built.',
      ],
      note: 'Same answer as the main way. Only where the work happens is different: all up front.',
      scene: {
        kind: 'array',
        headline: 'What next() handed out',
        rows: [{ label: 'next()', values: list }],
        frames: [
          {
            hint: 'In-order: 1’s left side (4, 2, 5), then the root 1, then its right side (3).',
            marks: [
              { from: 0, to: 2, tone: 'blue', style: 'bracket' },
              { from: 3, tone: 'orange', style: 'ring' },
              { from: 0, to: 4, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'presses', value: '5 next, 6 hasNext' },
              { label: 'list size', value: '5 slots', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'What it remembers',
      title: 'A full list or one path',
      tone: 'purple',
      body: [
        'On our tree the list holds all [[green|5]] tags. The main way’s stack never held more than [[yellow|3]]: one path from the root.',
        'For a tall, thin tree the two are close. For a big bushy tree the path is far shorter than the list. In return, every press here is one read, never a dive down the tree.',
      ],
      note: 'Building the list also needs the chain of open visits: at most 3 here, one per level.',
      scene: {
        kind: 'cards',
        headline: 'What each machine keeps on our tree',
        cards: [
          {
            title: 'Written list',
            lines: ['all tags: 4 2 5 1 3', 'built before press 1', 'each press: 1 read'],
            value: '5 slots',
            tone: 'green',
            icon: 'scroll',
          },
          {
            title: 'Left-path stack',
            lines: ['one path: 1 2 4', 'built press by press', 'a press may stack more'],
            value: '3 slots',
            tone: 'blue',
            icon: 'plates',
          },
        ],
        footer: 'n tags kept here, h on the stack (h = tree height).',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The machine keeps a slice of values and an index. The constructor runs the recursive visit once to fill the slice; hasNext and next only look at the index.',
      ],
      note: 'visit is a function stored in a variable so it can call itself.',
      scene: {
        kind: 'code',
        code: 'type treeNode struct {\n\tval   int\n\tleft  *treeNode\n\tright *treeNode\n}\n\ntype binaryTreeInOrderIterator struct {\n\tvalues []int\n\tindex  int\n}\n\nfunc newBinaryTreeInOrderIterator(root *treeNode) *binaryTreeInOrderIterator {\n\titerator := &binaryTreeInOrderIterator{}\n\tvar visit func(*treeNode)\n\tvisit = func(node *treeNode) {\n\t\tif node == nil {\n\t\t\treturn\n\t\t}\n\t\tvisit(node.left)\n\t\titerator.values = append(iterator.values, node.val)\n\t\tvisit(node.right)\n\t}\n\tvisit(root)\n\treturn iterator\n}\n\nfunc (it *binaryTreeInOrderIterator) hasNext() bool {\n\treturn it.index < len(it.values)\n}\n\nfunc (it *binaryTreeInOrderIterator) next() int {\n\tvalue := it.values[it.index]\n\tit.index++\n\treturn value\n}\n',
        notes: [
          {
            match: 'values []int',
            note: 'the written list',
            tone: 'green',
            role: 'setup',
            why: 'This method writes every tag in order up front, so the iterator only needs a plain list — no stack.',
          },
          {
            match: 'index  int',
            note: 'the bookmark: next slot to read',
            tone: 'blue',
            role: 'setup',
            why: 'One number remembers how far the reader got in the list.',
          },
          {
            match: 'iterator := &binaryTreeInOrderIterator{}',
            note: 'an empty list, bookmark at 0',
            tone: 'green',
            role: 'setup',
            why: 'The list starts empty; the walk below fills it before anyone calls next().',
          },
          {
            match: 'var visit func(*treeNode)',
            note: 'name the walking helper first',
            tone: 'purple',
            role: 'setup',
            why: 'Go needs the name declared before the closure can call itself.',
          },
          {
            match: 'visit = func(node *treeNode)',
            note: 'visit: write one whole subtree',
            tone: 'purple',
            role: 'recurse',
            why: 'A closure can append to iterator.values directly, so the walk needs no extra arguments.',
          },
          {
            match: 'if node == nil',
            note: 'no child: an empty side',
            tone: 'orange',
            role: 'guard',
            why: 'Leaves like 4 have no children; an empty side writes nothing.',
          },
          {
            match: '    return',
            note: 'nothing to write here',
            tone: 'orange',
            role: 'guard',
            why: 'Stopping at nil is what ends the recursion under every leaf.',
          },
          {
            match: 'visit(node.left)',
            note: 'first the whole left side',
            tone: 'yellow',
            role: 'recurse',
            why: 'In-order means the left side comes first, so 1 waits while 4, 2 and 5 are written.',
          },
          {
            match: 'iterator.values = append(iterator.values, node.val)',
            note: 'then write this tag',
            tone: 'orange',
            role: 'push',
            why: 'A tag is written only after its left side is done — that gives 4, 2, 5, 1, 3.',
          },
          {
            match: 'visit(node.right)',
            note: 'then the whole right side',
            tone: 'yellow',
            role: 'recurse',
            why: 'Left, me, then right: 3 is written only after 1, and 5 only after 2.',
          },
          {
            match: 'visit(root)',
            note: 'build: fill the list once',
            tone: 'purple',
            role: 'recurse',
            why: 'All the tree work happens here, at build time; the buttons later just read the list.',
          },
          {
            match: 'return it.index < len(it.values)',
            note: 'bookmark before the end? true',
            tone: 'green',
            role: 'result',
            why: 'With the list ready, hasNext is one comparison — it answers false once index reaches 5.',
          },
          {
            match: 'value := it.values[it.index]',
            note: 'read the slot under the bookmark',
            tone: 'blue',
            role: 'lookup',
            why: 'The answer is already written, so next() just reads it: O(1), but the whole list costs O(n) memory.',
          },
          {
            match: 'it.index++',
            note: 'move the bookmark on',
            tone: 'blue',
            role: 'move',
            why: 'Moving the bookmark makes the following next() give the following tag.',
          },
          {
            match: 'return iterator',
            note: 'the machine, list already full',
            tone: 'green',
            role: 'result',
            why: 'All five values are written before the first press, so the build costs O(n) time and memory.',
          },
          {
            match: 'return value',
            note: 'hand out the tag',
            tone: 'blue',
            role: 'result',
            why: 'Presses give 4, 2, 5, 1, 3 straight from the list.',
          },
        ],
        cost: {
          time: 'build visits every tag once → O(n); each press O(1)',
          space: 'the list holds all n tags, plus the open visits → O(n)',
        },
      },
    },
  ],
};

export default spec;
