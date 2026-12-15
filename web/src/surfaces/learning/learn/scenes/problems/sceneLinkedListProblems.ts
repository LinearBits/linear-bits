import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical linked lists memory records.
 *
 * Arrays and DP each own a memory palace (`memorizeArrayData.ts`,
 * `memorizeDpData.ts`) that the Scene Book adapts; graphs and stacks & queues
 * are authored directly in Scene Book shape (`sceneGraphProblems.ts`,
 * `sceneStackQueueProblems.ts`). Linked lists had neither — the only text in the
 * app was whatever `buildDataStructureMemoryHub.ts` synthesized from
 * `problemBriefs.ts`, and a generated invariant ("During <Pattern>, preserve
 * this rule: …") is not something anyone recalls with a broken pointer in hand.
 * These records are hand-authored and are the canonical source: the memory hub,
 * the Scene Book, and any future `memorize-linked-list` palace should read from
 * here rather than restate an invariant, because two copies of an invariant is
 * one copy too many. Hand-written overrides that already lived in
 * `dataStructureMemoryCardManifest.ts` (add-two-numbers, the k-group reversal,
 * the circular insert, the interweaved clone, …) are folded in here rather than
 * dropped.
 *
 * Ids are catalog item ids from `src/content/courses.ts` and the linked-lists
 * prep set; every one of them currently has a `pluginId` equal to its id, so no
 * record needs a `studioItemId` override.
 *
 * Families group by mechanism, not by the surface topic, so facing pages
 * compare. The manifest's `list-pointer-workbench` held ten problems that share
 * only "there are pointers" — reversal, splicing, plain traversal and a ring
 * insert are not a contrast, they are a pile — so it is split into
 * `pointer-reversal`, `splice-bench`, `single-pass-walk` and `ring-walk`.
 * `list-intersection-yard` held exactly one card, which cannot contrast with
 * anything, so intersection joins the cycle problems as `two-runner-meeting`:
 * all three answer a question by where two walkers collide. `list-merge-lane`
 * keeps its members and gains add-two-numbers as `dummy-head-zip` (walk two
 * lists in step, build a third behind a dummy, drain the leftover), and
 * `list-copy-maze` survives intact as `clone-with-back-references`.
 */
const LINKED_LIST_SCENE_PROBLEMS = [
  {
    id: 'reverse-linked-list',
    family: 'pointer-reversal',
    title: 'Reverse Linked List',
    invariant:
      'prev is the head of the already-reversed prefix and current is the head of the still-original suffix; every node in the list belongs to exactly one of those two chains, never to both and never to neither.',
    steps: [
      'Start prev = null and current = head, so the reversed prefix is empty.',
      'Save current.next, point current.next at prev, then advance prev = current and current = the saved node.',
      'Stop when current is null and return prev — the old tail, now the head.',
    ],
    mnemonic: 'Save, flip, walk: prev grows backwards while current eats forwards.',
    pitfall:
      'Flipping current.next before saving it — the rest of the list is unreachable the instant that link is overwritten, so the walk follows the flipped link to null and returns only the old head: 1 → 2 → 3 comes back as just 1.',
    edgeCases: [
      'An empty list returns null, which falls out of prev = null with no special case.',
      'A one-node list returns the same node, its next still null.',
      'The old head must end up pointing at null; if it still points at the second node the list is a two-node cycle, not a reversal.',
      'Returning head instead of prev returns the old head, which is now the tail.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-linked-lists-reverse-linked-list',
    family: 'pointer-reversal',
    title: 'Reverse linked list (three-pointer drill)',
    invariant:
      'At most one link is broken at any moment, and while it is broken the saved next variable is the only handle anything holds on the unreversed remainder.',
    steps: [
      'Hold three names: prev (behind), head (the node being flipped), next (the saved successor).',
      'Each turn: next = head.next; head.next = prev; prev = head; head = next.',
      'The loop ends when head is null; prev is the answer.',
    ],
    mnemonic: 'Three names, four assignments, one order — next first, always.',
    pitfall:
      'Running the four assignments in another order — prev = head before head.next = prev points every node at itself, and reading head.next after the flip stops after one node; a two-node list already exposes every wrong order.',
    edgeCases: [
      'Lengths 0 and 1 never couple two nodes, so they cannot prove the order right on their own — two wrong orders still pass them.',
      'Length 2 is the shortest list that exposes every wrong assignment order; most already fail at length 1.',
      'The recursive form flips the same links but costs O(n) stack, which a "constant space" requirement forbids.',
      'Reversal assumes an acyclic list: on a list with a cycle the walk still stops, but it comes back to the original head and returns that.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-linked-lists-reverse-nodes-in-k-group',
    family: 'pointer-reversal',
    title: 'Reverse Nodes in k-Group',
    invariant:
      'Everything before groupPrev is already reversed in complete k-blocks and correctly reattached, and everything from groupPrev.next onward still has its original links.',
    steps: [
      'From groupPrev (a dummy before head at the start), walk k nodes to find the kth node; if you run off the end first, stop — that tail stays as it is.',
      'Save groupNext = kth.next, reverse exactly the nodes from groupPrev.next up to kth against groupNext, then set groupPrev.next = kth.',
      'Move groupPrev to the old group head — now the group tail — and repeat.',
    ],
    mnemonic: 'Find the kth or quit; reverse into groupNext; the old head becomes the new anchor.',
    pitfall:
      'Reversing a final group of fewer than k nodes — the count-to-k walk must complete before a single pointer is touched, or a trailing partial group is silently flipped.',
    edgeCases: [
      'k = 1 must return the list unchanged, not reverse it.',
      'k = n reverses the whole list exactly once.',
      'n not divisible by k leaves a tail of n mod k nodes in original order.',
      'The dummy head is what makes the first group need no special case; without it you must return the first group’s kth node — returning head gives the old head, now that block’s tail.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-linked-lists-delete-node',
    family: 'splice-bench',
    title: 'Delete node (no head given)',
    invariant:
      'The node object you were handed stays in the chain; it is the successor that is unlinked, after donating its value, so the sequence of values loses exactly one entry.',
    steps: [
      'Copy node.next.val into node.val.',
      'Set node.next = node.next.next, which unlinks the successor.',
      'Return nothing — the caller still holds a valid list through its own head.',
    ],
    mnemonic: 'You cannot delete yourself without a predecessor, so become your successor instead.',
    pitfall:
      'Applying this to the last node — there is no successor to impersonate, so the trick cannot delete a tail and the problem statement has to guarantee the node is not the tail.',
    edgeCases: [
      'The tail is impossible by construction; any test that includes it is testing the contract, not the code.',
      'A one-node list is the tail case again, so it is likewise excluded.',
      'Anyone holding a reference to the old successor node now holds a node that is no longer in the list.',
      'In a doubly linked list this trick is unnecessary — node.prev exists, so splice properly instead.',
    ],
    timeComplexity: 'O(1)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-linked-lists-delete-every-kth-node-in-dll',
    family: 'splice-bench',
    title: 'Delete every Kth node in a DLL',
    invariant:
      'After each removal the surviving predecessor and successor point at each other in both directions, and the counter restarts from that successor, so no removed node is ever counted again.',
    steps: [
      'Walk from the head with a step counter starting at 1.',
      'When step reaches k, save next = node.next, set node.prev.next = next and next.prev = node.prev, then reset step to 0.',
      'Advance to the saved successor and continue until the walk falls off the end.',
    ],
    mnemonic: 'Count to k, cut both threads, restart the count at the survivor.',
    pitfall:
      'Rewiring only the forward link — the list reads correctly front-to-back and is corrupt in reverse, which no forward traversal test will ever catch.',
    edgeCases: [
      'k = 1 deletes every node and must leave a genuinely empty list, with the head reference cleared.',
      'Deleting the head means there is no node.prev, so the head pointer itself must be reassigned.',
      'Deleting the tail means there is no successor whose prev can be set — guard before dereferencing it.',
      'k greater than the list length deletes nothing at all.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-linked-lists-flatten-doubly-linked-list',
    family: 'splice-bench',
    title: 'Flatten a multilevel doubly linked list',
    invariant:
      'Everything behind the cursor is already in depth-first order and correctly doubly linked, and every child level still being walked has its parent’s original next node (if any) saved on the stack, waiting to be reattached.',
    steps: [
      'Walk the current level; a node with no child just advances.',
      'On a node with a child, save saved = node.next, splice the child list in as node.next (setting child.prev = node) and clear node.child.',
      'When the spliced level runs out, attach saved to that level’s tail in both directions and carry on.',
    ],
    mnemonic: 'Child first, sibling banked: every descent owes a return link.',
    pitfall:
      'Splicing the child in without first saving node.next — the entire remainder of the parent level is orphaned, and the output stops where the spliced child level ends (1 2 7 8 9 instead of 1 2 7 8 9 3 4).',
    edgeCases: [
      'A child list that itself has a child needs the same treatment recursively; one level of saving is not enough.',
      'A node whose child exists but whose next is null still has to clear node.child, or the result is not flat.',
      'Every prev pointer must be rebuilt, including the child head’s prev, which originally pointed at nothing.',
      'An empty list, and a list with no children at all, must come back untouched.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(depth) for the stack of saved return nodes',
  },
  {
    id: 'prep-linked-lists-insert-into-a-sorted-circular-linked-list',
    family: 'ring-walk',
    title: 'Insert into a Sorted Circular Linked List',
    invariant:
      'The ring stays sorted when v is spliced into a pair (prev, curr) with prev.val ≤ v ≤ curr.val, or into the single max→min wrap edge when v ≤ min or v ≥ max; in an all-equal ring every pair qualifies.',
    steps: [
      'Walk prev and curr = prev.next around the ring from the given node.',
      'Insert when prev.val ≤ v ≤ curr.val, or when prev.val > curr.val (the wrap) and v ≥ prev.val or v ≤ curr.val.',
      'If a full lap returns to the start without a match, every value is equal — insert beside the start node and keep the ring closed.',
    ],
    mnemonic: 'One edge in the ring runs downhill; that is where the outliers go.',
    pitfall:
      'Looping until a condition matches with no lap counter — an all-equal ring such as 5 5 5 with v = 2 has no bracketing pair and no downhill edge, so the walk spins forever.',
    edgeCases: [
      'An empty list: create the node pointing at itself, since a ring of one still has to be circular.',
      'A single-node ring: prev and curr are the same node, and the new node goes between it and itself.',
      'A value larger than the max or smaller than the min both land on the same wrap edge.',
      'Duplicates are legal: with a repeated maximum the wrap edge leaves the last copy, so 6 into 5 5 1 3 gives 5 5 6 1 3, not 5 6 5 1 3.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-linked-lists-last-men-standing',
    family: 'ring-walk',
    title: 'Last man standing (Josephus)',
    invariant:
      'The ring always holds exactly the survivors, and each round starts with cur on the node just before the first person counted, so after k − 1 steps cur.next is the k-th person — the one who dies.',
    steps: [
      'Build a ring of n nodes and park cur on the tail (node n), just before node 1.',
      'Advance cur exactly k − 1 steps, then unlink with cur.next = cur.next.next.',
      'Repeat while cur.next !== cur; the node left pointing at itself is the survivor.',
    ],
    mnemonic: 'Stand behind the doomed: k − 1 steps forward, then skip one.',
    pitfall:
      'Starting cur on the head instead of the tail — k − 1 steps then reach node k, so node k + 1 dies first and n = 5, k = 2 answers 4 instead of 3.',
    edgeCases: [
      'k = 1 advances zero steps, so nodes fall in order 1, 2, 3, … and the tail, node n, survives.',
      'n = 1 terminates immediately: the single node already points at itself.',
      'k greater than n is fine — the walk simply laps the ring.',
      'Stop when cur.next === cur (one node left); a remaining-count loop also works, but only if the count drops on every unlink — otherwise it never ends.',
    ],
    timeComplexity: 'O(n · k) for the simulation',
    spaceComplexity: 'O(n) for the ring, O(1) beyond it',
  },
  {
    id: 'prep-linked-lists-find-node',
    family: 'single-pass-walk',
    title: 'Find a node by value',
    invariant:
      'Every node strictly before the cursor has been compared and did not match, so the first match the cursor sees is the earliest match in the list.',
    steps: [
      'Start the cursor at head.',
      'Return the cursor as soon as cursor.val equals the target.',
      'Otherwise advance cursor = cursor.next; falling off the end means the value is absent.',
    ],
    mnemonic: 'Compare, then step — never step, then compare.',
    pitfall:
      'Looping on cursor.next !== null instead of cursor !== null — the last node is never compared, so a value living in the tail reports as missing.',
    edgeCases: [
      'An empty list returns null without dereferencing anything.',
      'Duplicates: the contract is the first occurrence, so return immediately rather than continuing the scan.',
      'A match at the head must return before the first advance.',
      'Returning the node, not its index — indexes are not a thing a linked list hands out.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-linked-lists-print-from-end',
    family: 'single-pass-walk',
    title: 'Print a list from the end',
    invariant:
      'Each frame appends its own value only after the whole suffix beneath it has already been appended, so the output always grows from the tail toward the head.',
    steps: [
      'Recurse into head.next first and take its result.',
      'Append head.val to that result after the recursion returns.',
      'Return the empty result at a null node, which is what ends the descent.',
    ],
    mnemonic: 'Go all the way down, then speak on the way back up.',
    pitfall:
      'Appending before recursing — that is a pre-order walk and prints the list forwards, which looks like a reversal bug but is a placement bug.',
    edgeCases: [
      'An empty list produces an empty result, not a crash.',
      'A long list overflows the call stack; the iterative equivalent pushes onto an explicit stack and pops.',
      'This does not reverse the list — the links are untouched, only the output order changes.',
      'The tail value must come out first; if the head comes out first, the append was placed before the recursive call.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n) for the call stack and the output',
  },
  {
    id: 'prep-linked-lists-add-two-numbers',
    family: 'dummy-head-zip',
    title: 'Add Two Numbers',
    invariant:
      'The digits already emitted are exactly the low-order digits of the true sum, and carry — always 0 or 1 — is the entire remaining debt owed to the next position.',
    steps: [
      'Build behind a dummy node, with carry = 0 and a cursor in each input list.',
      'Each turn: sum = carry + (a?.val ?? 0) + (b?.val ?? 0); append sum % 10; carry = Math.floor(sum / 10); advance whichever cursors exist.',
      'Keep looping while a node or a nonzero carry remains, then return dummy.next.',
    ],
    mnemonic: 'Least significant first; loop while anything is still owed.',
    pitfall:
      'Ending the loop when both lists run out — the final carry is then dropped, so [9,9] + [1] answers [0,0] instead of [0,0,1].',
    edgeCases: [
      'Unequal lengths: the shorter list contributes 0 for its missing digits.',
      'A carry out of the most significant digit adds one extra node.',
      'One input being an empty list means the answer is the other list.',
      'The lists are stored least-significant-digit first, which is exactly why no reversal is needed.',
    ],
    timeComplexity: 'O(max(n, m))',
    spaceComplexity: 'O(max(n, m)) for the output list',
  },
  {
    id: 'prep-linked-lists-merge-two-sorted-lists',
    family: 'dummy-head-zip',
    title: 'Merge Two Sorted Lists',
    invariant:
      'The chain behind tail is sorted and contains every node that is smaller than both remaining heads, so the next node to attach is simply the smaller of those two heads.',
    steps: [
      'Attach to a dummy node and keep tail pointing at the last attached node.',
      'While both lists are non-empty, attach the smaller head, advance that list, and advance tail.',
      'Attach whichever list still has nodes — it is already sorted and no smaller than anything placed.',
    ],
    mnemonic:
      'Smaller head wins the seat; the leftover tail is attached whole, not one node at a time.',
    pitfall:
      'Forgetting the leftover attach — the answer is then truncated at the point where the first list ran out, and it still looks sorted, so the bug reads as a length problem rather than a merge problem.',
    edgeCases: [
      'Either list empty: the answer is the other list, which the leftover attach handles with no special case.',
      'Ties may go to either list — the values are equal, so the merged values are the same; the reference attaches l1 only on l1.val < l2.val, so ties take l2.',
      'Fully disjoint ranges ([1,2,4] then [7,8]): the loop runs once per node of the lower list (three rounds) and [7,8] is attached in one splice.',
      'Nodes are relinked, not copied, so the inputs are destroyed — say so if the caller still needs them.',
    ],
    timeComplexity: 'O(n + m)',
    spaceComplexity: 'O(1) — nodes are spliced, not allocated',
  },
  {
    id: 'prep-linked-lists-sort-linked-list',
    family: 'dummy-head-zip',
    title: 'Sort a linked list (merge sort)',
    invariant:
      'Each recursive call returns a fully sorted list of exactly the nodes it was given, which holds only because the split severed the first half’s tail before recursing — the two halves cannot see each other.',
    steps: [
      'Return immediately when the list has fewer than two nodes.',
      'Find the midpoint with slow and fast pointers, then cut: set the node before slow (or slow itself, depending on the seeding) to next = null.',
      'Recurse on both halves and merge the two sorted results.',
    ],
    mnemonic: 'Split with slow and fast, cut the thread, then merge on the way up.',
    pitfall:
      'Splitting without severing — both halves still run to the original end, so each recursion gets the same list back and the function never terminates.',
    edgeCases: [
      'A two-node list must split 1/1; a midpoint rule that hands back 2/0 recurses forever.',
      'Empty and one-node lists are the base case and need no split.',
      'Quicksort on a list degrades badly on sorted input; merge sort is the natural fit because a list splits and merges without random access.',
      'Negative values are ordinary — do not seed any comparison with zero.',
    ],
    timeComplexity: 'O(n log n)',
    spaceComplexity: 'O(log n) for the recursion stack',
  },
  {
    id: 'linked-list-cycle',
    family: 'two-runner-meeting',
    title: 'Linked List Cycle',
    invariant:
      'slow has always taken exactly half as many steps as fast; once both are inside a cycle the gap between them shrinks by exactly one node per step, so they must collide within a single lap.',
    steps: [
      'Start slow and fast at the head.',
      'Each turn move slow one node and fast two, checking that fast and fast.next both exist before the move.',
      'Return true when slow === fast, and false when fast runs off the end.',
    ],
    mnemonic: 'The hare either falls off the end or laps the tortoise — there is no third outcome.',
    pitfall:
      'Testing slow === fast before either has moved — they both start at the head, so every list of two or more nodes is reported as cyclic; the comparison belongs after the step.',
    edgeCases: [
      'An empty list and a one-node list with next = null are both acyclic, and the null guards handle them.',
      'A one-node self-loop is a cycle of length 1 and must be detected.',
      'A cycle that does not include the head (a lollipop shape) is still detected, because the runners enter the loop before they can meet.',
      'A visited set of node identities is also correct but costs O(n) space, which the two runners avoid; a set of values is wrong, because 1 → 2 → 1 → 2 repeats values without a cycle.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-linked-lists-detect-loop',
    family: 'two-runner-meeting',
    title: 'Detect the loop entry',
    invariant:
      'The distance from the head to the loop entry equals the distance from the collision point forward to the entry plus some whole number of laps, so two one-step walkers released from those two places arrive at the entry together.',
    steps: [
      'Run Floyd’s slow and fast pointers until they meet; if fast falls off the end there is no loop.',
      'Reset slow to the head and leave fast at the meeting point.',
      'Advance both one node at a time; the node where they meet again is the loop entry.',
    ],
    mnemonic: 'Meet, then send one runner home — they reunite at the door of the loop.',
    pitfall:
      'Resetting to the head but keeping the fast pointer at double speed in phase two — the equal-distance argument only holds at one step each, so the reported entry is wrong.',
    edgeCases: [
      'A loop whose entry is the head returns the head immediately, before either pointer advances in phase two.',
      'A self-loop on the tail makes the meeting point and the entry the same node.',
      'No loop at all must return null from phase one; phase two must not run.',
      'The loop length is a separate quantity — walking from the meeting point back to itself measures it, but it is not the entry.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-linked-lists-find-intersection-of-two-lists',
    family: 'two-runner-meeting',
    title: 'Find the intersection of two lists',
    invariant:
      'Each pointer has walked the same total number of nodes once it has switched lists, so after at most m + n steps both are the same distance from the shared end and any common tail lines them up.',
    steps: [
      'Start pa at headA and pb at headB.',
      'Advance each by one node; when a pointer hits null, send it to the other list’s head instead.',
      'Stop when pa === pb — that is the junction node, or null when the lists are disjoint.',
    ],
    mnemonic: 'Each runner runs both tracks, so both cover m + n and finish level.',
    pitfall:
      'Comparing values instead of node identity — two lists can hold equal values without sharing a node, and the true junction is about the same object, not the same number.',
    edgeCases: [
      'Disjoint lists: both pointers reach null on the same step and the loop exits with null — which is why a pointer must stand on null for one step before it switches heads; a switch that skips null never stops.',
      'Lists of equal length never need the switch, so they are the wrong test to trust.',
      'One list being empty means there is no intersection.',
      'Intersecting at the very first node of both lists is detected before any switch happens.',
    ],
    timeComplexity: 'O(n + m)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-linked-lists-copy-list-with-random-pointer',
    family: 'clone-with-back-references',
    title: 'Copy List with Random Pointer (interweave)',
    invariant:
      'During the middle pass every original node is immediately followed by its own clone, so clone(x) is always x.next — that positional identity is the map, which is why no hash map is needed.',
    steps: [
      'Pass 1: insert a clone of each node directly after it, so the list reads A A′ B B′ C C′.',
      'Pass 2: for every original node x, set x.next.random = x.random ? x.random.next : null.',
      'Pass 3: unweave — restore every original next and link the clones to each other.',
    ],
    mnemonic: 'Clone rides shotgun: the copy of anything is whatever sits right behind it.',
    pitfall:
      'Setting the clone’s random to x.random rather than x.random.next — the copy then points into the original list, so it is not a deep copy at all and every test that only prints values still passes.',
    edgeCases: [
      'A null random pointer must stay null; x.random.next would throw.',
      'A node whose random points at itself must produce a clone pointing at the clone.',
      'The originals must be fully restored by pass 3, or the caller’s list is left interleaved.',
      'An empty list returns null before any pass runs.',
    ],
    timeComplexity: 'O(n) over three passes',
    spaceComplexity: 'O(1) beyond the output list',
  },
  {
    id: 'prep-linked-lists-deep-copy-random-pointers',
    family: 'clone-with-back-references',
    title: 'Deep copy random pointers (hash map)',
    invariant:
      'The map holds a clone for every original already visited, so each node is constructed exactly once and every pointer to it — next or random, forward or backward — resolves to that same clone.',
    steps: [
      'copy(node): return null for null, and return the cached clone when the map already has this node.',
      'Otherwise create the clone and put it in the map before recursing — that entry is what stops the recursion.',
      'Then set clone.next = copy(node.next) and clone.random = copy(node.random).',
    ],
    mnemonic: 'Register the clone before you follow its pointers.',
    pitfall:
      'Inserting into the map after the recursive calls instead of before — a random pointer that reaches back to an in-progress node finds no entry, clones it again, and the recursion never bottoms out.',
    edgeCases: [
      'Random pointers may point backwards, forwards, at the node itself, or at null — null returns null at once, and the other three resolve through the same cache.',
      'Deep recursion costs stack; the same map works in two iterative passes (clone all nodes, then wire all pointers).',
      'Two originals must never share a clone, and no clone may point at an original.',
      'An empty list returns null.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n) for the map',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  LINKED_LIST_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireLinkedListProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book linked lists problem is missing: ${id}`);
  return problem;
}
