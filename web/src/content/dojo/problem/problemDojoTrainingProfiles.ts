/**
 * The authored training copy the Recall Dojo teaches and grades against: one
 * profile per pattern family, plus the per-problem profiles that replace a
 * family template when the family's invariant is not the one the problem's
 * algorithm actually maintains.
 *
 * It lives apart from `problemDojoTraining` so that the classifier and the
 * model assembler there stay readable as code — this is prose, and it is the
 * half that grows every time a problem is re-routed or re-audited.
 *
 * The per-problem profiles stay named consts rather than inline object
 * literals: six of them are shared by two or three slugs, and inlining would
 * duplicate wording whose exact substrings are load-bearing (see the
 * `FAMILY_PROFILES` comment below).
 */
import type { FamilyProfile, ProblemDojoTrainingFamily } from './problemDojoTraining';

/**
 * Drops the terminal punctuation from an authored sentence so it can be
 * embedded mid-sentence. Shared with the model assembler in
 * `problemDojoTraining`, which imports it from here: the copy in this file
 * needs it too, and a value import back the other way would make the two
 * modules a runtime cycle.
 */
export function clause(value: string): string {
  return value.replace(/[.!?;:]+$/g, '');
}

/**
 * One short sentence per field, per family. `misconceptions` returns three
 * bare wrong-claim clauses (no title, no leading capital, no trailing
 * period) — `gateCopy` wraps each one in a short "labelled wrong" sentence
 * that already carries the title, so the clause just has to complete it.
 *
 * Two exact substrings are load-bearing for existing tests and must survive
 * any future edit here: math's `invariant` keeps "algebraically equivalent"
 * and its `guardrail` keeps "zero"; two-pointers' `guardrail` keeps "pointers
 * meet or cross" and its `progress` keeps "advances at least one boundary".
 */
export const FAMILY_PROFILES: Record<ProblemDojoTrainingFamily, FamilyProfile> = {
  'binary-search': {
    label: 'ordered-search signal',
    invariant: ({ title }) => `${title}: the target can't be in a range you already ruled out.`,
    guardrail: ({ title }) =>
      `${title}: move past the losing half, and stop once the range is empty.`,
    progress: ({ title }) => `Each check in ${title} shrinks the range`,
    misconceptions: () => [
      `you can skip the ordering check`,
      `a ruled-out middle value can stay in play`,
      `both halves can stay possible after one check`,
    ],
  },
  'two-pointers': {
    label: 'boundary-pointer signal',
    invariant: ({ title }) => `${title}: everything outside the pointers is already settled.`,
    guardrail: ({ title }) =>
      `${title}: note the value a pointer leaves, and stop when the pointers meet or cross.`,
    progress: ({ title }) => `Every move in ${title} advances at least one boundary`,
    misconceptions: () => [
      `either pointer can move without the comparison that justified it`,
      `settled positions need rechecking after every move`,
      `crossing the pointers still leaves an unprocessed case`,
    ],
  },
  'sliding-window': {
    label: 'window-maintenance signal',
    invariant: ({ title }) =>
      `${title}: the running count matches exactly what's inside the window.`,
    guardrail: ({ title }) =>
      `${title}: add each entering value and remove each leaving one, exactly once.`,
    progress: ({ title }) => `The window in ${title} only grows or shrinks, never resets`,
    misconceptions: () => [
      `a value leaving the window can stay in the running count`,
      `an invalid window can be recorded before it's fixed`,
      `both edges should restart for every candidate`,
    ],
  },
  'graph-traversal': {
    label: 'frontier-traversal signal',
    invariant: ({ title }) =>
      `${title}: every frontier state is reachable, and every visited state is marked once.`,
    guardrail: ({ title }) =>
      `${title}: reject invalid neighbors, and mark a state the moment it's discovered.`,
    progress: ({ title }) => `Each step in ${title} processes one new state`,
    misconceptions: () => [
      `a state should be marked only after its neighbors finish`,
      `the frontier can include states that break the rules`,
      `revisiting an already marked state is required`,
    ],
  },
  'unweighted-shortest-path': {
    label: 'FIFO shortest-route signal',
    invariant: ({ title }) =>
      `${title}: the first discovery of a complete state gives its minimum number of moves.`,
    guardrail: ({ title }) =>
      `${title}: use FIFO layers, mark the complete state on enqueue, and apply this rule only when every move costs one.`,
    progress: ({ title }) => `Each dequeue in ${title} finishes one state at its minimum layer`,
    misconceptions: () => [
      `queue order can be arbitrary and still guarantee the fewest moves`,
      `a longer route to the same complete state should replace its first distance`,
      `marking a state only after expansion cannot create duplicate work`,
    ],
  },
  'shortest-path': {
    label: 'distance-relaxation signal',
    invariant: ({ title }) => `${title}: every stored distance is the best route found so far.`,
    guardrail: ({ title }) =>
      `${title}: skip stale entries, and only finalize a distance when the edge-cost rules hold.`,
    progress: ({ title }) => `Each step in ${title} finalizes or improves one distance`,
    misconceptions: () => [
      `the first route found to a state is always the cheapest`,
      `a stale entry should overwrite a newer, shorter distance`,
      `negative edges can't affect when a distance is final`,
    ],
  },
  'graph-enumeration': {
    label: 'valid-candidate scoring signal',
    invariant: ({ title }) =>
      `${title}: the best score so far comes from a valid candidate already checked.`,
    guardrail: ({ title }) =>
      `${title}: verify each candidate's vertices and edges before comparing its score.`,
    progress: ({ title }) => `Each step in ${title} checks one bounded candidate`,
    misconceptions: () => [
      `a candidate with repeated vertices can count as a distinct choice`,
      `a high score proves all required connections exist`,
      `skipping an unchecked valid candidate cannot change the maximum`,
    ],
  },
  'topological-sort': {
    label: 'dependency-order signal',
    invariant: ({ title }) => `${title}: a node is ready exactly when its indegree hits zero.`,
    guardrail: ({ title }) =>
      `${title}: decrement each dependency once, and flag a cycle if a node is never processed.`,
    progress: ({ title }) => `Each step in ${title} removes one ready node`,
    misconceptions: () => [
      `a node can run while a prerequisite remains`,
      `one dependency can decrement indegree more than once`,
      `processing fewer nodes than exist still proves a full order`,
    ],
  },
  'union-find': {
    label: 'component-merging signal',
    invariant: ({ title }) => `${title}: two elements share a root exactly when they're connected.`,
    guardrail: ({ title }) =>
      `${title}: compare roots before merging — merging a root with itself changes nothing.`,
    progress: ({ title }) => `Each merge in ${title} reduces the number of components`,
    misconceptions: () => [
      `raw parent pointers can be compared without finding the root`,
      `merging two elements already in one component still helps`,
      `size or rank should update on the child root, not the surviving one`,
    ],
  },
  tree: {
    label: 'tree-structure signal',
    invariant: ({ title }) =>
      `${title}: each active node is a well-defined subtree with a known parent.`,
    guardrail: ({ title }) =>
      `${title}: treat a missing child as a base case, and combine results in the right order.`,
    progress: ({ title }) => `Each step in ${title} finishes one subtree`,
    misconceptions: () => [
      `a missing child can count the same as a real subtree`,
      `child results can combine before their subtrees finish`,
      `traversal order doesn't affect the result`,
    ],
  },
  trie: {
    label: 'prefix-path signal',
    invariant: ({ title }) => `${title}: the current node is exactly the prefix consumed so far.`,
    guardrail: ({ title }) =>
      `${title}: tell a missing edge apart from a prefix that just isn't a full word.`,
    progress: ({ title }) => `Each step in ${title} consumes one symbol`,
    misconceptions: () => [
      `reaching any prefix node proves a full word exists`,
      `a missing edge can be created during a read-only lookup`,
      `two prefixes can't safely share their common path`,
    ],
  },
  'dynamic-programming': {
    label: 'subproblem-dependency signal',
    invariant: ({ title }) =>
      `${title}: every stored state is the correct answer for its exact subproblem.`,
    guardrail: ({ title }) =>
      `${title}: define base cases first, and keep every dimension future choices depend on.`,
    progress: ({ title }) => `Each step in ${title} solves one new subproblem`,
    misconceptions: () => [
      `two states with different future choices can share one memo slot`,
      `a transition can read a value before it's computed`,
      `the best local transition always wins with no comparison across options`,
    ],
  },
  greedy: {
    label: 'exchange-safe greedy signal',
    invariant: ({ title }) =>
      `${title}: the choices made so far can still extend to an optimal solution.`,
    guardrail: ({ title }) =>
      `${title}: apply the ordering rule first, and reject any choice that breaks feasibility.`,
    progress: ({ title }) => `Each accepted choice in ${title} extends the solution`,
    misconceptions: () => [
      `the first available choice is optimal with no exchange check`,
      `a choice that breaks feasibility can be fixed later`,
      `the ordering rule can change from step to step`,
    ],
  },
  backtracking: {
    label: 'choose-explore-unchoose signal',
    invariant: ({ title }) => `${title}: the current path only contains legal choices.`,
    guardrail: ({ title }) =>
      `${title}: undo a branch's changes before its sibling, and prune as soon as a rule breaks.`,
    progress: ({ title }) => `Each step in ${title} fixes one choice or closes one branch`,
    misconceptions: () => [
      `state from one branch can stay while exploring its sibling`,
      `a branch that already breaks a rule should still expand fully`,
      `one valid result proves every other branch is the same`,
    ],
  },
  'monotonic-stack': {
    label: 'monotonic-candidate signal',
    invariant: ({ title }) => `${title}: the stack holds only unresolved candidates, in order.`,
    guardrail: ({ title }) =>
      `${title}: settle every popped candidate against the boundary before pushing the new one.`,
    progress: ({ title }) => `Each item in ${title} is pushed once and popped at most once`,
    misconceptions: () => [
      `a resolved candidate should stay on the stack`,
      `the stack order can break temporarily without changing the boundaries`,
      `leftover candidates after the scan need no final boundary`,
    ],
  },
  // Deliberately says "still in play" rather than "inside the window": this
  // family holds the windowed maximum AND the max-queue, and the second has no
  // window at all — its front leaves when that value is dequeued. A line that
  // is only true of one member is how the wrong invariant got here to begin
  // with.
  'monotonic-deque': {
    label: 'surviving-candidate signal',
    invariant: ({ title }) =>
      `${title}: the deque holds exactly the candidates that can still win, best at the front.`,
    guardrail: ({ title }) =>
      `${title}: drop the back while the arrival beats it, and drop the front once the value it stands for has left.`,
    progress: ({ title }) => `Each value in ${title} joins the deque once and leaves at most once`,
    misconceptions: () => [
      `the deque has to hold every value that is still in play`,
      `a candidate the arrival already beats can stay at the back`,
      `the front still answers after the value it stands for has left`,
    ],
  },
  stack: {
    label: 'last-unresolved-first signal',
    invariant: ({ title }) =>
      `${title}: the stack holds unresolved work in the exact order it must close.`,
    guardrail: ({ title }) => `${title}: check for an empty or mismatched stack before popping.`,
    progress: ({ title }) => `Each token in ${title} is handled once`,
    misconceptions: () => [
      `the oldest entry should close before the newest one`,
      `an unmatched closing event can pop an empty stack`,
      `operator or nesting order doesn't affect the result`,
    ],
  },
  heap: {
    label: 'best-pending-candidate signal',
    invariant: ({ title }) => `${title}: the heap root is always the best pending candidate.`,
    guardrail: ({ title }) =>
      `${title}: restore heap order after every change, and discard stale entries.`,
    progress: ({ title }) => `Each extraction in ${title} settles one candidate`,
    misconceptions: () => [
      `every element in the heap must already be fully sorted`,
      `removing the root needs no repair below it`,
      `a stale duplicate entry should override the current one`,
    ],
  },
  interval: {
    label: 'ordered-boundary signal',
    invariant: ({ title }) =>
      `${title}: processed intervals are already merged; the active one isn't emitted yet.`,
    guardrail: ({ title }) =>
      `${title}: decide if touching endpoints overlap, then compare before merging or emitting.`,
    progress: ({ title }) => `Each comparison in ${title} merges or emits one interval`,
    misconceptions: () => [
      `intervals can merge before their order is known`,
      `touching endpoints can be treated inconsistently`,
      `an emitted interval can reopen for a later one`,
    ],
  },
  'linked-list': {
    label: 'rewired-prefix signal',
    invariant: ({ title }) =>
      `${title}: the processed prefix has its final links; a saved pointer still reaches the rest.`,
    guardrail: ({ title }) =>
      `${title}: save the next pointer before rewiring, and handle an empty or one-node list first.`,
    progress: ({ title }) => `Each update in ${title} moves one node into the finished prefix`,
    misconceptions: () => [
      `an overwritten next pointer can still be recovered`,
      `a rewired node can stay part of the untouched rest`,
      `an empty list can be read before the base case check`,
    ],
  },
  'prefix-sum': {
    label: 'prefix-aggregate signal',
    invariant: ({ title }) => `${title}: each prefix entry is the exact total up to that point.`,
    guardrail: ({ title }) =>
      `${title}: pick one inclusive or exclusive convention, and include the leading zero.`,
    progress: ({ title }) => `Each step in ${title} fixes one prefix boundary`,
    misconceptions: () => [
      `prefix boundaries can mix inclusive and exclusive indexing`,
      `a range starting at index zero needs no leading zero`,
      `subtracting prefixes in the wrong order still works`,
    ],
  },
  'hash-map': {
    label: 'remembered-state signal',
    invariant: ({ title }) =>
      `${title}: every map entry summarizes only input that's already been processed.`,
    guardrail: ({ title }) =>
      `${title}: query the right key before overwriting a position or count you still need.`,
    progress: ({ title }) => `Each item in ${title} updates the map once`,
    misconceptions: () => [
      `a map entry can represent data that hasn't been processed yet`,
      `overwriting the earliest or latest position never matters`,
      `counts and membership flags mean the same thing`,
    ],
  },
  sorting: {
    label: 'ordered-region signal',
    invariant: ({ title }) =>
      `${title}: the finished region is fully ordered and holds only its assigned values.`,
    guardrail: ({ title }) =>
      `${title}: preserve every value when moving it, and only compare unfinished positions.`,
    progress: ({ title }) => `Each pass in ${title} grows the sorted region`,
    misconceptions: () => [
      `a finished region can still hide an out-of-place value`,
      `moving a value doesn't need to preserve what it replaced`,
      `partition or merge boundaries can overlap without double-counting`,
    ],
  },
  voting: {
    label: 'candidate-cancellation signal',
    invariant: ({ title }) =>
      `${title}: the candidate and balance are what's left after canceling opposite votes.`,
    guardrail: ({ title }) =>
      `${title}: only swap candidates when the balance hits zero, and verify if a majority isn't guaranteed.`,
    progress: ({ title }) => `Each value in ${title} updates the balance once`,
    misconceptions: () => [
      `the current candidate is already proven a majority`,
      `a mismatched value should reset the balance instead of canceling one vote`,
      `the candidate can swap while the balance is still positive`,
    ],
  },
  'bit-manipulation': {
    label: 'bit-state signal',
    invariant: ({ title }) =>
      `${title}: every bit position is represented exactly once in the running state.`,
    guardrail: ({ title }) =>
      `${title}: use the right signedness and width, and target only the current bit.`,
    progress: ({ title }) => `Each operation in ${title} fixes one bit`,
    misconceptions: () => [
      `signed and unsigned shifts behave the same at the high bit`,
      `a mask can affect bits outside the current step`,
      `processing the same bit twice preserves the count`,
    ],
  },
  math: {
    label: 'algebraic-state signal',
    invariant: ({ title }) =>
      `${title}: the running total stays algebraically equivalent to the original value.`,
    guardrail: ({ title }) =>
      `${title}: check identity, sign, zero, and overflow cases before the general formula.`,
    progress: ({ title }) => `Each step in ${title} shrinks what's left to compute`,
    misconceptions: () => [
      `an identity case can use the general formula with no setup`,
      `sign or overflow can't change an intermediate result`,
      `a step can leave the remaining quantity unchanged`,
    ],
  },
  string: {
    label: 'consumed-prefix signal',
    invariant: ({ title }) => `${title}: the indices track exactly which characters were consumed.`,
    guardrail: ({ title }) =>
      `${title}: check bounds before reading a character, and match consistently every time.`,
    progress: ({ title }) => `Each step in ${title} consumes one character`,
    misconceptions: () => [
      `indices can advance without tracking what they consumed`,
      `matching rules can change between equal comparisons`,
      `reading past one string's end matches a real character`,
    ],
  },
  simulation: {
    label: 'rule-faithful state signal',
    invariant: ({ title }) =>
      `${title}: the state reflects every rule applied so far — nothing from the future.`,
    guardrail: ({ title }) =>
      `${title}: validate the next move before applying it, and switch phase only at the right boundary.`,
    progress: ({ title }) => `Each step in ${title} applies one event`,
    misconceptions: () => [
      `a future step can update state before the current one finishes`,
      `an invalid move can be fixed after it's applied`,
      `phase boundaries can be inferred after stepping past them`,
    ],
  },
  design: {
    label: 'representation-contract signal',
    invariant: ({ title }) => `${title}: every stored index agrees on the same history and rules.`,
    guardrail: ({ title }) =>
      `${title}: update all indexes together, and keep eviction, version, or capacity rules consistent.`,
    progress: ({ title }) => `Each operation in ${title} commits one consistent update`,
    misconceptions: () => [
      `one index can update while another still shows the old state`,
      `capacity or version rules only apply to the first call`,
      `a visible result can disagree with what's stored`,
    ],
  },
  sql: {
    label: 'relational-result signal',
    invariant: ({ title }) =>
      `${title}: every row satisfies the join, filter, and grouping rules applied so far.`,
    guardrail: ({ title }) =>
      `${title}: handle nulls and duplicates explicitly, and group within the right partition.`,
    progress: ({ title }) => `Each stage in ${title} narrows the rows under one rule`,
    misconceptions: () => [
      `nulls behave like ordinary equal values`,
      `grouping or ranking can ignore its required partition`,
      `duplicate rows vanish without an explicit distinct or group`,
    ],
  },
  'state-machine': {
    label: 'state-transition signal',
    invariant: ({ title, statement }) =>
      `${title}: every accepted transition still allows finishing "${clause(statement)}."`,
    guardrail: ({ title, pattern }) =>
      `${title}: check each ${pattern} transition's precondition before accepting it.`,
    progress: ({ title }) => `Each accepted step in ${title} resolves one decision`,
    misconceptions: () => [
      `a transition can discard state a later step still needs`,
      `the first available transition is legal with no precondition check`,
      `repeating the same state still guarantees the process ends`,
    ],
  },
};

