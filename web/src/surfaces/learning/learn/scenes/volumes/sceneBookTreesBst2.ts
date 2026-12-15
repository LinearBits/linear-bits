import type { SceneMotifId } from '../sceneMotifs';
import { requireTreeProblemB } from '../problems/sceneTreeProblemsB';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The ancestry court: where two descents fork, and what the fork is worth.
 *
 * Every problem here is answered by one node — the deepest one both targets are
 * descended from — and differs only in how the court is allowed to find it. An
 * n-ary node must read its whole child list before it may answer; a binary node
 * weighs exactly two returns; a node holding a parent pointer and no root climbs
 * instead of descending; a path sum reads the ancestry line as an array; and a
 * route between two nodes is the two ancestry lines with their shared climb
 * struck out. So every scene shows the SHAPE the fork takes: a whole litter
 * reporting, two halves coming back, two climbs equalising, or two spelled roads
 * cancelling.
 *
 * The vocabulary is the court's own: the fork is the deepest node both targets
 * descend from, the two legs below it add to the distance, a subtree hands one
 * finished answer upward, a generation closes before the next opens, and the line
 * of ancestors — a road that only ever runs parent to child — is the only path a
 * tree lets you walk.
 */

const NARY_DISTANCE_MOTIFS = [
  'ancestry-fork',
  'fork-legs-sum',
  'generation-line',
] as const satisfies readonly SceneMotifId[];

const NARY_LCA_MOTIFS = [
  'ancestry-fork',
  'whole-litter-scan',
  'subtree-return',
] as const satisfies readonly SceneMotifId[];

const BINARY_LCA_MOTIFS = [
  'ancestry-fork',
  'subtree-return',
  'visit-slot',
] as const satisfies readonly SceneMotifId[];

const LCA_PARENT_MOTIFS = [
  'ancestry-fork',
  'ancestry-line',
  'reset-and-meet',
] as const satisfies readonly SceneMotifId[];

const PATH_SUM_MOTIFS = [
  'ancestry-line',
  'downward-only-path',
  'frequency-ledger',
] as const satisfies readonly SceneMotifId[];

const DIRECTIONS_MOTIFS = [
  'ancestry-line',
  'ancestry-fork',
  'downward-only-path',
] as const satisfies readonly SceneMotifId[];

