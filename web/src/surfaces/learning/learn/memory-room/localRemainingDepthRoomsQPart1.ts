import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { build } from './localRemainingDepthRoomsBuilders';

export const remainingDepthRoomsQPart1: Readonly<Record<string, DepthRoom>> = {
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
};
