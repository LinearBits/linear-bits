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

export const remainingDepthRoomsI: Readonly<Record<string, DepthRoom>> = {
  'prep-trees-convert-binary-tree-to-doubly': build({
    roomId: 'trees-binary-tree-to-doubly-depth-v3-2026-10-27',
    canonicalName: 'Convert Binary Tree to Doubly Linked List',
    domain: 'In-order copying',
    imagePath:
      '/assets/memory-scene-previews/trees-binary-tree-to-doubly-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'badger',
    mode: 'in-order copying',
    turn: 'Badger snaps two opposite hooks between the new train carriages 1 and 3.',
    action: 'Badger snaps two opposite hooks between the new train carriages 1 and 3.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Read the original tree in-order',
        value: 'Tree [1,2,3,4,5] must become a new straight list 4⇄2⇄5⇄1⇄3, returning head 4.',
        detail:
          'This tree is not a BST; the list follows left-node-right order and is deliberately not sorted.',
        code: 'var head, prev *DoublyNode; dfs(root)',
        x: 39,
        y: 22,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Make a fresh carriage',
        value: 'The blueprint tree stays intact while each visited value receives a new carriage.',
        detail: 'The first visited node 4 becomes the new list head; later visits make 2,5,1,3.',
        code: 'dfs(node.Left); cur := &DoublyNode{Val: node.Val}; if head == nil { head = cur }',
        x: 50,
        y: 30,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Hook both directions',
        value: 'Badger finishes 1⇄3, leaving a straight five-carriage list with open ends.',
        detail:
          'Link previous.Next to current and current.Prev to previous; do not make the list circular.',
        code: 'if prev != nil { prev.Next = cur; cur.Prev = prev }; prev = cur',
        x: 72,
        y: 62,
      },
    ],
    probe: {
      room: 'the miniature train-repair workshop with an original tree blueprint and a new carriage line',
      who: 'canonical LinearBits Badger',
      impossible:
        'A crooked numbered family tree becomes a straight two-way train whose numbers are not sorted.',
      means:
        'Ordinary binary-tree in-order traversal visits 4,2,5,1,3; make a new node for each visit and link neighbors both ways.',
    },
  }),
  'prep-trees-convert-sorted-array-to-bst': build({
    roomId: 'trees-sorted-array-to-bst-depth-v3-2026-10-27',
    canonicalName: 'Convert Sorted Array to BST',
    domain: 'Balanced midpoint recursion',
    imagePath:
      '/assets/memory-scene-previews/trees-sorted-array-to-bst-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'bruno',
    mode: 'balanced midpoint recursion',
    turn: 'Bruno steadies the central 0 weight while the five-weight search-tree mobile balances.',
    action:
      'Bruno steadies the central 0 weight while the five-weight search-tree mobile balances.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Use the sorted rack',
        value:
          'Sorted array [-10,-3,0,5,9] must become a height-balanced BST using exactly those five values.',
        detail: 'Begin with the full index interval [0,4]; an empty interval returns nil.',
        code: 'return build(0, len(nums)-1)',
        x: 52,
        y: 78,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Choose the midpoint',
        value: 'The middle rack weight 0 becomes root; left half is [-10,-3] and right half [5,9].',
        detail:
          'Each interval is split around its middle so subtree heights differ by at most one.',
        code: 'm := (l + r) / 2; node := &TreeNode{Val: nums[m]}',
        x: 54,
        y: 26,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Hang two balanced halves',
        value:
          'Final mobile has root 0, left -10 with right child -3, and right 5 with right child 9.',
        detail: 'Recurse on disjoint lower and upper slices; no value is reused.',
        code: 'node.Left = build(l, m-1); node.Right = build(m+1, r); return node',
        x: 74,
        y: 53,
      },
    ],
    probe: {
      room: 'the clockmaker’s weight rack and balanced search-tree mobile',
      who: 'canonical LinearBits Bruno',
      impossible:
        'The sorted weights become a search tree without making one side droop into a long chain.',
      means:
        'Choose the middle array item for each subtree root, then build from the strictly smaller and larger halves.',
    },
  }),
  'prep-trees-convert-sorted-linked-list-to-bst': build({
    roomId: 'trees-sorted-list-to-bst-depth-v3-2026-10-27',
    canonicalName: 'Convert Sorted Linked List to BST',
    domain: 'In-order list consumption',
    imagePath: '/assets/memory-scene-previews/trees-sorted-list-to-bst-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'dex',
    mode: 'in-order list consumption',
    turn: 'Dex lifts the current 0 ticket only after the entire left subtree has been built.',
    action: 'Dex lifts the current 0 ticket only after the entire left subtree has been built.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Count the one-way list',
        value:
          'Sorted list -10→-3→0→5→9 must become a balanced BST rooted at 0 with left -10→right -3 and right 5→right 9.',
        detail:
          'Count five nodes before building; the linked cursor starts at -10 and can only advance.',
        code: 'n := 0; for cur := head; cur != nil; cur = cur.Next { n++ }; cur := head',
        x: 47,
        y: 78,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Build left positions first',
        value: 'The left subtree already holds -10 and -3 while the root frame waits empty.',
        detail:
          'The middle index sets tree shape, but the current list value cannot be taken until left recursive positions are filled.',
        code: 'm := (l + r) / 2; left := build(l, m-1)',
        x: 50,
        y: 35,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Consume 0 at the root',
        value: 'Dex moves cursor 0 into the root, then 5 and 9 fill the right subtree.',
        detail:
          'Create from cur.Val, advance once, attach left, then build right; all five list nodes are consumed in order.',
        code: 'node := &TreeNode{Val: cur.Val}; cur = cur.Next; node.Left = left; node.Right = build(m+1, r)',
        x: 57,
        y: 21,
      },
    ],
    probe: {
      room: 'the one-way ticket conveyor and five-position balanced tree frame',
      who: 'canonical LinearBits Dex',
      impossible:
        'The middle root slot waits empty while two smaller linked tickets have already become its left subtree.',
      means:
        'Because the list cannot index its middle directly, build left subtree positions first, then consume the current list node for the root.',
    },
  }),
  'prep-trees-count-good-nodes-in-binary-tree': build({
    roomId: 'trees-count-good-nodes-depth-v3-2026-10-27',
    canonicalName: 'Count Good Nodes in Binary Tree',
    domain: 'Path-maximum depth-first search',
    imagePath: '/assets/memory-scene-previews/trees-count-good-nodes-depth-v6-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    mode: 'path-maximum depth-first search',
    supportingCharacters: [
      {
        id: 'badger',
        role: 'witness',
        mode: 'path-max depth-first search',
        action: 'Badger follows the root-to-node rope while carrying the maximum seen so far.',
      },
    ],
    turn: 'Ness ties the fourth green ribbon to checkpoint 5 after following its root-to-node path.',
    action:
      'Ness ties the fourth green ribbon to checkpoint 5 after following its root-to-node path.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Carry the root height',
        value:
          'Tree [3,1,4,3,null,1,5] asks for the count of nodes at least as large as every ancestor; target 4.',
        detail: 'Start DFS with maxVal=3 at the root. The top node is always good.',
        code: 'return dfs(root, root.Val)',
        x: 51,
        y: 19,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Compare with the path maximum',
        value: 'Root 3, lower-left 3, right 4, and far-right 5 earn ribbons; both 1 posts do not.',
        detail: 'Equality is allowed: the 3 below 1 matches the maximum 3 inherited from the root.',
        code: 'if node.Val >= maxVal { cnt = 1; maxVal = node.Val }',
        x: 22,
        y: 57,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Pass the maximum down both sides',
        value: 'Four green ribbon pegs confirm four good nodes.',
        detail:
          'Each branch receives its own current path maximum; a missing child contributes zero.',
        code: 'return cnt + dfs(node.Left, maxVal) + dfs(node.Right, maxVal)',
        x: 81,
        y: 73,
      },
    ],
    probe: {
      room: 'the branching mountain checkpoint trail with height-numbered posts and green ribbons',
      who: 'canonical LinearBits Ness',
      impossible:
        'A lower-left 3 earns a ribbon even though it follows a 1, while another 1 does not.',
      means:
        'Carry the maximum seen from the root; a node is good only if its value meets or exceeds that maximum.',
    },
  }),
  'prep-trees-find-distance-of-two-nodes': build({
    roomId: 'trees-distance-two-nodes-depth-v3-2026-10-27',
    canonicalName: 'Find Distance of Two Nodes',
    domain: 'Lowest common ancestor',
    imagePath: '/assets/memory-scene-previews/trees-distance-two-nodes-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'bruno',
    mode: 'lowest common ancestor',
    turn: 'Bruno holds the fork at cabin 3 while the only lit route goes 5→3→1→0.',
    action: 'Bruno holds the fork at cabin 3 while the only lit route goes 5→3→1→0.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Locate both friends',
        value: 'Tree [3,5,1,6,2,0,8,null,null,7,4], p=5, q=0; count ladder edges, target 3.',
        detail:
          'P is in cabin 5 and Q in cabin 0; the source tree has nine unique numbered cabins.',
        code: 'lca := findLCA(root, p, q)',
        x: 25,
        y: 39,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Find the shared fork',
        value:
          'P’s branch returns 5 and Q’s branch returns 0, so their lowest common ancestor is root cabin 3.',
        detail:
          'When both recursive sides return a target, the current node is the fork where the unique path turns.',
        code: 'if l != nil && r != nil { return root }',
        x: 51,
        y: 18,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Add both downward lengths',
        value: 'From 3 to 5 is one ladder; from 3 to 0 is two ladders through 1; total 3.',
        detail: 'The highlighted route has exactly 5→3, 3→1, and 1→0; no direct 3→0 edge exists.',
        code: 'return depth(lca, p) + depth(lca, q)',
        x: 69,
        y: 59,
      },
    ],
    probe: {
      room: 'the rain-soaked treehouse of nine numbered cabins and three lit rescue ladders',
      who: 'canonical LinearBits Bruno',
      impossible:
        'A rescue between two lower cabins first climbs to the high shared fork before descending.',
      means:
        'The unique tree path passes through the lowest common ancestor; add the two edge depths from that ancestor.',
    },
  }),
  'prep-trees-find-kth-largest-in-bst': build({
    roomId: 'trees-kth-largest-bst-depth-v4-2026-10-28',
    canonicalName: 'Find Kth Largest in BST',
    domain: 'Reverse in-order traversal',
    imagePath: '/assets/memory-scene-previews/trees-kth-largest-bst-depth-v6-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'leo',
    mode: 'reverse in-order traversal',
    supportingCharacters: [
      {
        id: 'badger',
        role: 'witness',
        mode: 'reverse in-order depth-first search',
        action: 'Badger traces the descending 6, 5, 4 visit order with his pickaxe.',
      },
    ],
    turn: 'Leo pins the third prize medallion to basket 4 and leaves the smaller branches untouched.',
    action:
      'Leo pins the third prize medallion to basket 4 and leaves the smaller branches untouched.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Set the third-largest target',
        value: 'BST [5,3,6,2,4,null,null,1], k=3, asks for the third-largest value: 4.',
        detail:
          'The tree has six values; the larger right branch must be visited before the node and left branch.',
        code: 'ans := 0; dfs(root)',
        x: 79,
        y: 20,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Count from the largest side',
        value: 'Right-first visits basket 6 as first, then 5 as second, then 4 as third.',
        detail:
          'Reverse in-order gives values in descending order without sorting a separate array.',
        code: 'dfs(node.Right); k--',
        x: 62,
        y: 41,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Stop at the third medallion',
        value: 'When k reaches zero at 4, answer=4; baskets 3,2,1 are never counted.',
        detail:
          'The early-stop guard prevents descent into smaller branches after the answer is fixed.',
        code: 'if k == 0 { ans = node.Val; return }; dfs(node.Left)',
        x: 41,
        y: 62,
      },
    ],
    probe: {
      room: 'the orchard auction with six prize baskets and a three-medallion tally',
      who: 'canonical LinearBits Leo',
      impossible: 'Leo awards third place to basket 4 before opening the smaller baskets 3,2,1.',
      means:
        'A BST read right-node-left yields values from largest downward; decrement k and stop when the third value is reached.',
    },
  }),
};