/** Trees, part BST-2: the ancestry court — forks, ladders, climbs and roads. */
export const TREE_SCENE_ENTRIES_BST2 = [
  {
    problem: requireTreeProblemB('prep-trees-nary-tree-distance-of-two-nodes'),
    eyebrow: 'Fork, then two ladders',
    method: 'N-ary tree · climb to the fork, count down',
    accent: 'ice',
    requiredMotifIds: NARY_DISTANCE_MOTIFS,
    samples: [
      {
        id: 'prep-trees-nary-tree-distance-of-two-nodes-two-hits-below',
        title: 'Two Hits Below',
        trigger: 'Two children report? You are the fork',
        story:
          'Two of node 2’s children each hand a hit back up, so node 2 is the deepest node both targets descend from, and the two legs hanging below it, counted one whole generation at a time, add into one distance.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'two children, two hits',
          // The sample tree 1 → {2,3,4}; 2 → {5,6}; 4 → 7; 5 → 8. Targets 8 and 6 (nd2)
          // fork at node 2: child 5 hands up 8, and child 6 is a target itself.
          values: [1, 2, 3, 4, 5, 6, 7, 8],
          labels: ['1', '2', '3', '4', '5', '6', '7', '8'],
          // Parent index per node; the root points at itself.
          secondary: [0, 0, 0, 0, 1, 1, 3, 4],
          marks: [5, 7],
          focus: 1,
          cursors: [
            { at: 4, label: 'hit', tone: 'read' },
            { at: 5, label: 'hit', tone: 'read' },
            { at: 1, label: 'fork', tone: 'pivot' },
          ],
          band: { label: 'node 1 is above the fork and counts nothing' },
          note: 'distance 3',
        }),
        motifIds: [...NARY_DISTANCE_MOTIFS, 'subtree-return'],
      },
      {
        id: 'prep-trees-nary-tree-distance-of-two-nodes-two-ladders-down',
        title: 'Two Ladders Down',
        trigger: 'Fan out; count the level each hit leaves',
        story:
          'Below the fork one whole generation closes before the next opens — the next frontier replaces this one only after every node in it is scanned — so the two legs where 7 and 8 are reached, two hops and three, add to five.',
        art: drawn({
          archetype: 'layers',
          caption: 'a generation at a time',
          // The sample tree as levels below the fork 1 for targets 8 and 7 (nd1):
          // 1 | 2 3 4 | 5 6 7 | 8.
          values: [1, 2, 3, 4, 5, 6, 7, 8],
          labels: ['1', '2', '3', '4', '5', '6', '7', '8'],
          // Nodes per level, top down.
          secondary: [1, 3, 3, 1],
          secondaryLabels: ['fork', '1 hop', '2 hops', '3 hops'],
          marks: [6, 7],
          focus: 0,
          band: { label: 'level 2 plus level 3 is the whole distance' },
          note: '5 hops apart',
        }),
        motifIds: [...NARY_DISTANCE_MOTIFS, 'frozen-level'],
      },
      {
        id: 'prep-trees-nary-tree-distance-of-two-nodes-empty-litter',
        title: 'Empty Litter',
        trigger: 'An n-ary leaf holds an empty list',
        story:
          'Node 3 leaves its generation and puts nothing behind it, since an n-ary leaf holds an empty child list rather than two nulls, and every generation closed below the fork adds one hop to a leg of the distance.',
        art: drawn({
          archetype: 'queue',
          caption: 'served, and nothing joins',
          // Level 1 below the fork 1 mid-drain: 2 was served and added 5 and 6; the leaf 3
          // is at the front.
          values: [3, 4, 5, 6],
          labels: ['3', '4', '5', '6'],
          marks: [2, 3],
          focus: 0,
          cursors: [
            { at: 0, label: 'served now', tone: 'read' },
            { at: 2, label: 'joined from 2', tone: 'write' },
          ],
          band: { from: 0, to: 1, label: 'the last of this generation' },
          note: '3 adds nothing',
        }),
        motifIds: [...NARY_DISTANCE_MOTIFS, 'empty-child-list'],
      },
    ],
  },
  {
    problem: requireTreeProblemB('prep-trees-nary-tree-lowest-common-ancestor'),
    eyebrow: 'Whole litter, one verdict',
    method: 'Child list · count hits before answering',
    accent: 'amber',
    requiredMotifIds: NARY_LCA_MOTIFS,
    samples: [
      {
        id: 'prep-trees-nary-tree-lowest-common-ancestor-second-and-fifth',
        title: 'Second And Fifth',
        trigger: 'Scan every child before answering',
        story:
          'Hits come back from the second and fifth children, so only a node that reads its entire child list — never one that answers at the first subtree to hand something up — names the deepest node both targets descend from.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'the 2nd and the 5th',
          // Root 1 with five children; p hangs under the 2nd, q under the 5th.
          values: [1, 2, 3, 4, 5, 6, 7, 8],
          labels: ['1', '2', '3', '4', '5', '6', 'p', 'q'],
          secondary: [0, 0, 0, 0, 0, 0, 2, 5],
          marks: [6, 7],
          focus: 0,
          cursors: [
            { at: 2, label: 'hit', tone: 'read' },
            { at: 5, label: 'hit', tone: 'read' },
          ],
          band: { label: 'an early return hands up p, not the fork' },
          note: 'five children',
        }),
        motifIds: NARY_LCA_MOTIFS,
      },
      {
        id: 'prep-trees-nary-tree-lowest-common-ancestor-count-the-litter',
        title: 'Count The Litter',
        trigger: 'Two hits in the litter means fork',
        story:
          'Every child hands up a hit or nothing, and this node is scored only once the whole child list has reported: two hits make it the deepest node both targets descend from, one hit makes it a courier.',
        art: drawn({
          archetype: 'tally',
          caption: 'count the hits, then answer',
          // One bar per child of the node under test; only two of five come back non-null.
          values: [0, 1, 0, 0, 1],
          labels: ['c1', 'c2', 'c3', 'c4', 'c5'],
          marks: [1, 4],
          band: { from: 1, to: 4 },
          note: 'two makes the fork',
        }),
        motifIds: [...NARY_LCA_MOTIFS, 'post-order-visit'],
      },
      {
        id: 'prep-trees-nary-tree-lowest-common-ancestor-lone-hit-rises',
        title: 'Lone Hit Rises',
        trigger: 'One hit? Relay it, do not claim it',
        story:
          'A lone hit never makes a fork, so with the entire child list read and exactly one hit in it, that answer is handed straight up the line of ancestors, unchanged, until it meets the second hit at the fork.',
        art: drawn({
          archetype: 'chain',
          caption: 'one hit just rides up',
          // The ancestry line q → 6 → 1, flattened: 6 scans its whole child list,
          // finds exactly one hit, and hands it on. Node 1 is where p's hit joins.
          values: [8, 6, 1],
          labels: ['q', '6', '1'],
          marks: [0],
          cursors: [
            { at: 0, label: 'lone hit', tone: 'read' },
            { at: 1, label: 'relays it', tone: 'left' },
          ],
          band: { label: 'one hit is relayed, never claimed' },
          note: 'the fork is higher',
        }),
        motifIds: [...NARY_LCA_MOTIFS, 'ancestry-line'],
      },
    ],
  },
  {
    problem: requireTreeProblemB('prep-trees-lowest-common-ancestor-of-a-binary-tree'),
    eyebrow: 'Both sides, or neither',
    method: 'Binary tree · both hands full is the fork',
    accent: 'ice',
    requiredMotifIds: BINARY_LCA_MOTIFS,
    samples: [
      {
        id: 'prep-trees-lowest-common-ancestor-of-a-binary-tree-both-hands-full',
        title: 'Both Hands Full',
        trigger: 'Both sides non-null? You are the answer',
        story:
          'Node 5’s verdict sits after both child calls, never before them, so each subtree has handed back one finished answer by the time it is scored: both hands come back full, and 5 is the deepest node both targets descend from.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'both halves come back full',
          // [3,5,1,6,2,0,8,null,null,7,4] with p = 6 and q = 4, forking at 5.
          values: [3, 5, 1, 6, 2, 0, 8, 7, 4],
          labels: ['3', '5', '1', '6', '2', '0', '8', '7', '4'],
          secondary: [0, 0, 0, 1, 1, 2, 2, 4, 4],
          marks: [3, 8],
          focus: 1,
          cursors: [
            { at: 3, label: 'left hit', tone: 'left' },
            { at: 8, label: 'right hit', tone: 'right' },
            { at: 1, label: 'both full', tone: 'pivot' },
          ],
          band: { label: 'node 1 sees nothing and returns null' },
          note: 'answer 5',
        }),
        motifIds: [...BINARY_LCA_MOTIFS, 'post-order-visit'],
      },
      {
        id: 'prep-trees-lowest-common-ancestor-of-a-binary-tree-one-hand-full',
        title: 'One Hand Full',
        trigger: 'One side non-null? Pass it up',
        story:
          'Only in the slot after both child calls is node 2 scored, and it holds null from one subtree and 4 from the other, so it hands that single answer on upward rather than claiming to be the deepest node both targets descend from.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'left result over right result',
          // One column per node on the way back up: node 2, node 5, root 3.
          values: [0, 6, 5],
          labels: ['null', '6', '5'],
          secondary: [4, 4, 0],
          secondaryLabels: ['4', '4', 'null'],
          marks: [1],
          secondaryMarks: [1],
          cursors: [
            { at: 1, label: 'both full', tone: 'pivot' },
            { at: 0, label: 'node 2', tone: 'read', lane: 'bottom' },
            { at: 1, label: 'node 5', tone: 'pivot', lane: 'bottom' },
            { at: 2, label: 'root 3', tone: 'left', lane: 'bottom' },
          ],
          band: { from: 0, to: 2 },
          note: 'only 5 has both',
        }),
        motifIds: [...BINARY_LCA_MOTIFS, 'post-order-visit'],
      },
      {
        id: 'prep-trees-lowest-common-ancestor-of-a-binary-tree-stop-digging',
        title: 'Stop Digging',
        trigger: 'Node is p or q? Return it now',
        story:
          'Meeting p, the call answers in the slot before its child calls, so nothing below p is visited and q never reports back — p itself climbs to the root as the answer, which is right because p stands on q’s line of ancestors.',
        art: drawn({
          archetype: 'chain',
          caption: 'the road stops at p',
          // The root-to-q road 3 → 5 → 2 → 4, with p = 5 sitting on it.
          values: [3, 5, 2, 4],
          labels: ['3', '5', '2', '4'],
          marks: [1],
          focus: 1,
          cursors: [
            { at: 1, label: 'p returns now', tone: 'pivot' },
            { at: 3, label: 'q, never reached', tone: 'read' },
          ],
          band: { label: 'passing up q’s hit instead would answer 4' },
          note: 'ancestor case',
        }),
        motifIds: [...BINARY_LCA_MOTIFS, 'ancestry-line'],
      },
    ],
  },
  {
    problem: requireTreeProblemB('prep-trees-lowest-common-ancestor-of-a-binary-tree-iii'),
    eyebrow: 'Parents only, no root',
    method: 'Parent pointers · swap starts, meet at the fork',
    accent: 'amber',
    requiredMotifIds: LCA_PARENT_MOTIFS,
    samples: [
      {
        id: 'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii-two-climbs-start',
        title: 'Two Climbs Start',
        trigger: 'No root, only parent pointers',
        story:
          'Neither walker is handed a root: each climbs its own line of ancestors, and because those lines start three links and two links deep, restarting each walker at the other’s start is what levels them before the fork.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'two climbs, unequal depth',
          // 3 → {5,1}; 5 → {6,2}; 2 → {7,4}. p = 7 at depth 3, q = 6 at depth 2.
          values: [3, 5, 1, 6, 2, 7, 4],
          labels: ['3', '5', '1', '6', '2', '7', '4'],
          secondary: [0, 0, 0, 1, 1, 4, 4],
          marks: [3, 5],
          cursors: [
            { at: 5, label: 'a = p', tone: 'left' },
            { at: 3, label: 'b = q', tone: 'right' },
          ],
          band: { label: 'depth 3 against depth 2 — nobody starts level' },
          note: 'no root given',
        }),
        motifIds: LCA_PARENT_MOTIFS,
      },
      {
        id: 'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii-track-swap',
        title: 'Track Swap',
        trigger: 'Null parent? Jump to the other start',
        story:
          'Walker b climbs its line of ancestors until the root’s null parent ends it, then restarts at p’s start, so both climbs have travelled five links when they land together on node 5, the fork.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'equal mileage, both climbs',
          // a: 7 2 5 3 | 6 5   b: 6 5 3 | 7 2 5 — each walks depth(p) + depth(q) = 5 links.
          values: [7, 2, 5, 3, 6, 5],
          labels: ['p 7', '2', '5', '3', '6', '5'],
          secondary: [6, 5, 3, 7, 2, 5],
          secondaryLabels: ['q 6', '5', '3', '7', '2', '5'],
          marks: [5],
          secondaryMarks: [5],
          cursors: [
            { at: 4, label: 'a jumps to q', tone: 'pivot' },
            { at: 5, label: 'meet at 5', tone: 'write' },
            { at: 3, label: 'b jumps to p', tone: 'pivot', lane: 'bottom' },
          ],
          band: { from: 0, to: 5 },
          note: 'five links each',
        }),
        motifIds: [...LCA_PARENT_MOTIFS, 'null-terminus'],
      },
      {
        id: 'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii-own-track-restart',
        title: 'Own Track Restart',
        trigger: 'Restart at your own start and spin',
        story:
          'Send walker a back to its own start instead of q’s and its four parent links close into a loop it laps forever, always one stop off the walker that restarted on the other’s line — so the fork is never reached.',
        art: drawn({
          archetype: 'ring',
          caption: 'a lap that never lines up',
          // a restarts at p, so its itinerary closes: 7 → 2 → 5 → 3 → back to 7. b still
          // swaps to p, so from its fourth turn it walks the same ring exactly one stop ahead.
          values: [7, 2, 5, 3],
          labels: ['p 7', '2', '5', 'root 3'],
          marks: [0],
          cursors: [
            { at: 0, label: 'a restarts at p', tone: 'pivot' },
            { at: 1, label: 'b', tone: 'right' },
          ],
          band: { from: 0, to: 1, label: 'the gap never closes' },
          note: 'wrong restart',
        }),
        motifIds: [...LCA_PARENT_MOTIFS, 'cycle-loop'],
      },
    ],
  },
  {
    problem: requireTreeProblemB('prep-trees-path-sum-to-k'),
    eyebrow: 'Prefix sums, one path',
    method: 'Root path · prefix sums, undone on exit',
    accent: 'ice',
    requiredMotifIds: PATH_SUM_MOTIFS,
    samples: [
      {
        id: 'prep-trees-path-sum-to-k-standing-prefixes',
        title: 'Standing Prefixes',
        trigger: 'counts[sum − k] is what you add here',
        story:
          'Running sums 10, 15 and 18 stand along the line of ancestors, and a count of the sums banked above this node reports one earlier 10, so the downward stretch 5 to 3 — parent to child, never sideways — sums to eight.',
        art: drawn({
          archetype: 'rail',
          caption: 'prefix sums down the path',
          // Root 10 → 5 → 3 with k = 8: 18 − 8 = 10, an ancestor prefix already banked.
          values: [10, 15, 18],
          labels: ['10', '15', '18'],
          marks: [2],
          cursors: [
            { at: 0, label: '18 − 8 = 10', tone: 'left' },
            { at: 2, label: 'here', tone: 'read' },
          ],
          band: { from: 1, to: 2, label: 'this stretch sums to 8' },
          note: 'k = 8',
        }),
        motifIds: PATH_SUM_MOTIFS,
      },
      {
        id: 'prep-trees-path-sum-to-k-undo-on-exit',
        title: 'Undo On Exit',
        trigger: 'Undo the prefix as the call returns',
        story:
          'Leaving the left branch, each of its prefix sums is popped from the count, because the map may hold only the live chain of ancestors — with k = 3, a stale 15 left by node 5 would match 11’s running sum 18 and count a path that no downward road contains.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'lift the left branch out',
          // 10 → {5,−3}; 5 → {3,2}; −3 → 11 with k = 3. The walk has finished 5 and stands on 11:
          // 18 − 3 = 15 was only ever node 5's prefix, so without the undo the answer is 2, not 1.
          values: [10, 5, -3, 3, 2, 11],
          labels: ['10', '5', '−3', '3', '2', '11'],
          secondary: [0, 0, 0, 1, 1, 2],
          marks: [0, 2, 5],
          focus: 5,
          cursors: [
            { at: 1, label: 'popped: 15', tone: 'read' },
            { at: 5, label: 'needs 18 − 3 = 15', tone: 'pivot' },
          ],
          band: { label: 'a stale 15 would add a fake path at 11' },
          note: 'k = 3 · decrement on exit',
        }),
        motifIds: [...PATH_SUM_MOTIFS, 'path-backtrack'],
      },
      {
        id: 'prep-trees-path-sum-to-k-three-zeros',
        title: 'Three Zeros',
        trigger: 'Negatives repeat a sum; count, do not set',
        story:
          'With negatives on the line of ancestors the same prefix sum recurs down one road, so the count must hold three zeros rather than merely remember one — a set of seen sums silently undercounts the paths.',
        art: drawn({
          archetype: 'tally',
          caption: 'one slot, three tickets',
          // Path 1, −1, 1, −1 gives sums 1, 0, 1, 0 on top of the seeded counts[0] = 1.
          values: [3, 2, 0],
          labels: ['sum 0', 'sum 1', 'sum 2'],
          marks: [0],
          band: { from: 0, to: 1 },
          note: 'k = 0 · a set undercounts',
        }),
        motifIds: [...PATH_SUM_MOTIFS, 'seen-set'],
      },
    ],
  },
  {
    problem: requireTreeProblemB(
      'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another',
    ),
    eyebrow: 'Two roads, one fork',
    method: 'Root paths · cancel the shared prefix',
    accent: 'amber',
    requiredMotifIds: DIRECTIONS_MOTIFS,
    samples: [
      {
        id: 'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another-two-spelled-roads',
        title: 'Two Spelled Roads',
        trigger: 'Root paths as L and R strings',
        story:
          'Every step runs parent to child and spells one letter, so the line of ancestors read downward gives LL to 3 and RL to 6; the two lines part at the root itself, so the whole start road is climbed and turns to UU.',
        art: drawn({
          archetype: 'trie',
          caption: 'each edge spells one step',
          // Depth of each node; the letter rides the edge, the node shows its value.
          values: [0, 1, 1, 2, 2, 2],
          labels: ['', 'L', 'R', 'L', 'L', 'R'],
          secondary: [0, 0, 0, 1, 2, 2],
          secondaryLabels: ['5', '1', '2', '3', '6', '4'],
          marks: [1, 2, 3, 4],
          focus: 0,
          band: { label: 'the two lines part at the root: the fork is the root' },
          note: 'UURL',
        }),
        motifIds: DIRECTIONS_MOTIFS,
      },
      {
        id: 'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another-prefix-cancels',
        title: 'Prefix Cancels',
        trigger: 'Strip the prefix both roads share',
        story:
          'The two lines of ancestors agree on LR and part there, so everything above the fork cancels — that shared climb is walked by neither — the start’s leftover L becomes U, and the destination’s downward RL is copied verbatim.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the shared prefix cancels',
          // Start road LRL over destination road LRRL; the first two letters agree.
          values: [1, 2, 3],
          labels: ['L', 'R', 'L'],
          secondary: [1, 2, 3, 4],
          secondaryLabels: ['L', 'R', 'R', 'L'],
          marks: [0, 1],
          secondaryMarks: [0, 1],
          cursors: [
            { at: 2, label: 'becomes U', tone: 'pivot' },
            { at: 2, label: 'copied from here', tone: 'write', lane: 'bottom' },
          ],
          band: { from: 0, to: 1 },
          note: 'answer URL',
        }),
        motifIds: DIRECTIONS_MOTIFS,
      },
      {
        id: 'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another-popped-on-backtrack',
        title: 'Popped On Backtrack',
        trigger: 'Pop the letter when the DFS backs out',
        story:
          'Backing out of a dead end pops that edge’s letter, since the road may hold only the live chain of ancestors; without the pop it spells LLRL down to 6, a downward road detouring through a branch on the wrong side of the fork.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'the branch that must be undone',
          // The same tree by value: the DFS walks 5 → 1 → 3, misses, and must shed "LL".
          values: [5, 1, 2, 3, 6, 4],
          labels: ['5', '1', '2', '3', '6', '4'],
          secondary: [0, 0, 0, 1, 2, 2],
          marks: [1, 3],
          focus: 4,
          cursors: [
            { at: 3, label: 'dead end', tone: 'read' },
            { at: 4, label: 'found · RL', tone: 'write' },
          ],
          band: { label: 'without the pop the road reads LLRL' },
          note: 'pop on the way out',
        }),
        motifIds: [...DIRECTIONS_MOTIFS, 'path-backtrack'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
