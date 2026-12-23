import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { build } from './localRemainingDepthRoomsBuilders';

export const remainingDepthRoomsQPart2: Readonly<Record<string, DepthRoom>> = {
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