const floydCycleProfile: FamilyProfile = {
  label: 'cycle-walker signal',
  invariant: ({ title }) =>
    `${title}: the slow walker follows one link while the fast walker follows two in the same successor graph.`,
  guardrail: ({ title }) =>
    `${title}: check every required next link; after a meeting, reset one walker and advance both once to find the cycle entry.`,
  progress: ({ title }) =>
    `Each round in ${title} advances both walkers toward an exit or the cycle entry`,
  misconceptions: () => [
    `the walkers should advance at the same speed before they meet`,
    `the meeting point is always the cycle entry`,
    `a missing next link can be followed safely`,
  ],
};

const parallelSortedScanProfile: FamilyProfile = {
  label: 'parallel-index signal',
  invariant: ({ title }) =>
    `${title}: each index points to the smallest still-unprocessed entry in its ordered sequence.`,
  guardrail: ({ title }) =>
    `${title}: advance the smaller index, and consume both only when their indices or values match.`,
  progress: ({ title }) => `Each comparison in ${title} consumes at least one ordered entry`,
  misconceptions: () => [
    `the larger entry should advance while the smaller one waits`,
    `a match should consume only one sequence`,
    `processed entries need another comparison later`,
  ],
};

const stableCompactionProfile: FamilyProfile = {
  label: 'read-write compaction signal',
  invariant: ({ title }) =>
    `${title}: the prefix before the write index contains exactly the kept values in their final order.`,
  guardrail: ({ title }) =>
    `${title}: let the read index inspect every value, and advance the write index only after keeping one.`,
  progress: ({ title }) => `Each read step in ${title} classifies one input value`,
  misconceptions: () => [
    `the write index should advance for a discarded value`,
    `the compacted prefix can change relative order`,
    `an unread value may be overwritten before it is inspected`,
  ],
};

const pointerSwitchProfile: FamilyProfile = {
  label: 'path-length equalization signal',
  invariant: ({ title }) =>
    `${title}: after switching heads, both walkers cover the same combined path length.`,
  guardrail: ({ title }) =>
    `${title}: switch only after reaching a list end, and compare node identity rather than stored value.`,
  progress: ({ title }) => `Each step in ${title} consumes one node from a combined path`,
  misconceptions: () => [
    `equal values prove two nodes are the same node`,
    `only one walker should switch lists`,
    `different list lengths require counting them first`,
  ],
};

const repeatedSourceScanProfile: FamilyProfile = {
  label: 'repeated-subsequence signal',
  invariant: ({ title }) =>
    `${title}: the target index marks exactly the prefix formed by completed and current source scans.`,
  guardrail: ({ title }) =>
    `${title}: restart the source after each pass, but fail if a full pass consumes no target character.`,
  progress: ({ title }) => `Every successful pass in ${title} advances the target index`,
  misconceptions: () => [
    `a source character can be reused twice in one pass`,
    `a pass with no match should be repeated forever`,
    `the target index should reset with the source index`,
  ],
};

const lrAlignmentProfile: FamilyProfile = {
  label: 'movable-token alignment signal',
  invariant: ({ title }) =>
    `${title}: the non-X tokens match in order, and every aligned L or R has moved only in its legal direction.`,
  guardrail: ({ title }) =>
    `${title}: skip X positions before comparing tokens; reject an L that moved right or an R that moved left.`,
  progress: ({ title }) => `Each alignment in ${title} validates one non-X token`,
  misconceptions: () => [
    `X positions must match before movable tokens are compared`,
    `an L may move right when an X is available`,
    `matching token counts make their order irrelevant`,
  ],
};

const ancestorAlignmentProfile: FamilyProfile = {
  label: 'ancestor-alignment signal',
  invariant: ({ title }) =>
    `${title}: the two walkers are either being depth-aligned or are equally far from their first common ancestor.`,
  guardrail: ({ title }) =>
    `${title}: move the deeper node first, then advance both parents together and allow a missing common ancestor.`,
  progress: ({ title }) => `Each step in ${title} removes one unmatched ancestor level`,
  misconceptions: () => [
    `both nodes should move before their depths are aligned`,
    `equal values prove two ancestor nodes are identical`,
    `the first root reached must be the common ancestor`,
  ],
};

const balancedMedianHeapsProfile: FamilyProfile = {
  label: 'balanced-halves signal',
  invariant: ({ title }) =>
    `${title}: every lower-half value is at most every upper-half value, and the heap sizes differ by at most one.`,
  guardrail: ({ title }) =>
    `${title}: insert by the boundary roots, rebalance sizes, then read the median from one or both roots.`,
  progress: ({ title }) => `Each insertion in ${title} restores ordering and size balance`,
  misconceptions: () => [
    `both heaps may grow without a size relationship`,
    `the median can be read before rebalancing`,
    `the lower half belongs in a min-heap`,
  ],
};

const availableServerProfile: FamilyProfile = {
  label: 'available-server signal',
  invariant: ({ title }) =>
    `${title}: the release queue contains busy servers, while the availability index contains exactly the free ones.`,
  guardrail: ({ title }) =>
    `${title}: release every server finished by arrival time, then choose the first free index at or after the preferred server with wraparound.`,
  progress: ({ title }) => `Each request in ${title} is assigned once or dropped once`,
  misconceptions: () => [
    `a busy server can remain marked available`,
    `selection may ignore the preferred-index wraparound`,
    `servers finishing at the arrival time are still unavailable`,
  ],
};

const delayedMeetingProfile: FamilyProfile = {
  label: 'room-availability signal',
  invariant: ({ title }) =>
    `${title}: free rooms are ordered by index and busy rooms by end time then index.`,
  guardrail: ({ title }) =>
    `${title}: release every room available by the meeting start; if none is free, preserve duration while delaying to the earliest end.`,
  progress: ({ title }) => `Each meeting in ${title} increments exactly one room's use count`,
  misconceptions: () => [
    `a later-numbered free room may be chosen first`,
    `a delayed meeting should keep its original end time`,
    `only one room ending at the current start should be released`,
  ],
};

const fixedKHeapProfile: FamilyProfile = {
  label: 'top-k reservoir signal',
  invariant: ({ title }) =>
    `${title}: the min-heap contains the k largest values seen, with the kth largest at its root.`,
  guardrail: ({ title }) =>
    `${title}: push each arrival, and remove the minimum only when the heap grows beyond k.`,
  progress: ({ title }) => `Each arrival in ${title} updates the top-k set once`,
  misconceptions: () => [
    `the heap should retain every value seen`,
    `the maximum heap value is the kth largest`,
    `the minimum can be removed before the heap exceeds k`,
  ],
};

const kWayMergeProfile: FamilyProfile = {
  label: 'stream-head signal',
  invariant: ({ title }) =>
    `${title}: the heap holds exactly the current head of every nonempty stream.`,
  guardrail: ({ title }) =>
    `${title}: after appending the smallest head, replace it only with the next value from that same stream.`,
  progress: ({ title }) => `Each pop in ${title} appends one output value`,
  misconceptions: () => [
    `the heap should hold every remaining stream value`,
    `a popped head can be replaced from a different stream`,
    `an exhausted stream needs a sentinel in the heap`,
  ],
};

const calendarRejectionProfile: FamilyProfile = {
  label: 'booking-overlap signal',
  invariant: ({ title }) =>
    `${title}: every stored booking is pairwise non-overlapping under half-open endpoints.`,
  guardrail: ({ title }) =>
    `${title}: reject when start is before an existing end and end is after its start; store only after the full scan succeeds.`,
  progress: ({ title }) =>
    `Each comparison in ${title} clears one existing booking or rejects the request`,
  misconceptions: () => [
    `a rejected booking can remain in the calendar`,
    `touching half-open endpoints count as overlap`,
    `checking only one endpoint detects every intersection`,
  ],
};

