/**
 * Authored per-problem editorials.
 *
 * The catalog already explains a problem's *canonical* solution — the brief, the
 * pattern card, the Memory Hub invariant and steps. What none of them carry is
 * the reasoning that gets a learner from "I have read the statement" to that
 * solution: what you would try first, what it costs, and the one observation
 * that collapses the cost. This module is that layer.
 *
 * Every entry follows the same spine so the panel can render it without knowing
 * the problem: intuition → brute force and its price → the key insight → the
 * optimal approach → complexity → pitfalls.
 *
 * Deliberately partial. An entry exists only where someone actually wrote one;
 * the panel hides itself when a problem has none, because a stub that says
 * "sort the array, then solve it" is worse than an honest absence. Add entries
 * as they are written — keys are catalog item ids.
 */

interface EditorialApproach {
  title: string;
  body: string;
  /** Big-O for this approach alone, so brute force and optimal can be compared. */
  time: string;
  space: string;
}

export interface ProblemEditorial {
  /** What the statement is really asking, in the learner's own terms. */
  intuition: string;
  /** The honest first attempt, and what it costs. */
  bruteForce: EditorialApproach;
  /** The single observation that makes the optimal solution possible. */
  insight: string;
  /** The approach worth writing in an interview. */
  optimal: EditorialApproach & { steps?: readonly string[] };
  /** Named traps — the mistakes that actually get made on this problem. */
  pitfalls: readonly string[];
}

