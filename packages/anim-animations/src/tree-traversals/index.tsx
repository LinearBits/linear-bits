import {
  definePlugin,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { TreeBoard } from '@linear-anim/runtime';
import { wireTeachingStack } from '@linear-anim/runtime';
import { goodCases, badCases } from './cases';
import { quiz, codePieces } from './practice';
import { GraphInspector, GraphStatRow as InspectorRow } from '@linear-anim/runtime';
import { VizStage, RailStack, RailGroup, RailStat, RailResult } from '@linear-anim/runtime';

type Order = 'preorder' | 'inorder' | 'postorder' | 'levelorder';

export interface TreeInput {
  tree: (number | null)[];
  order: Order;
}

export interface TreeState {
  tree: (number | null)[];
  order: Order;
  active: number | null;
  visited: number[];
  output: number[];
  frontier: number[]; // stack (DFS) or queue (BFS) of node indices
}

const present = (tree: (number | null)[], i: number) => i < tree.length && tree[i] != null;

function record({ tree, order }: TreeInput): Frame<TreeState>[] {
  const frames: Frame<TreeState>[] = [];
  const visited: number[] = [];
  const output: number[] = [];

  const emit = (
    type: string,
    note: string,
    caption: string,
    active: number | null,
    frontier: number[],
    tone?: 'good',
  ) =>
    frames.push({
      move: { type, note, caption, ...(tone !== undefined ? { tone } : {}) },
      state: {
        tree,
        order,
        active,
        visited: visited.slice(),
        output: output.slice(),
        frontier: frontier.slice(),
      },
    });

  const intro: Record<Order, string> = {
    preorder: 'Pre-order DFS: visit the node first, then its left subtree, then its right.',
    inorder:
      'In-order DFS: visit the left subtree, then the node, then the right — a BST yields sorted output.',
    postorder:
      'Post-order DFS: visit both subtrees first, then the node — useful for deletes and bottom-up sums.',
    levelorder: 'Level-order BFS: visit nodes depth by depth using a queue.',
  };
  emit('INIT', order, intro[order], null, []);

  if (order === 'levelorder') {
    let q = present(tree, 0) ? [0] : [];
    while (q.length) {
      const i = q[0]!;
      q = q.slice(1);
      const nodeVal = tree[i]!;
      visited.push(i);
      output.push(nodeVal);
      const kids = [2 * i + 1, 2 * i + 2].filter((c) => present(tree, c));
      const then = kids.length
        ? `then enqueue ${kids.map((c) => tree[c]).join(' and ')} at the back`
        : 'it has no children, so nothing joins the queue';
      emit(
        'VISIT',
        `visit ${nodeVal}`,
        `Dequeue and visit ${nodeVal} (index ${i}). Append it to the output; ${then}.`,
        i,
        q,
      );
      for (const c of kids) q.push(c);
    }
  } else {
    const visit = (i: number, stack: number[]) => {
      const nodeVal = tree[i]!;
      const hasLeft = present(tree, 2 * i + 1);
      const hasRight = present(tree, 2 * i + 2);
      if (order === 'preorder') {
        const next = hasLeft
          ? 'recurse left'
          : hasRight
            ? 'recurse right (no left child)'
            : 'return (it is a leaf)';
        visited.push(i);
        output.push(nodeVal);
        emit(
          'VISIT',
          `visit ${nodeVal}`,
          `Visit ${nodeVal} before its children — append it to the output, then ${next}.`,
          i,
          stack,
        );
      }
      if (hasLeft) visit(2 * i + 1, [...stack, i]);
      if (order === 'inorder') {
        const before = hasLeft ? 'Left subtree done' : 'No left child';
        const next = hasRight ? 'recurse right' : 'return (no right child)';
        visited.push(i);
        output.push(nodeVal);
        emit(
          'VISIT',
          `visit ${nodeVal}`,
          `${before}, so visit ${nodeVal} now — append it, then ${next}.`,
          i,
          stack,
        );
      }
      if (hasRight) visit(2 * i + 2, [...stack, i]);
      if (order === 'postorder') {
        visited.push(i);
        output.push(nodeVal);
        emit(
          'VISIT',
          `visit ${nodeVal}`,
          hasLeft || hasRight
            ? `Every child subtree of ${nodeVal} is done, so visit it last and append it.`
            : `${nodeVal} is a leaf, so there is nothing to wait for — append it.`,
          i,
          stack,
        );
      }
    };
    if (present(tree, 0)) visit(0, []);
  }

  emit(
    'DONE',
    `[${output.join(',')}]`,
    output.length
      ? `Traversal complete. ${order} = [${output.join(', ')}].`
      : `The tree is empty, so there is nothing to visit: ${order} = [].`,
    null,
    [],
    'good',
  );
  return frames;
}

function View({ frame, onSelectNode, selectedNode }: PluginViewProps<TreeState>) {
  const s = frame.state;
  const vis = new Set(s.visited);
  const n = s.tree.filter((x) => x != null).length;
  const done = frame.move?.tone === 'good';
  const rail = (
    <>
      <RailStack
        label={s.order === 'levelorder' ? 'queue' : 'call stack'}
        items={s.frontier.map(String)}
        {...(s.order === 'levelorder'
          ? { highlightEnd: 'bottom' as const, topLabel: 'front' }
          : {})}
      />
      <RailStack label="output" items={s.output.map(String)} />
      <RailGroup label="progress">
        <RailStat k="visited" v={`${s.output.length} / ${n}`} />
        <RailStat k="active" v={s.active !== null ? String(s.tree[s.active]) : '—'} tone="accent" />
      </RailGroup>
      {done && <RailResult label="result" value={`[${s.output.join(', ')}]`} tone="good" />}
    </>
  );
  return (
    <VizStage rail={rail}>
      <TreeBoard
        tree={s.tree}
        nodeClass={(i) => (s.active === i ? 'team-1' : vis.has(i) ? 'team-2' : 'team-0')}
        activeNode={s.active}
        highlightChild={s.active}
        pickedNode={selectedNode ?? null}
        {...(onSelectNode ? { onNodeClick: onSelectNode } : {})}
      />
    </VizStage>
  );
}

function Inspector({ frame, selectedNode }: InspectorProps<TreeState>) {
  return (
    <GraphInspector
      frame={frame}
      selectedNode={selectedNode}
      rows={(s) => {
        const n = s.tree.filter((x) => x != null).length;
        return (
          <>
            <InspectorRow k="order" v={s.order} />
            <InspectorRow k="visited" v={`${s.output.length} / ${n}`} />
            <InspectorRow k="output" v={s.output.length ? `[${s.output.join(', ')}]` : '∅'} />
            <InspectorRow k="active" v={s.active !== null ? `${s.tree[s.active]}` : '—'} />
          </>
        );
      }}
    />
  );
}

const goSolution = `type Node struct {
	Val         int
	Left, Right *Node
}

func preorder(n *Node, out *[]int) {
	if n == nil {
		return
	}
	*out = append(*out, n.Val)
	preorder(n.Left, out)
	preorder(n.Right, out)
}

func inorder(n *Node, out *[]int) {
	if n == nil {
		return
	}
	inorder(n.Left, out)
	*out = append(*out, n.Val)
	inorder(n.Right, out)
}

func postorder(n *Node, out *[]int) {
	if n == nil {
		return
	}
	postorder(n.Left, out)
	postorder(n.Right, out)
	*out = append(*out, n.Val)
}

func levelOrder(root *Node) []int {
	out := []int{}
	if root == nil {
		return out
	}
	q := []*Node{root}
	for len(q) > 0 {
		n := q[0]
		q = q[1:]
		out = append(out, n.Val)
		if n.Left != nil {
			q = append(q, n.Left)
		}
		if n.Right != nil {
			q = append(q, n.Right)
		}
	}
	return out
}

func treeTraversals(root *Node, order string) []int {
	out := []int{}
	switch order {
	case "preorder":
		preorder(root, &out)
	case "inorder":
		inorder(root, &out)
	case "postorder":
		postorder(root, &out)
	case "levelorder":
		out = levelOrder(root)
	}
	return out
}
`;

// A small, balanced BST: in-order yields 1..7 sorted.
const sampleTree: (number | null)[] = [4, 2, 6, 1, 3, 5, 7];

const inputs: SampleInput<TreeInput>[] = [
  { id: 'pre', label: 'Pre-order (node → L → R)', value: { tree: sampleTree, order: 'preorder' } },
  { id: 'in', label: 'In-order (L → node → R)', value: { tree: sampleTree, order: 'inorder' } },
  {
    id: 'post',
    label: 'Post-order (L → R → node)',
    value: { tree: sampleTree, order: 'postorder' },
  },
  { id: 'level', label: 'Level-order (BFS)', value: { tree: sampleTree, order: 'levelorder' } },
  {
    id: 'gaps-in',
    label: 'In-order with missing children',
    value: { tree: [1, 2, 3, null, 4, 5], order: 'inorder' },
    hint: 'Expected [2, 4, 1, 5, 3]: 2 has no left child, so it is visited before its right child 4. This tree is not a BST, so in-order output is not sorted.',
  },
  {
    id: 'empty-level',
    label: 'Level-order on an empty tree',
    value: { tree: [], order: 'levelorder' },
    hint: 'Expected []: with no root there is nothing to enqueue, so the queue must never hold a null node.',
  },
];

const verdict = (frames: Frame<TreeState>[]) => {
  const output = frames[frames.length - 1]?.state.output ?? [];
  return { ok: true, label: `[${output.join(', ')}]` };
};

const casesIntro =
  'The same balanced BST [4,2,6,1,3,5,7] visited four ways. The three DFS orders differ only in WHEN the node is emitted relative to its subtrees; level-order is BFS with a queue. Watch how the output sequence changes while the tree stays the same.';

const teaching = wireTeachingStack({
  record,
  View,
  inputs,
  verdict,
  simulateSide: true,
  practice: {
    quiz,
    codePieces,
    cases: { good: goodCases, bad: badCases, intro: casesIntro, badLabel: 'when order misleads' },
    simulateQuestion: 'Which node is visited next?',
  },
});

export const treeTraversalsPlugin = definePlugin<TreeInput, TreeState>({
  meta: {
    id: 'tree-traversals',
    title: 'Tree Traversals',
    difficulty: 'Easy',
    tags: ['tree', 'dfs', 'bfs'],
    summary:
      'Given a binary tree and an order name, return its values in preorder, inorder, postorder or level order, building the visit sequence step by step.',
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
  },
  inputs,
  record,
  View,
  Inspector,
  verdict,
  code: { text: goSolution, lang: 'go', file: 'solution.go' },
  codePieces,
  quiz,
  tabs: teaching.tabs,
  wires: teaching.wires,
});