const skylineSweepProfile: FamilyProfile = {
  label: 'active-height signal',
  invariant: ({ title }) =>
    `${title}: the active heights are exactly the buildings covering the current x-coordinate.`,
  guardrail: ({ title }) =>
    `${title}: process tied x-events together, remove ended buildings, and record a point only when the maximum height changes.`,
  progress: ({ title }) => `Each x-event in ${title} updates the active skyline once`,
  misconceptions: () => [
    `every building edge must create an output point`,
    `a building that ended before x may stay active`,
    `events sharing x can be processed in arbitrary output order`,
  ],
};

const rectangleOverlapProfile: FamilyProfile = {
  label: 'axis-overlap signal',
  invariant: ({ title }) =>
    `${title}: positive rectangle overlap remains possible only while both axis projections overlap positively.`,
  guardrail: ({ title }) =>
    `${title}: reject separation or mere touching on either axis before declaring positive-area overlap.`,
  progress: ({ title }) => `Each axis check in ${title} resolves one required dimension`,
  misconceptions: () => [
    `overlap on one axis is sufficient`,
    `touching edges create positive area`,
    `rectangle corner order removes the need for bounds`,
  ],
};

const roomCountProfile: FamilyProfile = {
  label: 'concurrent-room signal',
  invariant: ({ title }) =>
    `${title}: rooms in use equal starts consumed minus ends consumed at the current time.`,
  guardrail: ({ title }) =>
    `${title}: sort starts and ends separately, and release a room when an end is no later than the next start.`,
  progress: ({ title }) => `Each event in ${title} advances one start or end index`,
  misconceptions: () => [
    `an ending meeting still occupies a room at the same-time start`,
    `starts and ends must remain paired after sorting`,
    `only the final room count matters, not the maximum`,
  ],
};

const conflictScanProfile: FamilyProfile = {
  label: 'adjacent-conflict signal',
  invariant: ({ title }) =>
    `${title}: all meetings through the previous sorted interval are conflict-free.`,
  guardrail: ({ title }) =>
    `${title}: sort by start, then reject when the next start is earlier than the previous end.`,
  progress: ({ title }) => `Each comparison in ${title} validates one adjacent meeting pair`,
  misconceptions: () => [
    `unsorted adjacent meetings expose every conflict`,
    `a conflict can be repaired by skipping its comparison`,
    `only the first and last meetings need comparison`,
  ],
};

const digitCarryProfile: FamilyProfile = {
  label: 'digit-carry signal',
  invariant: ({ title }) =>
    `${title}: the output list stores the completed low-order digits and carry holds the remaining overflow.`,
  guardrail: ({ title }) =>
    `${title}: treat a missing input digit as zero and continue while either list or the carry remains.`,
  progress: ({ title }) => `Each step in ${title} appends one final output digit`,
  misconceptions: () => [
    `unequal list lengths require padding nodes first`,
    `the carry can be discarded when both lists end`,
    `the output digits should be prepended`,
  ],
};

const listScanProfile: FamilyProfile = {
  label: 'node-scan signal',
  invariant: ({ title }) =>
    `${title}: every node before the cursor has been checked and did not satisfy the target condition.`,
  guardrail: ({ title }) =>
    `${title}: compare the current node before advancing, and return nil when the cursor reaches the end.`,
  progress: ({ title }) => `Each step in ${title} checks one list node`,
  misconceptions: () => [
    `the next node should be checked before the current one`,
    `a missing match should return the final node`,
    `matching values require changing list links`,
  ],
};

const prefixSuffixProductProfile: FamilyProfile = {
  label: 'prefix-suffix product signal',
  invariant: ({ title }) =>
    `${title}: each output first holds the product strictly to its left, then gains the product strictly to its right.`,
  guardrail: ({ title }) =>
    `${title}: seed both running products with one and update each only after using it at the current index.`,
  progress: ({ title }) => `Each pass in ${title} fixes one side of every output product`,
  misconceptions: () => [
    `the current value belongs in its own output product`,
    `zero requires division to handle correctly`,
    `a running product should update before it is written`,
  ],
};

const iterativeTreeStackProfile: FamilyProfile = {
  label: 'explicit-traversal-stack signal',
  invariant: ({ title }) =>
    `${title}: the stack records exactly the deferred nodes required by the chosen traversal order.`,
  guardrail: ({ title }) =>
    `${title}: push children in the reverse of their visit order, or preserve the left spine before visiting a node.`,
  progress: ({ title }) =>
    `Each pop in ${title} visits one node or exposes its next deferred branch`,
  misconceptions: () => [
    `children can be pushed in any order without changing traversal`,
    `a visited node must return to the stack`,
    `an empty stack still has a deferred branch`,
  ],
};

const bstIteratorProfile: FamilyProfile = {
  label: 'inorder-left-spine signal',
  invariant: ({ title }) =>
    `${title}: the stack top is the next inorder node and the stack contains its unvisited ancestor path.`,
  guardrail: ({ title }) =>
    `${title}: push the entire left spine initially and after popping, push the right child's entire left spine.`,
  progress: ({ title }) => `Each next call in ${title} pops exactly one inorder node`,
  misconceptions: () => [
    `the whole tree must be sorted into an array first`,
    `a popped node's right subtree needs no left-spine push`,
    `the stack top may skip a smaller unvisited descendant`,
  ],
};

const taskSchedulerProfile: FamilyProfile = {
  label: 'cooldown-frame signal',
  invariant: ({ title }) =>
    `${title}: the maximum frequency and number of tasks tied at that frequency determine the unavoidable cooldown frame.`,
  guardrail: ({ title }) =>
    `${title}: count every maximum-frequency task, then take the larger of the frame formula and the total task count.`,
  progress: ({ title }) => `Each task in ${title} contributes once to the frequency table`,
  misconceptions: () => [
    `only one task tied for maximum frequency affects the frame`,
    `the frame formula may be smaller than the number of tasks scheduled`,
    `cooldown slots after the final maximum-frequency task must be counted`,
  ],
};

const pairwiseListMergeProfile: FamilyProfile = {
  label: 'pairwise-merge-round signal',
  invariant: ({ title }) =>
    `${title}: every list entering a round is sorted and contains a disjoint share of the original nodes.`,
  guardrail: ({ title }) =>
    `${title}: merge adjacent pairs with the two-list routine, and carry an unpaired final list into the next round.`,
  progress: ({ title }) => `Each round in ${title} reduces the number of lists by about half`,
  misconceptions: () => [
    `all remaining nodes must be loaded into a heap`,
    `an unpaired list should be discarded at the end of a round`,
    `two sorted lists can merge without comparing their heads`,
  ],
};

const reservoirSamplingProfile: FamilyProfile = {
  label: 'reservoir-uniformity signal',
  invariant: ({ title }) =>
    `${title}: after j target matches, every matching index seen so far is selected with probability 1/j.`,
  guardrail: ({ title }) =>
    `${title}: increment the match count only for the target, and replace the saved index with probability 1/j on match j.`,
  progress: ({ title }) => `Each array entry in ${title} is inspected exactly once per pick`,
  misconceptions: () => [
    `all matching indices must be stored before sampling`,
    `the replacement probability stays constant across matches`,
    `non-target entries should increment the reservoir count`,
  ],
};

const ordinalRankProfile: FamilyProfile = {
  label: 'ordinal-rank-boundary signal',
  invariant: ({ title }) =>
    `${title}: the worst-first heap holds the queried prefix plus the next rank, and the best-first heap holds every remaining location.`,
  guardrail: ({ title }) =>
    `${title}: restore the ordering boundary after Add; on Get, return that boundary before promoting the best remaining candidate.`,
  progress: ({ title }) =>
    `Each operation in ${title} restores one heap boundary or advances the requested rank`,
  misconceptions: () => [
    `the two rank partitions need no ordering boundary`,
    `the best remaining candidate belongs below the current boundary`,
    `Get should remove the returned rank without preparing the next one`,
  ],
};

const nearestStoreProfile: FamilyProfile = {
  label: 'nearest-distance scan signal',
  invariant: ({ title }) =>
    `${title}: the current best is the minimum squared distance among stores already checked for this customer.`,
  guardrail: ({ title }) =>
    `${title}: reset the best for each customer and compare dx² + dy² for every store without taking a square root.`,
  progress: ({ title }) =>
    `Each comparison in ${title} rules in one new nearest-distance candidate`,
  misconceptions: () => [
    `one coordinate ordering determines the nearest two-dimensional point`,
    `one customer's best distance carries into the next customer`,
    `taking square roots changes which store is nearest`,
  ],
};

const rangeModuleProfile: FamilyProfile = {
  label: 'tracked-coverage signal',
  invariant: ({ title }) =>
    `${title}: the sorted disjoint intervals represent exactly the union of all currently tracked half-open ranges.`,
  guardrail: ({ title }) =>
    `${title}: merge touching additions, require one interval to cover a query, and preserve both outside fragments of a removal.`,
  progress: ({ title }) =>
    `Each operation in ${title} scans, searches, or rewrites one ordered interval set`,
  misconceptions: () => [
    `a query covered by two separated intervals is fully tracked`,
    `removing a middle range should discard both outside fragments`,
    `touching additions must remain separate`,
  ],
};

const versionSnapshotProfile: FamilyProfile = {
  label: 'immutable-version signal',
  invariant: ({ title }) =>
    `${title}: each history index names an immutable map containing exactly that version's key-value state.`,
  guardrail: ({ title }) =>
    `${title}: clone the latest map before changing a key, append it once, and return (0, false) for a missing version.`,
  progress: ({ title }) => `Each Set in ${title} appends one complete version`,
  misconceptions: () => [
    `updating the latest map may mutate older versions`,
    `Get should search versions from newest to oldest`,
    `a version number can index beyond the stored history`,
  ],
};

/*
 * Profiles below were added when the Problem Arcade re-routed these problems to
 * the game that drills their real technique: each one's family template stated
 * an invariant the algorithm does not maintain (an LRU cache has no "processed
 * prefix", a frequency count has no consumed indices, a post-order topological
 * sort never computes an indegree), and the Recall Dojo grades against it.
 */

const nQueensProfile: FamilyProfile = {
  label: 'safe-row placement signal',
  invariant: ({ title }) =>
    `${title}: every completed row has one queen, with no shared column or diagonal among placed queens.`,
  guardrail: ({ title }) =>
    `${title}: test the next row's columns left to right, reject an attacked square before recursing, and undo a failed placement.`,
  progress: ({ title }) =>
    `Each ${title} branch either fills another row or returns to try its next column`,
  misconceptions: () => [
    `checking columns alone misses diagonal attacks`,
    `a failed queen may remain on the board for the next trial`,
    `the first safe square in one row guarantees a full solution`,
  ],
};

const binaryStringsProfile: FamilyProfile = {
  label: 'binary-prefix signal',
  invariant: ({ title }) =>
    `${title}: the current prefix has one 0 or 1 for each completed slot and never exceeds length n.`,
  guardrail: ({ title }) =>
    `${title}: branch on both 0 and 1 at every slot, record only at length n, then remove that last digit before the sibling branch.`,
  progress: ({ title }) => `Each ${title} branch fills one more of the n slots`,
  misconceptions: () => [
    `recording a short prefix produces a length-n result`,
    `choosing only one digit at a slot still enumerates every string`,
    `the last digit can remain when exploring the sibling`,
  ],
};

const strobogrammaticProfile: FamilyProfile = {
  label: 'rotated-pair signal',
  invariant: ({ title }) =>
    `${title}: every placed outer pair rotates into its partner, and a multi-digit number has no leading zero.`,
  guardrail: ({ title }) =>
    `${title}: choose only 00, 11, 88, 69 or 96 for a pair, forbid 00 at the outer rim, and use only 0, 1 or 8 in an odd center.`,
  progress: ({ title }) => `Each ${title} choice settles both ends of the remaining span`,
  misconceptions: () => [
    `66 stays unchanged after rotation`,
    `00 is a valid two-digit answer`,
    `an odd center can hold 6 or 9`,
  ],
};

const generateParenthesesProfile: FamilyProfile = {
  label: 'open-close balance signal',
  invariant: ({ title }) => `${title}: every prefix has 0 ≤ closes ≤ opens ≤ n.`,
  guardrail: ({ title }) =>
    `${title}: add an opening only while opens < n, add a closing only while closes < opens, and record when both counts reach n.`,
  progress: ({ title }) =>
    `Each ${title} branch adds one legal parenthesis until 2n symbols are placed`,
  misconceptions: () => [
    `any string with n opens and n closes is valid`,
    `a closing can be placed before an unmatched opening exists`,
    `one balanced prefix is already a complete answer`,
  ],
};

const phoneCombinationsProfile: FamilyProfile = {
  label: 'keypad-slot signal',
  invariant: ({ title }) =>
    `${title}: the path holds exactly one letter from each digit already consumed, in digit order.`,
  guardrail: ({ title }) =>
    `${title}: branch over every letter mapped from the current digit and record only after every digit has supplied one letter.`,
  progress: ({ title }) => `Each ${title} step consumes the next digit`,
  misconceptions: () => [
    `two letters may come from the same digit in one output`,
    `a digit's letter can be skipped while still making a full answer`,
    `the next digit must use the same letter position as the first`,
  ],
};

const uniqueConcatProfile: FamilyProfile = {
  label: 'disjoint-letter mask signal',
  invariant: ({ title }) =>
    `${title}: the selected strings have pairwise disjoint letter masks, and best is the longest valid length seen.`,
  guardrail: ({ title }) =>
    `${title}: reject a word with an internal repeated letter, include it only when its mask does not overlap the current mask, and restore the mask on return.`,
  progress: ({ title }) => `Each ${title} branch decides whether to include the next string`,
  misconceptions: () => [
    `a word with an internal duplicate becomes valid when joined to another`,
    `two strings sharing a letter can both join the same answer`,
    `the first valid concatenation must be the longest`,
  ],
};

