/**
 * Authored per-problem hint ladders (#40).
 *
 * Tag-derived pattern-card hints describe a *family* of problems; these describe
 * *this* problem, escalating from "what to notice" to "the loop invariant" without
 * ever handing over the answer. A problem with an entry here shows these first and
 * keeps the derived card hints as the deeper tail, so nothing regresses when an
 * entry is missing.
 *
 * Keys are catalog item ids (not plugin ids). Ladders are ordered shallow → deep.
 */
const AUTHORED_HINTS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  'prep-arrays-two-sum': [
    'You are asked for indexes, not values — so whatever you store has to remember where each number came from.',
    'For each number x, the partner you need is exactly target - x. Can you check whether you have already seen it, instead of searching forward?',
    'Walk once, and before storing the current number, ask the map whether target - x is already in it. Checking before storing is what stops an element from pairing with itself.',
  ],
  'two-sum-sorted': [
    'The input is sorted. That is not decoration — it means you can tell which direction to move without searching.',
    'Start with the widest pair (first and last). For that left value, no other partner gives a larger sum.',
    'If the sum is too big, the right element is too large, so move right inward. If it is too small, move left inward. Each element is visited once, so this is O(n) with O(1) space.',
  ],
  'prep-strings-group-anagrams': [
    'Two words belong together when they are the same multiset of letters. What single value could you compute per word that is equal for exactly those words?',
    'That value is a *signature*. Sorted characters is the obvious one; a 26-slot count vector is the faster one.',
    'Bucket words into a map from signature to list. Sorting each word is O(L log L) per word; counting characters is O(L) and is what you should mention.',
  ],
  'longest-substring': [
    'The answer is a contiguous stretch, so you never need to consider a set of characters that is not a window.',
    'Grow the window to the right. The only thing that can break it is a repeat — and when it breaks, the fix is always to move the left edge, never to restart.',
    'Keep the last index seen for each character. On a repeat inside the window, jump left to one past that index; the window is valid again in O(1) and the whole scan is O(n).',
  ],
  'prep-strings-longest-substring-with-unique': [
    'Restarting the scan from every start index re-reads the same characters — the previous window already told you where the duplicate was.',
    'Maintain a window that is unique by construction: expand right, and when the incoming character is already inside, shrink from the left until it is not.',
    'The left edge only ever moves forward, so each index enters and leaves the window once: O(n) time, O(min(n, alphabet)) space.',
  ],
  'prep-strings-minimum-remove-to-make-valid-parentheses': [
    'A parenthesis is invalid for one of two reasons: a close with nothing open, or an open that is never closed. They need different handling.',
    'A close with no matching open can be decided immediately during the scan. An unmatched open can only be decided at the very end.',
    'Push the *index* of each open paren; pop on a close. Mark each unmatched close as you meet it; whatever indexes remain on the stack at the end are the unmatched opens. Delete both sets in one final pass.',
  ],
  'merge-intervals-core': [
    'In arbitrary order, any interval can overlap any other. Impose an order and overlap becomes a purely local question.',
    'Sort by start. Then an interval can only overlap the one you are currently building — never an earlier one.',
    'Carry a current interval. If the next start is within the current end, extend the end to max(end, next end); otherwise emit the current one and start a new one. Decide up front whether [1,2] and [2,3] touch, and put that answer in the single `<=` comparison.',
  ],
  'lru-cache-core': [
    'Both get and put must be O(1). Write down which structure gives you O(1) lookup and which gives you O(1) reordering — they are not the same structure.',
    'A hash map gives O(1) lookup by key but no recency order. A doubly linked list gives O(1) move-to-front and O(1) tail removal but no lookup. Use both.',
    'Map each key to its *node*, not its value, so a hit can unlink and re-insert at the head in O(1). Evict from the tail on overflow — and remember to delete that key from the map too. Missing that is the classic leak.',
  ],
  'number-of-islands': [
    'You are counting connected regions, not cells. So the outer loop is "have I already accounted for this cell?", not "is this cell land?".',
    "The grid is an implicit graph: a cell's neighbors are the in-bounds cells one step away. Every start of a fresh traversal is exactly one new island.",
    'Sweep every cell; when you find unvisited land, increment the count and flood the whole region (DFS or BFS) marking it visited. Total work is O(rows × cols) because each cell is flooded once. Say whether you mark in place or in a separate visited grid.',
  ],
  'course-schedule': [
    'A prerequisite is a directed edge pre → course. Whether any valid order exists depends on one structural property of that graph.',
    'You can finish exactly when the graph has no directed cycle — i.e. it is a DAG — and then any topological order is a valid answer.',
    "Kahn's algorithm: queue every node with in-degree 0; each pop joins the order and decrements its neighbors, queueing any that reach 0. If fewer than V nodes come out, the rest are stuck behind a cycle: return null. Otherwise return the order. O(V + E).",
  ],
  'reverse-linked-list': [
    'You are rewiring pointers, not moving values. Draw three consecutive nodes and mark which arrow has to flip.',
    'Carry three references: previous, current, and the saved next. The saved next is what stops you from losing the rest of the list.',
    'Per step: save next, point current at previous, advance previous to current and current to next. When current is null, previous is the new head. O(n) time, O(1) space.',
  ],
  'prep-trees-level-order': [
    'Recursion naturally goes deep. This output is grouped by depth, which is a hint about the data structure you need.',
    'A FIFO queue visits nodes in non-decreasing depth order, so all of one level comes out before any of the next.',
    'Snapshot the queue length at the top of each round and pop exactly that many nodes — that count is the level boundary, and it is the only line that separates this from a flat traversal.',
  ],
  'prep-trees-binary-tree-zigzag-level-order-traversal': [
    'The traversal is unchanged from a normal level order — only the presentation of each level alternates.',
    'Resist alternating the queue itself; that breaks the FIFO invariant. Alternate what you do with the finished level instead.',
    'Do a standard level-order sweep with the per-level count, then reverse (or prepend into) every other level. Still O(n) time and O(width) space.',
  ],
  'climbing-stairs': [
    'Ask what the very last move was. There are only two possibilities, and they partition every path into two disjoint groups.',
    'Every path to step n ends with a 1-step from n-1 or a 2-step from n-2, and those groups never overlap — so ways(n) = ways(n-1) + ways(n-2).',
    'Plain recursion recomputes the same steps exponentially. Fill bottom-up, and note you only ever read the last two values, so two variables replace the table: O(n) time, O(1) space.',
  ],
  'trie-methods-core': [
    'Storing whole words in a set makes exact lookup easy but says nothing about prefixes. Put the shared prefix into the structure instead.',
    'Each node owns a map (or fixed array) of child characters. Insert and search are the same walk: follow the child for each character, creating nodes only on insert.',
    'A node existing does not mean a word ends there — keep an explicit terminal flag. That flag is the only difference between search and startsWith. Every operation is O(L) in the word length.',
  ],
  trie: [
    'The point of the structure is that words sharing a prefix share the same path, so the dictionary size stops mattering.',
    'One edge per character: walking "cat" touches exactly three nodes whether the trie holds ten words or a million.',
    'Insert creates missing children as it walks; search only follows existing ones and then checks the end-of-word flag. Space is O(total characters), which is the price you pay for O(L) prefix queries.',
  ],
  'imp-49-kth-largest-element-in-an-array': [
    'You need the k-th largest, not the whole sorted order. Sorting answers a strictly harder question than the one asked.',
    'Two honest options: keep a min-heap of size k (the root is the answer at the end), or partition around a pivot and recurse into only the side that contains index n − k of the ascending order.',
    'The heap is O(n log k) time and O(k) space and is the safe answer. Quickselect averages O(n) but degrades to O(n²) on adversarial pivots — say that out loud and mention random pivot choice.',
  ],
  'imp-69-longest-valid-parentheses': [
    'A valid stretch is contiguous, so what you really need per position is "where does the valid run ending here start?".',
    'Push indexes, not characters. The stack should always hold the index of the last *unmatched* character, which acts as the left boundary.',
    'Seed the stack with -1. On "(" push the index; on ")" pop, and if the stack is now empty push this index as the new boundary, otherwise the current length is i minus the new stack top. One pass, O(n).',
  ],
});

// Keyed by a Map so an item id that collides with an Object prototype member
// ("constructor", "toString") resolves to nothing rather than to a function.
const LADDER_BY_ITEM_ID = new Map(Object.entries(AUTHORED_HINTS));

/** Authored ladder for one catalog item id, or an empty list when none is authored. */
export function authoredHintsFor(itemId: string): readonly string[] {
  return LADDER_BY_ITEM_ID.get(itemId) ?? [];
}
