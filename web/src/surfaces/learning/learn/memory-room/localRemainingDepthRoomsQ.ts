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

export const remainingDepthRoomsQ: Readonly<Record<string, DepthRoom>> = {
  'prep-trees-nary-tree-traversal-iteratively': build({
    roomId: 'trees-nary-iterative-traversal-depth-v3-2026-10-27',
    canonicalName: 'N-ary Tree Traversal Iteratively',
    domain: 'Reverse-push preorder stack',
    imagePath:
      '/assets/memory-scene-previews/trees-nary-iterative-traversal-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    mode: 'reverse-push preorder stack',
    turn: 'Ness lifts folder3 from the top of the reversed child stack.',
    action: 'Ness lifts folder3 from the top of the reversed child stack.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Read all six nested folders',
        value:
          'n-ary tree [1,null,3,2,4,null,5,6] → preorder [1,3,5,6,2,4]. Folder1 has children3,2,4 and folder3 has children5,6.',
        detail: 'Pop1, push4,2,3; then pop3, push6,5; pop5,6,2,4 in that order.',
        code: 'stack := []*Node{root}; order := []int{}',
        x: 57,
        y: 19,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Reverse the child push',
        value: 'Stack bottom-to-top [4,2,3] makes3 next; after3, push6 then5.',
        detail:
          'Pop the current node, record it, then push its children from right to left so the leftmost is popped next.',
        code: 'for i := len(node.Children)-1; i >= 0; i-- { stack = append(stack, node.Children[i]) }',
        x: 38,
        y: 57,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Record each popped folder',
        value: 'The preorder strip becomes1,3,5,6,2,4.',
        detail: 'Pop1, push4,2,3; then pop3, push6,5; pop5,6,2,4 in that order.',
        code: 'node := stack[len(stack)-1]; stack = stack[:len(stack)-1]; order = append(order, node.Val)',
        x: 52,
        y: 77,
      },
    ],
    probe: {
      room: 'archivist desk with a six-folder family rack',
      who: 'canonical LinearBits Ness',
      impossible:
        'Folders3,2,4 are children in that order, yet the stack must hold4,2,3 to read3 first.',
      means:
        'Pop the current node, record it, then push its children from right to left so the leftmost is popped next.',
    },
  }),
  'prep-trees-path-sum-to-k': build({
    roomId: 'trees-path-sum-k-depth-v3-2026-10-27',
    canonicalName: 'Path Sum to K',
    domain: 'Prefix-sum count with backtracking',
    imagePath: '/assets/memory-scene-previews/path-sum-k-shared-cabinet-v1.png',
    imageWidth: 1672,
    imageHeight: 941,
    plateApproved: true,
    performer: 'badger',
    supportingCharacters: [
      {
        id: 'prof-quest',
        role: 'witness',
        mode: 'shared ancestor-prefix cabinet',
        action: 'Quest watches the active prefix-10 hook through his magnifier.',
      },
    ],
    mode: 'prefix-sum count with backtracking',
    turn: 'Badger finds the second downward eight-sum path, then removes branch-only prefix pouches before visiting siblings.',
    action:
      'Badger holds current prefix 18 near the active prefix-10 hook while a removed 15 pouch hangs from his belt.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Seed the empty ancestor',
        value:
          'The six-node tree is [10,5,-3,3,2,null,11], target 8; the empty prefix has count one.',
        detail: 'Exactly two downward paths qualify: 5→3 and -3→11.',
        code: 'count := map[int]int{0:1}; answer := 0',
        x: 50,
        y: 20,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Find the earlier ancestor prefix',
        value: 'At endpoint 11, current prefix 18 reaches back to active ancestor prefix 10.',
        detail:
          'At each node, count earlier prefix sums equal to currentSum-k; remove the current prefix when backtracking to avoid crossing sibling paths.',
        code: 'sum += node.Val; answer += count[sum-k]; count[sum]++',
        x: 56,
        y: 52,
      },
      {
        id: 'result',
        slot: 'turn',
        label: "Remove a branch's prefix on exit",
        value:
          'The old prefix-15 pouch is off the cabinet; the two result ribbons show 5→3 and -3→11.',
        detail:
          'Remove each branch prefix on return so a sibling cannot borrow an ancestor from the wrong branch.',
        code: 'dfs(node.Left, sum); dfs(node.Right, sum); count[sum]--',
        x: 74,
        y: 74,
      },
    ],
    probe: {
      room: 'the mahogany tree stairwell with a side alcove holding the shared brass key cabinet',
      who: 'canonical Badger visiting nodes while Quest watches the prefix hooks',
      impossible:
        'Two valid paths begin below root 10 while a left-branch pouch is removed before the right visit.',
      means:
        'At each node, count earlier prefix sums equal to currentSum-k; remove the current prefix when backtracking to avoid crossing sibling paths.',
    },
  }),
  'prep-trees-populate-next-pointers-to-right': build({
    roomId: 'trees-populate-next-pointers-depth-v4-2026-10-28',
    canonicalName: 'Populate Next Pointers to Right',
    domain: 'Perfect-tree same-level linking',
    imagePath:
      '/assets/memory-scene-previews/trees-populate-next-pointers-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'leo',
    mode: 'perfect-tree same-level linking',
    turn: 'Leo knots the cross-parent next rope from lantern5 to6.',
    action: 'Leo knots the cross-parent next rope from lantern5 to6.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Keep the perfect pyramid visible',
        value:
          'perfect tree [1,2,3,4,5,6,7] → next links 2→3, 4→5, 5→6, 6→7; 1,3,7→nil. Every upper lantern has exactly two children; rows are1, then2,3, then4,5,6,7.',
        detail: 'At1 link2→3. On row2 link4→5, bridge5→6 through2.next=3, then6→7.',
        code: 'leftmost := root',
        x: 52,
        y: 20,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Knot siblings and bridge parents',
        value: 'At parent2, link4→5 and bridge5→6 through2.next=3.',
        detail:
          "Within a perfect tree, connect siblings; if the parent has a next neighbor, connect its right child to that neighbor's left child.",
        code: 'cur.Left.Next = cur.Right; if cur.Next != nil { cur.Right.Next = cur.Next.Left }',
        x: 52,
        y: 60,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Advance along each completed row',
        value: 'Blue next ropes read2→3 and4→5→6→7; rightmost next stays nil.',
        detail: 'At1 link2→3. On row2 link4→5, bridge5→6 through2.next=3, then6→7.',
        code: 'cur = cur.Next; leftmost = leftmost.Left',
        x: 57,
        y: 79,
      },
    ],
    probe: {
      room: 'rope-maker workshop with a seven-lantern perfect tree',
      who: 'canonical LinearBits Leo',
      impossible:
        'Lanterns5 and6 have different parents but must still be consecutive neighbors on the bottom row.',
      means:
        "Within a perfect tree, connect siblings; if the parent has a next neighbor, connect its right child to that neighbor's left child.",
    },
  }),
  'prep-trees-print-all-root-to-leaf-paths': build({
    roomId: 'trees-root-to-leaf-paths-depth-v3-2026-10-27',
    canonicalName: 'Print All Root to Leaf Paths',
    domain: 'DFS path copy and backtrack',
    imagePath: '/assets/memory-scene-previews/trees-root-to-leaf-paths-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'dex',
    supportingCharacters: [
      {
        id: 'badger',
        role: 'witness',
        mode: 'path-copy depth-first search',
        action:
          'Badger holds the reusable trail yarn at the hedge entrance while Dex stamps a copied complete path.',
      },
    ],
    mode: 'dfs path copy and backtrack',
    turn: 'Dex stamps the third complete route1→3→7 onto a separate card.',
    action: 'Dex stamps the third complete route1→3→7 onto a separate card.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Expose the six-room maze',
        value:
          'tree [1,2,3,null,5,6,7] → [[1,2,5],[1,3,6],[1,3,7]]. Root1 has children2,3; 2 has only right child5; 3 has children6,7.',
        detail: 'DFS saves [1,2,5], backtracks, then saves [1,3,6] and [1,3,7] as separate copies.',
        code: 'path = append(path, node.Val)',
        x: 51,
        y: 19,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Copy at the third dead end',
        value:
          'At leaf7 the live trail is [1,3,7]; earlier cards already preserve [1,2,5] and [1,3,6].',
        detail:
          'Append a node on entry; at each leaf copy the current path into output; pop the node on return.',
        code: 'if node.Left == nil && node.Right == nil { out = append(out, append([]int(nil), path...)) }',
        x: 68,
        y: 70,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Backtrack without erasing cards',
        value:
          'Dex removes the last live step after stamping, leaving the copied output unchanged.',
        detail: 'DFS saves [1,2,5], backtracks, then saves [1,3,6] and [1,3,7] as separate copies.',
        code: 'dfs(node.Left); dfs(node.Right); path = path[:len(path)-1]',
        x: 56,
        y: 81,
      },
    ],
    probe: {
      room: 'hedge maze with three carbon-copy trail cards',
      who: 'canonical LinearBits Dex',
      impossible:
        'The same mutable walking trail serves all three leaves, yet each answer must preserve its own earlier route.',
      means:
        'Append a node on entry; at each leaf copy the current path into output; pop the node on return.',
    },
  }),
  'prep-trees-print-leaves': build({
    roomId: 'trees-print-leaves-depth-v3-2026-10-27',
    canonicalName: 'Print Leaves',
    domain: 'Left-to-right leaf test',
    imagePath: '/assets/memory-scene-previews/trees-print-leaves-depth-v6-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    supportingCharacters: [
      {
        id: 'badger',
        role: 'witness',
        mode: 'left-to-right depth-first search',
        action: 'Badger follows the right branch to terminal pots 5 and 6 while Ness tends leaf 7.',
      },
    ],
    mode: 'left-to-right leaf test',
    turn: 'Ness picks terminal pot7 while5 and6 wait as other branch tips.',
    action: 'Ness picks terminal pot7 while5 and6 wait as other branch tips.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Show every branch and empty slot',
        value: 'tree [1,2,3,4,null,5,6,null,7] → [7,5,6]. Root1→(2,3); 2→left4; 4→right7; 3→(5,6).',
        detail: 'DFS visits 1,2,4,7 and emits7; then visits3 and emits5,6.',
        code: 'if root == nil { return }',
        x: 56,
        y: 20,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Test both child slots',
        value: 'Pot4 still holds7, so only7,5,6 are tips.',
        detail:
          'A node is a leaf exactly when both left and right child pointers are nil; traverse left before right to preserve output order.',
        code: 'if node.Left == nil && node.Right == nil { out = append(out, node.Val); return }',
        x: 49,
        y: 56,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Sweep left branch before right',
        value: 'The picking slip records7,5,6 in DFS order.',
        detail: 'DFS visits 1,2,4,7 and emits7; then visits3 and emits5,6.',
        code: 'dfs(node.Left); dfs(node.Right)',
        x: 60,
        y: 80,
      },
    ],
    probe: {
      room: 'greenhouse with a seven-pot branching rack',
      who: 'canonical LinearBits Ness',
      impossible: 'Pot4 is lower than pots5 and6 but is not a leaf because it still supports pot7.',
      means:
        'A node is a leaf exactly when both left and right child pointers are nil; traverse left before right to preserve output order.',
    },
  }),
  'prep-trees-recover-binary-search-tree': build({
    roomId: 'trees-recover-bst-depth-v3-2026-10-27',
    canonicalName: 'Recover Binary Search Tree',
    domain: 'Inorder inversion detection',
    imagePath: '/assets/memory-scene-previews/trees-recover-bst-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'bruno',
    mode: 'inorder inversion detection',
    turn: 'Bruno pulls the swap cord between the misplaced plaques6 and2.',
    action: 'Bruno pulls the swap cord between the misplaced plaques6 and2.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Keep the broken seven-plaque tree',
        value:
          'broken tree [4,6,2,1,3,5,7] → restored [4,2,6,1,3,5,7]. Root4 has children6,2; left branch1,3; right branch5,7.',
        detail: 'Inorder 1,6,3,4,5,2,7 dips at6>3 and5>2; swap values6 and2.',
        code: 'prev, first, second := (*TreeNode)(nil), (*TreeNode)(nil), (*TreeNode)(nil)',
        x: 55,
        y: 20,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Mark both inorder dips',
        value: 'A first drop6>3 sets first6; later5>2 updates second2.',
        detail:
          'During inorder traversal, the first descending pair supplies the first swapped node and the latest descending pair supplies the second; swap those two values.',
        code: 'if prev != nil && prev.Val > node.Val { if first == nil { first = prev }; second = node }; prev = node',
        x: 48,
        y: 67,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Swap values, not branches',
        value: 'Bruno exchanges plaques6 and2; repaired inorder is1,2,3,4,5,6,7.',
        detail: 'Inorder 1,6,3,4,5,2,7 dips at6>3 and5>2; swap values6 and2.',
        code: 'first.Val, second.Val = second.Val, first.Val',
        x: 69,
        y: 51,
      },
    ],
    probe: {
      room: 'clockmaker workshop with a seven-plaque BST clock',
      who: 'canonical LinearBits Bruno',
      impossible:
        'The branches are fixed, but an inorder walk dips twice because the values6 and2 traded positions.',
      means:
        'During inorder traversal, the first descending pair supplies the first swapped node and the latest descending pair supplies the second; swap those two values.',
    },
  }),
  'prep-trees-serialize-and-deserialize': build({
    roomId: 'trees-serialize-bfs-depth-v3-2026-10-27',
    canonicalName: 'Serialize and Deserialize',
    domain: 'Breadth-first codec with explicit nil tokens',
    imagePath: '/assets/memory-scene-previews/trees-serialize-bfs-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'dex',
    supportingCharacters: [
      {
        id: 'gigabyte',
        role: 'witness',
        mode: 'breadth-first search',
        action:
          'Gigabyte lands beside the paper tape as the queue writes each tree level in order.',
      },
    ],
    mode: 'breadth-first codec with explicit nil tokens',
    turn: 'Dex turns the crank to feed the next breadth-first token onto the tape.',
    action: 'Dex turns the crank to feed the next breadth-first token onto the tape.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Show the source tree and all empty slots',
        value:
          'tree [1,2,3,null,null,4,5] → "1,2,3,#,#,4,5,#,#,#,#" and identical rebuilt tree. Root1→(2,3); node2 has two empty children; node3→(4,5); nodes4,5 each have two empty children.',
        detail:
          'Queue writes 1,2,3,#,#,4,5,#,#,#,#; decoder gives1 children2,3, then3 children4,5.',
        code: 'queue := []*TreeNode{root}; tokens := []string{}',
        x: 52,
        y: 18,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Print values and empty markers in BFS order',
        value: 'The eleven-token tape reads1,2,3,#,#,4,5,#,#,#,#.',
        detail:
          "BFS writes each dequeued value or #; decoding reads each parent's next two tokens as left and right children.",
        code: 'if node == nil { tokens = append(tokens, "#"); continue }; tokens = append(tokens, strconv.Itoa(node.Val)); queue = append(queue, node.Left, node.Right)',
        x: 49,
        y: 63,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Rebuild with two tokens per parent',
        value: 'Decoder reads2,3 for parent1, #,# for2, 4,5 for3, and final empty slots for4 and5.',
        detail:
          'Queue writes 1,2,3,#,#,4,5,#,#,#,#; decoder gives1 children2,3, then3 children4,5.',
        code: 'left := vals[idx]; right := vals[idx+1]; idx += 2; if left != "#" { parent.Left = newNode(left) }; if right != "#" { parent.Right = newNode(right) }',
        x: 79,
        y: 67,
      },
    ],
    probe: {
      room: 'ticket-printer workshop with a five-node tree and paper tape',
      who: 'canonical LinearBits Dex',
      impossible:
        'Five node values alone cannot restore the shape, but six explicit empty-slot marks let the tape rebuild it exactly.',
      means:
        "BFS writes each dequeued value or #; decoding reads each parent's next two tokens as left and right children.",
    },
  }),
  'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another': build({
    roomId: 'trees-tree-directions-depth-v4-2026-10-28',
    canonicalName: 'Step by Step Directions From a Binary Tree Node to Another',
    domain: 'Common-prefix route conversion',
    imagePath: '/assets/memory-scene-previews/trees-tree-directions-depth-v6-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'leo',
    mode: 'common-prefix route conversion',
    supportingCharacters: [
      {
        id: 'badger',
        role: 'witness',
        mode: 'depth-first search',
        action: 'Badger follows the recursive route branch from node7 toward node3.',
      },
      {
        id: 'buffer',
        role: 'witness',
        mode: 'route string construction',
        action: 'Buffer holds the constructed UUR route strip at destination6.',
      },
    ],
    turn: 'Leo guides the robot along the marked U,U,R route from7 to6.',
    action: 'Leo guides the robot along the marked U,U,R route from7 to6.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Mark every numbered treehouse',
        value:
          'tree [5,1,2,3,6,null,4,7], start7, dest6 → "UUR". Root5→(1,2); 1→(3,6); 2→right4; 3→left7.',
        detail: 'Root path to7 is LLL, to6 is LR; common L leaves two U moves plus R, giving UUR.',
        code: 'findPath(root, 7, &startPath); findPath(root, 6, &destPath)',
        x: 56,
        y: 20,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Trim the common root prefix',
        value: 'Paths LLL and LR share only first L, which ends at room1.',
        detail:
          'Find root-to-start and root-to-destination paths, remove their common prefix, replace the start suffix with U moves, then append the destination suffix.',
        code: 'i := 0; for i < len(startPath) && i < len(destPath) && startPath[i] == destPath[i] { i++ }',
        x: 45,
        y: 50,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Convert the remaining route',
        value: 'From7 go U to3, U to1, then R to6: UUR.',
        detail: 'Root path to7 is LLL, to6 is LR; common L leaves two U moves plus R, giving UUR.',
        code: 'return strings.Repeat("U", len(startPath)-i) + destPath[i:]',
        x: 70,
        y: 72,
      },
    ],
    probe: {
      room: 'seven-room treehouse with a copper robot and route cord',
      who: 'canonical LinearBits Leo',
      impossible:
        'The shortest route from7 to6 never climbs to root5; the two root paths share prefix L and split at room1.',
      means:
        'Find root-to-start and root-to-destination paths, remove their common prefix, replace the start suffix with U moves, then append the destination suffix.',
    },
  }),
  'prep-trees-sum-of-nodes': build({
    roomId: 'trees-sum-nodes-depth-v4-2026-10-28',
    canonicalName: 'Sum of Nodes',
    domain: 'Bottom-up subtree totals',
    imagePath: '/assets/memory-scene-previews/trees-sum-nodes-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'leo',
    mode: 'bottom-up subtree totals',
    turn: 'Leo pours subtotal jars11 and9 into the brass scale for root1.',
    action: 'Leo pours subtotal jars11 and9 into the brass scale for root1.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Show six original jar values',
        value: 'tree [1,2,3,4,5,null,6] → 21. Root1→(2,3); 2→(4,5); 3 has empty left and right6.',
        detail:
          'Jars4,5 return4,5; node2 returns11. Node3 gets0+6 and returns9; root1 returns1+11+9=21.',
        code: 'if node == nil { return 0 }',
        x: 49,
        y: 18,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Combine the two child subtotals',
        value: 'Node2 reports11; node3 reports9 because its left empty socket reports0.',
        detail:
          'An empty node returns zero; a real node returns its own value plus left and right subtree totals.',
        code: 'left := sum(node.Left); right := sum(node.Right)',
        x: 38,
        y: 59,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Add root value once',
        value: 'Root1 weighs1+11+9=21.',
        detail:
          'Jars4,5 return4,5; node2 returns11. Node3 gets0+6 and returns9; root1 returns1+11+9=21.',
        code: 'return node.Val + left + right',
        x: 67,
        y: 75,
      },
    ],
    probe: {
      room: 'apothecary weighing room with a six-jar number tree',
      who: 'canonical LinearBits Leo',
      impossible:
        'An empty left child under jar3 contributes zero, yet the right6 still raises that subtree total to9.',
      means:
        'An empty node returns zero; a real node returns its own value plus left and right subtree totals.',
    },
  }),
  'prep-trees-vertical-order-traversal-of-a-binary-tree': build({
    roomId: 'trees-vertical-tie-sort-depth-v3-2026-10-27',
    canonicalName: 'Vertical Order Traversal of a Binary Tree',
    domain: 'Column-row-value sorting',
    imagePath: '/assets/memory-scene-previews/trees-vertical-tie-sort-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    mode: 'column-row-value sorting',
    turn: 'Ness puts token5 before6 in the shared center-column bucket.',
    action: 'Ness puts token5 before6 in the shared center-column bucket.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Map the exact seven-lantern tree',
        value: 'tree [1,2,3,4,6,5,7] → [[4],[2],[1,5,6],[3],[7]]. Root1→(2,3); 2→(4,6); 3→(5,7).',
        detail:
          'Node6 is at (row2,col0) from2.right; node5 is also (row2,col0) from3.left, so center bucket becomes1,5,6.',
        code: 'walk(root, 0, 0)',
        x: 52,
        y: 18,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Drop each lantern into its column',
        value: 'Left child shifts column-1, right child shifts+1; 6 and5 both reach row2,col0.',
        detail:
          'Assign each node a row and column; read columns left to right, sort within each by row then numeric value.',
        code: 'walk(node.Left, row+1, col-1); walk(node.Right, row+1, col+1); cols[col] = append(cols[col], Pair{row, node.Val})',
        x: 48,
        y: 52,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Resolve the shared-slot tie',
        value: 'Five buckets read[4],[2],[1,5,6],[3],[7]; center sorts5 before6.',
        detail:
          'Node6 is at (row2,col0) from2.right; node5 is also (row2,col0) from3.left, so center bucket becomes1,5,6.',
        code: 'sort.Slice(cols[c], func(i,j int) bool { if cols[c][i].Row != cols[c][j].Row { return cols[c][i].Row < cols[c][j].Row }; return cols[c][i].Val < cols[c][j].Val })',
        x: 59,
        y: 79,
      },
    ],
    probe: {
      room: 'lantern-sorting atelier with five column buckets',
      who: 'canonical LinearBits Ness',
      impossible:
        'At the same row and column, BFS encounters6 before5, but the required output orders5 before6 by value.',
      means:
        'Assign each node a row and column; read columns left to right, sort within each by row then numeric value.',
    },
  }),
};