const nestedWeightProfile: FamilyProfile = {
  label: 'value-times-depth signal',
  invariant: ({ title }) =>
    `${title}: each integer contributes its value times its actual nesting depth exactly once.`,
  guardrail: ({ title }) =>
    `${title}: start top-level integers at depth 1, increment depth only when descending into a nested list, and add each weighted integer.`,
  progress: ({ title }) => `Each ${title} visit consumes one nested element or descends one list`,
  misconceptions: () => [
    `all integers in a nested list have the same weight`,
    `a top-level integer has depth zero`,
    `the list container itself contributes a number to the sum`,
  ],
};

const restoreIpProfile: FamilyProfile = {
  label: 'four-valid-octets signal',
  invariant: ({ title }) =>
    `${title}: the chosen segments use an unchanged prefix of the digits and every completed segment is a valid octet.`,
  guardrail: ({ title }) =>
    `${title}: take 1–3 digits per segment, reject leading zeros and values above 255, and record only four segments that consume all digits.`,
  progress: ({ title }) => `Each ${title} branch fixes one more of four segments`,
  misconceptions: () => [
    `a segment 256 is valid because it has three digits`,
    `01 is a valid two-digit octet`,
    `four segments can be emitted with input digits left over`,
  ],
};

const permutationSwapProfile: FamilyProfile = {
  label: 'fixed-prefix swap signal',
  invariant: ({ title }) =>
    `${title}: positions before the swap index are fixed, while the remaining values still occupy the suffix exactly once.`,
  guardrail: ({ title }) =>
    `${title}: swap each suffix candidate into the next position, recurse, copy a complete arrangement, and swap back before the next candidate.`,
  progress: ({ title }) => `Each ${title} recursive step fixes one more position`,
  misconceptions: () => [
    `choosing only the first suffix value still lists all arrangements`,
    `a trial swap can remain in place for the next sibling`,
    `the same element may fill two positions in one permutation`,
  ],
};

const wordSearchProfile: FamilyProfile = {
  label: 'adjacent-prefix path signal',
  invariant: ({ title }) =>
    `${title}: the marked cells form one orthogonally adjacent path spelling exactly the word prefix already consumed.`,
  guardrail: ({ title }) =>
    `${title}: reject a wrong or already-used cell, explore four neighbors, and restore its letter before trying another path.`,
  progress: ({ title }) =>
    `Each ${title} DFS step consumes one more letter or returns from a failed path`,
  misconceptions: () => [
    `a diagonal cell is an adjacent next letter`,
    `one board cell may be reused within the same word path`,
    `a failed visit may stay marked for the next starting cell`,
  ],
};

const wordSearchIIProfile: FamilyProfile = {
  label: 'board-and-trie prefix signal',
  invariant: ({ title }) =>
    `${title}: the marked board path spells the active trie prefix, and each completed dictionary word is emitted once.`,
  guardrail: ({ title }) =>
    `${title}: stop when a trie child is absent, visit only orthogonal unused cells, clear an emitted terminal word, and restore the board letter on return.`,
  progress: ({ title }) => `Each ${title} DFS step descends one trie edge or prunes that path`,
  misconceptions: () => [
    `a board path can continue after its trie prefix has no child`,
    `a completed word should be emitted again from every equivalent path`,
    `one marked board cell may be reused inside a single word`,
  ],
};

const subsetsProfile: FamilyProfile = {
  label: 'copied-path signal',
  invariant: ({ title }) =>
    `${title}: each stored row is a copy of the path, and the live path still holds the include until it is undone.`,
  guardrail: ({ title }) =>
    `${title}: record the empty path, start the next loop after the included index, and copy before any later pop.`,
  progress: ({ title }) => `Each include in ${title} moves the start index forward`,
  misconceptions: () => [
    `the empty path is not a subset`,
    `the loop restarts at the first element`,
    `one shared array can hold every stored row`,
  ],
};

const subarraySumKProfile: FamilyProfile = {
  label: 'prefix-count signal',
  invariant: ({ title }) =>
    `${title}: the count includes every earlier prefix equal to sum-k, and the current sum is filed only after that lookup.`,
  guardrail: ({ title }) =>
    `${title}: seed the map with {0:1}, and add the full count of a repeated prefix instead of treating it as seen once.`,
  progress: ({ title }) => `Each index in ${title} is scanned once`,
  misconceptions: () => [
    `the map starts empty, so a prefix of k is missed`,
    `the current sum is filed before the lookup`,
    `a seen-set is enough when a prefix repeats`,
  ],
};

const powxNProfile: FamilyProfile = {
  label: 'exponent-bit signal',
  invariant: ({ title }) =>
    `${title}: res is the product of the bases for set bits already seen, and the base is x raised to the next power of two.`,
  guardrail: ({ title }) =>
    `${title}: a negative exponent flips the base to 1/x, and |n| for the lowest 32-bit int needs 64 bits.`,
  progress: ({ title }) => `Each step in ${title} drops one bit of the exponent`,
  misconceptions: () => [
    `a zero bit still multiplies res`,
    `the first set bit multiplies by the original x`,
    `negating n in a 32-bit int handles the lowest exponent`,
  ],
};

const numberOfIslandsProfile: FamilyProfile = {
  label: 'stamped-land signal',
  invariant: ({ title }) =>
    `${title}: a land cell is counted once, when it is first found unvisited, and stamped neighbors are not new islands.`,
  guardrail: ({ title }) =>
    `${title}: connect only up, down, left, and right, and let the flood climb back through land that joins the arms.`,
  progress: ({ title }) => `Each land cell in ${title} is stamped at most once`,
  misconceptions: () => [
    `a diagonal neighbor is connected`,
    `a stamped cell starts another island`,
    `a flood that never steps up still counts one island`,
  ],
};

const minWindowProfile: FamilyProfile = {
  label: 'missing-count signal',
  invariant: ({ title }) =>
    `${title}: need is how many required characters are still missing, repeats included, and the window shrinks only while need is 0.`,
  guardrail: ({ title }) =>
    `${title}: record a window only when need is 0, keep the shortest, and keep the leftmost when lengths tie.`,
  progress: ({ title }) => `Each end in ${title} only moves forward`,
  misconceptions: () => [
    `the first complete window is final`,
    `a later window of the same length replaces the first`,
    `one copy covers a repeated letter in t`,
  ],
};

const mergeIntervalsProfile: FamilyProfile = {
  label: 'open-interval signal',
  invariant: ({ title }) =>
    `${title}: only the open interval can still grow, and every earlier merged interval is already closed.`,
  guardrail: ({ title }) =>
    `${title}: a shared endpoint overlaps, a shorter interval inside the open one changes nothing, and a start past the open end opens a new interval.`,
  progress: ({ title }) =>
    `Each interval in ${title} is merged into the open one or opens a new one`,
  misconceptions: () => [
    `a shared endpoint is a gap`,
    `a later start always opens a new interval`,
    `a closed interval can reopen`,
  ],
};

const lruFamilyProfile: FamilyProfile = {
  label: 'recency-order signal',
  invariant: ({ title }) =>
    `${title}: the front is the newest key, the tail is the oldest, and the map and the list name the same keys.`,
  guardrail: ({ title }) =>
    `${title}: a hit or an overwrite moves that key to the front, and only a new key in a full cache evicts the tail.`,
  progress: ({ title }) => `Each get or put in ${title} moves one node`,
  misconceptions: () => [
    `a read leaves its node where it sits`,
    `updating an existing key evicts the tail`,
    `the first key inserted is the one evicted`,
  ],
};

const josephusRingProfile: FamilyProfile = {
  label: 'elimination-ring signal',
  invariant: ({ title }) =>
    `${title}: the ring holds exactly the players not yet eliminated, and each round walks the cursor to the node just before the next victim before splicing it out.`,
  guardrail: ({ title }) =>
    `${title}: step over k-1 survivors rather than k slots, and splice around the victim so the ring stays closed.`,
  progress: ({ title }) => `Each round in ${title} removes exactly one player from the ring`,
  misconceptions: () => [
    `counting restarts from the original head every round`,
    `an eliminated node stays reachable from the ring`,
    `the ring can be walked as a straight list after it wraps`,
  ],
};

const circularInsertProfile: FamilyProfile = {
  label: 'sorted-ring insertion signal',
  invariant: ({ title }) =>
    `${title}: the ring is sorted in one wrap, so at most one adjacent pair descends from the maximum to the minimum — a ring of equal values has none.`,
  guardrail: ({ title }) =>
    `${title}: accept either a normal ascending gap or that wraparound gap, and after a full cycle with no gap insert beside any node.`,
  progress: ({ title }) => `Each step in ${title} advances the cursor one node toward a legal gap`,
  misconceptions: () => [
    `only a normal ascending gap can host the new value`,
    `a ring of equal values has no legal insertion point`,
    `the scan may stop before checking the pair that closes the ring`,
  ],
};

const countedDeletionWalkProfile: FamilyProfile = {
  label: 'counted-walk deletion signal',
  invariant: ({ title }) =>
    `${title}: the counter says how far the cursor has walked since the last deletion, and every node still in the list has both of its links intact.`,
  guardrail: ({ title }) =>
    `${title}: rewrite the forward and backward links together, reset the counter at each deletion, and handle a removed head or tail.`,
  progress: ({ title }) =>
    `Each step in ${title} advances the cursor, and every kth step removes one node`,
  misconceptions: () => [
    `only the forward link needs rewriting to remove a node`,
    `the count should skip over the nodes already removed`,
    `removing the head leaves the list head unchanged`,
  ],
};

const anagramLedgerProfile: FamilyProfile = {
  label: 'letter-ledger signal',
  invariant: ({ title }) =>
    `${title}: one counter per character carries the first string's tally minus the second's, so the two match exactly when every counter has come back to zero.`,
  guardrail: ({ title }) =>
    `${title}: compare the lengths first, and read the verdict off the finished ledger — a counter is free to pass through negative on the way.`,
  progress: ({ title }) => `Each character read in ${title} moves exactly one counter`,
  misconceptions: () => [
    `sharing the same set of characters is enough to match`,
    `a leftover positive count still means the strings match`,
    `the order the characters appear in changes the verdict`,
  ],
};

const coverageLedgerProfile: FamilyProfile = {
  label: 'letter-coverage signal',
  invariant: ({ title }) =>
    `${title}: every counter holds how many of that character the source banked minus what the demand has spent so far, and none of them has gone below zero.`,
  guardrail: ({ title }) =>
    `${title}: check a counter before spending it — the first demand that cannot be paid is the answer, and leftovers in the source are fine.`,
  progress: ({ title }) => `Each demanded character in ${title} spends one counter`,
  misconceptions: () => [
    `leftover characters in the source make the demand unmeetable`,
    `a counter may be spent below zero and corrected afterwards`,
    `the order the characters appear in changes the verdict`,
  ],
};

const subsetWordLedgerProfile: FamilyProfile = {
  label: 'per-word containment signal',
  invariant: ({ title }) =>
    `${title}: the text's ledger is never spent — each word is weighed against the full tally on its own, so a character one word uses is still there for the next.`,
  guardrail: ({ title }) =>
    `${title}: weigh each word against a fresh copy of the tally, and let a word that overdraws one character disqualify only itself.`,
  progress: ({ title }) => `Each word in ${title} is weighed against the text's tally once`,
  misconceptions: () => [
    `a character spent by one word is used up for the words after it`,
    `a word qualifies as soon as every one of its characters appears in the text`,
    `the first word that overdraws ends the whole scan`,
  ],
};

const countBucketProfile: FamilyProfile = {
  label: 'count-bucket signal',
  invariant: ({ title }) =>
    `${title}: a value sits in the bucket numbered by its own total count, so the buckets are already ordered by frequency.`,
  guardrail: ({ title }) =>
    `${title}: read the buckets from the highest count downward and stop as soon as k values are collected.`,
  progress: ({ title }) =>
    `Each bucket read in ${title} collects every value sharing one frequency`,
  misconceptions: () => [
    `the values inside one bucket still need sorting among themselves`,
    `the counts must be fully sorted before they can be ranked`,
    `the bucket index is the value rather than its count`,
  ],
};

const inorderThreadProfile: FamilyProfile = {
  label: 'in-order threading signal',
  invariant: ({ title }) =>
    `${title}: every node visited so far is already linked to its in-order predecessor, and the saved pointer names the largest one yet seen.`,
  guardrail: ({ title }) =>
    `${title}: link each node to the saved predecessor before recursing right, and close the first node to the last only once the walk ends.`,
  progress: ({ title }) => `Each visit in ${title} links exactly one node into the growing chain`,
  misconceptions: () => [
    `the tree must be flattened into an array before any linking`,
    `a node can be linked before its left subtree is walked`,
    `the two ends can be joined as soon as the first node is found`,
  ],
};

const postOrderTopoProfile: FamilyProfile = {
  label: 'post-order dependency signal',
  invariant: ({ title }) =>
    `${title}: a node is pushed only after every node it points at, so the stack reads as reverse topological order.`,
  guardrail: ({ title }) =>
    `${title}: a direct edge does not skip the longer path, and a node with no edges still needs its own DFS.`,
  progress: ({ title }) => `Each finished recursion in ${title} pushes exactly one node`,
  misconceptions: () => [
    `a node is pushed the moment it is entered`,
    `the finish stack is already the answer`,
    `a node with no edges can be left out`,
  ],
};

