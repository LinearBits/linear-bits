import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { build } from './localRemainingDepthRoomsBuilders';

export const remainingDepthRoomsNPart1: Readonly<Record<string, DepthRoom>> = {
  'prep-trees-is-complete': build({
    roomId: 'trees-is-complete-depth-v3-2026-10-27',
    canonicalName: 'Is Complete',
    domain: 'Queue gap invariant',
    imagePath: '/assets/memory-scene-previews/trees-is-complete-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'bruno',
    supportingCharacters: [
      {
        id: 'gigabyte',
        role: 'witness',
        mode: 'breadth-first search',
        action:
          "Gigabyte lands on the cinema carpet and raises physical rings across the queue's seating levels.",
      },
      {
        id: 'destiny',
        role: 'support',
        mode: 'false continuation at the gap guard',
        action:
          'Destiny peers from the hatch beneath the empty seat as occupied token7 triggers if gap { return false }.',
      },
    ],
    mode: 'queue gap invariant',
    turn: 'Bruno stops seat token7 after the empty left seat beneath3.',
    action: 'Bruno stops seat token7 after the empty left seat beneath3.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Read the whole seating chart',
        value:
          'tree [1,2,3,4,5,null,7] → false. The empty left child of3 precedes its occupied right child7.',
        detail: 'Queue visits 1,2,3,4,5,nil,7; nil raises the gap flag, then7 violates it.',
        code: 'q := []*TreeNode{root}; gap := false',
        x: 32,
        y: 24,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Preserve empty seats in the queue',
        value: 'Under3, append nil before7 so the hole cannot disappear.',
        detail: 'In level order, after the first nil slot, every remaining slot must be nil.',
        code: 'q = append(q, node.Left, node.Right)',
        x: 55,
        y: 62,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Catch a child after the gap',
        value: 'The first nil raises gap; later token7 forces false.',
        detail: 'Queue visits 1,2,3,4,5,nil,7; nil raises the gap flag, then7 violates it.',
        code: 'if node == nil { gap = true; continue }; if gap { return false }',
        x: 72,
        y: 70,
      },
    ],
    probe: {
      room: 'miniature cinema with a binary seat rack',
      who: 'canonical LinearBits Bruno',
      impossible: 'A child sits in seat7 even though the preceding left seat under3 is empty.',
      means: 'In level order, after the first nil slot, every remaining slot must be nil.',
    },
  }),
  'prep-trees-is-subtree': build({
    roomId: 'trees-is-subtree-depth-v3-2026-10-27',
    canonicalName: 'Is Subtree',
    domain: 'Exact shape comparison',
    imagePath: '/assets/memory-scene-previews/trees-is-subtree-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'dex',
    mode: 'exact shape comparison',
    supportingCharacters: [
      {
        id: 'badger',
        role: 'witness',
        mode: 'depth-first search',
        action: 'Badger follows the recursive walk from root3 to the exact right4 branch.',
      },
    ],
    turn: 'Dex lays the three-node stencil on the left4 and spots the extra0 before moving right.',
    action:
      'Dex lays the three-node stencil on the left4 and spots the extra0 before moving right.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Hold both complete trees',
        value:
          'root [3,4,4,1,2,1,2,null,null,0], sub [4,1,2] → true. The big tree has two candidate roots labeled4.',
        detail:
          'The left4 fails at its node2→0 extra child; the right4 matches the stencil at every node and nil.',
        code: 'if sub == nil { return true }; if root == nil { return false }',
        x: 36,
        y: 20,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Test the deceptive first4',
        value: 'Left4 matches values4,1,2 but its node2 has an extra0.',
        detail:
          'At some root, values and left/right shape must match recursively, including empty child positions.',
        code: 'if a == nil || b == nil { return a == b }; if a.Val != b.Val { return false }',
        x: 52,
        y: 55,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Move to the exact right4',
        value: 'The right4 has precisely children1 and2 with no descendants.',
        detail:
          'The left4 fails at its node2→0 extra child; the right4 matches the stencil at every node and nil.',
        code: 'if sameTree(root, sub) { return true }; return isSubtree(root.Left, sub) || isSubtree(root.Right, sub)',
        x: 76,
        y: 60,
      },
    ],
    probe: {
      room: "tailor's felt-tree workshop with a movable stencil",
      who: 'canonical LinearBits Dex',
      impossible:
        'Two branches begin with4,1,2, yet only one is an exact subtree because the other hides an extra0.',
      means:
        'At some root, values and left/right shape must match recursively, including empty child positions.',
    },
  }),
  'prep-trees-is-symmetric': build({
    roomId: 'trees-is-symmetric-depth-v3-2026-10-27',
    canonicalName: 'Is Symmetric',
    domain: 'Mirror pair recursion',
    imagePath: '/assets/memory-scene-previews/trees-is-symmetric-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    mode: 'mirror pair recursion',
    turn: 'Ness folds the seven-node embroidered cloth along its center seam.',
    action: 'Ness folds the seven-node embroidered cloth along its center seam.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Open the entire cloth',
        value: 'tree [1,2,2,3,4,4,3] → true. Seven sewn disks are root1, twin2s, then3,4,4,3.',
        detail: 'Pairs (2L,2R), (3L,3R), (4L,4R) match; all corresponding nil pairs match.',
        code: 'return mirror(root, root)',
        x: 52,
        y: 22,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Fold outer against outer',
        value: 'Left3 meets right3, and each outer branch agrees.',
        detail:
          'Compare outer children left-to-right and inner children right-to-left; both values and emptiness must mirror.',
        code: 'if a == nil || b == nil { return a == b }; if a.Val != b.Val { return false }',
        x: 31,
        y: 72,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Fold inner against inner',
        value: 'The two4 disks meet; every mirrored pair passes.',
        detail: 'Pairs (2L,2R), (3L,3R), (4L,4R) match; all corresponding nil pairs match.',
        code: 'return mirror(a.Left, b.Right) && mirror(a.Right, b.Left)',
        x: 71,
        y: 72,
      },
    ],
    probe: {
      room: 'bookbinding studio with a foldable embroidered tree cloth',
      who: 'canonical LinearBits Ness',
      impossible:
        'The two half-lists read 2,3,4 and 2,4,3, yet the folds pair every value perfectly.',
      means:
        'Compare outer children left-to-right and inner children right-to-left; both values and emptiness must mirror.',
    },
  }),
  'prep-trees-level-order': build({
    roomId: 'trees-level-order-depth-v4-2026-10-28',
    canonicalName: 'Level Order',
    domain: 'Fixed-size queue rounds',
    imagePath: '/assets/memory-scene-previews/trees-level-order-depth-v6-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'leo',
    supportingCharacters: [
      {
        id: 'gigabyte',
        role: 'witness',
        mode: 'breadth-first search',
        action:
          'Gigabyte lands by the photo trays and raises rings for one complete level at a time.',
      },
    ],
    mode: 'fixed-size queue rounds',
    turn: 'Leo releases the camera shutter for the current floor.',
    action: 'Leo releases the camera shutter for the current floor.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Show the whole numbered tree',
        value:
          'tree [3,9,20,null,null,15,7] → [[3],[9,20],[15,7]]. Root3; children9,20; only20 has children15,7.',
        detail: 'Queue rounds [3]→[9,20]→[15,7] produce three photos in left-to-right order.',
        code: 'q := []*TreeNode{root}; res := [][]int{}',
        x: 62,
        y: 22,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Count the current camera row',
        value: 'The second round starts with exactly9 and20; children15,7 wait for the next photo.',
        detail:
          "Freeze the queue length at each round's start; serve exactly that many nodes into one output row.",
        code: 'size := len(q); row := make([]int, 0, size)',
        x: 66,
        y: 51,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'File a photo per floor',
        value: 'Trays hold [3], [9,20], and [15,7] in order.',
        detail: 'Queue rounds [3]→[9,20]→[15,7] produce three photos in left-to-right order.',
        code: 'for i := 0; i < size; i++ { node := q[0]; q = q[1:]; row = append(row, node.Val) }; res = append(res, row)',
        x: 51,
        y: 82,
      },
    ],
    probe: {
      room: 'miniature photo studio with a three-floor tree display',
      who: 'canonical LinearBits Leo',
      impossible:
        'One waiting line visits3,9,20,15,7, but three separate photographs preserve the floor boundaries.',
      means:
        "Freeze the queue length at each round's start; serve exactly that many nodes into one output row.",
    },
  }),
  'prep-trees-longest-path-with-different-adjacent-characters': build({
    roomId: 'trees-longest-different-path-depth-v3-2026-10-27',
    canonicalName: 'Longest Path With Different Adjacent Characters',
    domain: 'Two best compatible child chains',
    imagePath:
      '/assets/memory-scene-previews/trees-longest-different-path-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'dex',
    supportingCharacters: [
      {
        id: 'badger',
        role: 'witness',
        mode: 'two-best-child-chain depth-first search',
        action:
          'Badger holds the far end of the compatible pink path yarn as Dex joins two child chains.',
      },
    ],
    mode: 'two best compatible child chains',
    turn: 'Dex pulls pink thread taut through c6–a4–b1–a0–c3.',
    action: 'Dex pulls pink thread taut through c6–a4–b1–a0–c3.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Keep every bead and parent',
        value:
          'parent [-1,0,0,0,1,1,4], s "abacabc" → 5. Node0=a has children1=b,2=a,3=c; node1 has4=a,5=b; node4 has6=c.',
        detail: 'c6→a4→b1→a0→c3 has five beads; a0–a2 and b1–b5 are invalid equal-letter links.',
        code: 'children := make([][]int, len(parent)); for i := 1; i < len(parent); i++ { children[parent[i]] = append(children[parent[i]], i) }',
        x: 59,
        y: 21,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Cut equal-letter links',
        value: 'Reject a0→a2 and b1→b5; keep compatible downward chains.',
        detail:
          'Ignore equal-letter child edges; combine the two longest remaining downward chains at each node, returning only the longest upward.',
        code: 'if s[child] == s[node] { continue }; length := dfs(child)',
        x: 51,
        y: 51,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Join two best chains at a0',
        value: 'Chains of length3 through b1 and1 through c3 combine with a0 into5 beads.',
        detail: 'c6→a4→b1→a0→c3 has five beads; a0–a2 and b1–b5 are invalid equal-letter links.',
        code: 'best = max(best, first+second+1); return first+1',
        x: 74,
        y: 76,
      },
    ],
    probe: {
      room: 'beadmaker atelier with a seven-bead branching mobile',
      who: 'canonical LinearBits Dex',
      impossible:
        'Branches through a2 and b5 cannot join the longest thread because they repeat their parent letters.',
      means:
        'Ignore equal-letter child edges; combine the two longest remaining downward chains at each node, returning only the longest upward.',
    },
  }),
  'prep-trees-lowest-common-ancestor-of-a-binary-tree': build({
    roomId: 'trees-binary-lca-depth-v3-2026-10-27',
    canonicalName: 'Lowest Common Ancestor of a Binary Tree',
    domain: 'Two-sided return from recursion',
    imagePath: '/assets/memory-scene-previews/trees-binary-lca-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'bruno',
    mode: 'two-sided return from recursion',
    turn: 'Bruno pinches blue and pink target strings together at node5.',
    action: 'Bruno pinches blue and pink target strings together at node5.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Mark the complete family rack',
        value:
          'tree [3,5,1,6,2,0,8,null,null,7,4], p6, q4 → node5. Root3; 5→(6,2); 1→(0,8); 2→(7,4).',
        detail: 'Node6 returns6; node4 returns4 through2; node5 receives6 and4 and returns itself.',
        code: 'if root == nil || root == p || root == q { return root }',
        x: 57,
        y: 18,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Carry each target upward',
        value: 'Blue6 reports directly to5; pink4 reports through2 to5.',
        detail:
          'Return a target when found; if left and right subtrees both report hits, the current node is their lowest common ancestor.',
        code: 'left := lca(root.Left, p, q); right := lca(root.Right, p, q)',
        x: 46,
        y: 60,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Stop at the first two-sided junction',
        value: 'Node5 receives non-nil reports from both children and is the answer.',
        detail: 'Node6 returns6; node4 returns4 through2; node5 receives6 and4 and returns itself.',
        code: 'if left != nil && right != nil { return root }; if left != nil { return left }; return right',
        x: 53,
        y: 37,
      },
    ],
    probe: {
      room: 'family archive with a nine-disk genealogy rack',
      who: 'canonical LinearBits Bruno',
      impossible:
        'Root3 lies above both targets, but the first junction receiving one target from each child is lower at5.',
      means:
        'Return a target when found; if left and right subtrees both report hits, the current node is their lowest common ancestor.',
    },
  }),
};
