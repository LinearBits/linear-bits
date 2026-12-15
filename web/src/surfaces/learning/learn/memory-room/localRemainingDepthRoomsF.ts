import type { DepthRoom } from './localAuthorBeastDepthRooms';

type Stage = Readonly<{
  id: string;
  slot: 'data' | 'anchor' | 'turn';
  label: string;
  value: string;
  detail: string;
  code: string;
  x: number;
  y: number;
}>;

type Seed = Omit<DepthRoom, 'facts' | 'hotspots'> & Readonly<{ stages: readonly Stage[] }>;

function build(seed: Seed): DepthRoom {
  const { stages, ...room } = seed;
  return {
    ...room,
    facts: stages.map(({ id, slot, label, value, detail, code }) => ({
      id,
      slot,
      label,
      value,
      detail,
      code,
    })),
    hotspots: stages.map(({ id, label, value, x, y, code }) => ({
      id,
      label,
      x,
      y,
      detail: value,
      characterId: room.performer,
      factId: id,
      placement: 'authored' as const,
      code,
    })),
  };
}

export const remainingDepthRoomsF: Readonly<Record<string, DepthRoom>> = {
  'prep-trees-binary-search-tree-iterator': build({
    roomId: 'trees-bst-iterator-depth-v4-2026-10-28',
    canonicalName: 'Binary Search Tree Iterator',
    domain: 'Lazy in-order traversal',
    imagePath: '/assets/memory-scene-previews/trees-bst-iterator-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'leo',
    mode: 'lazy in-order traversal',
    turn: 'Leo lifts only the top 3 ticket from a stack of 7 then 3.',
    action: 'Leo lifts only the top 3 ticket from a stack of 7 then 3.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Seed the left spine',
        value: 'BST [7,3,15,null,null,9,20] must yield 3,7,9,15,20 one press at a time.',
        detail: 'The constructor stacks only 7 then 3; it does not precompute all five values.',
        code: 'it := BSTIterator{}; it.pushLeft(root)',
        x: 64,
        y: 26,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Keep only deferred ancestors',
        value: 'The spring stack holds bottom 7, top 3, so the next minimum is ready.',
        detail: 'pushLeft walks down left links, storing the path to revisit after a pop.',
        code: 'for node != nil { it.stack = append(it.stack, node); node = node.Left }',
        x: 26,
        y: 61,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Pop and seed the right branch',
        value: 'The first Next gives 3; later calls give 7,9,15,20, then HasNext is false.',
        detail:
          'After popping, descend the popped node’s right subtree; this sample stack never exceeds two nodes.',
        code: 'top := it.stack[len(it.stack)-1]; it.stack = it.stack[:len(it.stack)-1]; it.pushLeft(top.Right); return top.Val',
        x: 45,
        y: 54,
      },
    ],
    probe: {
      room: 'the orchard ticket office with a five-crate search tree and a spring-loaded return stack',
      who: 'canonical LinearBits Leo',
      impossible:
        'A ticket machine gives the next smallest crate number without laying out the entire sorted list.',
      means:
        'The stack stores the unvisited left spine; popping its top gives the next in-order value, then only that node’s right spine is added.',
    },
  }),
  'prep-trees-binary-tree-right-side-view': build({
    roomId: 'trees-binary-tree-right-side-view-depth-v3-2026-10-27',
    canonicalName: 'Binary Tree Right Side View',
    domain: 'Right-first depth-first search',
    imagePath:
      '/assets/memory-scene-previews/trees-binary-tree-right-side-view-depth-v6-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    mode: 'right-first depth-first search',
    supportingCharacters: [
      {
        id: 'badger',
        role: 'witness',
        mode: 'right-first depth-first search',
        action:
          'Badger follows the right branch with a yarn guide and notices the lone lower left lantern 7.',
      },
    ],
    turn: 'Ness lowers one sight tube to the fourth floor where the lone left-branch lantern 7 is visible.',
    action:
      'Ness lowers one sight tube to the fourth floor where the lone left-branch lantern 7 is visible.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Stand to the right of the tree',
        value: 'Tree [1,2,3,null,5,null,4,7] asks for the visible lantern at each depth.',
        detail: 'The six lanterns occupy four floors; an empty tree would return [].',
        code: 'res := []int{}; dfs(root, 0)',
        x: 28,
        y: 19,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Reach the right side first',
        value: 'At depths 0,1,2 the first visible lanterns are 1,3,4.',
        detail:
          'Visit each right subtree before the left, so the first node at a depth is the right-side view.',
        code: 'dfs(node.Right, depth+1); dfs(node.Left, depth+1)',
        x: 65,
        y: 42,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Add only the first of each floor',
        value:
          'The lone depth-3 lantern is 7, even though it hangs below a left branch; result [1,3,4,7].',
        detail: 'Record a value only when this depth has not already filled a result slot.',
        code: 'if depth == len(res) { res = append(res, node.Val) }',
        x: 65,
        y: 70,
      },
    ],
    probe: {
      room: 'the four-floor lantern hotel viewed through one right-side sight tube',
      who: 'canonical LinearBits Ness',
      impossible:
        'A lantern on a leftward branch becomes visible from the right on the deepest floor.',
      means:
        'Right-first DFS chooses the first node at each depth; when no right-side node exists at depth three, 7 is first there.',
    },
  }),
  'prep-trees-binary-tree-traversal-iteratively': build({
    roomId: 'trees-iterative-inorder-traversal-depth-v3-2026-10-27',
    canonicalName: 'Binary Tree Traversal Iteratively',
    domain: 'Iterative in-order traversal',
    imagePath:
      '/assets/memory-scene-previews/trees-iterative-inorder-traversal-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'badger',
    mode: 'iterative in-order traversal',
    turn: 'Badger removes return ticket 1 from the top of a three-ticket stack.',
    action: 'Badger removes return ticket 1 from the top of a three-ticket stack.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Start with tree and empty stack',
        value: 'Tree [5,3,8,1,4,7] must be read in-order as [1,3,4,5,7,8].',
        detail: 'No recursive call is allowed; the workbench stack remembers where to return.',
        code: 'out := []int{}; stack := []*TreeNode{}; cur := root',
        x: 64,
        y: 22,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Push every left ancestor',
        value: 'Before the first output, tickets stack bottom-to-top as 5,3,1.',
        detail: 'Following the left cords first reaches 1 while preserving 3 and 5 for later.',
        code: 'for cur != nil { stack = append(stack, cur); cur = cur.Left }',
        x: 36,
        y: 58,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Pop, write, then turn right',
        value: 'Badger writes 1 first, then 3,4,5,7,8 as the stack drains.',
        detail:
          'After each pop, the right child becomes the next cursor; this emulates recursive left-node-right order.',
        code: 'cur = stack[len(stack)-1]; stack = stack[:len(stack)-1]; out = append(out, cur.Val); cur = cur.Right',
        x: 68,
        y: 68,
      },
    ],
    probe: {
      room: 'the hanging-box workshop with a physical stack of return tickets',
      who: 'canonical LinearBits Badger',
      impossible:
        'Badger reaches the deepest left box first but still remembers the exact upper boxes to revisit.',
      means:
        'The explicit stack stores deferred ancestors; pop a node only after its left side is exhausted, then follow its right side.',
    },
  }),
  'prep-trees-binary-tree-vertical-order-traversal': build({
    roomId: 'trees-binary-tree-vertical-order-depth-v3-2026-10-27',
    canonicalName: 'Binary Tree Vertical Order Traversal',
    domain: 'Breadth-first column buckets',
    imagePath:
      '/assets/memory-scene-previews/trees-binary-tree-vertical-order-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'dex',
    mode: 'breadth-first column buckets',
    supportingCharacters: [
      {
        id: 'gigabyte',
        role: 'witness',
        mode: 'breadth-first search',
        action:
          'Gigabyte lands beside the buckets and raises physical floor rings to mark each visited tree level.',
      },
    ],
    turn: 'Dex drops apple 1 into the center bucket after the earlier center apples 3 and 0.',
    action: 'Dex drops apple 1 into the center bucket after the earlier center apples 3 and 0.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Start the root in column zero',
        value: 'Tree [3,9,8,4,0,1,7] must group as [[4],[9],[3,0,1],[8],[7]].',
        detail: 'The root starts at column 0; left children shift -1 and right children +1.',
        code: 'cols := map[int][]int{}; minC, maxC := 0, 0; q := []item{{root, 0}}',
        x: 50,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Queue preserves floor order',
        value: 'The center column receives 3, then 0, then 1; Dex is adding 1 now.',
        detail:
          'Breadth-first pops keep top-to-bottom order and preserve left-to-right ties in the same floor.',
        code: 'cur := q[0]; q = q[1:]; cols[cur.col] = append(cols[cur.col], cur.node.Val)',
        x: 48,
        y: 47,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Read buckets left to right',
        value: 'Columns -2 through +2 yield [4], [9], [3,0,1], [8], [7].',
        detail:
          'Track the minimum and maximum visited columns; each child joins the queue at its shifted column.',
        code: 'for c := minC; c <= maxC; c++ { res = append(res, cols[c]) }',
        x: 78,
        y: 66,
      },
    ],
    probe: {
      room: 'the fruit conservatory with five straight vertical collecting buckets',
      who: 'canonical LinearBits Dex',
      impossible:
        'Fruit from separate branches lands in one center bucket in a predictable vertical order.',
      means:
        'BFS visits shallower nodes first and left siblings before right siblings; append each value to its column bucket, then read columns left to right.',
    },
  }),
  'prep-trees-binary-tree-zigzag-level-order-traversal': build({
    roomId: 'trees-binary-tree-zigzag-level-order-depth-v3-2026-10-27',
    canonicalName: 'Binary Tree Zigzag Level Order Traversal',
    domain: 'Alternating level order',
    imagePath:
      '/assets/memory-scene-previews/trees-binary-tree-zigzag-level-order-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'bruno',
    mode: 'alternating level order',
    supportingCharacters: [
      {
        id: 'gigabyte',
        role: 'witness',
        mode: 'breadth-first search',
        action:
          'Gigabyte lands at the parcel tower base and raises dusty floor rings for the queue level.',
      },
    ],
    turn: 'Bruno flips one middle-floor route arrow left while the queue keeps moving left to right.',
    action:
      'Bruno flips one middle-floor route arrow left while the queue keeps moving left to right.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Queue a complete floor',
        value: 'Tree [3,9,20,null,null,15,7] must read [[3],[20,9],[15,7]].',
        detail:
          'Start with root 3 and left-to-right output; snapshot each floor size before popping.',
        code: 'q := []*TreeNode{root}; ltr := true; sz := len(q)',
        x: 54,
        y: 19,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Reverse only the written slots',
        value: 'The queue pops 9 then 20, but the middle-floor scroll records 20 then 9.',
        detail:
          'For a right-to-left floor, write each popped value at index sz-1-i without changing child enqueue order.',
        code: 'idx := i; if !ltr { idx = sz - 1 - i }; level[idx] = node.Val',
        x: 58,
        y: 45,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Turn around each floor',
        value: 'After [20,9], the direction flips back; the bottom floor writes [15,7].',
        detail:
          'Append the full row and toggle direction once per floor; an empty tree returns [].',
        code: 'res = append(res, level); ltr = !ltr',
        x: 26,
        y: 68,
      },
    ],
    probe: {
      room: 'the three-floor parcel tower with a reversible route arrow and a paper scroll',
      who: 'canonical LinearBits Bruno',
      impossible:
        'The middle-floor couriers arrive 9 then 20 but the route scroll shows 20 then 9.',
      means:
        'Keep breadth-first queue order for children, but reverse the output index on alternating floors.',
    },
  }),
  'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list': build({
    roomId: 'trees-bst-to-sorted-doubly-list-depth-v4-2026-10-28',
    canonicalName: 'Convert BST to Sorted Doubly Linked List',
    domain: 'In-order relinking',
    imagePath:
      '/assets/memory-scene-previews/trees-bst-to-sorted-doubly-list-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'leo',
    mode: 'in-order relinking',
    turn: 'Leo closes a two-way clasp between bead 5 and bead 1 to finish the sorted ring.',
    action: 'Leo closes a two-way clasp between bead 5 and bead 1 to finish the sorted ring.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Visit the BST in order',
        value: 'BST [4,2,5,1,3] must become the circular list 1⇄2⇄3⇄4⇄5⇄1, returning node 1.',
        detail:
          'The five original nodes are reused; in-order visits 1,2,3,4,5 without allocating replacement nodes.',
        code: 'var first, last *TreeNode; inorder(root)',
        x: 74,
        y: 24,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Link each adjacent pair both ways',
        value:
          'As each bead arrives, the previous bead points forward and the new bead points back.',
        detail: 'The first visited node becomes first; last advances after each two-way link.',
        code: 'if last != nil { last.Right = node; node.Left = last } else { first = node }; last = node',
        x: 50,
        y: 67,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Close the ring',
        value: 'Leo joins 5 back to 1; the final circle reads 1,2,3,4,5 in both directions.',
        detail: 'Set first.Left to last and last.Right to first, then return the original node 1.',
        code: 'first.Left = last; last.Right = first; return first',
        x: 49,
        y: 49,
      },
    ],
    probe: {
      room: 'the bead jewelry workshop with five original wooden beads and one final two-way clasp',
      who: 'canonical LinearBits Leo',
      impossible:
        'The same five tree beads become a sorted circular bracelet without any new bead.',
      means:
        'In-order visits BST values sorted; relink consecutive original nodes in both directions, then connect last and first.',
    },
  }),
};