const operandStackProfile: FamilyProfile = {
  label: 'operand-stack signal',
  invariant: ({ title }) =>
    `${title}: the stack holds only finished values, so every operator finds its operands already on top.`,
  guardrail: ({ title }) =>
    `${title}: pop the operand the scan reached last as the one nearest the operator — right-hand first scanning postfix left to right, left-hand first scanning prefix right to left — and require exactly one value left when the tape ends.`,
  progress: ({ title }) => `Each token in ${title} pushes one value or replaces two with one`,
  misconceptions: () => [
    `the two operands may be popped in either order`,
    `an operator can be applied as soon as it is read, before both operands are on the stack`,
    `a second value left on the stack still means a valid expression`,
  ],
};

const survivorScanProfile: FamilyProfile = {
  label: 'survivor-scan signal',
  invariant: ({ title }) =>
    `${title}: the entries kept so far are exactly those no later entry has blocked, and the running maximum is the tallest seen from that side.`,
  guardrail: ({ title }) =>
    `${title}: keep an entry only when it is strictly past the running maximum, and put the collected indices back into ascending order before returning them.`,
  progress: ({ title }) => `Each entry in ${title} either raises the running maximum or is blocked`,
  misconceptions: () => [
    `a blocked entry can come back into view later`,
    `an equal height leaves both entries with a view`,
    `a comparison sort is needed to put the survivors into index order`,
  ],
};

const partitionPlacementProfile: FamilyProfile = {
  label: 'partition-placement signal',
  invariant: ({ title }) =>
    `${title}: every pivot already placed sits at its final index, and each side holds only values that belong on that side.`,
  guardrail: ({ title }) =>
    `${title}: place one pivot per partition and recurse into the two sides around it, never back over the pivot itself.`,
  progress: ({ title }) => `Each partition in ${title} places exactly one pivot for good`,
  misconceptions: () => [
    `a placed pivot must be revisited once its side is sorted`,
    `one partition leaves both sides internally ordered`,
    `the pivot has to be the median for its placement to be final`,
  ],
};

const cycleDetectionProfile: FamilyProfile = {
  label: 'cycle-walker signal',
  invariant: ({ title }) =>
    `${title}: the slow walker follows one link while the fast walker follows two, so inside a cycle the gap between them closes by one every round.`,
  guardrail: ({ title }) =>
    `${title}: check every link the fast walker needs before following it — running off the end is the proof there is no cycle, and a meeting is the proof there is one.`,
  progress: ({ title }) => `Each round in ${title} moves both walkers toward a meeting or the end`,
  misconceptions: () => [
    `the walkers should advance at the same speed`,
    `the walkers must meet at the first node of the cycle`,
    `a cycle can be ruled out before the fast walker reaches the end`,
  ],
};

const heapOperationsProfile: FamilyProfile = {
  label: 'min-heap sift signal',
  invariant: ({ title }) =>
    `${title}: the root is the minimum, and every parent stays ≤ both children.`,
  guardrail: ({ title }) =>
    `${title}: after extract, sift down toward the smaller child — the first child that is smaller can still sit above an even smaller sibling.`,
  progress: ({ title }) => `Each insert or extract in ${title} restores order along one path`,
  misconceptions: () => [
    `insert sifts down and extract sifts up`,
    `a min-heap swaps with the larger child`,
    `the array must be fully sorted after every insert`,
  ],
};

const intervalSchedulingProfile: FamilyProfile = {
  label: 'earliest-finish signal',
  invariant: ({ title }) =>
    `${title}: the kept set ends as early as possible, and the next interval is kept only when its start reaches that end.`,
  guardrail: ({ title }) =>
    `${title}: sort by finish time, because an earliest-start pick can block two shorter jobs.`,
  progress: ({ title }) =>
    `Each accepted interval in ${title} moves the last end forward or keeps a zero-length end`,
  misconceptions: () => [
    `the earliest start is optimal`,
    `a shared endpoint is an overlap`,
    `a rejected interval can be repaired later`,
  ],
};

const fileLineIteratorProfile: FamilyProfile = {
  label: 'parked-line signal',
  invariant: ({ title }) =>
    `${title}: a parked line has been scanned and not yet returned, and asking hasNext again must not scan past it.`,
  guardrail: ({ title }) =>
    `${title}: a blank middle line is real, a trailing newline adds no extra line, and next clears the park.`,
  progress: ({ title }) => `Each line in ${title} is scanned once`,
  misconceptions: () => [
    `hasNext yields the line`,
    `a second hasNext scans past the parked line`,
    `a trailing newline is an extra empty line`,
  ],
};

const editDistanceProfile: FamilyProfile = {
  label: 'edit-cell signal',
  invariant: ({ title }) =>
    `${title}: dp[i][j] is the cheapest edit of those two prefixes, and every cell above it and to its left is already final.`,
  guardrail: ({ title }) =>
    `${title}: a match copies the diagonal, a mismatch adds 1 to the cheapest of up, left, and diagonal, and an empty prefix is the border.`,
  progress: ({ title }) => `Each cell in ${title} is written once`,
  misconceptions: () => [
    `a matching letter still costs a replace`,
    `the cheapest neighbor is the answer without adding 1`,
    `an empty source needs no inserts`,
  ],
};

const climbingStairsProfile: FamilyProfile = {
  label: 'two-below signal',
  invariant: ({ title }) =>
    `${title}: every filled cell is the number of ways to reach that step, built only from the two steps below.`,
  guardrail: ({ title }) =>
    `${title}: n of 1 or 2 returns n, and every later count adds only the last two values.`,
  progress: ({ title }) => `Each step in ${title} fills one new count`,
  misconceptions: () => [
    `a step copies the count from one below`,
    `one stair is the sum of a missing cell`,
    `every earlier step can still be a jump`,
  ],
};

const lisTailsProfile: FamilyProfile = {
  label: 'smallest-tail signal',
  invariant: ({ title }) =>
    `${title}: tails[k] is the smallest ending value found for an increasing subsequence of length k + 1.`,
  guardrail: ({ title }) =>
    `${title}: binary-search the first tail at least as large as the new value, replace it or append, and return the tails length.`,
  progress: ({ title }) => `Each value in ${title} updates one tail position`,
  misconceptions: () => [
    `the tails array itself must be a subsequence of the input`,
    `a larger tail is better for extending a subsequence later`,
    `equal values extend a strictly increasing subsequence`,
  ],
};

const equalSizePartitionProfile: FamilyProfile = {
  label: 'equal-size half-join signal',
  invariant: ({ title }) =>
    `${title}: every compared pair of subset sums selects exactly half the input values in total.`,
  guardrail: ({ title }) =>
    `${title}: group each half's subset sums by chosen count, search only the complementary count, and compare sums on both sides of the half-total target.`,
  progress: ({ title }) => `Each left subset in ${title} checks its closest legal right partners`,
  misconceptions: () => [
    `the subset closest to half the total may use any number of values`,
    `a right subset of the wrong size is still a legal partner`,
    `one side of the insertion point is always the closest sum`,
  ],
};

const validParenthesesSpanProfile: FamilyProfile = {
  label: 'unmatched-index signal',
  invariant: ({ title }) =>
    `${title}: the stack keeps the last unmatched closing index as a base and the unmatched opening indices above it.`,
  guardrail: ({ title }) =>
    `${title}: on a closing bracket pop once; if empty, push its index as the new base, otherwise measure the span from the new top.`,
  progress: ({ title }) => `Each character in ${title} updates the stack or the longest span`,
  misconceptions: () => [
    `an unmatched closing bracket can be ignored without changing the base`,
    `the popped opening index is the left boundary of the whole valid span`,
    `counting matched pairs anywhere proves a contiguous valid substring`,
  ],
};

const raceCarStateProfile: FamilyProfile = {
  label: 'position-and-speed BFS signal',
  invariant: ({ title }) =>
    `${title}: the first BFS discovery of each (position, speed) pair uses the fewest instructions for that complete state.`,
  guardrail: ({ title }) =>
    `${title}: accelerate to (position + speed, 2 * speed), reverse to speed -1 from forward or +1 from backward without moving, and mark the pair on enqueue.`,
  progress: ({ title }) => `Each BFS layer in ${title} tries one more instruction`,
  misconceptions: () => [
    `position alone identifies a complete search state`,
    `reverse negates the old speed or moves the car`,
    `the first route found by depth-first search uses the fewest instructions`,
  ],
};

const rangeSum2DProfile: FamilyProfile = {
  label: 'rectangle-prefix signal',
  invariant: ({ title }) =>
    `${title}: prefix[r + 1][c + 1] stores the sum from the origin through cell (r, c).`,
  guardrail: ({ title }) =>
    `${title}: add a zero top row and left column, then query by total minus top minus left plus their overlap.`,
  progress: ({ title }) => `Each cell in ${title} extends the cumulative rectangle`,
  misconceptions: () => [
    `subtracting the top and left strips does not remove their overlap twice`,
    `a query can use inclusive coordinates without shifting prefix indices`,
    `a single row prefix answers arbitrary rectangles`,
  ],
};

const sentenceScreenProfile: FamilyProfile = {
  label: 'circular-sentence offset signal',
  invariant: ({ title }) =>
    `${title}: the cumulative offset points to the next word in the repeated sentence, including separators skipped at row ends.`,
  guardrail: ({ title }) =>
    `${title}: advance one row's columns, then skip a space or backtrack to the previous space so no word is split.`,
  progress: ({ title }) => `Each row in ${title} settles one circular offset`,
  misconceptions: () => [
    `a word may continue from the end of one row onto the next`,
    `the raw column limit is always a valid word boundary`,
    `the final offset counts sentences without dividing by the cycle length`,
  ],
};

const binarySearchProfile: FamilyProfile = {
  label: 'halved-window signal',
  invariant: ({ title }) =>
    `${title}: everything left of lo is smaller than the target, and everything right of hi is larger.`,
  guardrail: ({ title }) =>
    `${title}: set lo to mid + 1 or hi to mid - 1, and return -1 once lo passes hi.`,
  progress: ({ title }) => `Each probe in ${title} drops at least half the window`,
  misconceptions: () => [
    `a smaller middle should keep the left half`,
    `hi should stay on mid, so a miss can loop`,
    `an empty window means a cell was skipped`,
  ],
};

function exactMechanicProfile(
  label: string,
  invariant: string,
  guardrail: string,
  progress: string,
  misconceptions: readonly [string, string, string],
): FamilyProfile {
  return {
    label,
    invariant: ({ title }) => `${title}: ${invariant}`,
    guardrail: ({ title }) => `${title}: ${guardrail}`,
    progress: () => progress,
    misconceptions: () => misconceptions,
  };
}

const recursiveBinarySearchProfile = exactMechanicProfile(
  'inclusive recursive-window signal',
  'the target, if present, remains inside the inclusive [lo, hi] passed to this call.',
  'check the middle even when lo = hi; return -1 only once lo > hi, and recurse into only the surviving half.',
  'Each recursive call shrinks the inclusive search interval',
  [
    'a one-cell interval is already empty',
    'both halves should be searched after one comparison',
    'the middle stays in the next call after a miss',
  ],
);

const rotatedSearchProfile = exactMechanicProfile(
  'sorted-half signal',
  'with distinct values, at least one half around mid is sorted, and the target remains in the active interval.',
  'identify the sorted half first, test whether the target lies in that half’s endpoints, then discard only the half that cannot contain it.',
  'Each comparison removes at least one impossible half',
  [
    'the entire rotated array is globally sorted',
    'target versus middle alone tells which half is valid',
    'the sorted half should always be kept without checking the target range',
  ],
);

const ribbonCutProfile = exactMechanicProfile(
  'monotone cut-count signal',
  'for candidate length L, sum floor(ribbon/L) never increases as L grows; any positive saved answer is feasible.',
  'keep k as the required piece count, never test L = 0, search longer after at least k pieces and shorter otherwise.',
  'Each candidate length removes one half of the answer range',
  [
    'k is the candidate piece length rather than the required count',
    'a longer cut can produce more full pieces',
    'the first infeasible length is the maximum feasible answer',
  ],
);

const nextLetterProfile = exactMechanicProfile(
  'first-greater letter signal',
  'any saved candidate is greater than the target, and any smaller valid letter must lie to its left.',
  'on a letter strictly greater than target, save it and search left; otherwise search right, wrapping to the first letter if none qualifies.',
  'Each probe shrinks the remaining letter interval',
  [
    'a letter equal to the target is an acceptable answer',
    'the first greater letter seen can be returned without searching left',
    'no greater letter means there is no wraparound answer',
  ],
);

const quickselectProfile = exactMechanicProfile(
  'pivot-rank signal',
  'after partition, the pivot is at its final sorted rank; values left are smaller and values right are at least as large.',
  'target zero-based index n - k, then recurse only into the partition containing that index; the other side need not be sorted.',
  'Each partition settles one pivot rank and narrows the active side',
  [
    'the left and right partitions must each be fully sorted',
    'k is directly the zero-based target index for kth largest',
    'both sides need recursion after the pivot lands',
  ],
);

