import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { build } from './localRemainingDepthRoomsBuilders';

export const remainingDepthRoomsNPart2: Readonly<Record<string, DepthRoom>> = {
  'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii': build({
    roomId: 'trees-binary-lca-parent-depth-v3-2026-10-27',
    canonicalName: 'Lowest Common Ancestor of a Binary Tree III',
    domain: 'Parent-pointer path equalization',
    imagePath: '/assets/memory-scene-previews/trees-binary-lca-parent-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    mode: 'parent-pointer path equalization',
    turn: 'Ness brings blue and rose climbers together on platform5.',
    action: 'Ness brings blue and rose climbers together on platform5.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Set both climbers on the full tree',
        value:
          'tree [3,5,1,6,2,0,8,null,null,7,4] with parent links, p6, q4 → node5. Nine platforms keep the original binary shape.',
        detail: '(6,4)→(5,2)→(3,5)→(nil,3)→(4,nil)→(2,6)→(5,5).',
        code: 'a, b := p, q',
        x: 48,
        y: 85,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Climb to nil and switch starts',
        value: 'Blue reaches nil after3 and restarts at4; rose later restarts at6.',
        detail:
          'Move each pointer to its parent; at nil restart from the other target. Equal total path lengths make them meet at LCA.',
        code: 'for a != b { if a != nil { a = a.Parent } else { a = q }; if b != nil { b = b.Parent } else { b = p } }',
        x: 50,
        y: 20,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Meet on platform5',
        value: 'After six turns both climbers stand at5.',
        detail: '(6,4)→(5,2)→(3,5)→(nil,3)→(4,nil)→(2,6)→(5,5).',
        code: 'return a',
        x: 39,
        y: 48,
      },
    ],
    probe: {
      room: 'miniature climbing gym with parent ladders and a nil landing',
      who: 'canonical LinearBits Ness',
      impossible:
        "The climbers start at different depths yet meet at5 after each switches to the other's starting route at nil.",
      means:
        'Move each pointer to its parent; at nil restart from the other target. Equal total path lengths make them meet at LCA.',
    },
  }),
  'prep-trees-nary-tree-monarchy-succession': build({
    roomId: 'trees-monarchy-succession-depth-v3-2026-10-27',
    canonicalName: 'N-ary Tree Monarchy Succession',
    domain: 'Preorder succession with reverse stack push',
    imagePath:
      '/assets/memory-scene-previews/trees-monarchy-succession-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'bruno',
    mode: 'preorder succession with reverse stack push',
    turn: "Bruno fixes Matt's plate immediately after Andy on the succession ribbon.",
    action: "Bruno fixes Matt's plate immediately after Andy on the succession ribbon.",
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Build the complete family tapestry',
        value:
          'lines ["King Andy Bob Cara","Andy Matt Alex","Bob Asha","Cara Gwen"] → [King,Andy,Matt,Alex,Bob,Asha,Cara,Gwen]. King has Andy,Bob,Cara; their named children hang beneath.',
        detail:
          'Stack pops King, Andy, Matt, Alex, Bob, Asha, Cara, Gwen; children are pushed in reverse.',
        code: 'stack := []string{king}; order := []string{}',
        x: 52,
        y: 21,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Push heirs backward onto the stack',
        value: 'After King, push Cara,Bob,Andy so Andy is popped next.',
        detail:
          'Preorder visits a person before their children in birth order; a LIFO stack pushes children in reverse to pop the eldest first.',
        code: 'for i := len(children[name])-1; i >= 0; i-- { stack = append(stack, children[name][i]) }',
        x: 53,
        y: 46,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Finish each branch before siblings',
        value: 'Matt and Alex follow Andy before Bob and Asha, then Cara and Gwen.',
        detail:
          'Stack pops King, Andy, Matt, Alex, Bob, Asha, Cara, Gwen; children are pushed in reverse.',
        code: 'name := stack[len(stack)-1]; stack = stack[:len(stack)-1]; order = append(order, name)',
        x: 65,
        y: 80,
      },
    ],
    probe: {
      room: 'royal records room with a branching family tapestry',
      who: 'canonical LinearBits Bruno',
      impossible:
        "Bob is the king's second child, yet Andy's children Matt and Alex enter succession before Bob.",
      means:
        'Preorder visits a person before their children in birth order; a LIFO stack pushes children in reverse to pop the eldest first.',
    },
  }),
  'prep-trees-nary-tree-diameter': build({
    roomId: 'trees-nary-diameter-depth-v4-2026-10-28',
    canonicalName: 'N-ary Tree Diameter',
    domain: 'Two tallest child branches',
    imagePath: '/assets/memory-scene-previews/trees-nary-diameter-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'leo',
    mode: 'two tallest child branches',
    turn: 'Leo pulls the pink cord taut from bulb8 through2 to bulb7.',
    action: 'Leo pulls the pink cord taut from bulb8 through2 to bulb7.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect the complete chandelier',
        value: 'tree 1→2; 2→(3,4,5); 3→6; 4→7; 6→8 → 5 edges. Eight bulbs form one n-ary tree.',
        detail: 'The route 8–6–3–2–4–7 has five edges; root1 and bulb5 lie outside.',
        code: 'if root == nil { return 0 }',
        x: 54,
        y: 20,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Find two tallest arms at2',
        value: 'Child3 reaches8 in two more edges; child4 reaches7 in one.',
        detail:
          'At each node, the two tallest child chains make a path through that node; compare it with diameters wholly inside children.',
        code: 'h := getHeight(child); if h > first { second = first; first = h } else if h > second { second = h }',
        x: 55,
        y: 46,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Compare across and within branches',
        value: 'Cord 8→6→3→2→4→7 spans5 edges, beating the route through root1.',
        detail: 'The route 8–6–3–2–4–7 has five edges; root1 and bulb5 lie outside.',
        code: 'through := first + second + 2; best = max(best, through, getDiameter(child))',
        x: 63,
        y: 73,
      },
    ],
    probe: {
      room: 'chandelier workshop with eight numbered glass bulbs',
      who: 'canonical LinearBits Leo',
      impossible: 'The longest route avoids root1 and ends at bulbs8 and7 across junction2.',
      means:
        'At each node, the two tallest child chains make a path through that node; compare it with diameters wholly inside children.',
    },
  }),
  'prep-trees-nary-tree-distance-of-two-nodes': build({
    roomId: 'trees-nary-distance-depth-v3-2026-10-27',
    canonicalName: 'N-ary Tree Distance of Two Nodes',
    domain: 'LCA plus two downward distances',
    imagePath: '/assets/memory-scene-previews/trees-nary-distance-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'bruno',
    mode: 'lca plus two downward distances',
    turn: 'Bruno presses a red route string along the rail from6 toward8.',
    action: 'Bruno presses a red route string along the rail from6 toward8.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Mark both stations and all rails',
        value:
          'tree 1→(2,3,4); 2→(5,6); 4→7; 7→8, a6, b8 → 5 edges. Off-route stations3 and5 remain visible.',
        detail: 'LCA is1; levelDistance(1,6)=2 and levelDistance(1,8)=3, totaling5.',
        code: 'lca := findLowestCommonAncestor(root, a, b)',
        x: 50,
        y: 28,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Find their shared fork',
        value: 'Routes from6 and8 first meet at station1.',
        detail:
          'Find the lowest common ancestor, then add its level distances to the two target nodes.',
        code: 'if hits >= 2 { return node }',
        x: 50,
        y: 47,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Add the two branch lengths',
        value: 'From1 to6 is2 links; from1 to8 is3; total5.',
        detail: 'LCA is1; levelDistance(1,6)=2 and levelDistance(1,8)=3, totaling5.',
        code: 'return levelDistance(lca, a) + levelDistance(lca, b)',
        x: 65,
        y: 72,
      },
    ],
    probe: {
      room: 'toy railway map room with eight numbered stations',
      who: 'canonical LinearBits Bruno',
      impossible:
        'Stations6 and8 lie on separate branches, so their only route rises to1 before descending.',
      means:
        'Find the lowest common ancestor, then add its level distances to the two target nodes.',
    },
  }),
  'prep-trees-nary-tree-height': build({
    roomId: 'trees-nary-height-depth-v3-2026-10-27',
    canonicalName: 'N-ary Tree Height',
    domain: 'One plus tallest child height',
    imagePath: '/assets/memory-scene-previews/trees-nary-height-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    mode: 'one plus tallest child height',
    turn: 'Ness raises a brass gauge beside the three-generation branch.',
    action: 'Ness raises a brass gauge beside the three-generation branch.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'View all six portraits',
        value:
          "n-ary tree [1,null,3,2,4,null,5,6] → 3 nodes. Root1's children are3,2,4; node3's children are5,6.",
        detail: 'Leaves5,6,2,4 return1; node3 returns2; root1 returns3.',
        code: 'if root == nil { return 0 }',
        x: 59,
        y: 18,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Keep the tallest child report',
        value: 'Child3 returns2 while children2 and4 each return1.',
        detail:
          "A node's height is one plus the maximum height of any child; the empty tree has height zero.",
        code: 'height := 0; for _, child := range root.Children { if h := getHeight(child); h > height { height = h } }',
        x: 57,
        y: 51,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Count the parent generation',
        value: 'Root1 adds one to child height2 and returns3.',
        detail: 'Leaves5,6,2,4 return1; node3 returns2; root1 returns3.',
        code: 'return height + 1',
        x: 36,
        y: 68,
      },
    ],
    probe: {
      room: 'family portrait conservatory with a six-medallion mobile',
      who: 'canonical LinearBits Ness',
      impossible:
        'Root1 has three children, but only the branch through3 reaches a third generation.',
      means:
        "A node's height is one plus the maximum height of any child; the empty tree has height zero.",
    },
  }),
  'prep-trees-nary-tree-level-order': build({
    roomId: 'trees-nary-level-order-depth-v3-2026-10-27',
    canonicalName: 'N-ary Tree Level Order',
    domain: 'Current-level to next-level transfer',
    imagePath: '/assets/memory-scene-previews/trees-nary-level-order-depth-v5-rug-2026-10-29.png',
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
          'Gigabyte lands in flour dust beside the pastry tree and marks the current level with a physical ring.',
      },
    ],
    mode: 'current-level to next-level transfer',
    turn: 'Dex slides a wooden divider beside the middle shelf before collecting its three pastries.',
    action:
      'Dex slides a wooden divider beside the middle shelf before collecting its three pastries.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Keep all six pastries in sight',
        value:
          'n-ary tree [1,null,3,2,4,null,5,6] → [[1],[3,2,4],[5,6]]. Root1 has children3,2,4 in order; only3 has children5,6.',
        detail:
          'Current [1] yields next [3,2,4]; that row yields next [5,6]; the third row yields no children.',
        code: 'level := []*Node{root}; res := [][]int{}',
        x: 60,
        y: 20,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Separate current from next',
        value: 'Dex brackets3,2,4 as one row; their children5,6 wait below.',
        detail:
          'Read the current level left to right into one row and collect every child into a separate next level.',
        code: 'row := []int{}; next := []*Node{}; for _, node := range level { row = append(row, node.Val); next = append(next, node.Children...) }',
        x: 64,
        y: 54,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Store one row and advance',
        value: 'The ordered rows are [1], [3,2,4], [5,6].',
        detail:
          'Current [1] yields next [3,2,4]; that row yields next [5,6]; the third row yields no children.',
        code: 'res = append(res, row); level = next',
        x: 58,
        y: 78,
      },
    ],
    probe: {
      room: 'bakery with a six-pastry branching copper shelf',
      who: 'canonical LinearBits Dex',
      impossible:
        'The root pastry has three children, but all three belong in one output row while their children wait for the next.',
      means:
        'Read the current level left to right into one row and collect every child into a separate next level.',
    },
  }),
};