const EDITORIALS: Readonly<Record<string, ProblemEditorial>> = Object.freeze({
  'prep-arrays-two-sum': {
    intuition:
      'You are asked for two positions whose values add to a target. Nothing about the input is ordered, so there is no direction to move in — the only lever you have is memory of what you have already walked past.',
    bruteForce: {
      title: 'Try every pair',
      body: 'Fix each index i, then scan every j > i looking for nums[i] + nums[j] === target. It is correct, and it is what most people write first.',
      time: 'O(n²)',
      space: 'O(1)',
    },
    insight:
      'The inner scan is a lookup question — "is target − nums[i] anywhere in the array?" — answered by linear search. A hash map answers exactly that in O(1); because the problem wants indexes, the map stores value → index.',
    optimal: {
      title: 'One pass with a seen-map',
      body: 'Walk once. For each value x, compute the complement target − x and ask the map whether you have already seen it. If you have, you hold both indexes. If not, record x → its index and move on.',
      steps: [
        'Create an empty map from value to index.',
        'For each index i with value x: if target − x is in the map, return [map[target − x], i].',
        'Otherwise store map[x] = i and continue.',
      ],
      time: 'O(n)',
      space: 'O(n)',
    },
    pitfalls: [
      'Storing before checking. Insert x first and then look up target − x, and an element pairs with itself whenever target is 2x.',
      'Returning values instead of indexes — reread the statement, it asks for positions.',
      'Glossing over duplicates. They work because each value is looked up before it is stored: in [3,3] with target 6 the second 3 finds the first. Overwriting an earlier copy’s index is harmless, since with exactly one valid pair a repeated value is either the answer pair itself or not in the answer.',
    ],
  },

  'two-sum-sorted': {
    intuition:
      'The same question as Two Sum, but the array arrives sorted — and sorted input is never decoration. It means that for any candidate pair you can tell which way to move without searching.',
    bruteForce: {
      title: 'Every pair, or a binary search per element',
      body: 'The all-pairs scan still works. A first optimization is to binary-search for each element’s complement, which reaches O(n log n) but throws away most of what sortedness tells you.',
      time: 'O(n²) — O(n log n) with binary search',
      space: 'O(1)',
    },
    insight:
      'Start with the widest pair: first and last. That is the largest sum available for that left index. If it is too big, the right element cannot appear in any answer with this left element or a larger one, so it is out permanently. The mirror argument retires the left element when the sum is too small. Each comparison eliminates an element, not just a pair.',
    optimal: {
      title: 'Opposing two pointers',
      body: 'Put left at the start and right at the end. Compare the sum to the target and move the pointer that can only help: left inward when the sum is too small, right inward when it is too large.',
      steps: [
        'left = 0, right = n − 1.',
        'While left < right, take s = a[left] + a[right].',
        's === target → answer; s < target → left++; s > target → right--.',
      ],
      time: 'O(n)',
      space: 'O(1)',
    },
    pitfalls: [
      'Moving both pointers in one step — you can step straight over the answer.',
      'Writing left <= right, which lets an element pair with itself.',
      'Sorting the input yourself when the problem asks for original indexes. Sorting destroys them; that is Two Sum, not this problem.',
    ],
  },

  'prep-strings-group-anagrams': {
    intuition:
      'Two words are anagrams when they are the same multiset of letters. Grouping is therefore not a comparison problem — it is a "compute one value per word that is equal for exactly the words that belong together" problem.',
    bruteForce: {
      title: 'Compare each word against every existing group',
      body: 'Keep a list of groups and test each new word against one representative per group with a letter-count comparison. Correct, but every word is compared against every group.',
      time: 'O(n² · L)',
      space: 'O(n · L)',
    },
    insight:
      'Replace comparison with a canonical signature. Any function equal for anagrams and different otherwise turns grouping into a single hash-map bucket append.',
    optimal: {
      title: 'Bucket by signature',
      body: 'Compute a signature per word and append the word to map[signature]. Sorted characters is the obvious signature at O(L log L) per word; a 26-slot count vector rendered as a key is O(L) and is the version worth saying out loud.',
      steps: [
        'For each word build its signature (sorted characters, or a fixed-size count vector).',
        'Append the word to the bucket for that signature.',
        'Return the buckets.',
      ],
      time: 'O(n · L) with count signatures',
      space: 'O(n · L)',
    },
    pitfalls: [
      'A signature that can collide. Summing character codes makes "abc" and "acb" equal — but also "ad" and "bc".',
      'Assuming lowercase ASCII silently. State the alphabet you are counting over.',
      'Promising an output order. Hash iteration order is unspecified; sort explicitly if order matters.',
    ],
  },

  'longest-substring': {
    intuition:
      'The answer is a contiguous stretch of the string, so you never need to consider a set of characters that is not a window. That already rules out most of the search space.',
    bruteForce: {
      title: 'Check every substring',
      body: 'For each start index, extend to the right while the characters stay unique. Every start re-reads characters the previous start already validated.',
      time: 'O(n²)',
      space: 'O(min(n, alphabet))',
    },
    insight:
      'When the window breaks, the fix is always to move the left edge — never to restart. And the left edge only ever moves forward, so every index enters and leaves the window exactly once.',
    optimal: {
      title: 'Variable-size sliding window',
      body: 'Expand right one character at a time, keeping the last index at which each character was seen. When the incoming character was last seen inside the current window, jump the left edge to one past that position. The window is valid again in O(1).',
      steps: [
        'lastSeen = empty map, left = 0, best = 0.',
        'For each right: if lastSeen[c] >= left, set left = lastSeen[c] + 1.',
        'Set lastSeen[c] = right and best = max(best, right − left + 1).',
      ],
      time: 'O(n)',
      space: 'O(min(n, alphabet))',
    },
    pitfalls: [
      'Moving left backwards. Guard the jump with lastSeen[c] >= left, or a stale index outside the window drags the left edge back and inflates the answer.',
      'Returning the substring when the problem asks for its length (or the reverse).',
      'Forgetting that the empty string answers 0, not 1.',
    ],
  },

  'merge-intervals-core': {
    intuition:
      'In arbitrary order any interval can overlap any other, so overlap is a global question. Impose an order and it becomes a purely local one.',
    bruteForce: {
      title: 'Repeatedly merge any overlapping pair',
      body: 'Scan for a pair that overlaps, merge it, and start over. It terminates, but each merge costs another full scan.',
      time: 'O(n³) worst case',
      space: 'O(n)',
    },
    insight:
      'Sort by start. After that, an interval can only overlap the one you are currently building — never an earlier one, because every earlier interval starts no later and has already been closed out.',
    optimal: {
      title: 'Sort by start, then sweep once',
      body: 'Carry a current interval. If the next interval starts within the current end, extend the end to max(end, next end); otherwise emit the current one and start a new one.',
      steps: [
        'Sort intervals by start.',
        'current = first interval.',
        'For each next: if next.start <= current.end, current.end = max(current.end, next.end); else emit current and set current = next.',
        'Emit the final current.',
      ],
      time: 'O(n log n), dominated by the sort',
      space: 'O(n) for the output',
    },
    pitfalls: [
      'Extending with next.end instead of max(current.end, next.end) — a fully contained interval then truncates the merge.',
      'Leaving the touching case undecided. Whether [1,2] and [2,3] merge is a product question; put the answer in the single <= vs < and say which you chose.',
      'Forgetting to emit the last interval after the loop.',
    ],
  },

  'lru-cache-core': {
    intuition:
      'Both get and put must be O(1), and the cache has two jobs: find a key fast, and know which key was touched longest ago. Write those down separately — no single standard structure does both.',
    bruteForce: {
      title: 'Map plus a timestamp',
      body: 'Store value and a last-used counter per key. get and put are O(1), but eviction has to scan every entry for the minimum timestamp.',
      time: 'O(1) get/put, O(capacity) eviction',
      space: 'O(capacity)',
    },
    insight:
      'A hash map gives O(1) lookup with no order. A doubly linked list gives O(1) move-to-front and O(1) tail removal with no lookup. Map each key to its *node* and you get both: the map finds the node, the node unlinks itself in constant time because it knows its neighbors.',
    optimal: {
      title: 'Hash map of nodes over a doubly linked list',
      body: 'Keep the most recently used node at the head. A hit unlinks its node and re-inserts it at the head. Putting a new key into a full cache first removes the least recently used node (the one just inside the tail) and deletes its key from the map.',
      steps: [
        'get(k): miss → −1. Hit → unlink the node, push it to the head, return its value.',
        'put(k, v): existing key → update the value and move to the head.',
        'New key at capacity → unlink the last real node (tail.prev) and delete its key from the map, then insert the new node at the head.',
      ],
      time: 'O(1) amortized for both operations',
      space: 'O(capacity)',
    },
    pitfalls: [
      'Evicting the tail node but leaving its key in the map — the classic leak, and the cache then reports hits for evicted keys.',
      'Mapping key → value instead of key → node, which forces an O(n) search to reorder.',
      'Skipping the sentinel head/tail nodes and then writing six null checks per operation.',
    ],
  },

  'number-of-islands': {
    intuition:
      'You are counting connected regions, not cells. So the outer loop question is "have I already accounted for this cell?", not "is this cell land?".',
    bruteForce: {
      title: 'Union every adjacent land pair',
      body: 'Run a disjoint-set over all cells, union each land cell with its land neighbors, then count distinct roots. Perfectly correct and a fine answer — it just carries the union-find machinery for a problem that does not need it.',
      time: 'O(rows · cols · α)',
      space: 'O(rows · cols)',
    },
    insight:
      'The grid is an implicit graph: a cell’s neighbors are the in-bounds cells one step away. Every time you *start* a fresh traversal you have found exactly one new island, because the traversal consumes the entire region before returning.',
    optimal: {
      title: 'Sweep and flood fill',
      body: 'Walk every cell. When you meet unvisited land, increment the counter and flood the whole region — DFS or BFS, it does not matter — marking each cell visited as you go.',
      steps: [
        'For each cell: skip water and already-visited land.',
        'Increment the island count.',
        'Flood the region from that cell, marking every reached land cell visited.',
      ],
      time: 'O(rows · cols) — each cell is flooded once',
      space: 'O(rows · cols) worst case for the stack or queue',
    },
    pitfalls: [
      'Marking visited when a cell is popped rather than when it is pushed, which lets the same cell enter the queue many times.',
      'Mutating the input grid without saying so. It is a legitimate O(1)-extra-space trick, but call it out — some interviewers treat the input as read-only.',
      'Adding the diagonal neighbors. This problem is four-directional unless it says otherwise.',
    ],
  },

  'course-schedule': {
    intuition:
      'A prerequisite is a directed edge pre → course. Whether any valid order exists is really a question about one structural property of that graph.',
    bruteForce: {
      title: 'Try to build an order by trial and error',
      body: 'Repeatedly pick any course whose prerequisites are all taken. Without an in-degree count, each pick rescans every remaining course.',
      time: 'O(V² + V · E)',
      space: 'O(V + E)',
    },
    insight:
      'You can finish exactly when the graph has no directed cycle — i.e. it is a DAG and a topological order exists. Kahn’s pop order is such an order, so one pass both builds the answer and detects the cycle.',
    optimal: {
      title: "Kahn's algorithm on in-degrees",
      body: 'Compute each node’s in-degree, queue every node with in-degree 0, and pop one at a time, appending it to the order, decrementing each neighbor and queueing it when it reaches 0. If fewer than V nodes come out, the rest are stuck behind a cycle and no order exists.',
      steps: [
        'Build the adjacency list and the in-degree array.',
        'Queue every node with in-degree 0.',
        'Pop, append to the order, and decrement each neighbor; queue any that hit 0.',
        'Return the order if it holds all V courses, otherwise null.',
      ],
      time: 'O(V + E)',
      space: 'O(V + E)',
    },
    pitfalls: [
      'Getting the edge direction backwards. [a, b] usually means "b before a" — check the statement, it flips between variants.',
      'Using a plain visited set with DFS. Cycle detection needs three states (unvisited / on the current path / done); a two-state visited flags a re-entered diamond as a cycle.',
      'Assuming the graph is connected. Start from every node with in-degree 0, not just node 0.',
    ],
  },

  'reverse-linked-list': {
    intuition:
      'You are rewiring pointers, not moving values. Draw three consecutive nodes and mark which single arrow has to flip.',
    bruteForce: {
      title: 'Copy the values into an array and write them back',
      body: 'Walk the list into a slice, reverse the slice, walk again writing the values back. Two passes and it works — but it moves payloads instead of links, which is not what "reverse a linked list" is testing.',
      time: 'O(n)',
      space: 'O(n)',
    },
    insight:
      'Hold two references with clear meanings: previous is the fully reversed prefix, current is the head of the untouched suffix. One saved next pointer is all that stops you from losing the suffix when you flip the arrow.',
    optimal: {
      title: 'In-place pointer reversal',
      body: 'Per step: save next, point current at previous, then advance both. When current is null, previous is the new head.',
      steps: [
        'previous = null, current = head.',
        'While current: next = current.next; current.next = previous; previous = current; current = next.',
        'Return previous.',
      ],
      time: 'O(n)',
      space: 'O(1)',
    },
    pitfalls: [
      'Flipping current.next before saving it — the rest of the list is unreachable from that moment on.',
      'Returning head. The old head is the new tail; the answer is previous.',
      'Forgetting that an empty list and a single node must both work; the loop handles them, but check rather than assume.',
    ],
  },

  'prep-trees-level-order': {
    intuition:
      'Recursion naturally goes deep. This output is grouped by depth, which is a hint about the structure you need, not about the traversal you know.',
    bruteForce: {
      title: 'One DFS per level',
      body: 'Find the height, then run a depth-first pass per level collecting only nodes at that depth. Simple, and it re-walks the upper levels once per level below them.',
      time: 'O(n · h)',
      space: 'O(h)',
    },
    insight:
      'A FIFO queue visits nodes in non-decreasing depth, so every node of one level leaves the queue before any node of the next. Snapshotting the queue length at the top of a round is therefore exactly the level boundary.',
    optimal: {
      title: 'Queue with a per-level count',
      body: 'Seed the queue with the root. Each round, read the current queue length, pop exactly that many nodes into one level, and push their children.',
      steps: [
        'If the root is null, return at once with no levels (the reference returns null).',
        'Queue the root.',
        'While the queue is non-empty: size = queue length; pop size nodes into a level array, pushing each node’s non-null children.',
        'Append the level and repeat.',
      ],
      time: 'O(n)',
      space: 'O(width) for the queue',
    },
    pitfalls: [
      'Reading the queue length inside the inner loop, after children have been pushed — the loop runs on into the next level, so even the first row is wrong ([3,9] instead of [3]).',
      'Pushing null children and dereferencing them later.',
      'Returning a flat list. The shape asked for is a list of levels.',
    ],
  },

  'climbing-stairs': {
    intuition:
      'Ask what the very last move was. There are only two possibilities, and they partition every path into two groups that cannot overlap.',
    bruteForce: {
      title: 'Recurse on both last moves',
      body: 'ways(n) = ways(n − 1) + ways(n − 2) written directly as recursion. It is the right recurrence and the wrong evaluation strategy: the same subproblem is recomputed exponentially often.',
      time: 'O(2ⁿ)',
      space: 'O(n) stack',
    },
    insight:
      'Every path to step n ends with a 1-step from n − 1 or a 2-step from n − 2, and those groups are disjoint — so the count is a sum, not a product. Evaluated bottom-up, each subproblem is solved once, and only the last two values are ever read.',
    optimal: {
      title: 'Bottom-up with two rolling variables',
      body: 'Fill upwards from the base cases. Because the recurrence only looks back two steps, the table collapses to a pair of variables.',
      steps: [
        'a = 1 (ways to reach step 0), b = 1 (ways to reach step 1).',
        'Repeat n − 1 times: a, b = b, a + b.',
        'Return b.',
      ],
      time: 'O(n)',
      space: 'O(1)',
    },
    pitfalls: [
      'Getting the base cases wrong. ways(0) = 1 (the empty path) is what makes the recurrence line up; setting it to 0 shifts every answer.',
      'Memoising with a map and calling it dynamic programming without noticing the O(n) stack depth is still there.',
      'Reusing this shape for a variant that allows 1, 2 or 3 steps without extending the recurrence.',
    ],
  },

  'trie-methods-core': {
    intuition:
      'A set of words answers "is this exact word present?" and says nothing about prefixes. The fix is to put the shared prefix into the structure itself.',
    bruteForce: {
      title: 'Keep the words in a list or set',
      body: 'search is a single hash lookup with a set (O(L) to hash the word), but startsWith has to scan every stored word and compare prefixes.',
      time: 'O(L) search, O(n · L) prefix query',
      space: 'O(n · L)',
    },
    insight:
      'One edge per character means walking "cat" touches exactly three nodes whether the dictionary holds ten words or a million. Insert and search are then the same walk — the only difference is whether a missing child is created or refuses the query.',
    optimal: {
      title: 'Prefix tree with a terminal flag',
      body: 'Each node owns a map (or fixed array) of child characters plus a boolean marking "a word ends here". insert creates missing children as it walks; search follows existing ones and then checks the flag; startsWith is the same walk without the flag check.',
      steps: [
        'insert(word): walk character by character, creating missing children; set isEnd on the final node.',
        'search(word): walk; fail on a missing child; return the final node’s isEnd.',
        'startsWith(prefix): walk; return whether the walk completed.',
      ],
      time: 'O(L) per operation',
      space: 'O(total characters inserted)',
    },
    pitfalls: [
      'Treating "the node exists" as "the word exists". Without the terminal flag, inserting "cats" makes search("cat") return true.',
      'Sizing children as a fixed 26-slot array and then being handed digits or uppercase input.',
      'Deleting a word by removing nodes without checking that no other word still passes through them.',
    ],
  },

  'binary-search': {
    intuition:
      'Sorted input means a single comparison can rule out half of what is left. The whole problem is stating precisely which half, and doing it the same way every iteration.',
    bruteForce: {
      title: 'Linear scan',
      body: 'Walk the array comparing each element. Correct, and it ignores the one property the input was given.',
      time: 'O(n)',
      space: 'O(1)',
    },
    insight:
      'Maintain an invariant, not a feeling: the target, if present, is inside [lo, hi]. Every iteration must shrink that window and preserve the invariant — which is what forces mid + 1 and mid − 1 rather than mid.',
    optimal: {
      title: 'Iterative binary search on a closed window',
      body: 'Compare the midpoint. Equal is the answer; smaller means the target is strictly right of mid; larger means strictly left. Stop when the window is empty.',
      steps: [
        'lo = 0, hi = n − 1.',
        'While lo <= hi: mid = lo + (hi − lo) / 2.',
        'a[mid] === target → return mid; a[mid] < target → lo = mid + 1; else hi = mid − 1.',
        'Return −1.',
      ],
      time: 'O(log n)',
      space: 'O(1)',
    },
    pitfalls: [
      'Writing (lo + hi) / 2, which overflows in fixed-width integer languages. lo + (hi − lo) / 2 is the habit worth having.',
      'Setting lo = mid or hi = mid on a closed window — the window stops shrinking and the loop hangs.',
      'Mixing conventions. Decide up front whether hi is inclusive or exclusive and keep the loop condition, the update and the return consistent with that choice.',
    ],
  },

  'linked-list-cycle': {
    intuition:
      'A list with a cycle has no end to walk to, so any solution has to detect repetition rather than termination.',
    bruteForce: {
      title: 'Remember every node you have visited',
      body: 'Walk the list adding each node to a hash set; a node already in the set proves a cycle. Straightforward and often the right answer if you also need the entry node.',
      time: 'O(n)',
      space: 'O(n)',
    },
    insight:
      'Two pointers moving at different speeds inside a cycle close the gap between them by exactly one node per step, so they must eventually coincide. Outside a cycle the fast pointer simply runs off the end.',
    optimal: {
      title: 'Floyd fast and slow pointers',
      body: 'Advance slow by one and fast by two. If they ever meet there is a cycle; if fast reaches null there is not.',
      steps: [
        'slow = head, fast = head.',
        'While fast and fast.next: slow = slow.next, fast = fast.next.next.',
        'If slow === fast, return true.',
        'Return false.',
      ],
      time: 'O(n)',
      space: 'O(1)',
    },
    pitfalls: [
      'Checking only fast for null. fast.next.next dereferences fast.next, so both need guarding.',
      'Comparing slow and fast before the first move. Both start at the head, so every list of two or more nodes is reported as a cycle; compare after each move.',
      'Claiming the meeting point is the cycle entry. It is not — finding the entry needs a second walk from the head.',
    ],
  },

  'max-subarray-sum-k': {
    intuition:
      'Every candidate is a window of exactly k elements, and consecutive windows overlap in k − 1 of them. Recomputing the whole sum re-adds those shared elements every time.',
    bruteForce: {
      title: 'Sum each window from scratch',
      body: 'For each start index, add the next k values and track the maximum.',
      time: 'O(n · k)',
      space: 'O(1)',
    },
    insight:
      'Sliding the window one step changes exactly two elements: one enters on the right, one leaves on the left. The new sum is therefore the old sum plus the entrant minus the leaver — O(1) per step.',
    optimal: {
      title: 'Fixed-size sliding window',
      body: 'Sum the first k values, then slide: add the entering value, subtract the leaving value, and track the maximum after each move.',
      steps: [
        'sum = sum of the first k values; best = sum.',
        'For each i from k to n − 1: sum += a[i] − a[i − k]; best = max(best, sum).',
        'Return best.',
      ],
      time: 'O(n)',
      space: 'O(1)',
    },
    pitfalls: [
      'Initialising best to 0. With all-negative input the answer is negative; seed with the first window instead.',
      'Off-by-one in the leaving index — it is i − k, not i − k + 1.',
      'Not handling k > n. Decide whether that is an error or an empty answer and say so.',
    ],
  },

  'imp-49-kth-largest-element-in-an-array': {
    intuition:
      'You need one order statistic, not the whole ordering. Sorting answers a strictly harder question than the one you were asked.',
    bruteForce: {
      title: 'Sort and index',
      body: 'Sort descending and return element k − 1. Two lines, always correct, and a perfectly acceptable first answer to state before improving it.',
      time: 'O(n log n)',
      space: 'O(1) to O(n) depending on the sort',
    },
    insight:
      'Only k elements can ever be part of the answer, so you never need to keep more than k of them ordered — or, alternatively, a partition tells you which side of the pivot the target index n − k lives on, so you can discard the other side entirely.',
    optimal: {
      title: 'Size-k min-heap, or quickselect',
      body: 'Push elements into a min-heap and pop whenever it exceeds size k; the root is the k-th largest at the end. Quickselect instead partitions around a pivot and recurses into only the side containing index n − k (ascending order).',
      steps: [
        'Heap: push each value; if the heap size exceeds k, pop the minimum. Return the root.',
        'Quickselect: partition; if the pivot lands on index n − k, return it; otherwise recurse into the side that contains it.',
      ],
      time: 'O(n log k) for the heap; O(n) average for quickselect',
      space: 'O(k) for the heap; O(1) for an iterative in-place quickselect',
    },
    pitfalls: [
      'Selling quickselect as O(n) without qualification. It degrades to O(n²) on adversarial pivots — mention random or median-of-three pivoting.',
      'Confusing "k-th largest" with "k-th distinct largest". With duplicates these differ; ask.',
      'Using a max-heap of size k. The heap you keep must evict the smallest, so it is a min-heap.',
    ],
  },

  'imp-69-longest-valid-parentheses': {
    intuition:
      'A valid stretch is contiguous, so the useful question per position is "where does the valid run ending here start?" — a boundary question, not a counting one.',
    bruteForce: {
      title: 'Validate every substring',
      body: 'For each start and end, run a balance check over the substring and keep the longest valid one.',
      time: 'O(n³) — O(n²) with an incremental balance',
      space: 'O(1)',
    },
    insight:
      'Push indexes rather than characters, and keep the stack holding the index of the last *unmatched* character. That index is exactly the left boundary of the run ending at the current position, so the length is a subtraction.',
    optimal: {
      title: 'Index stack with a sentinel',
      body: 'Seed the stack with −1 so the very first valid run has a boundary to measure against. On "(" push the index. On ")" pop; if the stack is now empty this ")" is unmatched, so push its index as the new boundary, otherwise the current run length is i − stack.top.',
      steps: [
        'stack = [−1], best = 0.',
        'For each index i: "(" → push i.',
        '")" → pop. Empty stack → push i. Otherwise best = max(best, i − stack.top).',
        'Return best.',
      ],
      time: 'O(n)',
      space: 'O(n)',
    },
    pitfalls: [
      'Omitting the −1 sentinel and then special-casing the empty stack in two places.',
      'Counting matched pairs instead of measuring a span — that answers a different question when the valid runs are not adjacent.',
      'Reading stack.top before checking whether the pop emptied the stack.',
    ],
  },

  'interval-scheduling': {
    intuition:
      'You are choosing the largest set of intervals that never overlap. Every choice constrains the future only through one number: when the chosen interval ends.',
    bruteForce: {
      title: 'Enumerate every compatible subset',
      body: 'Try including or excluding each interval and keep the largest conflict-free set.',
      time: 'O(2ⁿ)',
      space: 'O(n)',
    },
    insight:
      'Among all intervals that could be taken next, the one that finishes earliest leaves the most room for everything after it — and it can never be worse than any alternative, because any schedule using a later-finishing interval stays valid if you swap in the earlier-finishing one. That exchange argument is what makes the greedy provably optimal.',
    optimal: {
      title: 'Earliest-finish-time greedy',
      body: 'Sort by end time (ties by start), then take an interval whenever its start is at or after the last accepted end.',
      steps: [
        'Sort intervals by end time, breaking ties by the smaller start.',
        "lastEnd = the first sorted interval's start, chosen = [].",
        'For each interval: if start >= lastEnd, append it to chosen and set lastEnd = end.',
        'Return chosen.',
      ],
      time: 'O(n log n), dominated by the sort',
      space: 'O(n) for the returned list; the greedy state is O(1)',
    },
    pitfalls: [
      'Sorting by start time, or by duration. Both are intuitive and both are wrong; be ready with a three-interval counterexample ([1,10] [2,3] [4,5] for start order, [1,5] [4,7] [6,10] for duration).',
      'Leaving the touching case ambiguous — decide whether an interval ending at 5 conflicts with one starting at 5.',
      'Returning only a count: this problem asks for the chosen intervals themselves, in end order.',
    ],
  },
});

// Keyed by a Map so an item id that collides with an Object prototype member
// ("constructor", "toString") resolves to nothing rather than to a function.
const EDITORIAL_BY_ITEM_ID = new Map(Object.entries(EDITORIALS));

/** Authored editorial for one catalog item id, or null when none is written. */
export function editorialFor(itemId: string): ProblemEditorial | null {
  return EDITORIAL_BY_ITEM_ID.get(itemId) ?? null;
}

/** How many problems currently carry an editorial (used by the coverage test). */
export function authoredEditorialIds(): string[] {
  return [...EDITORIAL_BY_ITEM_ID.keys()];
}