const rightIntervalProfile = exactMechanicProfile(
  'last-below start signal',
  'any saved nonnegative position is the greatest inspected start below this interval’s end; at termination its next slot is the first eligible right interval.',
  'sort starts with original indices, search right after start < end, then return the next original index or -1 when no next slot exists.',
  'Each start comparison shrinks the remaining search range',
  [
    'the last start below the end is itself the right interval',
    'sorting starts preserves original answer indices without a mapping',
    'a start equal to the end is too early to qualify',
  ],
);

const missingApProfile = exactMechanicProfile(
  'first progression mismatch signal',
  'positions before lo match a[0] + index * difference; the first mismatching position is still possible at or after lo.',
  'derive the common difference with n observed values and one missing interior term, compare mid to its expected value, and return a[0] + lo * difference.',
  'Each probe discards a matching prefix or a mismatching suffix',
  [
    'the observed endpoint gap should be divided by n - 1',
    'a mismatching midpoint proves the missing term is to its right',
    'the value at the first mismatch is the missing value',
  ],
);

const gaussMissingProfile = exactMechanicProfile(
  'full-minus-observed signal',
  'the remainder equals the sum of every expected value not yet subtracted from 0 through n.',
  'start with n * (n + 1) / 2 and subtract each observed value exactly once; the final remainder is the missing number.',
  'Each observed value is subtracted once from the remainder',
  [
    'the complete range stops at n - 1',
    'the array length is the largest supplied value rather than n',
    'a missing zero cannot be represented by the remainder',
  ],
);

const boundsSearchProfile = exactMechanicProfile(
  'two-boundaries signal',
  'the lower search seeks the first value at least target; the upper search seeks the first value greater than target.',
  'return [-1,-1] if lower is absent or mismatched; otherwise return [lower, upper - 1], allowing upper to equal array length.',
  'Each of the two bound searches halves its active interval',
  [
    'one match is enough to know both endpoints of a duplicate run',
    'upper bound cannot be one past the array end',
    'the last target index is upper rather than upper - 1',
  ],
);

const peakSlopeProfile = exactMechanicProfile(
  'local-slope signal',
  'the active interval contains at least one local peak, even though the whole input is not sorted.',
  'compare nums[mid] with nums[mid + 1]; on a descent keep mid in the left half, otherwise move lo to mid + 1.',
  'Each slope comparison removes a half while retaining a peak',
  [
    'a peak must be the global maximum',
    'a downward slope requires searching only to the right',
    'the array must be sorted before halving is valid',
  ],
);

const leftmostOneProfile = exactMechanicProfile(
  'top-right staircase signal',
  'the recorded column is the leftmost 1 seen so far; every discarded row prefix or column suffix cannot improve it.',
  'start at the top-right; move left and record the column on 1, move down on 0, then return -1 if no 1 was seen.',
  'Each move leaves one row or one column behind',
  [
    'a 1 means move right toward a better column',
    'a 0 means keep checking farther left in the same sorted row',
    'every matrix cell must be scanned independently',
  ],
);

const sortedSquaresProfile = exactMechanicProfile(
  'outer-absolute-value signal',
  'the output cells to the right of the write pointer contain the largest squares from already consumed input ends.',
  'compare absolute values at both input ends, write the larger square into the rightmost empty output cell, and process the middle when pointers meet.',
  'Each write consumes exactly one input end',
  [
    'signed comparison identifies the larger square',
    'the largest square belongs in the leftmost empty output cell',
    'the meeting cell is already processed and can be skipped',
  ],
);

const threeSumProfile: FamilyProfile = {
  label: 'anchor-pair signal',
  invariant: ({ title }) =>
    `${title}: for this anchor, every value left of the left pointer is too small to pair with the right, and every value right of the right pointer is too big to pair with the left.`,
  guardrail: ({ title }) =>
    `${title}: skip a repeated anchor and a repeated pointer value, and stop the pair when the pointers meet.`,
  progress: ({ title }) => `Each step in ${title} moves at least one pointer inward`,
  misconceptions: () => [
    `a short sum should pull the right pointer in`,
    `a repeated value should be recorded again`,
    `the index where the pointers meet can be used twice`,
  ],
};

const parenthesesProfile: FamilyProfile = {
  label: 'bracket-match signal',
  invariant: ({ title }) =>
    `${title}: the stack holds unmatched opens, newest on top, and every closer so far matched the open that was on top.`,
  guardrail: ({ title }) =>
    `${title}: a closer with an empty or mismatched top is invalid, and a leftover open at the end is invalid too.`,
  progress: ({ title }) => `Each character in ${title} is pushed or rejected once`,
  misconceptions: () => [
    `any closer can close the newest open`,
    `equal open and close counts make the string valid`,
    `the oldest open has to close before the newest one`,
  ],
};

const palindromeProfile: FamilyProfile = {
  label: 'mirrored-letter signal',
  invariant: ({ title }) =>
    `${title}: every letter or digit outside the pointers already matched its partner, and anything skipped was not a letter or digit.`,
  guardrail: ({ title }) =>
    `${title}: skip a symbol before comparing, lowercase both sides, and treat a digit as content.`,
  progress: ({ title }) => `Each step in ${title} drops at least one end`,
  misconceptions: () => [
    `a symbol has to mirror the symbol on the other end`,
    `uppercase and lowercase are different letters`,
    `a digit is junk and should be skipped`,
  ],
};

const twoSumSortedProfile: FamilyProfile = {
  label: 'inward-sum signal',
  invariant: ({ title }) =>
    `${title}: every value left of the left pointer is too small to pair with anything still in range, and every value right of the right pointer is too big.`,
  guardrail: ({ title }) =>
    `${title}: a short sum moves only the left pointer, a long sum moves only the right, and the walk stops when the pointers meet.`,
  progress: ({ title }) => `Each step in ${title} discards one end`,
  misconceptions: () => [
    `a short sum should pull the right pointer in`,
    `the answer is the 0-based indexes`,
    `one index can be both numbers once the pointers meet`,
  ],
};

const treeTraversalProfile: FamilyProfile = {
  label: 'visit-slot signal',
  invariant: ({ title }) =>
    `${title}: each node is appended once, and only in the slot its order names — before its children, between them, after them, or when it is dequeued.`,
  guardrail: ({ title }) =>
    `${title}: a missing child returns immediately, and level order dequeues from the front after enqueueing left then right.`,
  progress: ({ title }) => `Each node in ${title} is appended once`,
  misconceptions: () => [
    `recording the node on arrival is inorder`,
    `a stack drains a level in the same order a queue does`,
    `a missing child is appended as null`,
  ],
};

const spiralMatrixProfile: FamilyProfile = {
  label: 'four-bound peel',
  invariant: ({ title }) =>
    `${title}: every cell outside the open rectangle is already in the result, exactly once.`,
  guardrail: ({ title }) =>
    `${title}: after a side, if the opposite bounds have crossed, skip that side — those cells were already taken.`,
  progress: ({ title }) => `Each lap in ${title} shrinks the open rectangle by one ring`,
  misconceptions: () => [
    `the bottom row still runs after top has passed bot`,
    `a visited matrix is required, because the bounds can overlap a taken cell`,
    `the left column still runs after left has passed right`,
  ],
};

const sortedMatrixProfile: FamilyProfile = {
  label: 'staircase signal',
  invariant: ({ title }) =>
    `${title}: every cell above the cursor is too small to be the key, and every cell to its right is too big.`,
  guardrail: ({ title }) =>
    `${title}: a bigger cell eliminates the rest of the column, so step left; a smaller cell eliminates the rest of the row, so step down.`,
  progress: ({ title }) => `Each comparison in ${title} drops one row or one column`,
  misconceptions: () => [
    `a value bigger than the key should step down`,
    `the walk starts at the top-left, where both neighbors are larger`,
    `each row needs its own binary search`,
  ],
};

const reverseListProfile: FamilyProfile = {
  label: 'pointer-flip signal',
  invariant: ({ title }) =>
    `${title}: nodes already visited point backward, and the saved next still reaches the unvisited suffix.`,
  guardrail: ({ title }) =>
    `${title}: save curr.next before writing prev into it — that old next is the only path into the rest.`,
  progress: ({ title }) => `Each step in ${title} flips one link`,
  misconceptions: () => [
    `flipping curr.next before saving it loses the rest of the list`,
    `the original head is still the head after the walk`,
    `the reversed prefix needs a second list of nodes`,
  ],
};

const trieMethodsProfile: FamilyProfile = {
  label: 'isEnd signal',
  invariant: ({ title }) =>
    `${title}: the node you stand on is the prefix consumed so far, and isEnd is set only if that exact word was inserted.`,
  guardrail: ({ title }) =>
    `${title}: a finished walk is a word only when isEnd is set — a missing edge fails immediately and must not create a node.`,
  progress: ({ title }) => `Each character in ${title} walks or creates one edge`,
  misconceptions: () => [
    `a path that exists means the word was inserted`,
    `search creates the missing edge the way insert does`,
    `"app" and "apple" need two separate copies of the shared prefix`,
  ],
};

const departmentTopThreeProfile: FamilyProfile = {
  label: 'dense-rank signal',
  invariant: ({ title }) =>
    `${title}: rank restarts inside each department, and equal salaries share one rank with no gap after them.`,
  guardrail: ({ title }) =>
    `${title}: partition by department before ranking, and keep both people on a tie — ROW_NUMBER would keep only one.`,
  progress: ({ title }) => `Each department in ${title} assigns its own dense ranks`,
  misconceptions: () => [
    `ROW_NUMBER splits a tie, so only one of two equal salaries stays`,
    `the rank continues across departments instead of restarting`,
    `RANK leaves a gap, so a tie for first makes the next salary third`,
  ],
};

const frequencyCountProfile: FamilyProfile = {
  label: 'frequency-count signal',
  invariant: ({ title }) =>
    `${title}: after index i, counts[x] equals how many times x appears in the prefix already scanned.`,
  guardrail: ({ title }) =>
    `${title}: add 1 to the current count — assigning 1, or skipping a seen key, drops a repeat.`,
  progress: ({ title }) => `Each value in ${title} increments its key once`,
  misconceptions: () => [
    `writing 1 over a repeat drops the earlier sightings`,
    `a seen key should be skipped instead of bumped`,
    `an array indexed by the value can hold negatives`,
  ],
};

const allBuildingsProfile: FamilyProfile = {
  label: 'per-building BFS distance signal',
  invariant: ({ title }) =>
    `${title}: each empty cell's sum and reach count include exactly the buildings whose BFS has reached it.`,
  guardrail: ({ title }) =>
    `${title}: start a fresh visited set for each building, walk only empty cells, and accept a cell only after every building reaches it.`,
  progress: ({ title }) => `Each building's BFS in ${title} finishes one distance contribution`,
  misconceptions: () => [
    `a cell reached by only some buildings can be the final answer`,
    `one shared visited set works across every building's BFS`,
    `the route may pass through an obstacle or another building`,
  ],
};

const floydWarshallProfile: FamilyProfile = {
  label: 'intermediate-city DP signal',
  invariant: ({ title }) =>
    `${title}: after city k, dist[i][j] is shortest among paths using only processed cities as intermediates.`,
  guardrail: ({ title }) =>
    `${title}: initialize direct roads and zero diagonals, then keep the intermediate-city loop outside the two endpoint loops.`,
  progress: ({ title }) => `Each outer step in ${title} allows one more intermediate city`,
  misconceptions: () => [
    `a direct road must be the shortest route between its endpoints`,
    `one source's shortest-path search fills every ordered city pair`,
    `an endpoint loop can replace the outer intermediate-city stage`,
  ],
};

const risingWaterProfile: FamilyProfile = {
  label: 'minimum bottleneck route signal',
  invariant: ({ title }) =>
    `${title}: a route's cost is its highest elevation, and the heap holds the best bottleneck found for each pending cell.`,
  guardrail: ({ title }) =>
    `${title}: relax a neighbor with max(current bottleneck, neighbor elevation) and ignore stale heap entries.`,
  progress: ({ title }) => `Each valid heap pop in ${title} fixes one minimum bottleneck`,
  misconceptions: () => [
    `summing cell heights gives the earliest time to reach the goal`,
    `a lower final cell can erase a higher elevation already crossed`,
    `the first route seen before heap settlement must be optimal`,
  ],
};

const networkRankProfile: FamilyProfile = {
  label: 'distinct-road rank signal',
  invariant: ({ title }) =>
    `${title}: the best rank comes from a checked pair's distinct incident roads.`,
  guardrail: ({ title }) =>
    `${title}: check every pair of different cities and subtract one when their shared road was counted twice.`,
  progress: ({ title }) => `Each city pair in ${title} contributes one exact rank candidate`,
  misconceptions: () => [
    `only directly connected city pairs may be considered`,
    `the road joining a pair counts twice in their network rank`,
    `the two highest degrees always determine the best pair without checking ties`,
  ],
};

const nodeSequenceScoreProfile: FamilyProfile = {
  label: 'four-distinct-node score signal',
  invariant: ({ title }) =>
    `${title}: every scored sequence has four distinct nodes joined by three real edges.`,
  guardrail: ({ title }) =>
    `${title}: inspect each middle edge and try top-three neighbors at both ends, rejecting repeated nodes.`,
  progress: ({ title }) => `Each middle-edge candidate in ${title} updates the best valid score`,
  misconceptions: () => [
    `a high-scoring sequence may reuse one of its four nodes`,
    `one top neighbor per endpoint is enough despite collisions`,
    `node scores alone prove the three required edges exist`,
  ],
};

const criticalConnectionsProfile: FamilyProfile = {
  label: 'discovery-and-low-link signal',
  invariant: ({ title }) =>
    `${title}: low[u] records the earliest discovery time reachable from u's DFS subtree through a back edge.`,
  guardrail: ({ title }) =>
    `${title}: ignore the DFS parent edge, update low values after each child, and mark (u,v) critical only when low[v] > disc[u].`,
  progress: ({ title }) => `Each completed DFS child in ${title} settles one bridge test`,
  misconceptions: () => [
    `an edge is critical whenever its child was first discovered there`,
    `the DFS parent edge is a back edge to use in low[u]`,
    `low[v] equal to disc[u] still proves the edge is a bridge`,
  ],
};

const fixedWindowSumProfile = exactMechanicProfile(
  'fixed-width sum signal',
  'the running sum equals exactly the values inside the current width-k window.',
  'record a candidate only at width k; then subtract the leaving value and add the entering value once each.',
  'Each slide settles one more width-k window without recounting it',
  [
    'the leaving value can remain in the next window sum',
    'a shorter-than-k prefix is already a complete candidate',
    'each window must be recomputed from zero',
  ],
);

const equalSumDiceProfile = exactMechanicProfile(
  'largest-gain gap signal',
  'the remaining sum gap equals the original gap minus the gains already spent.',
  'check length feasibility first; then take the largest available legal gain until the gap is closed.',
  'Each operation spends one gain and strictly shrinks the positive gap',
  [
    'the largest die face always offers the largest useful gain',
    'a length-infeasible pair can be fixed by enough edits',
    'a smaller gain should be spent before an available larger gain',
  ],
);

const maxChunksProfile = exactMechanicProfile(
  'chunk-maximum stack signal',
  'each stack entry is the maximum of one surviving sortable chunk in the scanned prefix.',
  'when a new value is smaller than the top, merge larger chunks while preserving their largest maximum; equal values may form separate chunks.',
  'Each input value is placed into a chunk and each popped chunk is merged once',
  [
    'a smaller arriving value can always begin a new chunk',
    'the maximum of popped chunks can be discarded during a merge',
    'equal adjacent values must merge into one chunk',
  ],
);

const uniqueFrequenciesProfile = exactMechanicProfile(
  'distinct-frequency decrement signal',
  'every positive frequency already accepted into the used set is distinct.',
  'decrement a colliding frequency until it is unused or zero, counting each decrement as one deletion.',
  'Each decrement removes one character and each accepted count adds one distinct frequency',
  [
    'two letters may keep the same positive frequency',
    'a frequency may be increased to avoid a collision',
    'a count reduced to zero must still occupy the used-frequency set',
  ],
);

const collatzPowerProfile = exactMechanicProfile(
  'memoized Collatz rank signal',
  'power(1) is zero and each cached power(x) is one plus the power of its next Collatz value.',
  'sort the inclusive range by (power, value) and select the one-based k-th item, breaking equal-power ties by value.',
  'Each new Collatz chain reaches a cached value or one before its powers are memoized',
  [
    'equal-power values can appear in either order',
    'k is a zero-based array index',
    'the number of steps from one to one is one',
  ],
);

const weakCharactersProfile = exactMechanicProfile(
  'descending-attack defense sweep signal',
  'the running maximum defense comes from characters already scanned in descending attack order.',
  'sort equal-attack characters by defense ascending; mark a character weak only when its defense is below the running maximum from a strictly higher attack.',
  'Each scanned character settles one weak verdict and updates the maximum defense',
  [
    'higher defense alone makes a character weak',
    'equal-attack characters may dominate each other',
    'the running defense maximum should reset for every character',
  ],
);

const closestPointsProfile = exactMechanicProfile(
  'squared-distance rank signal',
  'the first k positions after ordering by x²+y² hold the k closest input points.',
  'compare squared Euclidean distances without a square root and keep the original point coordinates with each score.',
  'Each ordered point settles one more distance rank',
  [
    'Manhattan distance gives the same ranking as squared Euclidean distance',
    'a point can be selected by comparing only its x coordinate',
    'k means keep points starting after index k',
  ],
);

const kthLargestProfile = exactMechanicProfile(
  'quickselect target-index signal',
  'a landed pivot is at its final order statistic, with smaller-or-equal values on its left.',
  'target zero-based index n−k and narrow only the side that can contain it; repeated values still occupy separate ranks.',
  'Each partition discards the side that cannot contain the target index',
  [
    'the k-th largest is stored at zero-based index k',
    'equal values count as one rank regardless of multiplicity',
    'both sides must be partitioned after a pivot lands away from the target',
  ],
);

const popularCostProfile = exactMechanicProfile(
  'cost-frequency collection signal',
  'the count for each cost equals the number of processed books with that cost.',
  'find a maximum-frequency cost, then make a second pass to collect every original book ID at that cost.',
  'Each book contributes one count and is considered once for output',
  [
    'the highest numeric price is necessarily most popular',
    'only one book may be returned for the winning cost',
    'the frequency count may be reset before collecting IDs',
  ],
);

const topKFrequencyProfile = exactMechanicProfile(
  'frequency-bucket rank signal',
  'a value lives in the bucket indexed by its total frequency.',
  'count values first, then scan buckets from highest count downward and stop after k distinct values.',
  'Each selected distinct value moves the result one step toward k',
  [
    'k counts occurrences rather than distinct output values',
    'the count-one bucket must be scanned after k values are collected',
    'input order already ranks values by frequency',
  ],
);

const tweetWindowTopKProfile = exactMechanicProfile(
  'time-filtered word-rank signal',
  'word counts summarize only events whose timestamps are inside the active inclusive window and no event in the future.',
  'filter by [now−window, now], count surviving words, then rank by count descending and word ascending for ties.',
  'Each filtered event contributes at most one count before the top-k ranking',
  [
    'a stale event still contributes to its word count',
    'a future event is recent enough to include',
    'equal-count words may be returned in arbitrary order',
  ],
);

const cappedSumThresholdProfile = exactMechanicProfile(
  'monotone capped-sum threshold signal',
  'cappedSum(x) is the sum of min(value,x) over every original array value and never decreases as x rises.',
  'binary search the first cap with cappedSum(x) at least target, then check the previous cap stays below target.',
  'Each probe rules out half the remaining cap range',
  [
    'capping changes the stored input array in place',
    'a smaller cap may have a larger capped sum',
    'the first feasible cap can be returned without checking minimality',
  ],
);

const populationSweepProfile = exactMechanicProfile(
  'birth-death delta sweep signal',
  'the running population after each sorted event equals births so far minus ended lifespans.',
  'add at birth and subtract at death+1 for inclusive lifespans; on an equal peak keep the earliest year.',
  'Each event year settles the population until the next event',
  [
    'a death must be subtracted at the birth year',
    'the latest year tied for the peak replaces the earliest',
    'every calendar year must rescan every person',
  ],
);

const objectKeyProfile = exactMechanicProfile(
  'whole-object lookup signal',
  'a grade lookup succeeds only when both ID and Name fields match the stored key.',
  'build the map from grade rows, then walk students in list order and emit only complete-key matches.',
  'Each student makes one complete-key lookup',
  [
    'sharing an ID is enough to match a different Name',
    'grade rows absent from the student list must be emitted',
    'a missing grade should become a zero grade output row',
  ],
);

const contactUnionProfile = exactMechanicProfile(
  'shared-email component signal',
  'contacts sharing any email have the same union-find root after all email links are processed.',
  'map each seen email to an owner, union contacts on a repeated email, then emit one canonical record per root.',
  'Each email occurrence either records its first owner or merges one component link',
  [
    'contacts with different IDs cannot be the same person',
    'only identical full email lists should be merged',
    'every input contact must still appear in the deduplicated output',
  ],
);

const pairChainProfile = exactMechanicProfile(
  'unpointed-to head signal',
  'the chain head is the source key absent from the destination set.',
  'build source→destination links, find the unique head, and walk each link once to reconstruct the route.',
  'Each map lookup advances to the next unused pair',
  [
    'lexical sorting of individual pairs reconstructs every route',
    'the first input pair must be the chain head',
    'every successor requires rescanning all input pairs',
  ],
);

const longestRepeatedSuffixProfile = exactMechanicProfile(
  'adjacent-suffix LCP signal',
  'the best answer so far is the longest common prefix among adjacent sorted suffix pairs already scanned.',
  'include every suffix, compare neighboring pairs letter by letter, and allow the two occurrences to overlap.',
  'Each adjacent pair advances the LCP scan by one',
  [
    'two occurrences must never overlap',
    'the answer requires two identical whole suffixes',
    'sorting the letters within each suffix preserves the repeated substring',
  ],
);

const uniqueSubstringProfile = exactMechanicProfile(
  'unique-character window signal',
  'the active substring contains no repeated character, and its left edge never moves backward.',
  'when the next character repeats inside the active window, move the left edge past its previous occurrence before recording the new length.',
  'Each character enters once and the left edge only advances',
  [
    'a duplicate outside the active window still invalidates it',
    'a repeated character can remain twice in the measured window',
    'the left edge should return to zero after every repeat',
  ],
);

const bubbleSortProfile = exactMechanicProfile(
  'adjacent-swap suffix signal',
  'after each full pass, the largest remaining value is fixed at the right edge of the unfinished prefix.',
  'compare adjacent values, swap only an inversion, and stop early if an entire pass makes no swap.',
  'Each pass fixes at least one more rightmost value',
  [
    'a pass fixes the smallest value at the left edge',
    'nonadjacent values may be swapped during a bubble pass',
    'a pass without swaps still needs more sorting passes',
  ],
);

const selectionSortProfile = exactMechanicProfile(
  'minimum-selection prefix signal',
  'the sorted prefix contains the smallest values in their final positions; the suffix remains to be scanned.',
  'scan the full unsorted suffix for its minimum, then swap that one minimum into the next prefix slot.',
  'Each selection extends the final sorted prefix by one value',
  [
    'the first smaller value seen is necessarily the suffix minimum',
    'each comparison needs an immediate swap',
    'the already selected prefix must be scanned again',
  ],
);

const insertionSortProfile = exactMechanicProfile(
  'saved-key insertion signal',
  'the prefix before the next key is sorted and contains exactly the original values already processed.',
  'save the key, shift only larger prefix values right, then place the saved key in the gap.',
  'Each insertion grows the sorted prefix by one value',
  [
    'the key may be overwritten before the shifts finish',
    'smaller values should shift right past the key',
    'the unsorted suffix is already in final order',
  ],
);

const mergeSortProfile = exactMechanicProfile(
  'sorted-run merge signal',
  'each source run is sorted, and the merged prefix contains the smallest consumed values in order.',
  'compare only the two current run heads; copy the smaller one, then copy the remainder when one run empties.',
  'Each merge step consumes one source value into the output',
  [
    'unsorted halves can be merged by comparing only their fronts',
    'a consumed value should stay in its source run as another output',
    'the remaining run should be dropped after the other empties',
  ],
);

const heapSortProfile = exactMechanicProfile(
  'heap-prefix sorted-tail signal',
  'the active prefix is a max heap and the growing suffix contains the largest values in final ascending positions.',
  'swap the root with the last active position, shrink the heap boundary, then sift the new root down before extracting again.',
  'Each extraction fixes one more value in the sorted tail',
  [
    'the sorted tail remains in the active heap',
    'the new root is automatically heap-ordered after a swap',
    'a separate priority queue is required to sort the array in place',
  ],
);

const duplicateMissingXorProfile = exactMechanicProfile(
  'XOR partition signal',
  'XOR of the input with 1 through n cancels every correct pair and leaves duplicate XOR missing.',
  'split numbers by a set bit of that XOR, XOR both groups separately, then scan input to identify which result is the duplicate.',
  'Each XOR pass cancels matching values without extra array storage',
  [
    'the two XOR results reveal their duplicate and missing roles without checking input',
    'the same set bit can be ignored when separating the two values',
    'a duplicate cancels with the missing value automatically',
  ],
);

const jumpGameProfile = exactMechanicProfile(
  'farthest-reach signal',
  'reach is the farthest index reachable from positions already scanned, and only reachable positions can extend it.',
  'scan while i ≤ reach, update reach with max(reach, i + nums[i]), and return whether reach reaches the final index.',
  'Each reachable position can only extend or preserve the farthest frontier',
  [
    'a position beyond reach can be used to jump farther',
    'reach should decrease when a shorter jump is seen',
    'every possible jump path must be explored separately',
  ],
);

const maxProductProfile = exactMechanicProfile(
  'dual-product ending-state signal',
  'current high and low are the largest and smallest products of contiguous subarrays ending at this index.',
  'swap their roles on a negative value, then compare the value alone with both extended products and update the global best.',
  'Each new value settles the two ending products for its index',
  [
    'only the largest ending product can matter after a negative value',
    'a zero must be multiplied through instead of allowing a fresh start',
    'the best global product is the same as the current ending maximum',
  ],
);

const stockProfitProfile = exactMechanicProfile(
  'prior-minimum profit signal',
  'the minimum price is from a day already seen, and best profit uses a later sell day.',
  'compare each new sell price against the minimum so far, keep the greatest nonnegative gain, then update the minimum.',
  'Each day settles one possible sell price',
  [
    'the maximum price can be chosen before the minimum buy price',
    'a cheaper buy price should erase an earlier best gain',
    'buying and selling must be enumerated as every pair',
  ],
);

const backwardMergeProfile = exactMechanicProfile(
  'backward-fill merge signal',
  'the already filled suffix of the first array contains the largest merged values in final order.',
  'compare the largest remaining values from both inputs, write the larger at the last vacant slot, and copy remaining second-array values.',
  'Each backward write fills one final position without overwriting unread input',
  [
    'filling from the front cannot overwrite unread first-array values',
    'a duplicate value from the second array can be discarded',
    'remaining first-array values must always be copied again',
  ],
);

const nextPermutationProfile = exactMechanicProfile(
  'pivot-and-suffix signal',
  'the suffix after the rightmost ascent is nonincreasing, so changing the pivot there makes the next larger arrangement.',
  'find the rightmost pivot smaller than its neighbor, swap it with the rightmost larger suffix value, then reverse the suffix.',
  'The pivot swap increases the arrangement minimally and the suffix reversal minimizes its tail',
  [
    'the leftmost ascent gives the immediate next permutation',
    'the suffix can remain descending after the pivot swap',
    'the smallest value anywhere in the array must be swapped with the pivot',
  ],
);

const rotateArrayProfile = exactMechanicProfile(
  'three-reversal rotation signal',
  'the same n values remain in place, and the final last k values move to the front in their original order.',
  'for nonempty input normalize k modulo n, reverse the whole array, then reverse the first k and remaining n−k positions.',
  'Each reversal places one segment into its rotated orientation',
  [
    'k larger than n needs more than one full rotation',
    'reversing the whole array alone completes the right rotation',
    'the segment reversals can be skipped without changing relative order',
  ],
);

const maxWaterContainerProfile = exactMechanicProfile(
  'shorter-wall area signal',
  'best records the largest tested width times shorter-wall height; the shorter wall cannot improve by moving its taller partner inward.',
  'measure the current pair before moving a pointer, then move the shorter wall inward while the pointers have not met.',
  'Every move discards a wall that cannot beat its current-width area',
  [
    'the taller wall must always move first',
    'the area uses the taller height instead of the shorter',
    'shrinking width with the same shorter wall can increase the area',
  ],
);

const rainWaterProfile = exactMechanicProfile(
  'two-side maximum water signal',
  'leftMax and rightMax are the highest walls seen from their respective ends, and the lower maximum determines a safe side to settle.',
  'advance the side with the lower maximum, update that side maximum, otherwise add its maximum minus the new bar height.',
  'Each inward step settles the trapped water at one more index',
  [
    'water at a cell uses only its own bar height',
    'the side with the higher maximum must be settled first',
    'water can be counted again after its pointer passes the cell',
  ],
);

const twoSumHashProfile = exactMechanicProfile(
  'seen-complement index signal',
  'the map contains indices of values already visited, so a complement found there belongs to a different earlier position.',
  'for each value query target minus value before storing this index, then return the earlier and current zero-based indices.',
  'Each new value either completes one pair or becomes available to later values',
  [
    'the current index can pair with itself before being stored',
    'the result uses one-based positions as in sorted two-sum',
    'every earlier value must be rescanned instead of using the map',
  ],
);

export const AUTHORITATIVE_PROFILE_OVERRIDES: Readonly<Record<string, FamilyProfile>> = {
  'max-subarray-sum-k': fixedWindowSumProfile,
  'prep-arrays-max-sum-of-subarray-size-k': fixedWindowSumProfile,
  'longest-substring': uniqueSubstringProfile,
  'bubble-sort': bubbleSortProfile,
  'selection-sort': selectionSortProfile,
  'insertion-sort': insertionSortProfile,
  'merge-sort': mergeSortProfile,
  'heap-sort': heapSortProfile,
  'prep-arrays-find-duplicate-and-missing': duplicateMissingXorProfile,
  'prep-arrays-jump-game': jumpGameProfile,
  'prep-arrays-max-product-of-subarray': maxProductProfile,
  'prep-arrays-max-profit-selling-stocks': stockProfitProfile,
  'prep-arrays-merge-two-sorted-arrays': backwardMergeProfile,
  'prep-arrays-next-permutation': nextPermutationProfile,
  'prep-arrays-rotate-array': rotateArrayProfile,
  'prep-arrays-trap-most-water': maxWaterContainerProfile,
  'prep-arrays-trap-rain-water': rainWaterProfile,
  'prep-arrays-two-sum': twoSumHashProfile,
  'n-queens': nQueensProfile,
  'imp-32-generate-binary-strings': binaryStringsProfile,
  'imp-33-strobogrammatic-number-ii': strobogrammaticProfile,
  'imp-34-generate-parentheses': generateParenthesesProfile,
  'imp-36-letter-combinations-of-a-phone-number': phoneCombinationsProfile,
  'imp-37-maximum-length-of-a-concatenated-string-with-uni': uniqueConcatProfile,
  'imp-38-nested-list-weight-sum': nestedWeightProfile,
  'imp-40-restore-ip-addresses': restoreIpProfile,
  'imp-41-permutations': permutationSwapProfile,
  'imp-43-permutations': permutationSwapProfile,
  'imp-44-word-search': wordSearchProfile,
  'imp-45-word-search-ii': wordSearchIIProfile,
  'imp-0-07-shortest-distance-from-all-buildings': allBuildingsProfile,
  'imp-4-floyd-city-of-blinding-lights': floydWarshallProfile,
  'imp-5-swim-in-rising-water': risingWaterProfile,
  'imp-17-maximal-network-rank': networkRankProfile,
  'imp-19-maximum-score-of-a-node-sequence': nodeSequenceScoreProfile,
  'imp-25-critical-connections-in-a-network': criticalConnectionsProfile,
  'imp-0-08-topological-sort-with-dfs': postOrderTopoProfile,
  'linked-list-cycle': cycleDetectionProfile,
  'prep-design-design-an-expression-tree-with-evaluate-function': operandStackProfile,
  'imp-24-number-of-islands': numberOfIslandsProfile,
  'prep-math-powx-n': powxNProfile,
  'prep-prefix-sum-subarray-sum-equals-k': subarraySumKProfile,
  'imp-26-subsets': subsetsProfile,
  'prep-sliding-window-minimum-window-substring': minWindowProfile,
  'prep-intervals-merge-intervals': mergeIntervalsProfile,
  'prep-design-lru-cache': lruFamilyProfile,
  'prep-linked-lists-delete-every-kth-node-in-dll': countedDeletionWalkProfile,
  'prep-linked-lists-insert-into-a-sorted-circular-linked-list': circularInsertProfile,
  'prep-linked-lists-last-men-standing': josephusRingProfile,
  'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations': equalSumDiceProfile,
  'prep-sorting-max-chunks-to-make-sorted-ii': maxChunksProfile,
  'prep-sorting-minimum-deletions-to-make-character-frequencies-unique': uniqueFrequenciesProfile,
  'prep-sorting-sort-integers-by-the-power-value': collatzPowerProfile,
  'prep-sorting-the-number-of-weak-characters-in-the-game': weakCharactersProfile,
  'prep-sorting-top-k-frequent-elements': countBucketProfile,
  'prep-stacks-queues-buildings-with-an-ocean-view': survivorScanProfile,
  'prep-stacks-queues-calculate-postfix': operandStackProfile,
  'prep-stacks-queues-prefix-to-postfix': operandStackProfile,
  'prep-strings-find-all-subset-words': subsetWordLedgerProfile,
  'prep-strings-is-anagram': anagramLedgerProfile,
  'prep-strings-ransom-note': coverageLedgerProfile,
  'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list': inorderThreadProfile,
  'quick-sort': partitionPlacementProfile,
  'prep-arrays-find-duplicate-number': floydCycleProfile,
  'heap-operations': heapOperationsProfile,
  'prep-matrices-search-in-sorted-matrix': sortedMatrixProfile,
  'prep-matrices-spiral-matrix': spiralMatrixProfile,
  'tree-traversals': treeTraversalProfile,
  'two-sum-sorted': twoSumSortedProfile,
  'prep-strings-is-palindrome': palindromeProfile,
  'prep-stacks-queues-validate-parentheses': parenthesesProfile,
  'prep-sorting-3sum': threeSumProfile,
  'binary-search': binarySearchProfile,
  'binary-search-recursive': recursiveBinarySearchProfile,
  'imp-46-search-in-rotated-sorted-array': rotatedSearchProfile,
  'imp-47-maximum-length-of-ribbon-cut': ribbonCutProfile,
  'imp-48-find-smallest-letter-greater-than-target': nextLetterProfile,
  'imp-49-kth-largest-element-in-an-array': quickselectProfile,
  'imp-50-find-right-interval': rightIntervalProfile,
  'imp-51-missing-number-in-arithmetic-progression': missingApProfile,
  'imp-52-missing-number': gaussMissingProfile,
  'imp-53-find-first-and-last-position-of-element-in-sorte': boundsSearchProfile,
  'imp-54-find-peak-element': peakSlopeProfile,
  'imp-55-leftmost-column-with-at-least-a-one': leftmostOneProfile,
  'imp-56-squares-of-a-sorted-array': sortedSquaresProfile,
  'imp-58-climbing-stairs': climbingStairsProfile,
  'imp-61-edit-distance': editDistanceProfile,
  'imp-66-longest-increasing-subsequence': lisTailsProfile,
  'imp-69-longest-valid-parentheses': validParenthesesSpanProfile,
  'imp-79-partition-array-into-two-arrays-to-minimize-sum-': equalSizePartitionProfile,
  'imp-80-race-car': raceCarStateProfile,
  'imp-81-range-sum-query-2d-immutable': rangeSum2DProfile,
  'imp-83-sentence-screen-fitting': sentenceScreenProfile,
  'interval-scheduling': intervalSchedulingProfile,
  'prep-streams-io-file-line-iterator': fileLineIteratorProfile,
  'reverse-linked-list': reverseListProfile,
  'prep-tries-implement-trie-methods': trieMethodsProfile,
  'prep-tries-longest-repeated-substring': longestRepeatedSuffixProfile,
  'prep-database-department-top-three-salaries': departmentTopThreeProfile,
  'prep-hash-maps-get-all-element-counts': frequencyCountProfile,
  'prep-hash-maps-find-k-closest-to-center': closestPointsProfile,
  'prep-hash-maps-find-kth-largest': kthLargestProfile,
  'prep-hash-maps-find-most-popular-cost-books': popularCostProfile,
  'prep-hash-maps-find-top-k-frequent-elements': topKFrequencyProfile,
  'prep-hash-maps-find-top-k-tweet-words-in-last': tweetWindowTopKProfile,
  'prep-hash-maps-find-x-to-make-array-sum-to-k': cappedSumThresholdProfile,
  'prep-hash-maps-find-year-with-most-population': populationSweepProfile,
  'prep-hash-maps-object-as-key': objectKeyProfile,
  'prep-hash-maps-remove-duplicate-contacts': contactUnionProfile,
  'prep-hash-maps-sort-pairs': pairChainProfile,
  'prep-arrays-find-intersection-of-two-sorted': parallelSortedScanProfile,
  'prep-arrays-move-all-zeros-to-end': stableCompactionProfile,
  'prep-arrays-remove-duplicates-in-place': stableCompactionProfile,
  'prep-arrays-self-exclude-product': prefixSuffixProductProfile,
  'prep-arrays-task-scheduler': taskSchedulerProfile,
  'prep-design-dot-product-of-two-sparse-vectors': parallelSortedScanProfile,
  'prep-design-find-median-from-data-stream': balancedMedianHeapsProfile,
  'prep-design-find-servers-that-handled-most-number-of-requests': availableServerProfile,
  'prep-design-meeting-rooms-iii': delayedMeetingProfile,
  'prep-design-my-calendar-i': calendarRejectionProfile,
  'prep-design-random-pick-index': reservoirSamplingProfile,
  'prep-design-range-module': rangeModuleProfile,
  'prep-design-sequentially-ordinal-rank-tracker': ordinalRankProfile,
  'prep-design-version-control-snapshot': versionSnapshotProfile,
  'prep-intervals-draw-skyline': skylineSweepProfile,
  'prep-intervals-is-overlapped': rectangleOverlapProfile,
  'prep-intervals-distance-of-nearest-stores': nearestStoreProfile,
  'prep-intervals-meeting-rooms-ii': roomCountProfile,
  'prep-intervals-schedule-meetings': conflictScanProfile,
  'prep-linked-lists-add-two-numbers': digitCarryProfile,
  'prep-linked-lists-detect-loop': floydCycleProfile,
  'prep-linked-lists-find-node': listScanProfile,
  'prep-linked-lists-find-intersection-of-two-lists': pointerSwitchProfile,
  'prep-linked-lists-merge-k-sorted-lists': pairwiseListMergeProfile,
  'prep-streams-io-binary-tree-in-order-iterator': iterativeTreeStackProfile,
  'prep-streams-io-find-kth-largest-in-stream': fixedKHeapProfile,
  'prep-streams-io-find-median-in-stream': balancedMedianHeapsProfile,
  'prep-streams-io-merge-k-sorted-streams-in-one': kWayMergeProfile,
  'prep-strings-shortest-way-to-form-string': repeatedSourceScanProfile,
  'prep-strings-swap-adjacent-in-lr-string': lrAlignmentProfile,
  'prep-trees-binary-search-tree-iterator': bstIteratorProfile,
  'prep-trees-binary-tree-traversal-iteratively': iterativeTreeStackProfile,
  'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii': ancestorAlignmentProfile,
  'prep-trees-nary-tree-traversal-iteratively': iterativeTreeStackProfile,
};
