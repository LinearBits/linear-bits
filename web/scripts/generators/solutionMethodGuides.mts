export interface SolutionMethodGuide {
  summary: string;
  time: string;
  space: string;
  languages?: Readonly<Record<string, { note?: string; time?: string; space?: string }>>;
}

const sqlGuide = (summary: string): SolutionMethodGuide => ({
  summary,
  time: 'Plan-dependent',
  space: 'Plan-dependent',
});

export const SOLUTION_METHOD_GUIDES: Readonly<
  Record<string, Readonly<Record<string, SolutionMethodGuide>>>
> = {
  'two-sum-sorted': {
    'per-index-complement-search': {
      summary:
        'Fix each left index, then binary search the sorted suffix for its complement. This makes the search at each index explicit, but repeats a logarithmic search instead of moving two pointers once.',
      time: 'O(n log n)',
      space: 'O(1)',
    },
  },
  'binary-search': {
    'half-open-lower-bound': {
      summary:
        'Keep the search interval half open: the left edge is included and the right edge is excluded. Shrink toward the first value at least as large as the target, then confirm it equals the target. The final left index is the insertion position, although this function returns -1 when the target is absent.',
      time: 'O(log n)',
      space: 'O(1)',
    },
  },
  'binary-search-recursive': {
    'recursive-half-open-lower-bound': {
      summary:
        'Search a half-open interval recursively, discarding half at each call. The returned boundary is checked for equality; recursion makes that invariant clear but uses a logarithmic call stack.',
      time: 'O(log n)',
      space: 'O(log n)',
    },
  },
  'bubble-sort': {
    'cocktail-shaker-passes': {
      summary:
        'Sweep forward to push a large value right, then backward to pull a small value left. The bounds shrink from both ends, and an already ordered array finishes after one bidirectional pass; worst-case work remains quadratic.',
      time: 'O(n²)',
      space: 'O(1)',
    },
  },
  'insertion-sort': {
    'binary-position-insertion': {
      summary:
        'Binary search the sorted prefix for the insertion point, then shift larger values right. Comparisons fall to O(n log n) overall, but shifting keeps total time quadratic; inserting after equal values preserves their order.',
      time: 'O(n²)',
      space: 'O(1)',
      languages: {
        python: {
          note: 'The Python slice assignment makes a temporary list for each shift.',
          space: 'O(n)',
        },
      },
    },
  },
  'interval-scheduling': {
    'start-sweep-end-replacement': {
      summary:
        'Sort by start time and keep the overlapping candidate that ends earliest. Commit it when the next interval starts after it; choosing the earliest finish leaves the most room for later intervals. The returned set takes linear space.',
      time: 'O(n log n)',
      space: 'O(n)',
      languages: {
        python: { note: 'Python also creates a sorted copy of the input.' },
      },
    },
  },
  'linked-list-cycle': {
    'identity-visited-set': {
      summary:
        "Record each node by identity while walking the list. Seeing the same node again proves a cycle, even if distinct nodes hold equal values; the simpler check uses linear memory instead of Floyd's constant-space pointers.",
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'longest-substring': {
    'duplicate-shrinking-set': {
      summary:
        "Keep the current window's symbols in a set. On a repeat, remove symbols from the left until the window is unique again; each boundary moves only forward, so the scan is linear without last-seen indices.",
      time: 'O(n)',
      space: 'O(min(n, alphabet))',
    },
  },
  'max-subarray-sum-k': {
    'prefix-sum-window-query': {
      summary:
        'Build prefix sums, then obtain every length-k window as prefix[end] minus prefix[end-k]. This matches a rolling sum for one scan but stores linear prefix data, which can also answer later range-sum queries.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'merge-sort': {
    'top-down-shared-buffer': {
      summary:
        'Recursively sort both halves and merge them through one buffer shared by all calls. Reusing the buffer avoids allocating a new merge array each time; taking from the left on ties keeps the sort stable.',
      time: 'O(n log n)',
      space: 'O(n)',
    },
  },
  'heap-sort': {
    'auxiliary-min-heap-extraction': {
      summary:
        'Build a separate min heap from the input, then repeatedly extract its minimum into the next array position. The ascending output is direct, but the separate heap costs linear extra memory compared with in-place heap sort.',
      time: 'O(n log n)',
      space: 'O(n)',
    },
  },
  'prep-arrays-find-duplicate-number': {
    'hash-set-lookup': {
      summary:
        "Track values in a hash set and return the first one seen twice. It leaves the array untouched and is straightforward, but uses linear memory instead of Floyd's cycle detection.",
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-arrays-two-sum': {
    'brute-force-pairs': {
      summary:
        'Check each distinct index pair directly and return the first pair whose values sum to the target. This needs no hash map and only constant auxiliary space, but may examine a quadratic number of pairs.',
      time: 'O(n²)',
      space: 'O(1)',
    },
  },
  'prep-strings-is-palindrome': {
    'normalize-and-reverse': {
      summary:
        'Keep only ASCII letters and digits, fold letters to lowercase, then compare the normalized sequence from both ends. This makes normalization explicit and leaves the original text untouched.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-hash-maps-get-all-element-counts': {
    'sorted-run-length-counts': {
      summary:
        'Sort a copy of the input, then count each consecutive run of equal values. The run lengths become the frequency map; the copy protects the caller’s array but sorting costs more than a direct hash count.',
      time: 'O(n log n)',
      space: 'O(n)',
    },
  },
  'prep-hash-maps-sort-pairs': {
    'reverse-link-reconstruction': {
      summary:
        'Reverse each destination link to point back to its origin. Find the destination with no outgoing link, walk backward through predecessors, then reverse the collected pairs to recover the single forward chain.',
      time: 'O(n) expected',
      space: 'O(n) including output',
    },
  },
  'prep-hash-maps-find-kth-largest': {
    'bounded-min-heap': {
      summary:
        'Keep a min heap of the k largest values seen so far. Push each number and remove the smallest whenever the heap exceeds k; the root at the end is the k-th largest, with duplicates counted separately.',
      time: 'O(n log k)',
      space: 'O(k)',
    },
  },
  'prep-hash-maps-find-most-popular-cost-books': {
    'sorted-cost-run-scan': {
      summary:
        'Sort a copy of the books by cost and count each equal-cost run to find the most common cost. Scan the original list once more to return those book IDs in input order.',
      time: 'O(n log n)',
      space: 'O(n) including output',
    },
    'sorted-cost-groups': {
      summary:
        'Stable-sort a copy of the books by cost, then find the longest consecutive equal-cost group. Read that group directly from the sorted copy; stability preserves the original order among its books.',
      time: 'O(n log n)',
      space: 'O(n) including output',
    },
  },
  'prep-hash-maps-find-top-k-frequent-elements': {
    'bounded-min-heap-by-frequency': {
      summary:
        'Count each distinct value, keep the k strongest counts in a min heap, then sort the selected entries by frequency for output. Ties at the cutoff may choose any tied value. Let u be the number of distinct values.',
      time: 'O(n + u log k)',
      space: 'O(u + k)',
    },
  },
  'prep-hash-maps-find-x-to-make-array-sum-to-k': {
    'sorted-prefix-breakpoint-search': {
      summary:
        'Sort the positive values and accumulate the prefix that would stay unchanged under a cap x. At each next value, solve for the smallest x that lets the remaining values contribute enough to reach the target.',
      time: 'O(n log n)',
      space: 'O(n)',
    },
  },
  'prep-hash-maps-find-year-with-most-population': {
    'separate-birth-death-sweep': {
      summary:
        'Sort birth years and death years separately. Before counting each birth, remove only people whose death year is earlier; someone who dies in the birth year is still alive that year. Update the answer only for a larger population, keeping the earliest tied year.',
      time: 'O(n log n)',
      space: 'O(n)',
    },
  },
  'prep-hash-maps-remove-duplicate-contacts': {
    'email-component-graph-traversal': {
      summary:
        'Index which contacts carry each email, then traverse each connected group with a stack. Consume an email’s neighbor list on its first visit so it is scanned once; return the group’s last contact in input order while groups follow their first contact. Let e be total email entries.',
      time: 'O(c + e) expected for c contacts',
      space: 'O(c + e) including output',
    },
  },
  'prep-hash-maps-find-top-k-tweet-words-in-last': {
    'frequency-bucket-ranking': {
      summary:
        'Count words only in the inclusive time window, place each distinct word in the bucket for its count, and read buckets from highest count down. Sort words within each bucket alphabetically to resolve ties before taking k.',
      time: 'O(t + u log u) worst case',
      space: 'O(t + u) including output',
    },
  },
  'prep-hash-maps-object-as-key': {
    'requested-key-set': {
      summary:
        'Treat the student ID and name together as the key. Record requested keys, keep the last matching grade for each, then revisit the student list to emit rows in its original order, including repeated student entries.',
      time: 'O(s + g) expected',
      space: 'O(s) including output',
    },
  },
  'prep-hash-maps-find-k-closest-to-center': {
    'bounded-max-heap': {
      summary:
        'Keep at most k points in a max heap by squared distance from the origin. Replace the farthest selected point only when a closer one arrives, then sort the selected points by distance for output.',
      time: 'O(n log k + k log k)',
      space: 'O(k) including output',
    },
  },
  'reverse-linked-list': {
    'recursive-tail-reversal': {
      summary:
        'Recurse to the tail, then redirect each next pointer as the calls return. Clear the old forward pointer so the reversed list has no cycle; the call stack grows with the list.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-stacks-queues-validate-parentheses': {
    'iterative-pair-elimination': {
      summary:
        'Discard non-bracket characters, repeatedly remove adjacent matching pairs, and accept only when nothing remains. Nested pairs can require many full passes over the remaining string.',
      time: 'O(n²)',
      space: 'O(n)',
    },
  },
  'prep-stacks-queues-basic-calculator': {
    'recursive-descent-parser': {
      summary:
        'Parse each parenthesized expression in a recursive call, carrying its own running value and sign. A closing parenthesis returns the inner value to its caller, where the saved sign applies. This replaces an explicit stack with a call stack whose depth follows the nesting.',
      time: 'O(n)',
      space: 'O(d) call stack',
    },
  },
  'prep-stacks-queues-buildings-with-an-ocean-view': {
    'monotonic-survivor-stack': {
      summary:
        'Scan buildings from left to right and keep indices whose height is greater than every later height seen so far. A new building removes all shorter or equally tall candidates behind it; the surviving indices stay in increasing order. Each index enters and leaves the stack at most once.',
      time: 'O(n)',
      space: 'O(n) including output',
    },
  },
  'prep-stacks-queues-calculate-postfix': {
    'recursive-expression-tree': {
      summary:
        'Read postfix tokens backward. An operator recursively evaluates its right operand before its left operand, then combines them in that original order; a number ends a branch. The implicit expression tree is evaluated without building nodes, but a deeply nested expression uses a deep call stack.',
      time: 'O(n)',
      space: 'O(n) call stack worst case',
    },
  },
  'prep-stacks-queues-calculate-infix': {
    'recursive-descent-precedence': {
      summary:
        'Separate parsing into number, multiplication/division term, and addition/subtraction expression levels. Each level consumes operators from left to right, so multiplication binds first and equal-precedence operators remain left-associative. The grammar has a fixed call depth because this contract has no parentheses.',
      time: 'O(n)',
      space: 'O(1) auxiliary',
    },
  },
  'prep-stacks-queues-decode-string': {
    'recursive-bracket-parser': {
      summary:
        'On an opening bracket, recursively decode its inner text, then repeat that result and append it to the current level. The shared input cursor stops each call at its matching closing bracket. Intermediate strings can be copied again at every nesting level, so work depends on all intermediate decoded lengths; let L be the final output length.',
      time: 'O(n·L) worst case',
      space: 'O(n + L)',
    },
  },
  'prep-stacks-queues-find-max-in-sliding-window': {
    'lazy-max-heap': {
      summary:
        'Push each value with its input index into a max heap. Before reporting a window, remove expired entries from the top; expired entries deeper in the heap wait until they reach the top. This keeps the maximum easy to read, but the heap can retain up to n entries instead of the monotonic deque’s window-sized state.',
      time: 'O(n log n)',
      space: 'O(n) including output',
    },
  },
  'prep-stacks-queues-find-moving-average-in-sliding': {
    'fixed-circular-buffer': {
      summary:
        'Store the last k values in a fixed circular buffer and maintain their running sum. Each new value replaces the oldest once the buffer is full, so Next computes the average without rescanning the window. A zero-sized window returns 0.',
      time: 'O(1) per Next',
      space: 'O(k) stored',
    },
  },
  'prep-stacks-queues-implement-queue-with-max': {
    'linear-max-scan': {
      summary:
        'Keep only the ordinary FIFO queue and scan its current values when Max is requested. Enqueue and Dequeue stay constant time or amortized constant time, but each Max query is linear. This trades the reference method’s monotonic max deque for simpler state.',
      time: 'O(1) enqueue/amortized dequeue; O(n) max',
      space: 'O(n) stored',
      languages: {
        go: {
          note: 'The Go array periodically compacts consumed entries, so one Dequeue can cost O(n).',
        },
        python: {
          note: 'Python deque removes the front in O(1) time.',
          time: 'O(1) enqueue/dequeue; O(n) max',
        },
      },
    },
  },
  'prep-stacks-queues-implement-stack-with-min': {
    'parallel-minimum-stack': {
      summary:
        'Push a running minimum beside every pushed value in a second stack. Pop both stacks together, and read the current minimum from the second top. This keeps each operation constant time while storing one extra minimum per element.',
      time: 'O(1) per operation',
      space: 'O(n) stored',
    },
  },
  'prep-stacks-queues-infix-to-postfix': {
    'recursive-descent-emission': {
      summary:
        'Parse one-character operands at the factor level, then emit multiplication/division after their operands and addition/subtraction after complete terms. The grammar establishes precedence without an operator stack. These implementations repeatedly concatenate growing strings, which makes long expressions quadratic.',
      time: 'O(n²)',
      space: 'O(n) auxiliary and output',
    },
  },
  'prep-stacks-queues-prefix-to-postfix': {
    'recursive-prefix-parser': {
      summary:
        'Read the prefix stream from left to right. An operator recursively parses its left and right expressions before appending itself, which directly gives postfix order; an operand ends a branch. Repeated string concatenation can copy long subexpressions many times.',
      time: 'O(n²) worst case',
      space: 'O(n) call stack and output',
    },
  },
  'prep-stacks-queues-simplify-path': {
    'manual-segment-scanner': {
      summary:
        'Walk the path once and split segments at slashes without using a library split. Ignore empty and dot segments, pop one directory for each double dot when possible, then join the remaining stack with leading slashes. The segment stack preserves only the canonical path.',
      time: 'O(n)',
      space: 'O(n) including output',
    },
  },
  'prep-stacks-queues-trapping-rain-water': {
    'monotonic-basin-stack': {
      summary:
        'Keep bar indices in non-increasing height order. A higher right bar pops a basin bottom; the new stack top supplies its left wall, so the smaller wall height determines water over the width between them. Every bar is pushed and popped at most once.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'tree-traversals': {
    'iterative-stack-and-indexed-queue': {
      summary:
        'Use explicit stacks for preorder and inorder, reverse a root-right-left walk for postorder, and use a queue with a moving head for level order. Each chosen walk visits every node once without recursion.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-tries-implement-trie-methods': {
    'sparse-child-map-trie': {
      summary:
        'Store only child edges that have been inserted. Follow one edge per character for insert, exact search, or prefix search; an end marker distinguishes a complete word from a prefix. Let N be the total length of distinct stored prefixes.',
      time: 'O(L) per operation',
      space: 'O(N) stored',
    },
  },
  'prep-tries-find-distinct-palindromic-sub': {
    'center-expansion-set': {
      summary:
        'Expand around every character and every gap between characters. Each matching pair extends a palindrome; store its text in a set so repeated occurrences count once. Slicing and hashing candidate strings add work beyond the quadratic number of expansions.',
      time: 'O(n³) worst case',
      space: 'O(n²) stored substring characters',
      languages: {
        go: {
          note: 'Go substring slices share the original string bytes; set entries still retain that string.',
          space: 'O(n) set entries plus input',
        },
      },
    },
  },
  'prep-tries-longest-repeated-substring': {
    'descending-window-duplicate-scan': {
      summary:
        'Try window lengths from longest to shortest. At each length, scan all substrings and return the first one already seen at that length; overlapping occurrences count. Rescanning and hashing substrings make this simpler but slower than a suffix structure.',
      time: 'O(n³) worst case',
      space: 'O(n²) stored substring characters',
      languages: {
        go: {
          note: 'Go substring slices share the original string bytes; the set holds references to them.',
          space: 'O(n) set entries plus input',
        },
      },
    },
  },
  'heap-operations': {
    'sorted-array-priority-queue': {
      summary:
        'Keep values sorted so the minimum is always at the front. Binary search finds an insertion position, but shifting array elements still costs linear time. Go advances the slice head on extraction; Python and Java shift the remaining elements.',
      time: 'O(n) insert',
      space: 'O(n)',
      languages: {
        go: { time: 'O(n) insert; O(1) extract' },
        python: { time: 'O(n) insert/extract' },
        java: { time: 'O(n) insert/extract' },
      },
    },
  },
  'prep-matrices-search-in-sorted-matrix': {
    'per-row-binary-search': {
      summary:
        'Reject rows whose endpoints rule out the target, then binary search each remaining sorted row. For m rows of at most n columns, the worst case checks every row; it uses no auxiliary collection.',
      time: 'O(m log n)',
      space: 'O(1)',
    },
  },
  'prep-matrices-battleships-in-a-board': {
    'iterative-flood-fill': {
      summary:
        'Start a flood fill at each remaining X and count one ship for the whole four-connected component. Mark ship cells as water when they enter the queue so they cannot be counted again. This is straightforward but changes the board, unlike the reference corner count.',
      time: 'O(R·C)',
      space: 'O(1) active queue for straight ships',
      languages: {
        go: {
          note: 'The Go queue keeps processed entries behind its moving head until a ship is complete.',
          space: 'O(max(R, C)) retained ship positions',
        },
      },
    },
  },
  'prep-matrices-check-if-word-can-be-placed-in-crossword': {
    'start-and-direction': {
      summary:
        'Try each non-wall cell as the start of a horizontal or vertical placement, reading the word forward or backward. The cells just before and after the word must be a wall or the board edge, and every covered cell must be blank or already hold the matching letter. Let W be the word length.',
      time: 'O(R·C·W)',
      space: 'O(1)',
    },
  },
  'prep-matrices-diagonal-traverse': {
    'diagonal-buckets': {
      summary:
        'Put each cell into the bucket indexed by row plus column. Read successive buckets in alternating directions to recover the zigzag traversal. Grouping makes the diagonal order explicit but stores the matrix values before writing the output.',
      time: 'O(R·C)',
      space: 'O(R·C) including output',
    },
  },
  'prep-matrices-fill-rows-and-columns-with-1s': {
    'marker-arrays': {
      summary:
        'First record which rows and columns contained an original 1, then make a second pass to fill every marked row or column. Separating discovery from writes prevents a newly filled 1 from spreading the change further.',
      time: 'O(R·C)',
      space: 'O(R + C)',
    },
  },
  'prep-matrices-find-path-between-cells': {
    'iterative-dfs': {
      summary:
        'Use an explicit depth-first stack whose frames remember which of the four directions to try next. Mark open cells when entered, append them to the current path, and remove a cell from the path when its frame runs out of moves. The first visit to the destination returns one valid path.',
      time: 'O(R·C)',
      space: 'O(R·C)',
    },
  },
  'prep-matrices-longest-increasing-path': {
    'topological-layers': {
      summary:
        'Count larger neighbors for every cell and begin with local peaks, whose counts are zero. Remove those peaks one breadth-first layer at a time, releasing smaller neighbors when their last larger neighbor is gone. The number of layers is the longest strictly increasing path length.',
      time: 'O(R·C)',
      space: 'O(R·C)',
    },
  },
  'prep-matrices-longest-increasing-path-in-a-matrix': {
    'topological-layers': {
      summary:
        'Treat every strictly increasing move as a directed edge. Begin with cells that have no larger neighbor and process them in breadth-first layers, decrementing the remaining larger-neighbor counts of smaller cells. Layer count gives the longest increasing path without recursion.',
      time: 'O(R·C)',
      space: 'O(R·C)',
    },
  },
  'prep-matrices-longest-line-of-consecutive-one-in-matrix': {
    'line-start-scans': {
      summary:
        'For each 1, scan right, down, and along both downward diagonals only when the previous cell in that direction is not a 1. Every maximal line is measured from its true start once, so the four direction scans stay linear in the number of cells.',
      time: 'O(R·C)',
      space: 'O(1)',
    },
  },
  'prep-matrices-max-region': {
    'iterative-breadth-first': {
      summary:
        'Start a queue at each unvisited 1 and flood all eight neighboring directions, including diagonals. Mark cells as soon as they enter the queue, count the region, and keep the largest count. A separate visited grid leaves the input unchanged.',
      time: 'O(R·C)',
      space: 'O(R·C)',
    },
  },
  'prep-matrices-min-distance-of-meeting-point': {
    'median-coordinates': {
      summary:
        'Collect the row and column coordinates of all occupied cells and choose a median in each dimension. The sum of absolute row distances and column distances is minimized independently at those medians. Sorting K occupied coordinates dominates after the grid scan.',
      time: 'O(R·C + K log K)',
      space: 'O(K)',
    },
  },
  'prep-matrices-nearest-bikes': {
    'multi-source-bfs': {
      summary:
        'Place every bike in the initial queue and expand all four directions one distance layer at a time. The first worker reached has the smallest Manhattan distance to any bike, because the grid has no blocked cells. This avoids comparing every worker-bike pair but visits up to the whole grid.',
      time: 'O(R·C)',
      space: 'O(R·C)',
    },
  },
  'prep-matrices-print-matrix-in-spiral-order': {
    'directional-walk': {
      summary:
        'Walk right, down, left, and up, turning whenever the next cell is outside the matrix or already visited. A visited grid makes each turn decision direct, at the cost of linear extra state beside the returned order.',
      time: 'O(R·C)',
      space: 'O(R·C) including output',
    },
  },
  'prep-matrices-remove-all-ones-with-row-and-column-flips': {
    'xor-parity-invariant': {
      summary:
        'A row flip and a column flip each toggle a cell, so every cell must agree with its first-row and first-column values after accounting for the top-left cell. Check grid[r][c] XOR grid[r][0] XOR grid[0][c] XOR grid[0][0]; any nonzero result makes an all-zero board impossible.',
      time: 'O(R·C)',
      space: 'O(1)',
    },
  },
  'prep-matrices-rotate-matrix-by-90-degrees': {
    'transpose-then-reverse': {
      summary:
        'Swap cells across the main diagonal of the square matrix, then reverse each row. Transposition turns columns into rows, and the reversal puts each former bottom-to-top column into clockwise order. Both passes mutate the matrix in place.',
      time: 'O(n²)',
      space: 'O(1)',
    },
  },
  'prep-matrices-search-a-2d-matrix-ii': {
    'row-wise-binary-search': {
      summary:
        'For each sorted row, skip it if the target lies outside its endpoints; otherwise binary search that row. This needs no auxiliary data and is useful when few row ranges can contain the target, but it may search every row instead of using the reference staircase walk.',
      time: 'O(R log C)',
      space: 'O(1)',
    },
  },
  'prep-matrices-spiral-matrix': {
    'rotate-and-peel': {
      summary:
        'Copy the matrix, emit its top row, remove that row, then rotate the remainder counterclockwise so the next clockwise side becomes the new top. Repeat until no cells remain. The repeated rotations make this concise but copy remaining cells many times.',
      time: 'O(R·C·min(R, C))',
      space: 'O(R·C) including output',
    },
  },
  'prep-matrices-word-search-on-board': {
    'iterative-backtracking-stack': {
      summary:
        'Try each matching start cell with an explicit stack of frames that remember the next direction to explore. Mark cells on entry and unmark them when backtracking, so one word path never reuses a board cell. Let L be the word length; branching can grow exponentially.',
      time: 'O(R·C·3^L) worst case',
      space: 'O(R·C)',
    },
  },
  'prep-database-department-top-three-salaries': {
    'bounded-salary-leaderboard': {
      summary:
        'Keep only the three highest distinct salaries seen in each department, then include every employee whose salary is on that short list. Tied employees remain eligible; sorting the qualifying rows dominates the work. Let E be employees and D be departments.',
      time: 'O(E log E + D log D)',
      space: 'O(E + D)',
    },
  },
  'prep-database-employee-department-roster': {
    'sql-query': sqlGuide(
      'Join each employee foreign key to a department primary key and project the two names. The inner join excludes unmatched rows.',
    ),
    'nested-key-join': {
      summary:
        'For each employee, scan the department list until a matching primary key is found and emit the paired names. This avoids building a department lookup map, at the cost of a linear department scan per employee.',
      time: 'O(E·D)',
      space: 'O(1) auxiliary',
    },
  },
  'prep-database-customer-order-counts': {
    'sql-query': sqlGuide(
      'Left join orders to customers, group by customer ID, and count the right-side order ID so missing orders contribute zero.',
    ),
    'scan-orders-per-customer': {
      summary:
        'For each customer, scan the entire orders list and count how many orders reference that customer ID. Customers with no matching orders naturally receive a count of zero without a hash map, at the cost of rescanning orders per customer.',
      time: 'O(C·O)',
      space: 'O(1) auxiliary',
    },
  },
  'prep-database-customers-without-orders': {
    'sql-query': sqlGuide(
      'Use a correlated NOT EXISTS probe to retain only customers for whom no order row matches.',
    ),
    'nested-anti-join': {
      summary:
        'For each customer, scan the orders list and stop early as soon as a matching order is found; keep the customer only when the scan finishes with no match. This mirrors a nested-loop anti-join using constant extra space.',
      time: 'O(C·O)',
      space: 'O(1) auxiliary',
    },
  },
  'prep-database-managers-with-two-reports': {
    'sql-query': sqlGuide(
      'Self join each report to its manager, group by manager ID, and use HAVING to require at least two direct reports.',
    ),
    'scan-direct-reports': {
      summary:
        'Treat each employee as a candidate manager, scan the employee list to count rows whose managerId equals that candidate’s ID, and emit managers with count at least two. This trades linear hash-map space for a quadratic pair scan.',
      time: 'O(E²)',
      space: 'O(1) auxiliary',
    },
  },
  'prep-database-duplicate-active-emails': {
    'sql-query': sqlGuide(
      'Filter inactive users and blank emails before grouping, then keep email groups with at least two rows.',
    ),
    'sort-and-count-runs': {
      summary:
        'Collect non-empty emails from active users, sort them lexicographically, and count each contiguous run of identical emails. Runs of length at least two are emitted without allocating a hash table.',
      time: 'O(U log U)',
      space: 'O(U)',
    },
  },
  'prep-database-second-highest-distinct-salary': {
    'sql-query': sqlGuide(
      'Find the highest salary below the global maximum and suppress the aggregate row when no lower salary exists.',
    ),
    'sort-distinct-salaries': {
      summary:
        'Deduplicate salaries into a set, sort the distinct values in descending order, and return the second element when at least two distinct salaries exist.',
      time: 'O(E log E)',
      space: 'O(E)',
    },
  },
  'prep-database-latest-order-per-customer': {
    'sql-query': sqlGuide(
      'Assign row numbers within each customer, ordering by date and then ID descending, and keep rank one.',
    ),
    'sort-and-take-first': {
      summary:
        'Sort a copy of the orders by customerId ascending, placedAt descending, and order ID descending, then take the first row of each customer group.',
      time: 'O(O log O)',
      space: 'O(O)',
    },
  },
  'prep-database-monthly-payment-totals': {
    'sql-query': sqlGuide(
      'Group by month and conditionally sum paid and refunded amounts in separate CASE expressions.',
    ),
    'sort-and-reduce-month-runs': {
      summary:
        'Sort a copy of the payments by month, then reduce each contiguous month run by summing paid and refunded amounts into separate accumulators while ignoring pending rows.',
      time: 'O(P log P)',
      space: 'O(P)',
    },
  },
  'prep-database-customers-above-average-spend': {
    'sql-query': sqlGuide(
      'Build one total per customer in a CTE, including zero-order customers, then compare each total with the average of those totals.',
    ),
    'scan-orders-per-customer': {
      summary:
        'Compute each customer’s total spend by scanning the orders list once per customer, accumulate the grand total across all customers, and keep customers whose total times the customer count exceeds the grand total.',
      time: 'O(C·O)',
      space: 'O(C)',
    },
  },
  'prep-database-reporting-hierarchy-depth': {
    'sql-query': sqlGuide(
      'Anchor a recursive CTE at root employees and repeatedly join direct reports, adding one to depth per level.',
    ),
    'follow-parent-chains': {
      summary:
        'Index employees by ID, then for each employee walk upward through managerId links until reaching a root (managerId = 0) or a missing manager. Emit the employee and step count only when the chain reaches a root.',
      time: 'O(E·H) where H is hierarchy height',
      space: 'O(E)',
    },
  },
  'imp-26-subsets': {
    'binary-mask-enumeration': {
      summary:
        'Count from zero through 2ⁿ − 1 and include an input value whenever its bit is set. Every mask names one subset; building all 2ⁿ returned subsets costs n work per mask in the worst case.',
      time: 'O(n·2ⁿ)',
      space: 'O(n·2ⁿ) including output',
    },
  },
  'imp-24-number-of-islands': {
    'breadth-first-flood-fill': {
      summary:
        'When a land cell starts a new island, mark it as water and flood its four neighbors with a queue. Mark cells as they enter the queue so each cell is processed once; this method mutates the grid.',
      time: 'O(rows·columns)',
      space: 'O(rows·columns)',
    },
  },
  'imp-0-08-topological-sort-with-dfs': {
    'indegree-queue-topological-sort': {
      summary:
        'Count incoming edges, queue every zero-indegree vertex, and release neighbors as their last incoming edge is removed. If fewer than V vertices are emitted, the graph contains a cycle.',
      time: 'O(V + E)',
      space: 'O(V)',
    },
  },
  'imp-58-climbing-stairs': {
    'top-down-memoization': {
      summary:
        'Ask recursively for the ways to reach the previous two steps, then cache each step count after its first calculation. The cache prevents the exponential repetition of plain recursion, while the stack still reaches depth n.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'imp-61-edit-distance': {
    'top-down-memoization': {
      summary:
        'Cache the edit distance for each pair of suffix positions. Matching characters advance together; otherwise try insertion, deletion, and replacement and keep the cheapest result. There are at most m·n interior states.',
      time: 'O(m·n)',
      space: 'O(m·n)',
    },
  },
  'prep-sliding-window-minimum-window-substring': {
    'requirement-window-map': {
      summary:
        'Count required bytes, expand the right edge until every required count is met, then shrink the left edge while the window stays valid. Both edges move forward once; u is the number of distinct byte values tracked.',
      time: 'O(|s| + |t|)',
      space: 'O(u)',
      languages: {
        java: {
          space: 'O(|s| + |t| + u)',
          note: 'UTF-8 byte arrays copy both input strings before the scan.',
        },
        python: {
          space: 'O(|s| + |t| + u)',
          note: 'UTF-8 byte arrays copy both input strings before the scan.',
        },
      },
    },
  },
  'prep-sorting-3sum': {
    'pair-complement-hash-set': {
      summary:
        'Sort the input, fix the first value, and remember values seen while scanning possible third values. A matching complement forms a triplet; a set removes duplicate triplets before the final result sort. Let K be the number of unique triplets.',
      time: 'O(n² + K log K)',
      space: 'O(n + K)',
    },
  },
  'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations': {
    'sorted-potential-reductions': {
      summary:
        'Put the lower-sum array first. Each die on that side can increase by at most 6 minus its value, and each die on the higher-sum side can decrease by at most its value minus 1. Sort these possible reductions largest first and take the fewest needed to close the gap.',
      time: 'O((m + n) log(m + n))',
      space: 'O(m + n)',
    },
  },
  'prep-sorting-minimum-deletions-to-make-character-frequencies-unique': {
    'descending-frequency-cap': {
      summary:
        'Count the 26 lowercase letters and process their frequencies from largest to smallest. Cap each next retained frequency below the previous retained one, stopping at zero; the difference is how many copies of that letter must be deleted.',
      time: 'O(n) with a fixed 26-letter alphabet',
      space: 'O(1)',
    },
  },
  'prep-sorting-max-chunks-to-make-sorted-ii': {
    'prefix-suffix-boundaries': {
      summary:
        'Precompute the minimum value in every suffix, then sweep left to right with the largest value seen so far. A chunk can end exactly where the left maximum is no greater than the next suffix minimum, even when values repeat.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-sorting-top-k-frequent-elements': {
    'bounded-min-heap': {
      summary:
        'Count occurrences, then keep only the k strongest frequency entries in a min heap. When the heap grows past k, remove its least frequent entry; the remaining values are the answer. Let u be the number of distinct values.',
      time: 'O(n + u log k)',
      space: 'O(u + k)',
    },
  },
  'prep-sorting-the-number-of-weak-characters-in-the-game': {
    'pairwise-dominance-search': {
      summary:
        'For each character, look for any other character with both strictly greater attack and strictly greater defense. Stop that character’s search on the first witness; the direct check avoids sorting but can compare every pair.',
      time: 'O(n²)',
      space: 'O(1)',
    },
  },
  'prep-sorting-sort-integers-by-the-power-value': {
    'iterative-path-cache': {
      summary:
        'Walk each Collatz path until it reaches a cached value, then fill the path’s step counts backward. Sort the requested values by cached power and by value on ties. Let r be the range size and c the number of newly cached Collatz states.',
      time: 'O(c + r log r) expected',
      space: 'O(c + r)',
    },
  },
  'prep-intervals-merge-intervals': {
    'endpoint-event-sweep': {
      summary:
        'Turn every interval into a start and end event, sort the events, and emit a merged interval whenever the active count returns to zero. Start events precede end events at equal coordinates so touching intervals merge.',
      time: 'O(n log n)',
      space: 'O(n)',
    },
  },
  'prep-intervals-count-intervals-range': {
    'inclusive-endpoint-event-sweep': {
      summary:
        'Place an event at each inclusive start and immediately after each inclusive end. Sweep the sorted coordinates, adding the distance since the previous event only while at least one interval is active. Group events at the same coordinate so overlapping intervals are counted once.',
      time: 'O(n log n)',
      space: 'O(n)',
      languages: {
        go: {
          note: 'An interval ending at the maximum int is closed after the last event without incrementing its endpoint.',
        },
        java: {
          note: 'An interval ending at Long.MAX_VALUE is closed after the last event without incrementing its endpoint.',
        },
      },
    },
  },
  'prep-intervals-distance-of-nearest-stores': {
    'balanced-kd-tree-nearest-search': {
      summary:
        'Build a balanced spatial tree by alternating x and y median splits. For each customer, search the nearer branch first and visit the farther branch only when its splitting plane could beat the best squared distance. With s stores and c customers, pruning is often effective but can still visit every store per customer.',
      time: 'O(s log² s + c·s) worst case',
      space: 'O(s + c) including output',
    },
  },
  'prep-intervals-draw-skyline': {
    'active-building-max-heap': {
      summary:
        'Sort buildings by their left edge and keep started buildings in a max heap by height. Advance to the next start or current tallest building’s right edge, discard expired heap entries, and emit a key point only when the visible height changes.',
      time: 'O(n log n)',
      space: 'O(n) including output',
    },
  },
  'prep-intervals-insert-interval': {
    'sort-and-merge-all-intervals': {
      summary:
        'Copy the old intervals and the new one, sort everything by start, then merge any interval whose start is at or before the previous end. This also handles unsorted input, but gives up the linear scan available when the input is already sorted and disjoint.',
      time: 'O(n log n)',
      space: 'O(n) including output',
    },
  },
  'prep-intervals-is-overlapped': {
    'separating-axis-rejection': {
      summary:
        'Check whether one rectangle lies wholly to the left, right, above, or below the other. Reject any separated pair; using non-strict comparisons also rejects rectangles that touch only at an edge or corner.',
      time: 'O(1)',
      space: 'O(1)',
    },
  },
  'prep-intervals-is-square': {
    'sorted-distance-signature': {
      summary:
        'Compute and sort all six squared distances between the four points. A nondegenerate square has four equal positive side distances and two equal diagonals, each twice a side distance; no orientation or point order is assumed.',
      time: 'O(1) for four points',
      space: 'O(1)',
    },
  },
  'prep-intervals-meeting-rooms-ii': {
    'end-time-min-heap': {
      summary:
        'Visit meetings in start order. Reuse a room when the earliest occupied room ends at or before the next start, then record that meeting’s end in a min heap. The final heap size is the number of rooms allocated, including rooms that may already be free.',
      time: 'O(n log n)',
      space: 'O(n)',
    },
  },
  'prep-intervals-schedule-meetings': {
    'separate-start-end-sweep': {
      summary:
        'Sort starts and ends separately. For each start after the first, compare it with the preceding end; a start earlier than that end means two meetings overlap, while equality is allowed.',
      time: 'O(n log n)',
      space: 'O(n)',
    },
  },
  'prep-intervals-weighted-job-scheduler': {
    'start-time-profit-sweep': {
      summary:
        'Sort jobs by start time and keep candidate schedules in a min heap by finish time. Before each job, fold every completed candidate into the best available profit, then offer a new candidate that adds this job’s profit. Finish by draining the heap.',
      time: 'O(n log n)',
      space: 'O(n)',
    },
  },
  'prep-prefix-sum-subarray-sum-equals-k': {
    'prefix-pair-scan': {
      summary:
        'Build prefix sums so each candidate subarray sum is one subtraction, then check every left/right boundary pair. The prefix array uses linear memory, but the pair scan remains quadratic.',
      time: 'O(n²)',
      space: 'O(n)',
    },
  },
  'prep-prefix-sum-array-manipulation': {
    'event-map-sweep': {
      summary:
        'Record each range addition at its start and a matching subtraction just after its end, then sweep only the sorted event positions. The running sum is constant between events; check each in-bounds segment so a fully covered array can correctly have a negative maximum.',
      time: 'O(q log q) for q queries',
      space: 'O(q)',
      languages: {
        go: {
          note: 'Event positions use int64 so end + 1 remains representable when end is MaxInt32.',
        },
        java: {
          note: 'Event positions use long so end + 1 remains representable when end is Integer.MAX_VALUE.',
        },
      },
    },
  },
  'prep-prefix-sum-continuous-subarray-sum': {
    'eligible-remainder-set': {
      summary:
        'Build prefix sums modulo k, then scan possible end positions. Before checking an end, make the prefix from two positions earlier eligible; equal remainders now prove a qualifying subarray of length at least two. This separates the length rule from the remainder lookup.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-math-powx-n': {
    'recursive-exponentiation': {
      summary:
        'Compute half the exponent once, square that result, and multiply by the base only for an odd exponent. Negative exponents use the reciprocal; each recursive call halves the remaining exponent.',
      time: 'O(log |n|)',
      space: 'O(log |n|)',
    },
  },
  'prep-streams-io-find-kth-largest-in-stream': {
    'descending-sorted-buffer': {
      summary:
        'Keep only the k largest values in descending order. Find each new value’s insertion position, shift the following values, and drop the smallest when the buffer exceeds k; the last retained value is the current k-th largest.',
      time: 'O(m log m) build; O(k) per add',
      space: 'O(m) build; O(k) retained',
      languages: {
        java: {
          note: 'Java inserts each of the m initial values into the bounded list.',
          time: 'O(mk) build; O(k) per add',
          space: 'O(k)',
        },
      },
    },
  },
  'prep-streams-io-find-median-in-stream': {
    'sorted-insertion-list': {
      summary:
        'Keep every value in sorted order. Binary search finds where each arrival belongs, then insertion shifts the suffix; read the middle value or average the two middle values for the median.',
      time: 'O(n) per add',
      space: 'O(n) stored values',
    },
  },
  'prep-streams-io-merge-k-sorted-streams-in-one': {
    'pairwise-divide-and-conquer': {
      summary:
        'Merge neighboring sorted streams in pairs, then merge the results in pairs until one list remains. Each round touches every element once, and the number of rounds grows with log k for k streams and N total values.',
      time: 'O(N log(k + 1))',
      space: 'O(N) including output',
    },
  },
  'prep-streams-io-add-spaces-around-parentheses-in': {
    'replace-and-collapse-tokens': {
      summary:
        'Insert ordinary spaces around each parenthesis, split only on ordinary spaces, and rejoin nonempty pieces with one space. Tabs and newlines stay as characters rather than being collapsed.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-streams-io-binary-tree-in-order-iterator': {
    'precomputed-inorder-values': {
      summary:
        'Traverse the whole tree in order once and store its values in a list. The iterator then answers hasNext and next by checking and advancing an index, trading linear setup memory for constant-time reads.',
      time: 'O(n) build; O(1) per next',
      space: 'O(n) stored values and call stack',
    },
  },
  'prep-streams-io-check-palindrome-in-stream': {
    'incremental-prefix-check': {
      summary:
        'Append each arriving ASCII character and compare the entire retained prefix from both ends. Every call can answer whether the prefix is a palindrome, while repeated scans make processing n arrivals quadratic overall.',
      time: 'O(n) per arrival; O(n²) total',
      space: 'O(n)',
    },
  },
  'prep-streams-io-clean-directories-recursively': {
    'postorder-directory-list': {
      summary:
        'Visit child directories before parents, removing a directory only when it has no entries after its empty children are removed. Files remain untouched, and the root is removed if it becomes empty.',
      time: 'O(E + D log D) for E entries and D directories',
      space: 'O(E + D) traversal and directory list',
      languages: {
        python: {
          note: 'Python walks the tree bottom-up without sorting directory paths.',
          time: 'O(E)',
          space: 'O(E) traversal state',
        },
        java: {
          note: 'Java walks the tree in postorder without sorting directory paths.',
          time: 'O(E)',
          space: 'O(H) traversal stack for tree height H',
        },
      },
    },
  },
  'prep-streams-io-count-words-in-file': {
    'whole-file-field-split': {
      summary:
        'Read the entire text file, then count maximal runs of non-whitespace characters. This is direct for a small file, but the whole file must fit in memory; B is its byte length.',
      time: 'O(B)',
      space: 'O(B)',
    },
  },
  'prep-streams-io-find-files-size-larger-than-5m': {
    'walk-dir-size-filter': {
      summary:
        'Walk the real directory tree, inspect only regular files, collect paths whose sizes exceed 5 MiB, then sort the matches. Directories and symbolic links are excluded; E is entries visited and M is matching files.',
      time: 'O(E + M log M)',
      space: 'O(E + M) traversal and output',
      languages: {
        go: {
          note: 'Go WalkDir sorts names within each directory during traversal.',
          time: 'O(E log E + M log M) worst case',
        },
      },
    },
  },
  'prep-streams-io-rate-limiter-iterator': {
    'calculated-token-wait': {
      summary:
        'Track elapsed time and refill a token bucket up to its burst capacity. When no full token is available, calculate the time until the next one and sleep; each returned value consumes one token.',
      time: 'O(1) work per next, plus required wait',
      space: 'O(1) beyond the source list',
    },
  },
  'prep-streams-io-reverse-content-of-file-in-place': {
    'random-access-byte-swap': {
      summary:
        'Open the file for random access and swap the bytes at its two ends, moving inward until the indices meet. File length stays the same; this reverses bytes, not Unicode characters.',
      time: 'O(B) for B file bytes',
      space: 'O(1)',
      languages: {
        python: {
          note: 'Python memory-maps the file for indexed byte writes.',
          space: 'O(B) mapped address space',
        },
      },
    },
  },
  'prep-streams-io-file-line-iterator': {
    'lookahead-buffered-reader': {
      summary:
        'Read lines lazily and keep at most the next line ready for hasNext/next. Call close after use to release the file; L is the longest line and B is the reader buffer, so the entire file is never loaded.',
      time: 'O(L) per line',
      space: 'O(L + B)',
      languages: {
        java: {
          note: 'Files.lines supplies a lazy stream and iterator; close the stream to release the file.',
        },
      },
    },
  },
  'prep-design-lru-cache': {
    'timestamp-eviction-scan': {
      summary:
        'Record a recency timestamp with each cached value. Reads and updates refresh that timestamp; inserting into a full cache scans all C entries to evict the oldest instead of maintaining a linked list.',
      time: 'O(1) get; O(C) worst-case put',
      space: 'O(C)',
    },
  },
  'prep-design-amount-of-new-area-painted-each-day': {
    'sorted-interval-union': {
      summary:
        'Keep the already painted range as sorted, disjoint intervals. For each new half-open interval, subtract its overlaps from that day’s area and merge every touching covered interval. D is the number of painting days.',
      time: 'O(D²) total for D days',
      space: 'O(D)',
    },
  },
  'prep-design-design-an-expression-tree-with-evaluate-function': {
    'reverse-postfix-builder': {
      summary:
        'Read postfix tokens from the end: an operator first builds its right child, then its left. Evaluate the resulting tree after both children are ready, using an explicit postorder stack. T is the token count.',
      time: 'O(T) build and evaluate',
      space: 'O(T) nodes and evaluation state',
    },
  },
  'prep-design-design-in-memory-file-system': {
    'flat-path-index': {
      summary:
        'Store complete directory paths in a set and file contents in a map. Listing scans stored paths for immediate children and sorts their names, so a deep path is simple to create but listings grow with the whole index. P is stored paths, L is maximum path length, and C is stored content bytes.',
      time: 'O(P·L log P) ls; O(L²) mkdir; O(C) append',
      space: 'O(P·L + C)',
    },
  },
  'prep-design-design-parking-system': {
    'type-keyed-capacity-map': {
      summary:
        'Map each car type to its remaining spaces. Accept a car only when that type has capacity, then decrement its count; the three possible types keep the map fixed in size.',
      time: 'O(1) per car',
      space: 'O(1)',
    },
  },
  'prep-design-design-tic-tac-toe': {
    'board-line-scan': {
      summary:
        'Write each move to an n-by-n board, then scan its row, column, and both diagonals for a win. This makes the board visible at every step, while each move costs linear time instead of updating counters.',
      time: 'O(n) per move',
      space: 'O(n²)',
    },
  },
  'prep-design-detect-squares': {
    'row-indexed-square-counts': {
      summary:
        'Count repeated points by row and x-coordinate. For a query, choose each other x-coordinate on the same row and multiply the point counts at both possible square heights; R is the number of distinct x-coordinates on that row.',
      time: 'O(1) average add; O(R) count',
      space: 'O(P) distinct points',
    },
  },
  'prep-design-dictionary-and-spell': {
    'sorted-word-index': {
      summary:
        'Keep unique words in sorted order. Binary search finds an exact word or the first possible prefix match, then suggestions walk forward in lexical order; insertion must shift later words. N is word count, L is word length, and K is returned suggestions.',
      time: 'O(N + L) add; O(L log N) search; O(L log N + K·L) suggest',
      space: 'O(total stored word characters)',
    },
  },
  'prep-design-dot-product-of-two-sparse-vectors': {
    'dense-vector-scan': {
      summary:
        'Keep all n positions, including zeroes, and multiply matching positions in one pass. It is direct and fast for dense input, but gives up the sparse representation’s memory and nonzero-only work.',
      time: 'O(n) construction and dot product',
      space: 'O(n) per vector',
    },
  },
  'prep-design-exclusive-time-of-functions': {
    'nested-duration-frames': {
      summary:
        'Push a frame for each function start. At its end, subtract the total duration of completed child calls from its inclusive duration, then add that duration to its parent’s child total. M is log entries and D is maximum nesting depth.',
      time: 'O(M + n) for n functions',
      space: 'O(n + D)',
    },
  },
  'prep-design-find-median-from-data-stream': {
    'ordered-stream-insertion': {
      summary:
        'Insert every new value into one sorted sequence, then read the middle one or two positions for the median. The query is constant time, but shifting values makes each insertion linear in the number stored.',
      time: 'O(n) add; O(1) median',
      space: 'O(n)',
    },
  },
  'prep-design-find-servers-that-handled-most-number-of-requests': {
    'circular-availability-scan': {
      summary:
        'For request i, try servers in circular order starting at i mod K and use the first whose busy-until time has passed. Track each server’s handled count, then return every maximum; R is requests and K is servers.',
      time: 'O(R·K)',
      space: 'O(K)',
    },
  },
  'prep-design-guess-the-word': {
    'expected-survivors-guessing': {
      summary:
        'For each remaining candidate, group possible secrets by matching-position count and choose the guess with the smallest sum of squared group sizes. The feedback leaves only its matching group; N is candidates and L is word length, with at most ten guesses.',
      time: 'O(10·N²·L)',
      space: 'O(N + L)',
    },
  },
  'prep-design-insert-delete-getrandom-o1': {
    'sorted-values-baseline': {
      summary:
        'Keep values sorted so membership has a binary-search insertion point and random selection can choose a uniform array index. Inserting or removing still shifts later elements, unlike the hash-map-and-swap reference method.',
      time: 'O(n) insert/remove; O(1) random',
      space: 'O(n)',
    },
  },
  'prep-design-load-balancer': {
    'rotating-server-queue': {
      summary:
        'Rotate the next server to the back after serving it. Track how many at the back have already served this lap so an added server joins after the unserved group; locating or inserting a server still scans the queue.',
      time: 'O(1) next; O(n) add/remove',
      space: 'O(n)',
      languages: {
        go: {
          time: 'O(1) amortized next; O(n) add/remove',
          note: 'The Go slice may occasionally copy its backing array while rotating.',
        },
      },
    },
  },
  'prep-design-log-analyzer': {
    'lazy-reporting': {
      summary:
        'Store each log line unchanged on ingest. A report scans every stored line, takes its first token as the normalized level, and counts levels plus total lines; C is all stored text characters.',
      time: 'O(1) ingest; O(C) report',
      space: 'O(C)',
    },
  },
  'prep-design-logger-rate-limiter': {
    'expiring-message-queue': {
      summary:
        'Keep accepted messages in timestamp order and a set of currently blocked text. Expire entries at least ten seconds old before checking a new message; each accepted entry enters and leaves the queue once. A is active accepted messages.',
      time: 'O(1) amortized per call',
      space: 'O(A)',
    },
  },
  'prep-design-meeting-rooms-iii': {
    'direct-room-availability-scan': {
      summary:
        'Sort meetings by start, then scan room availability to take the lowest free room or the one released earliest. Preserve each meeting’s duration when delayed and count bookings per room; M is meetings and N is rooms.',
      time: 'O(M log M + M·N)',
      space: 'O(M + N) including sorting',
    },
  },
  'prep-design-my-calendar-i': {
    'binary-search-calendar-insertion': {
      summary:
        'Keep bookings sorted by start. Binary search the insertion point and test only its two neighbors for overlap; successful insertion shifts later bookings, so N is current bookings.',
      time: 'O(N) per booking',
      space: 'O(N)',
    },
  },
  'prep-design-phone-directory': {
    'prefix-bucket-directory': {
      summary:
        'Index each new number under every one of its prefixes, then return matching contact names from that prefix bucket. Updating an existing number changes its name without duplicating it in buckets; L is number length and K is matches.',
      time: 'O(L²) add; O(K·L) suggest',
      space: 'O(N·L²) worst-case prefix text',
    },
  },
  'prep-design-random-pick-index': {
    'preindexed-target-positions': {
      summary:
        'Build a list of positions for each value once, then choose a random position from the target’s list. This makes repeated picks constant time at the cost of storing all n indices.',
      time: 'O(n) build; O(1) pick',
      space: 'O(n)',
    },
  },
  'prep-design-random-pick-with-weight': {
    'expanded-weight-tickets': {
      summary:
        'Repeat index i exactly weight[i] times in a ticket array, then choose a uniform ticket. The result has the requested distribution, but memory scales with W, the sum of weights.',
      time: 'O(W) build; O(1) pick',
      space: 'O(W)',
    },
  },
  'prep-design-range-module': {
    'dynamic-coverage-segment-tree': {
      summary:
        'Represent the fixed coordinate domain with lazily created covered or uncovered tree nodes. Split a uniform node only when a partial update needs it, and collapse equal children afterward; U is domain size and M is update count.',
      time: 'O(log U) add/remove/query',
      space: 'O(M log U) worst-case nodes',
    },
  },
  'prep-design-read-n-characters-given-read4-ii-call-multiple-times': {
    'dynamic-pending-character-queue': {
      summary:
        'Call read4 until the queue holds enough characters or reaches end of file, then move at most n characters to the caller’s output. Any over-read stays queued for the next call; buffering the whole request can use linear temporary space.',
      time: 'O(n) per read',
      space: 'O(n) temporary buffer',
    },
  },
  'prep-design-rle-iterator': {
    'expanded-value-buffer': {
      summary:
        'Expand each count-value pair into repeated values during construction. Advancing by n values then becomes an index change, but T, the total decoded length, determines memory rather than the compressed input size.',
      time: 'O(T) build; O(1) next',
      space: 'O(T)',
    },
  },
  'prep-design-sequentially-ordinal-rank-tracker': {
    'deferred-full-ranking-sort': {
      summary:
        'Append each new location, then sort all N locations by descending score and ascending name whenever get is called. Return the next rank by counting prior gets; this favors cheap adds over repeated ranking queries.',
      time: 'O(1) add; O(N log N) get',
      space: 'O(N)',
    },
  },
  'prep-design-snapshot-array': {
    'full-state-snapshots': {
      summary:
        'Keep one mutable array and copy all N cells for every snapshot. A read indexes the chosen saved copy directly, making get constant time while S snapshots occupy N times S cells.',
      time: 'O(1) set/get; O(N) snap',
      space: 'O(N·S)',
    },
  },
  'prep-design-stock-price-fluctuation': {
    'sorted-price-ledger': {
      summary:
        'Map each timestamp to its current price and keep all current prices sorted. A correction removes the old price before inserting the new one; min and max are ends of the sorted ledger, while updates shift up to N prices.',
      time: 'O(N) update; O(1) current/min/max',
      space: 'O(N)',
    },
  },
  'prep-design-tiny-url': {
    'decimal-counter-short-codes': {
      summary:
        'Assign the next decimal integer as a short code for each distinct long URL, and keep maps in both directions. Re-encoding a known URL returns the same code; L is the looked-up URL length.',
      time: 'O(L) expected per encode/decode',
      space: 'O(total stored URL characters)',
    },
  },
  'prep-design-version-control-snapshot': {
    'per-key-change-log': {
      summary:
        'Append each set to that key’s versioned history. To read an older version, scan that key’s changes backward until the first version at or before the request; H is changes to the key and E is all changes.',
      time: 'O(1) amortized set; O(H) get',
      space: 'O(E)',
    },
  },
  'imp-0-01-bfs-shortest-reach': {
    'bellman-ford-relaxation': {
      summary:
        'Treat each undirected edge as having weight six and relax both directions repeatedly until distances stop changing. It reaches the same shortest distances as BFS, but scans all E edges up to V minus one times.',
      time: 'O(V·E) worst case',
      space: 'O(V)',
    },
  },
  'imp-0-02-clone-graph': {
    'iterative-breadth-first-clone': {
      summary:
        'Create the starting node’s copy, then visit original nodes in a queue. A map gives every original exactly one clone before wiring its neighbor references, so cycles and shared neighbors stay intact.',
      time: 'O(V + E)',
      space: 'O(V + E) including the clone',
    },
  },
  'imp-0-03-find-shortest-path-with-bfs': {
    'two-distance-path-reconstruction': {
      summary:
        'Run BFS from the source and another BFS from the destination over reversed edges. Walk forward only through neighbors one step farther from the source and one step closer to the destination; this reconstructs a shortest path without storing parents during BFS.',
      time: 'O(V + E)',
      space: 'O(V + E) for reverse edges and distances',
    },
  },
  'imp-0-04-graph-traversal': {
    'iterative-frontier-traversals': {
      summary:
        'Use an explicit stack for depth-first order and one frontier list per breadth-first layer. Mark nodes by identity so duplicate labels do not merge distinct nodes; reversing DFS neighbor pushes preserves the intended visit order.',
      time: 'O(V + E)',
      space: 'O(V + E) worst-case pending frontier',
    },
  },
  'imp-0-05-has-path-from-source-to-destination': {
    'recursive-dfs-reachability': {
      summary:
        'Start a recursive DFS at the source, mark each vertex before exploring its neighbors, and return as soon as the destination appears. The visited marks prevent cycles; recursion depth can reach V.',
      time: 'O(V + E)',
      space: 'O(V)',
    },
  },
  'imp-0-06-print-all-paths-from-source-to-destination': {
    'explicit-path-state-stack': {
      summary:
        'Put each partial simple path on a stack together with its own visited set. Copy that state for every unvisited neighbor, so branches cannot hide vertices from one another; B is explored partial paths and V is vertices.',
      time: 'O(V·B)',
      space: 'O(V·B) including pending paths and results',
    },
  },
  'imp-0-07-shortest-distance-from-all-buildings': {
    'progressive-grid-marking': {
      summary:
        'BFS from each building, accumulating distances only through empty cells reached by every earlier building. Decrease an in-place grid mark after each search, so unreachable cells are excluded from later queues; B is buildings and R by C is grid size.',
      time: 'O(B·R·C)',
      space: 'O(R·C) plus the mutated input grid',
    },
  },
  'imp-1-subset-component': {
    'iterative-subset-dsu': {
      summary:
        'Enumerate subsets of the A values with at least two set bits. For each subset, start a fresh 64-bit disjoint-set structure and join every bit touched by a selected value; single-bit values only multiply the final count.',
      time: 'O(64·A·2^A)',
      space: 'O(64 + A)',
    },
  },
  'imp-10-word-ladder': {
    'bidirectional-bfs': {
      summary:
        'Grow word frontiers from both endpoints and always expand the smaller frontier. Change one character at a time and stop when the frontiers meet; N is dictionary words and L is word length.',
      time: 'O(26·N·L²) worst case',
      space: 'O(N·L)',
    },
  },
  'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati': {
    'remaining-budget-dominance': {
      summary:
        'BFS in path-length order while recording the largest obstacle budget seen at each cell. Discard a later arrival with no more budget than an earlier one, since it cannot open a better continuation; R by C is grid size and K is eliminations.',
      time: 'O(R·C·K) worst case',
      space: 'O(R·C·K) worst-case queued states',
    },
  },
  'imp-12-shortest-path-in-binary-matrix': {
    'a-star-grid-search': {
      summary:
        'Prioritize each open cell by steps already taken plus Chebyshev distance to the goal. That heuristic never overestimates eight-direction movement; a distance grid rejects stale heap entries, and N is the grid side length.',
      time: 'O(N² log N) worst case',
      space: 'O(N²)',
    },
  },
  'imp-13-robot-room-cleaner': {
    'iterative-backtracking-stack': {
      summary:
        'Keep a stack frame with each cleaned cell’s relative coordinates, entry heading, and next direction to try. After finishing a cell, physically move the robot back and restore its heading before resuming the parent frame; C is reachable cells.',
      time: 'O(C) robot moves and turns',
      space: 'O(C)',
    },
  },
  'imp-14-the-earliest-moment-when-everyone-become-friends': {
    'binary-search-connectivity-time': {
      summary:
        'Sort L friendship logs by time. Binary search the earliest prefix whose fresh disjoint-set build connects all N people; each connectivity check replays that prefix from scratch.',
      time: 'O(L log L + (L + N)·log L·α(N))',
      space: 'O(L + N)',
    },
  },
  'imp-15-find-all-possible-recipes-from-given-supplies': {
    'fixed-point-availability-scan': {
      summary:
        'Repeatedly scan recipes and add any whose ingredients are all available. Each successful pass can unlock another recipe; stop when a full pass adds none. R is recipes, I is ingredient mentions, and S is supplies.',
      time: 'O(R·(R + I)) worst case',
      space: 'O(R + S)',
    },
  },
  'imp-16-detonate-the-maximum-bombs': {
    'bfs-detonation-spread': {
      summary:
        'Build a directed edge from each bomb to every bomb inside its blast radius. Start a BFS at every bomb and count reachable detonations, taking the largest; N is bombs.',
      time: 'O(N³) worst case',
      space: 'O(N²)',
    },
  },
  'imp-17-maximal-network-rank': {
    'adjacency-matrix-rank': {
      summary:
        'Count each city’s roads and record direct connections in a boolean matrix. Check every pair: add its degrees and subtract one when their shared road would otherwise be counted twice.',
      time: 'O(N² + E)',
      space: 'O(N²)',
    },
  },
  'imp-18-number-of-good-paths': {
    'active-value-groups-union-find': {
      summary:
        'Activate nodes from smaller to larger value, unioning each with already active neighbors. Within each equal-value group, count endpoints in the same component and add their pairs; N is nodes and E is edges.',
      time: 'O(N log N + E·α(N))',
      space: 'O(N + E)',
    },
  },
  'imp-19-maximum-score-of-a-node-sequence': {
    'full-neighbor-path-enumeration': {
      summary:
        'Treat each edge as the middle of a four-node sequence and try every neighbor on its left against every neighbor on its right. Reject repeated vertices and keep the largest score; E is edges and Δ is maximum degree.',
      time: 'O(E·Δ²) worst case',
      space: 'O(N + E)',
    },
  },
  'imp-2-alien-dictionary': {
    'depth-first-character-order': {
      summary:
        'Compare adjacent words to add the first differing-character precedence edge, rejecting an invalid longer-before-prefix pair. DFS uses visiting and finished states to detect cycles, then reverses postorder into a valid alphabet; W is input characters, C is symbols, and E is edges.',
      time: 'O(W + C log C + E log C)',
      space: 'O(C + E)',
    },
  },
  'imp-20-course-schedule': {
    'dfs-topological-sort': {
      summary:
        'Build prerequisite-to-course edges, then DFS with visiting and finished states. A back edge means a cycle and no valid schedule; otherwise reverse completion order for a topological course order.',
      time: 'O(V + E)',
      space: 'O(V + E)',
    },
  },
  'imp-22-find-degree-of-vertex': {
    'explicit-adjacency-counting': {
      summary:
        'Count entries in the chosen undirected adjacency list, or add the incoming and outgoing list lengths for a directed vertex. This explicit scan illustrates what the degree represents.',
      time: 'O(degree of the queried vertex)',
      space: 'O(1)',
    },
  },
  'imp-23-detect-cycle': {
    'union-find-and-kahn-elimination': {
      summary:
        'For an undirected graph, join each edge once and report a cycle if its endpoints already share a component. For a directed graph, repeatedly remove indegree-zero vertices; unremoved vertices belong to a cycle.',
      time: 'O((V + E)·α(V)) undirected; O(V + E) directed',
      space: 'O(V)',
    },
  },
  'imp-25-critical-connections-in-a-network': {
    'edge-removal-reachability-check': {
      summary:
        'Exclude each edge in turn, search from one endpoint, and call it a bridge if the other endpoint becomes unreachable. Edge indices keep parallel connections distinct; V is vertices and E is edges.',
      time: 'O(E·(V + E))',
      space: 'O(V + E)',
    },
  },
  'imp-3-remove-invalid-parentheses': {
    'stack-index-filter': {
      summary:
        'First count the minimum left and right parentheses that must be removed. Backtrack through keep-or-remove choices while tracking balance, then deduplicate and sort every valid minimum-removal answer; p is parentheses and R is distinct answers.',
      time: 'O(n²·2^p) worst case including output sorting',
      space: 'O(n·R) for distinct answers',
    },
  },
  'imp-4-floyd-city-of-blinding-lights': {
    'all-sources-dijkstra': {
      summary:
        'Keep the smallest direct weight for each ordered vertex pair, then run dense-array Dijkstra from every source. Answer each query from the stored distance table; this version assumes nonnegative weights and scans all V vertices per selection.',
      time: 'O(V³ + E + Q)',
      space: 'O(V² + Q)',
    },
  },
  'imp-5-swim-in-rising-water': {
    'binary-search-reachability': {
      summary:
        'Binary search the lowest water level that permits a path. At each candidate level, BFS only through cells at or below that elevation; N is grid width and H is the elevation range.',
      time: 'O(N² log H)',
      space: 'O(N²)',
    },
  },
  'imp-6-find-shortest-path-with-dijkstra-s': {
    'bellman-ford-edge-relaxation': {
      summary:
        'Relax every reachable directed edge repeatedly until distances stop changing or V minus one passes finish. Unlike Dijkstra, this does not choose a minimum frontier vertex; V is vertices and E is edges.',
      time: 'O(V·E) worst case',
      space: 'O(V)',
    },
  },
  'imp-7-is-graph-bipartite': {
    'dfs-two-coloring': {
      summary:
        'DFS every disconnected component, alternating two colors across edges. An edge connecting equal colors proves the graph cannot be bipartite; recursion can reach V deep.',
      time: 'O(V + E)',
      space: 'O(V)',
    },
  },
  'imp-8-merging-communities': {
    'iterative-rank-union-find': {
      summary:
        'Use parent pointers, rank, component size, and iterative path compression. Merge commands join roots, while a size query reads the representative’s count; N is members and Q is commands.',
      time: 'O(Q·α(N)) after input parsing',
      space: 'O(N + Q) with tokenized input',
    },
  },
  'imp-9-similar-string-groups': {
    'similarity-graph-components': {
      summary:
        'Compare every string pair and connect them when they match or differ in exactly two positions. DFS counts connected components of that graph; N is strings and L is string length.',
      time: 'O(N²·L)',
      space: 'O(N²) worst-case edges',
    },
  },
  'imp-27-combinations': {
    'lexicographic-index-advance': {
      summary:
        'Start with 1 through k, emit that combination, then advance its rightmost position that can still increase and reset the following positions. This enumerates the C(n,k) answers in lexicographic order without recursive search.',
      time: 'O(k·C(n,k)) including output',
      space: 'O(k·C(n,k)) including output',
    },
  },
  'imp-28-combination-of-subset-strings': {
    'base-n-string-counter': {
      summary:
        'Treat each length-k output as a base-N number whose digits index the N input characters. Count from zero through N^k minus one and decode each position; repeated characters in the input can produce repeated strings.',
      time: 'O(k·N^k)',
      space: 'O(k·N^k) including output',
    },
  },
  'imp-29-combination-sum-ii': {
    'duplicate-group-selection': {
      summary:
        'Sort candidates and process each equal-value run as one choice: take zero through its available count, then recurse on the next distinct value. This avoids duplicate combinations while still using each input occurrence at most once.',
      time: 'O(n log n + n·2^n) worst case',
      space: 'O(n·2^n) including output',
    },
  },
  'imp-30-decode-numbers': {
    'bottom-up-decoding-table': {
      summary:
        'At each digit position, store every decoded suffix. Walk backward, prepend the character for every matching dictionary key, and return the strings at position zero; D is digits, K is keys, L is longest key, and R is total characters in stored partial decodings.',
      time: 'O(D·K·L + R)',
      space: 'O(D + R)',
    },
  },
  'imp-31-expression-add-operators': {
    'deferred-stack-evaluation': {
      summary:
        'Enumerate every valid split and +, −, or × placement, skipping multi-digit numbers with leading zeroes. At each complete expression, evaluate with a term stack so multiplication binds before addition; n is digit count and R is matching expressions.',
      time: 'O(n·4^n) worst case',
      space: 'O(n² + n·R) including answers',
    },
  },
  'imp-32-generate-binary-strings': {
    'iterative-bit-expansion': {
      summary:
        'Begin with the empty string. At each of n positions, duplicate every current prefix with a 0 and a 1, yielding all 2^n binary strings without recursion.',
      time: 'O(n·2^n)',
      space: 'O(n·2^n) including output',
    },
  },
  'imp-33-strobogrammatic-number-ii': {
    'center-out-construction': {
      summary:
        'Start at an empty center for even length or 0, 1, and 8 for odd length. Wrap each shorter value in a rotation-valid pair, excluding a leading zero on the final wrap; n is requested length.',
      time: 'O(n·5^(n/2))',
      space: 'O(n·5^(n/2)) including output',
    },
  },
  'imp-34-generate-parentheses': {
    'catalan-composition': {
      summary:
        'Build all answers for smaller pair counts, then compose each n-pair answer as an opening pair around one smaller answer followed by another smaller answer. Cₙ is the nth Catalan number.',
      time: 'O(n·Cₙ) including output',
      space: 'O(n·Cₙ) stored strings',
    },
  },
  'imp-36-letter-combinations-of-a-phone-number': {
    'iterative-cartesian-product': {
      summary:
        'Start with one empty prefix and extend every prefix by every letter on the next phone key. After D digits this produces P letter combinations, where P is the product of key sizes.',
      time: 'O(D·P)',
      space: 'O(D·P) including output',
    },
  },
  'imp-37-maximum-length-of-a-concatenated-string-with-uni': {
    'mask-state-dynamic-programming': {
      summary:
        'Reject words containing their own repeated letter, then represent each remaining word by a bit mask. Extend only prior masks with no overlapping bits and track the longest length; N is words and L is total input characters.',
      time: 'O(L + 2^N) worst case',
      space: 'O(2^N) stored states',
    },
  },
  'imp-38-nested-list-weight-sum': {
    'breadth-first-depth-sum': {
      summary:
        'Queue nested elements one level at a time. Multiply each integer by the current depth and enqueue children of lists; N is total nested elements.',
      time: 'O(N)',
      space: 'O(N) queue',
      languages: {
        python: {
          time: 'O(N²) worst case',
          note: 'The Python list removes its first element with pop(0), shifting the remaining queue on every removal.',
        },
      },
    },
  },
  'imp-39-different-ways-to-add-parentheses': {
    'bottom-up-interval-dp': {
      summary:
        'Parse numbers and operators once. For every operand interval, try each operator as the last operation and combine all values from its left and right subintervals; T is the total values generated across all intervals.',
      time: 'O(T) for all generated interval values',
      space: 'O(T) table and results',
    },
  },
  'imp-40-restore-ip-addresses': {
    'three-cut-enumeration': {
      summary:
        'Try the three split positions that make four parts of one to three digits. Reject leading zeroes and values above 255, then join the valid parts; the twelve-digit input bound keeps the search constant size.',
      time: 'O(1) under the 12-digit bound',
      space: 'O(1) bounded output',
    },
  },
  'imp-41-permutations': {
    'iterative-insertion-build': {
      summary:
        'Begin with the empty ordering. For each new value, copy every existing permutation with that value inserted at every possible position; n values produce n! output arrays.',
      time: 'O(n·n!)',
      space: 'O(n·n!) including output',
    },
  },
  'imp-42-cartesian-product-of-multiple-arrays': {
    'iterative-product-expansion': {
      summary:
        'Extend each partial tuple by every choice in the next array. After all D arrays, retain only the first occurrence of each tuple; P is the product of input array lengths before deduplication.',
      time: 'O(D·P)',
      space: 'O(D·P) including output',
    },
  },
  'imp-43-permutations': {
    'iterative-string-insertion': {
      summary:
        'Insert each new character at every position of every partial permutation, then join the final character lists into strings. It creates n! orderings and retains duplicates if input characters repeat.',
      time: 'O(n·n!)',
      space: 'O(n·n!) including output',
    },
  },
  'imp-44-word-search': {
    'explicit-dfs-stack': {
      summary:
        'Try each matching start cell with a stack frame holding cell, word index, and next direction. Mark a cell on entry and unmark it when backtracking so one path never reuses a cell; R by C is board size and L is word length.',
      time: 'O(R·C·4^L) worst case',
      space: 'O(R·C + L)',
    },
  },
  'imp-45-word-search-ii': {
    'per-word-depth-first-search': {
      summary:
        'Search the board separately for each word using DFS and a visited grid, returning each found word once. This avoids a shared trie but repeats many prefixes; W is words, R by C is board size, and L is maximum word length.',
      time: 'O(W·R·C·4^L) worst case',
      space: 'O(R·C + L + W) including answers',
    },
  },
  'imp-46-search-in-rotated-sorted-array': {
    'pivot-then-half-binary-search': {
      summary:
        'Binary search for the rotation pivot, then choose the sorted half whose value range can contain the target and binary search that half. This separates the two invariants instead of folding them into one loop.',
      time: 'O(log n)',
      space: 'O(1)',
    },
  },
  'imp-47-maximum-length-of-ribbon-cut': {
    'candidate-length-scan': {
      summary:
        'Try every integer piece length from one through M, the longest ribbon. Count how many pieces all N ribbons yield at each length and keep the largest feasible candidate; this makes the monotone condition explicit but repeats full scans.',
      time: 'O(N·M)',
      space: 'O(1)',
    },
  },
  'imp-48-find-smallest-letter-greater-than-target': {
    'linear-first-greater-scan': {
      summary:
        'Walk the sorted letters until the first one strictly greater than the target appears. If none does, wrap around to the first letter; N is the number of letters.',
      time: 'O(N)',
      space: 'O(1)',
    },
  },
  'imp-49-kth-largest-element-in-an-array': {
    'sort-based-selection': {
      summary:
        'Copy and sort the N values, then index from the end for kth largest or from the start for kth smallest. The input stays intact, at the cost of sorting every value rather than selecting only one rank.',
      time: 'O(N log N)',
      space: 'O(N) copied values',
    },
  },
  'imp-50-find-right-interval': {
    'nearest-start-scan': {
      summary:
        'For each interval end, scan every start and remember the smallest start that is at least that end. Returning original indices is straightforward, while N intervals require a quadratic comparison sweep.',
      time: 'O(N²)',
      space: 'O(N) result',
    },
  },
  'imp-51-missing-number-in-arithmetic-progression': {
    'arithmetic-series-sum': {
      summary:
        'Infer the signed common difference from the two endpoints and the one missing internal term. Compute the complete progression’s sum and subtract the sum of the given terms; N is given values.',
      time: 'O(N)',
      space: 'O(1)',
    },
  },
  'imp-52-missing-number': {
    'consecutive-range-xor': {
      summary:
        'XOR every value in the expected consecutive range and every observed value. Pairs cancel, leaving the missing number without a sum that could overflow fixed-width integers.',
      time: 'O(N)',
      space: 'O(1)',
    },
  },
  'imp-53-find-first-and-last-position-of-element-in-sorte': {
    'match-then-expand': {
      summary:
        'Binary search for any occurrence, then walk left and right through equal neighbors. It is simple when duplicates are few, but K matching values make the boundary expansion linear in K.',
      time: 'O(log N + K)',
      space: 'O(1)',
    },
  },
  'imp-54-find-peak-element': {
    'linear-local-maximum-scan': {
      summary:
        'Check each value against its existing left and right neighbors and return the first strict local peak. It avoids the binary-search slope invariant but may inspect all N values.',
      time: 'O(N)',
      space: 'O(1)',
    },
  },
  'imp-55-leftmost-column-with-at-least-a-one': {
    'per-row-first-one-binary-search': {
      summary:
        'Binary search each sorted row for its first 1, then take the minimum column found. R rows of C columns require logarithmic matrix.get calls per row; no matrix copy is needed.',
      time: 'O(R log C) matrix.get calls',
      space: 'O(1)',
    },
  },
  'imp-56-squares-of-a-sorted-array': {
    'square-then-sort': {
      summary:
        'Square every value into a new array, then sort the squares. Negative inputs make the original order unsuitable, so sorting repairs it at a logarithmic factor above the two-pointer reference.',
      time: 'O(N log N)',
      space: 'O(N) output',
    },
  },
  'imp-57-check-if-an-original-string-exists-given-two-enc': {
    'breadth-first-encoded-state-search': {
      summary:
        'BFS over positions in both encodings and their current unmatched-length difference. Parse digit runs as wildcard lengths, spend surplus characters from the other string, and directly compare letters only when lengths balance; N and M are string lengths, D is the possible offset range, and L is longest digit run.',
      time: 'O(N·M·D·L) worst case',
      space: 'O(N·M·D) visited states',
    },
  },
  'imp-59-coin-change': {
    'top-down-memoization': {
      summary:
        'Ask recursively for the fewest coins to make each remaining amount, trying every denomination and caching the answer. An unreachable amount stays at a sentinel value; A is target amount and C is coin types.',
      time: 'O(A·C)',
      space: 'O(A) memo and recursion',
    },
  },
  'imp-60-coin-change-ii': {
    'top-down-coin-index-memo': {
      summary:
        'At state (coin index, remaining amount), either skip that denomination or take another of it. Memoizing both dimensions counts combinations without counting different orders separately; A is amount and C is coin types.',
      time: 'O(A·C)',
      space: 'O(A·C)',
    },
  },
  'imp-62-filling-bookcase-shelves': {
    'top-down-shelf-breaks': {
      summary:
        'From each starting book, try ending the next shelf after every book that still fits. Add that shelf’s maximum height to the cached best height for the remaining books; N is books.',
      time: 'O(N²)',
      space: 'O(N) memo and recursion',
    },
  },
  'imp-63-0-1-knapsack': {
    'top-down-memoization': {
      summary:
        'At each item and remaining capacity, compare skipping the item with taking it once if it fits. Cache that pair of decisions so each state is solved once; N is items and C is capacity.',
      time: 'O(N·C)',
      space: 'O(N·C)',
    },
  },
  'imp-64-perfect-squares': {
    'breadth-first-square-removal': {
      summary:
        'Precompute square numbers up to N, then BFS from N by subtracting one square per edge. The first path that reaches zero uses the fewest squares; each remainder is queued at most once.',
      time: 'O(N·√N)',
      space: 'O(N)',
    },
  },
  'imp-65-longest-common-subsequence': {
    'top-down-memoization': {
      summary:
        'Compare the current positions of both sequences. Matching units advance together; otherwise try skipping one from either sequence and cache the better result. M and N are the sequence lengths.',
      time: 'O(M·N)',
      space: 'O(M·N)',
      languages: {
        python: {
          note: 'This Python port compares UTF-8 bytes, so its length is measured in encoded bytes.',
        },
      },
    },
  },
  'imp-66-longest-increasing-subsequence': {
    'quadratic-dynamic-programming': {
      summary:
        'For each value, inspect all earlier smaller values and extend the best increasing subsequence ending there. The table makes the recurrence visible but uses quadratic comparisons instead of a tails array.',
      time: 'O(N²)',
      space: 'O(N)',
    },
  },
  'imp-67-longest-palindromic-subsequence': {
    'top-down-memoization': {
      summary:
        'Solve each substring by its two endpoint indices. Matching ends add two around the inner answer; otherwise drop one end and take the better result, caching each interval.',
      time: 'O(N²)',
      space: 'O(N²)',
      languages: {
        python: {
          note: 'This Python port indexes UTF-8 bytes rather than Unicode characters.',
        },
      },
    },
  },
  'imp-68-longest-string-chain': {
    'pairwise-predecessor-dynamic-programming': {
      summary:
        'Sort words by length. For each word, compare every shorter word of length one less, allowing exactly one inserted character, then extend that predecessor’s best chain; N is words and L is maximum word length.',
      time: 'O(N²·L + N log N)',
      space: 'O(N)',
    },
  },
  'imp-69-longest-valid-parentheses': {
    'bidirectional-counter-scan': {
      summary:
        'Scan left to right, resetting when closing parentheses outnumber openings; scan right to left to catch valid spans with excess openings. Every equal-count span is a candidate for the longest valid substring.',
      time: 'O(N)',
      space: 'O(1)',
    },
  },
  'imp-70-maximal-rectangle': {
    'row-boundary-dynamic-programming': {
      summary:
        'For each row, update every column’s consecutive-one height and the left and right limits shared by that vertical run. Compute the rectangle area from those bounds; R by C is matrix size.',
      time: 'O(R·C)',
      space: 'O(C)',
    },
  },
  'imp-71-maximal-square': {
    'rolling-row-dynamic-programming': {
      summary:
        'Use one row of DP values: a 1-cell extends a square by one above the minimum of its upper, left, and upper-left neighbors. Save the overwritten upper-left value while sweeping; R by C is matrix size.',
      time: 'O(R·C)',
      space: 'O(C)',
    },
  },
  'imp-72-maximum-and-sum-of-array': {
    'iterative-slot-mask-dynamic-programming': {
      summary:
        'Encode how many of the two places in each slot are used with two bits. For every number, place it in each available slot and retain the best score for the resulting occupancy state; N is numbers and S is slots.',
      time: 'O(N·S·3^S)',
      space: 'O(3^S)',
    },
  },
  'imp-73-maximum-number-of-points-with-cost': {
    'quadratic-transition-dynamic-programming': {
      summary:
        'For each cell in the next row, scan every previous-row column for its score minus the horizontal move cost. This expresses the transition directly but repeats a full C-column scan for every cell; R by C is grid size.',
      time: 'O(R·C²)',
      space: 'O(C)',
    },
  },
  'imp-74-minimum-path-sum': {
    'top-down-memoization': {
      summary:
        'For each grid cell, cache its value plus the cheaper path from above or left, treating out-of-bounds paths as infinity. Only cells needed for the destination are evaluated; R by C is grid size.',
      time: 'O(R·C)',
      space: 'O(R·C)',
    },
  },
  'imp-75-minimum-deletions-to-make-string-balanced': {
    'split-point-prefix-suffix-counts': {
      summary:
        'Treat each boundary as the split between all a characters on the left and all b characters on the right. Count b values already left and a values still right, and take the smallest deletion total.',
      time: 'O(N)',
      space: 'O(1)',
    },
  },
  'imp-76-distinct-subsequences': {
    'top-down-memoization': {
      summary:
        'At each source and target position, either skip the source character or match it when equal. Cache the number of ways from that pair; S and T are source and target lengths.',
      time: 'O(S·T)',
      space: 'O(S·T)',
    },
  },
  'imp-77-unique-paths': {
    'top-down-memoization': {
      summary:
        'Count paths to an M-by-N grid cell as paths from above plus paths from the left, with the top row and left column equal to one. Cache each requested cell rather than filling a table in row order.',
      time: 'O(M·N)',
      space: 'O(M·N)',
    },
  },
  'imp-78-decode-ways': {
    'bottom-up-decoding-table': {
      summary:
        'Let each prefix count ways to decode it. Add ways from the prior prefix for a nonzero single digit, and from two positions back when the pair is between 10 and 26.',
      time: 'O(N)',
      space: 'O(N)',
    },
  },
  'imp-79-partition-array-into-two-arrays-to-minimize-sum-': {
    'two-pointer-meet-in-the-middle': {
      summary:
        'Split the 2N numbers in half and enumerate subset sums grouped by how many were chosen. Pair groups that select N numbers total, sort their sums, then move two pointers toward half the full sum.',
      time: 'O(N·2^N)',
      space: 'O(2^N)',
    },
  },
  'imp-80-race-car': {
    'distance-decomposition-dp': {
      summary:
        'Build the shortest command count for every distance through target T. At each distance, either accelerate past it and reverse or stop short, reverse for a smaller run, and reuse an already solved remaining distance.',
      time: 'O(T log T)',
      space: 'O(T)',
    },
  },
  'imp-81-range-sum-query-2d-immutable': {
    'row-prefix-sums': {
      summary:
        'Store a prefix sum for each row. A rectangle query subtracts two prefixes on every included row, so building is linear in R by C matrix size and querying still scans its H rows.',
      time: 'O(R·C) build; O(H) query',
      space: 'O(R·C)',
    },
  },
  'imp-82-regular-expression-matching': {
    'bottom-up-regex-table': {
      summary:
        'Fill a table for prefixes of text and pattern. A dot matches one character, while star either skips its preceding token or repeats it for one more text character; S and P are prefix lengths.',
      time: 'O(S·P)',
      space: 'O(S·P)',
    },
  },
  'imp-83-sentence-screen-fitting': {
    'row-transition-cache': {
      summary:
        'For every possible starting word, precompute how many full sentences fit in one row and which word starts the next row. Then advance through R rows using those transitions; S is words and C is columns.',
      time: 'O(S·C + R)',
      space: 'O(S)',
    },
  },
  'imp-84-student-attendance-record-ii': {
    'split-around-single-absence': {
      summary:
        'Count no-absence strings of each length using the recurrence that forbids three late marks. Add strings with exactly one absence by choosing its position and multiplying valid prefixes and suffixes, all modulo the required constant.',
      time: 'O(N)',
      space: 'O(N)',
    },
  },
  'imp-85-valid-palindrome-iii': {
    'interval-minimum-deletions-dp': {
      summary:
        'For every substring, cache the fewest deletions needed to make it a palindrome. Equal ends reuse the inner answer; unequal ends cost one deletion plus the better neighboring interval, then compare the whole string with k.',
      time: 'O(N²)',
      space: 'O(N²)',
    },
  },
  'n-queens': {
    'bitmask-column-search': {
      summary:
        'Track occupied columns and both diagonal directions in bit masks. Take one available column bit at a time and backtrack until the first valid arrangement is found; the search can still explore a factorial number of placements.',
      time: 'O(n!) worst case',
      space: 'O(n)',
      languages: {
        go: {
          time: 'O(n·n!) worst case',
          note: 'The helper locates each chosen column by shifting the bit up to n times.',
        },
      },
    },
  },
  'quick-sort': {
    'three-way-middle-pivot': {
      summary:
        'Partition around the middle element into values less than, equal to, and greater than the pivot, then sort only the outer parts. Grouping equal values is effective for duplicates; an unfavorable pivot sequence can still make recursion and work quadratic.',
      time: 'O(n log n) average; O(n²) worst',
      space: 'O(log n) average; O(n) worst stack',
    },
  },
  'selection-sort': {
    'bidirectional-min-max-selection': {
      summary:
        'Scan the remaining range once for both its smallest and largest values, placing one at each end per pass. If the first swap moves the maximum, repair its index before the second swap; the array is sorted in place.',
      time: 'O(n²)',
      space: 'O(1)',
    },
  },
  trie: {
    'fixed-alphabet-child-array': {
      summary:
        'Give each trie node a 26-slot child array for lowercase a–z instead of a sparse map. Insert and search follow one slot per character; this wrapper first inserts all words, so S is the total inserted length and L is the query length.',
      time: 'O(S + L) for the wrapper',
      space: 'O(S) stored nodes',
    },
  },
  'union-find': {
    'prim-cut-scan': {
      summary:
        'Grow a minimum spanning forest by repeatedly scanning every edge for the cheapest crossing from visited to unvisited vertices. This is a Prim-style cut scan, even though the wrapper is named kruskal; it uses no disjoint-set structure. Let V be vertices and E edges.',
      time: 'O(V·E + E log E)',
      space: 'O(V + E)',
    },
  },
  'prep-arrays-find-duplicate-and-missing': {
    'frequency-counting': {
      summary:
        'Count occurrences in a length n + 1 array indexed by values 1 through n. The entry with count two is duplicated and the entry with count zero is missing; the input remains untouched.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-arrays-find-intersection-of-two-sorted': {
    'frequency-counted-intersection': {
      summary:
        'Count values in the second array, then scan the first and consume one count whenever a value is available. This preserves duplicate multiplicities and the first array’s order without using its sorted order; n is the second array length.',
      time: 'O(m + n)',
      space: 'O(n) including output',
    },
  },
  'prep-arrays-find-majority-element': {
    'frequency-map': {
      summary:
        'Increment a frequency map as values arrive and return as soon as one count exceeds half the array length. This makes the majority threshold explicit but uses linear memory instead of a voting candidate.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-arrays-jump-game': {
    'bottom-up-reachability': {
      summary:
        'Mark the final index reachable, then work backward: a position succeeds if any index it can jump to is already marked reachable. The table makes the recurrence visible, but scanning candidate jumps can be quadratic.',
      time: 'O(n²)',
      space: 'O(n)',
    },
  },
  'prep-arrays-max-product-of-subarray': {
    'brute-force-subarray-products': {
      summary:
        'Start a running product at each index and extend it through every later index, recording the largest product seen. This directly handles negative values and zeros, but repeats work across overlapping subarrays.',
      time: 'O(n²)',
      space: 'O(1)',
    },
  },
  'prep-arrays-max-profit-selling-stocks': {
    'brute-force-pairs': {
      summary:
        'Try every buy day and every strictly later sell day, keeping the largest nonnegative price difference. The ordering constraint is clear, but the nested pair scan costs quadratic time.',
      time: 'O(n²)',
      space: 'O(1)',
    },
  },
  'prep-arrays-max-rectangle-in-histogram': {
    'expand-around-each-bar': {
      summary:
        'Treat each bar as the limiting height and expand left and right while neighboring bars are at least that tall. Its widest valid span gives one candidate area; expanding again for every center can be quadratic.',
      time: 'O(n²)',
      space: 'O(1)',
    },
  },
  'prep-arrays-max-sum-of-subarray-size-k': {
    'brute-force-windows': {
      summary:
        'Sum all k elements afresh for each consecutive window, then keep the largest total. It needs constant extra memory, but repeats k additions where a sliding window would update one value.',
      time: 'O((n−k+1)·k)',
      space: 'O(1)',
    },
  },
  'prep-arrays-merge-two-sorted-arrays': {
    'front-buffer-merge': {
      summary:
        'Read both sorted prefixes from the front into a temporary array, append the unfinished tail, then copy the result back into the first array. Choosing from the first array on ties keeps that merge stable.',
      time: 'O(m + n)',
      space: 'O(m + n)',
    },
  },
  'prep-arrays-move-all-zeros-to-end': {
    'stable-buffer-rewrite': {
      summary:
        'Collect nonzero values in their original order, write them back, and fill the remaining positions with zeros. The stable order is easy to see, at the cost of a separate linear buffer.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-arrays-next-permutation': {
    'sort-suffix-after-pivot': {
      summary:
        'Find the rightmost ascent, swap its pivot with the next larger suffix value, then sort the suffix ascending. If there is no ascent, sorting the whole array wraps to the first permutation; sorting does more work than reversing the already descending suffix.',
      time: 'O(n log n) typical suffix sort',
      space: 'O(n) upper bound',
      languages: {
        python: { note: 'Slicing and sorted create temporary suffix lists.' },
      },
    },
  },
  'prep-arrays-remove-duplicates-in-place': {
    'seen-set-compaction': {
      summary:
        'Remember values in a set and write only each first occurrence to the next output position. It preserves the encounter order and returns the new prefix length, but spends linear memory instead of exploiting sorted input.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-arrays-reverse-array': {
    'extra-buffer-copy': {
      summary:
        'Write each value into its mirrored position in a separate array, then copy that array back. It avoids careful two-pointer swaps while using linear extra memory.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-arrays-rotate-array': {
    'extra-buffer-copy': {
      summary:
        'Normalize the rotation count modulo n, place each value at its shifted index in a temporary array, then copy the arrangement back. An empty array returns before the modulo operation.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-arrays-self-exclude-product': {
    'division-with-zero-count': {
      summary:
        'Multiply nonzero values and count zeros first. With no zeros, divide by each current value; with one zero, only its position receives the nonzero product; with two or more, every result is zero.',
      time: 'O(n)',
      space: 'O(n) including output',
    },
  },
  'prep-arrays-task-scheduler': {
    'priority-queue-cooldown-simulation': {
      summary:
        'At each time slot, run the available task with the highest remaining count and keep unfinished tasks in a cooldown queue until they can return. Let T be the final schedule length and A the number of task types.',
      time: 'O(tasks + T log A)',
      space: 'O(A)',
    },
  },
  'prep-arrays-trap-most-water': {
    'all-pairs-area-scan': {
      summary:
        'Evaluate every pair of walls as a container: its area is their distance times the shorter height. It makes the area formula explicit without pointer reasoning, but examines a quadratic number of pairs.',
      time: 'O(n²)',
      space: 'O(1)',
    },
  },
  'prep-arrays-trap-rain-water': {
    'monotonic-stack-basins': {
      summary:
        'Keep indices of bars in nonincreasing height order. A taller bar closes one or more basins; the new stack top is the left wall, and the current bar is the right wall. Each index enters and leaves the stack at most once.',
      time: 'O(n)',
      space: 'O(n)',
    },
    'prefix-suffix-maxima': {
      summary:
        'Precompute the tallest wall seen from the left and from the right at every index. Water above each bar is the smaller boundary minus its height, summed in a final pass.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-strings-custom-sort-string': {
    'rank-comparator': {
      summary:
        'Assign each letter in order an earlier rank, rank all other lowercase letters afterward, and sort a copy of s by those ranks. The reference counts then emits letters; this method pays for a comparison sort. Let n be the length of s and m the length of order.',
      time: 'O(n log n + m)',
      space: 'O(n)',
    },
  },
  'prep-strings-find-anagram-substring-indices': {
    'missing-character-counter': {
      summary:
        'Keep the pattern counts and the number of letters still missing from a window of exactly the pattern length. Add each entering letter, restore each leaving letter, and record the left edge when none are missing. Let n and m be the two string lengths and r the number of matches.',
      time: 'O(n + m)',
      space: 'O(r) including output',
      languages: {
        python: {
          note: 'This port also copies both strings into UTF-8 byte arrays.',
          space: 'O(n + m + r)',
        },
        java: {
          note: 'This port also copies both strings into UTF-8 byte arrays.',
          space: 'O(n + m + r)',
        },
      },
    },
  },
  'prep-strings-longest-happy-string': {
    'priority-queue': {
      summary:
        'Take the most plentiful remaining letter unless it would create three equal letters in a row; then use the next choice or stop. The heap holds at most three letter types, so each emitted letter takes constant heap work. Let n = a + b + c.',
      time: 'O(n)',
      space: 'O(n) including output',
    },
  },
  'prep-strings-minimum-add-to-make-parentheses-valid': {
    'opening-stack': {
      summary:
        'Push each unmatched opening parenthesis and pop one when a closing parenthesis can match it. Count closings with no opening immediately; the final stack size counts the openings that still need a close.',
      time: 'O(n)',
      space: 'O(n)',
    },
    'unmatched-parenthesis-stack': {
      summary:
        'Push an opening parenthesis until a later closing parenthesis can pop it. Count closings with no opening match immediately, then add the unmatched openings still in the stack.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-strings-count-words-obtained-after-adding-a-letter': {
    'sorted-deletion-lookup': {
      summary:
        'Store each start word in sorted-letter form. Sort a target, delete each possible one-letter position, and look for the remainder in that set. Sorting captures rearrangement; deletion checks the one-new-letter rule. Let S and T be total start and target lengths, and L the longest word length.',
      time: 'O(S log L + T·L)',
      space: 'O(S + L)',
    },
  },
  'prep-strings-group-shifted-strings': {
    'first-letter-normalization': {
      summary:
        'Rotate every lowercase letter back by the first letter’s offset, then group words with the same normalized spelling. This gives each shift family one readable key instead of recording adjacent letter differences. Let N be the total length of all words.',
      time: 'O(N)',
      space: 'O(N)',
    },
  },
  'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation': {
    'mutable-binary-simulation': {
      summary:
        'Keep mutable binary digits. An even step removes the final zero; an odd step flips trailing ones to zero and carries into the next bit. Each removed bit stays gone, and a new leading bit is inserted at most once, so the whole simulation is linear in the input length.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-strings-is-anagram': {
    'sorted-byte-comparison': {
      summary:
        'Sort copies of both lowercase strings and compare them position by position. Equal sorted letters have equal multiplicities; this trades the reference’s fixed-size frequency counts for a sorting pass. Let n be the string length.',
      time: 'O(n log n)',
      space: 'O(n)',
    },
  },
  'prep-trees-get-height': {
    'breadth-first-levels': {
      summary:
        'Visit the tree one breadth-first level at a time and increase the height after each level. The queue holds nodes waiting for the next level instead of using recursive depth calculations. Let n be the number of nodes.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-trees-is-bst': {
    'iterative-inorder': {
      summary:
        'Walk the tree in inorder with an explicit stack. A valid BST must produce strictly increasing values, so reject the first value that is no larger than its predecessor. Let n be the node count and h the tree height.',
      time: 'O(n)',
      space: 'O(h)',
    },
  },
  'prep-trees-sum-of-nodes': {
    'iterative-stack-sum': {
      summary:
        'Visit every node with an explicit depth-first stack and add its value to a running total. This moves the traversal stack out of recursive calls; the Python port also preserves fixed-width sum behavior. Let n be the node count and h the tree height.',
      time: 'O(n)',
      space: 'O(h)',
    },
  },
  'prep-trees-count-good-nodes-in-binary-tree': {
    'iterative-depth-first': {
      summary:
        'Carry the greatest value seen from the root alongside each node in a depth-first stack. Count a node when its value reaches that path maximum, then pass the updated maximum to its children. Let n be the node count and h the tree height.',
      time: 'O(n)',
      space: 'O(h)',
    },
  },
  'prep-trees-is-symmetric': {
    'iterative-pair-queue': {
      summary:
        'Queue pairs of nodes at mirrored positions. Compare their values, then pair the outer children and inner children; a missing or unequal partner proves the tree is asymmetric. Let n be the number of nodes.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-trees-binary-tree-right-side-view': {
    'level-order-last-node': {
      summary:
        'Scan each level from left to right and record its last node, the one visible from the right. This uses a breadth-first queue instead of finding the first node at each depth with right-first recursion. Let n be the number of nodes.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-trees-level-order': {
    'depth-first-by-level': {
      summary:
        'Traverse left before right and append each node to the result bucket for its depth. A new bucket starts when that depth is first reached, so the result stays in level order without a queue. Let n be the node count and h the tree height.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-trees-flip-tree': {
    'iterative-depth-first': {
      summary:
        'Use a depth-first stack to visit every node and swap its left and right links in place. The returned root is the same tree after inversion; only the traversal stack is extra. Let n be the node count and h the tree height.',
      time: 'O(n)',
      space: 'O(h)',
    },
  },
  'prep-trees-print-side-view': {
    'right-first-depth-first': {
      summary:
        'Visit right children before left children. The first node reached at each depth is visible from the right, so record it once and skip later nodes at that depth. Let n be the node count and h the tree height.',
      time: 'O(n)',
      space: 'O(h)',
    },
  },
  'prep-trees-convert-sorted-array-to-bst': {
    'upper-midpoint-builder': {
      summary:
        'Choose the upper middle value of each sorted slice as its root, then recursively build the left and right halves. This changes which middle value wins for even lengths while keeping the tree height balanced. Let n be the array length; the built tree uses O(n) space and recursion uses O(log n).',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-trees-binary-search-tree-iterator': {
    'eager-inorder-list': {
      summary:
        'Flatten the BST into a sorted list during construction, then advance an index for each Next call. This makes iteration constant time at the cost of storing every value up front. Let n be the number of nodes.',
      time: 'O(n) setup; O(1) per call',
      space: 'O(n)',
    },
  },
  'prep-trees-nary-tree-lowest-common-ancestor': {
    'parent-ancestor-index': {
      summary:
        'Traverse the N-ary tree once to record each node’s parent by identity. Mark the first node’s ancestors, then walk upward from the second until the paths meet. Let n be the number of nodes.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-trees-populate-next-pointers-to-right': {
    'breadth-first-level-linking': {
      summary:
        'Process one tree level at a time, linking each node to the next node dequeued in that level and clearing the final link. The queue makes level boundaries explicit while the returned tree is updated in place. Let n be the number of nodes.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-trees-serialize-and-deserialize': {
    'preorder-round-trip-codec': {
      summary:
        'Write values in preorder with # tokens for missing children, then consume those same tokens to rebuild the tree. The null markers preserve shape without the reference’s level-order format. Let n be the number of nodes.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another': {
    'parent-pointer-route': {
      summary:
        'Index each node’s parent and incoming L or R edge, then mark the start node’s ancestors. Walk from the destination to their first shared ancestor; use U steps to reach it from the start and reverse the recorded downward edges. Let n be the number of nodes.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-trees-inorder-successor-in-bst': {
    'inorder-identity-scan': {
      summary:
        'Traverse inorder with an explicit stack and return the first node visited after the target node itself. Comparing node identity handles the exact requested node, though the scan can visit the whole tree. Let n be the node count and h the tree height.',
      time: 'O(n)',
      space: 'O(h)',
    },
  },
  'prep-trees-is-complete': {
    'heap-index-count-check': {
      summary:
        'Number nodes as if the tree were stored in a heap array: root 1, left child 2i, right child 2i+1. In breadth-first order, a complete tree has exactly the consecutive indexes 1 through n, so the first gap proves incompleteness. Let n be the node count.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-trees-binary-tree-traversal-iteratively': {
    'morris-inorder': {
      summary:
        'Temporarily link each left subtree’s rightmost node back to its parent. Follow those threads to visit nodes in inorder, removing every link before returning. This meets the no-recursion requirement without an explicit stack; the result list still holds n values.',
      time: 'O(n)',
      space: 'O(1) auxiliary; O(n) output',
    },
  },
  'prep-trees-nary-tree-height': {
    'level-order-height': {
      summary:
        'Count breadth-first layers of the N-ary tree, expanding every node’s children before moving to the next layer. The layer count is the number of nodes on the longest root-to-leaf path. Let n be the node count.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-trees-print-leaves': {
    'breadth-first-leaf-filter': {
      summary:
        'Repeatedly replace nonleaf nodes in a left-to-right frontier with their children while keeping leaves in place. When no node expands, the frontier contains exactly the leaves in order. A leaf can be copied in each of h rounds, where n is the node count and h the tree height.',
      time: 'O(nh)',
      space: 'O(n)',
    },
  },
  'prep-trees-nary-tree-level-order': {
    'indexed-breadth-first-queue': {
      summary:
        'Capture the breadth-first queue’s current level size before appending children for the next level. Each output row therefore keeps the children’s left-to-right order; Go and Python advance a head index while Java dequeues. Let n be the node count.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii': {
    'ancestor-set': {
      summary:
        'Follow parent pointers from the first node and remember every ancestor by node identity. The first remembered node reached from the second node is their lowest common ancestor. Let h be the tree height.',
      time: 'O(h)',
      space: 'O(h)',
    },
  },
  'prep-trees-get-diameter': {
    'node-height-diameter': {
      summary:
        'Compute subtree heights in nodes during one postorder traversal, recording the largest left-height plus right-height plus one. Subtract one from that node count to return a diameter measured in edges. Let n be the node count and h the tree height.',
      time: 'O(n)',
      space: 'O(h)',
    },
  },
  'prep-trees-find-leaves-of-binary-tree': {
    'successive-leaf-pruning': {
      summary:
        'Traverse the remaining tree in each round, collect nodes that are currently leaves, and remove them from their parents. This directly simulates the prompt but mutates the tree and may revisit nodes across h rounds. Let n be the node count and h the tree height.',
      time: 'O(nh)',
      space: 'O(n)',
    },
  },
  'prep-trees-path-sum-to-k': {
    'all-downward-path-recursion': {
      summary:
        'Try every node as a starting point, then recursively extend paths downward while subtracting visited values from the remaining target. This avoids prefix-sum bookkeeping but can rescan the same descendants from many starts. Let n be the node count and h the tree height.',
      time: 'O(nh)',
      space: 'O(h)',
    },
  },
  'prep-trees-lowest-common-ancestor-of-a-binary-tree': {
    'iterative-parent-map': {
      summary:
        'Build parent links by node identity until both targets are found, mark the first target’s ancestors, then climb from the second to the first shared node. This trades the reference’s recursive return values for an explicit map and stack. Let n be the node count.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-trees-find-distance-of-two-nodes': {
    'root-to-node-path-comparison': {
      summary:
        'Find a root-to-node path for each target by identity. Their shared prefix ends at the lowest common ancestor, so the remaining path lengths add to the edge distance. Let n be the node count and h the tree height.',
      time: 'O(n)',
      space: 'O(h)',
    },
  },
  'prep-trees-binary-tree-maximum-path-sum': {
    'iterative-postorder-gains': {
      summary:
        'Use stack frames to visit each node after its children, then read their best downward gains from a map. Ignore negative gains when testing a path through the node and save its best one-sided gain for its parent. Let n be the node count.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-trees-convert-sorted-linked-list-to-bst': {
    'slow-fast-midpoint-splitting': {
      summary:
        'Find each sublist’s middle with slow and fast pointers, sever the link before it, and recursively build balanced left and right subtrees. Repeated middle scans cost more than the reference’s single inorder pass; this also splits the input list. Let n be the list length. The built tree uses O(n) space and recursion uses O(log n).',
      time: 'O(n log n)',
      space: 'O(n)',
    },
  },
  'prep-trees-nary-tree-diameter': {
    'single-pass-postorder-diameter': {
      summary:
        'In one postorder pass, keep the two longest downward child paths at each node. Their sum is the best path through that node; the largest such sum is the diameter in edges. Let n be the node count and h the tree height.',
      time: 'O(n)',
      space: 'O(h)',
    },
  },
  'prep-trees-nary-tree-distance-of-two-nodes': {
    'nary-root-path-comparison': {
      summary:
        'Search the N-ary tree for each target and retain both root-to-node paths. Drop their shared prefix, which ends at the lowest common ancestor, then add the two remaining edge counts. Let n be the node count and h the tree height.',
      time: 'O(n)',
      space: 'O(h)',
    },
  },
  'prep-trees-find-kth-largest-in-bst': {
    'morris-reverse-inorder': {
      summary:
        'Walk the BST in reverse inorder using temporary left threads through right subtrees. Record the kth visited value, then finish the traversal so every temporary link is removed before returning. Let n be the node count.',
      time: 'O(n)',
      space: 'O(1) auxiliary',
    },
  },
  'prep-trees-recover-binary-search-tree': {
    'morris-inorder-recovery': {
      summary:
        'Thread the tree temporarily for inorder traversal, detect the two values that break sorted order, and swap them after all threads are removed. The tree shape stays intact and no recursion or explicit stack is needed. Let n be the node count.',
      time: 'O(n)',
      space: 'O(1) auxiliary',
    },
  },
  'prep-trees-binary-tree-zigzag-level-order-traversal': {
    'recursive-depth-first': {
      summary:
        'Collect values by depth with left-first recursion, then reverse every odd-numbered row to make the zigzag order. This groups levels without a queue but uses the call stack. Let n be the node count and h the tree height.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list': {
    'iterative-inorder-relink': {
      summary:
        'Visit BST nodes in sorted inorder with an explicit stack, relink each node to its predecessor, then connect the smallest and largest nodes to close the circle. This reuses the original nodes. Let n be the node count and h the tree height.',
      time: 'O(n)',
      space: 'O(h)',
    },
  },
  'prep-trees-convert-binary-tree-to-doubly': {
    'stacked-inorder-copy': {
      summary:
        'Walk the tree in inorder with an explicit stack and create a new doubly linked node for every visited value. Link each new node to the previous one, leaving the source tree intact. Let n be the node count and h the tree height; the new list uses O(n) space beyond the O(h) stack.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-trees-print-all-root-to-leaf-paths': {
    'explicit-path-stack': {
      summary:
        'Keep a node and its complete path in each stack entry, pushing the right child before the left so leaves are emitted left to right. Copying a path for every child avoids shared mutable path state but can copy h values per node. Let n be the node count and h the tree height.',
      time: 'O(nh)',
      space: 'O(nh)',
    },
  },
  'prep-trees-serialize-and-deserialize-binary-tree': {
    'level-order-codec': {
      summary:
        'Serialize a breadth-first stream with explicit null tokens, then rebuild children in that same order. The null markers preserve tree shape while using a level-order format instead of the reference’s preorder walk. Let n be the node count.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-trees-nary-tree-traversal-iteratively': {
    'child-index-frame-stack': {
      summary:
        'Keep a stack frame for each active node and the index of its next child. Emit a node on first entry, then resume the frame after each child subtree, preserving left-to-right preorder without recursion. Let n be the node count and h the tree height; the result uses O(n) space beyond the O(h) frames.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-trees-binary-tree-vertical-order-traversal': {
    'depth-first-column-ordering': {
      summary:
        'Record each node’s column, row, and left-first visit order during depth-first traversal. Sort entries within each column by row and visit order so same-row ties remain left to right. Let n be the node count.',
      time: 'O(n log n)',
      space: 'O(n)',
    },
  },
  'prep-trees-print-vertical': {
    'depth-first-global-coordinate-sort': {
      summary:
        'Collect every node as a column, row, left-first visit-order tuple, then sort all tuples together. Group consecutive equal columns after sorting; the visit order preserves left-to-right ties within a row. Let n be the node count.',
      time: 'O(n log n)',
      space: 'O(n)',
    },
  },
  'prep-trees-vertical-order-traversal-of-a-binary-tree': {
    'depth-first-coordinate-sorting': {
      summary:
        'Collect each node by column with its row and value, then sort each column by row and value. When two nodes share a coordinate, the smaller value wins the tie as this problem requires. Let n be the node count.',
      time: 'O(n log n)',
      space: 'O(n)',
    },
  },
  'prep-trees-is-balanced': {
    'top-down-height-check': {
      summary:
        'At each node, recompute both subtree heights and reject a difference greater than one before checking its children. This is simple but repeats height traversals; O(nh) is a general upper bound, and balanced trees take O(n log n). Let n be the node count and h the tree height.',
      time: 'O(nh)',
      space: 'O(h)',
    },
  },
  'prep-trees-is-subtree': {
    'preorder-null-signature': {
      summary:
        'Serialize both trees in preorder with value prefixes, delimiters, and explicit null markers, then search for the smaller signature inside the larger one. The markers preserve shape and keep partial values from matching. Let N and M be the serialized text lengths.',
      time: 'O(N² + M² + NM)',
      space: 'O(N + M)',
      languages: {
        go: {
          note: 'The strings.Builder writes each signature in linear time.',
          time: 'O(NM)',
        },
        java: {
          note: 'Recursive string concatenation can repeatedly copy completed child signatures.',
        },
        python: {
          note: 'Recursive string concatenation can repeatedly copy completed child signatures.',
        },
      },
    },
  },
  'prep-trees-nary-tree-monarchy-succession': {
    'adjacency-recursive-succession': {
      summary:
        'Parse each parent-and-children line into an ordered adjacency list, then walk it in preorder from the first parent. Visiting each child’s whole branch before its next sibling preserves birth-order succession. Let B be the input character count and n the number of people.',
      time: 'O(B + n)',
      space: 'O(B + n)',
    },
  },
  'prep-trees-longest-path-with-different-adjacent-characters': {
    'bottom-up-leaf-dynamic-programming': {
      summary:
        'Count each node’s unfinished children and process leaves upward. Keep the two longest compatible downward paths at each parent, combining them for a path through that parent only when neighboring lowercase labels differ. Let n be the node count.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-math-prime-number': {
    'six-k-wheel-check': {
      summary:
        'Reject multiples of 2 and 3, then test only possible divisors of the form 6k−1 and 6k+1 up to the square root. Go and Java compare against n divided by the divisor to avoid squaring overflow.',
      time: 'O(√n)',
      space: 'O(1)',
    },
  },
  'prep-math-fizzbuzz': {
    'label-composition': {
      summary:
        'Build each label independently: append Fizz for multiples of 3, append Buzz for multiples of 5, and use decimal digits when neither applies. Combining the two labels naturally handles multiples of 15. Let n be the number of entries and B the total output characters.',
      time: 'O(n + B)',
      space: 'O(n + B)',
    },
  },
  'prep-math-is-binary': {
    'repeated-halving-check': {
      summary:
        'Reject nonpositive values, repeatedly divide out factors of two, and accept only if the remaining value is one. A power of two has no other prime factor, and each division halves the value.',
      time: 'O(log n)',
      space: 'O(1)',
    },
  },
  'prep-math-is-odd-number': {
    'remainder-parity-check': {
      summary:
        'Check whether division by two leaves a nonzero remainder. Testing against zero handles negative odd values in Go and Java, where the remainder can be negative.',
      time: 'O(1)',
      space: 'O(1)',
    },
  },
  'prep-math-convert-decimal-to-base-n': {
    'recursive-remainder-builder': {
      summary:
        'Recursively divide by the base, then append each remainder while the calls unwind so digits appear from most significant to least significant. Go and Java keep the magnitude negative, avoiding overflow when the input is the minimum signed integer. A buffer collects digits in linear time; d is the number of output digits.',
      time: 'O(d)',
      space: 'O(d)',
    },
  },
  'prep-math-add-binary': {
    'arbitrary-precision-sum': {
      summary:
        'Parse both binary strings into arbitrary-precision integers, add them, and format the result in base two. This delegates carry propagation to the numeric library; n is the total number of input bits.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-math-add-two-big-string-numbers': {
    'fixed-width-digit-buffer': {
      summary:
        'Allocate one result buffer large enough for a final carry, then fill it from right to left while adding corresponding decimal digits. Return only the populated suffix, so leading unused space never appears in the result.',
      time: 'O(n + m)',
      space: 'O(max(n, m))',
    },
  },
  'prep-math-base-26-encoding': {
    'recursive-column-encoding': {
      summary:
        'Subtract one before taking each remainder because spreadsheet columns use A through Z without a zero digit. Recursively encode the remaining quotient, then append this letter. Repeated string concatenation makes d output letters take quadratic time.',
      time: 'O(d²)',
      space: 'O(d)',
    },
  },
  'prep-math-convert-integer-to-roman-numeral': {
    'place-value-lookup-table': {
      summary:
        'Look up the hundreds, tens, and ones fragments, then prepend one M for each thousand. The tables include the subtractive forms, so each place is handled independently. The stated 1–3999 range bounds the work and output.',
      time: 'O(1)',
      space: 'O(1)',
    },
  },
  'prep-math-is-palindromic-number': {
    'decimal-string-mirror': {
      summary:
        'Format the integer as decimal text and compare matching characters from both ends. A minus sign cannot match the last digit, so negative inputs fail naturally. The decimal string accounts for linear extra space.',
      time: 'O(d)',
      space: 'O(d)',
    },
  },
  'prep-math-reverse-number': {
    'string-digit-reversal': {
      summary:
        'Convert the signed integer to text, reverse only its digit characters, then parse the result with the original sign. Parsing removes leading zeros; return zero when the reversed result lies outside the signed 64-bit range. Let d be the number of digits.',
      time: 'O(d)',
      space: 'O(d)',
    },
  },
  'prep-math-sum-of-digits': {
    'string-digit-scan': {
      summary:
        'Format the integer as decimal text and add each digit while skipping a leading minus sign. Reading the sign directly avoids negating the minimum signed integer. The text representation uses space proportional to the digit count.',
      time: 'O(d)',
      space: 'O(d)',
    },
  },
  'prep-math-count-set-bits-in-number': {
    'bit-by-bit-shift': {
      summary:
        'Inspect the lowest bit, add it to the count, then shift right until every bit is consumed. Go and Java use unsigned shifts; Python masks to 64 bits so negative inputs use the same two’s-complement representation. Let w be the bit width.',
      time: 'O(w)',
      space: 'O(1)',
    },
  },
  'prep-math-find-missing-number': {
    'arithmetic-series': {
      summary:
        'For n entries containing distinct values from 0 through n with one missing, subtract the actual sum from n(n+1)/2. The difference is exactly the omitted value; the only auxiliary state is a running sum.',
      time: 'O(n)',
      space: 'O(1)',
    },
  },
  'prep-math-find-single-number': {
    'frequency-counting': {
      summary:
        'Count occurrences in a map, then return the key with frequency one. This also makes the uniqueness check explicit, at the cost of storage for k distinct values rather than the reference method’s constant space.',
      time: 'O(n) expected',
      space: 'O(k)',
    },
  },
  'prep-math-hamming-distance': {
    'bit-by-bit-shift': {
      summary:
        'XOR the two values so differing positions become one bits, then count those bits by shifting. Unsigned shifts in Go and Java, and a 64-bit mask in Python, make negative values finite. Let w be the bit width.',
      time: 'O(w)',
      space: 'O(1)',
    },
  },
  'prep-math-power-two': {
    'repeated-halving': {
      summary:
        'Reject nonpositive inputs, then repeatedly halve while the current value is even. Reaching one proves that no factor other than two was present.',
      time: 'O(log n)',
      space: 'O(1)',
    },
  },
  'prep-math-basic-calculator-ii': {
    'running-term-accumulator': {
      summary:
        'Keep a committed sum and one pending signed term. Addition or subtraction commits the old term; multiplication or division updates the pending term first, which enforces operator precedence without a stack. Division truncates toward zero.',
      time: 'O(n)',
      space: 'O(1)',
    },
  },
  'prep-math-cinema-seat-allocation': {
    'reserved-seat-sets': {
      summary:
        'Start with two families per row and store reservations only for touched rows. In each touched row, test the left, middle, and right four-seat blocks, then reduce that row’s contribution by zero, one, or two. Let r be the number of reservations.',
      time: 'O(r) expected',
      space: 'O(r)',
    },
  },
  'prep-math-convert-string-to-integer': {
    'negative-accumulator-parser': {
      summary:
        'Skip leading spaces, read one optional sign, then consume decimal digits into a nonpositive accumulator. Checking the next digit against the signed 32-bit limit before multiplying handles −2³¹ without first negating it.',
      time: 'O(n)',
      space: 'O(1)',
      languages: {
        java: { space: 'O(n)', note: 'The UTF-8 byte array copies the input before parsing.' },
        python: { space: 'O(n)', note: 'Encoding the input creates a UTF-8 byte copy.' },
      },
    },
  },
  'prep-math-factorial-number': {
    'recursive-product': {
      summary:
        'Use 0! = 1 as the base case, multiply n by the result for n−1, and return zero for negative inputs. The stated n ≤ 20 bound keeps the result in signed 64-bit range; recursion uses one frame per factor.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-math-fibonacci-number': {
    'top-down-memoization': {
      summary:
        'Recursively request F(n−1) and F(n−2), caching each index after its first evaluation. Memoization avoids exponential recomputation; the cache and call stack each grow linearly up to the stated n ≤ 92.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-math-integer-to-english-words': {
    'iterative-thousand-groups': {
      summary:
        'Read the number in three-digit groups from right to left, translate each nonzero group, attach its Thousand/Million/Billion scale, then reverse the group order. Zero has its own word. The stated 32-bit bound limits the scan to four groups.',
      time: 'O(g + L)',
      space: 'O(g + L)',
    },
  },
  'prep-math-is-strobogrammatic-number': {
    'rotated-string-build': {
      summary:
        'Read the text backward, map each rotatable digit to its upside-down partner, and build the rotated string. The input qualifies exactly when every digit has a partner and the built string equals the original.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-math-k-closest-points-to-origin': {
    'quickselect-frontier': {
      summary:
        'Partition points in place by squared distance until the first k positions contain the closest set, then sort only that prefix before returning it. The final sort adds k log k work; choosing the last element as pivot makes a quadratic worst case possible.',
      time: 'O(n + k log k) average; O(n² + k log k) worst',
      space: 'O(k)',
      languages: {
        go: {
          space: 'O(log k)',
          note: 'The returned prefix is a slice of the mutated input; sorting uses a logarithmic stack.',
        },
        java: { note: 'Arrays.copyOfRange allocates the returned k-element array.' },
        python: { note: 'The returned prefix is a new list, then sorted in place.' },
      },
    },
  },
  'prep-math-log-two': {
    'integer-bit-length': {
      summary:
        'For positive n, the highest set-bit index is floor(log₂ n); the language’s bit-length or leading-zero operation reads that index directly. Return −1 for nonpositive inputs.',
      time: 'O(1)',
      space: 'O(1)',
    },
  },
  'prep-math-maximum-number-of-visible-points': {
    'angle-interval-sweep': {
      summary:
        'Convert each off-location point to an angle and the interval of viewing directions that includes it. Split intervals that wrap around a full turn, sort enter/exit events with entries first on ties, and sweep for maximum overlap. Points at the viewer’s location are always added.',
      time: 'O(n log n)',
      space: 'O(n)',
    },
  },
  'prep-math-minimum-moves-to-equal-array-elements': {
    'sorted-minimum': {
      summary:
        'Copy and sort the values, then sum each value’s distance above the minimum. Adding one to all but one element is equivalent to decrementing that excluded element, so these distances count the minimum moves.',
      time: 'O(n log n)',
      space: 'O(n)',
    },
  },
  'prep-math-multiply-string-numbers': {
    'base-ten-thousand-chunks': {
      summary:
        'Parse each decimal input into four-digit chunks from least significant to most significant, multiply every chunk pair into a product array, then carry in base 10,000 and pad lower chunks to four digits. If n and m are decimal lengths, chunking reduces constant factors while retaining schoolbook multiplication.',
      time: 'O(nm)',
      space: 'O(n + m)',
    },
  },
  'prep-math-multiply-strings': {
    'shifted-partial-product-addition': {
      summary:
        'Multiply the first string by each digit of the second, append the corresponding decimal zeros, then add that partial product to the running result. Re-adding a growing result each round makes the cost O(m(n+m)) for input lengths n and m.',
      time: 'O(m(n + m))',
      space: 'O(n + m)',
    },
  },
  'prep-math-next-greater-element-iii': {
    'digit-count-rebuild': {
      summary:
        'Find the rightmost digit that can increase, count the digits to its right, replace the pivot with the smallest larger available digit, then write the remaining suffix in ascending order. Reject results above the signed 32-bit limit.',
      time: 'O(d)',
      space: 'O(d)',
    },
  },
  'prep-math-square-root': {
    'integer-newton-iteration': {
      summary:
        'Start at x and repeatedly average the estimate with x divided by that estimate, using an overflow-safe integer form. Stop once the estimate no longer decreases; it is then floor(√x).',
      time: 'O(log x)',
      space: 'O(1)',
    },
  },
  'prep-math-maximum-split-of-positive-even-integers': {
    'triangular-count-construction': {
      summary:
        'Estimate the largest count k whose smallest k distinct positive evens sum to k(k+1), correct that estimate, then emit 2, 4, …, 2(k−1) and put the leftover into the last value. The final value stays larger than the preceding evens. Output construction dominates the cost.',
      time: 'O(k)',
      space: 'O(k)',
    },
  },
  'prep-math-maximum-swap': {
    'exhaustive-single-swap': {
      summary:
        'Try every pair of decimal positions, parse the number after that swap, retain the largest value, and restore the digits before the next pair. There are O(d²) pairs and each conversion scans d digits.',
      time: 'O(d³)',
      space: 'O(d)',
    },
  },
  'prep-math-minimum-cost-to-set-cooking-time': {
    'full-keypad-encoding-enumeration': {
      summary:
        'Check every four-digit code from 0000 through 9999 as mm:ss, keep codes representing the target duration, and price each one after dropping leading zeros. The keypad and code length are fixed, so the sweep has 10,000 constant-size candidates.',
      time: 'O(10⁴)',
      space: 'O(1)',
    },
  },
  'prep-math-power-x-of-y': {
    'linear-recursive-multiplication': {
      summary:
        'Return zero for a negative exponent, one for exponent zero, and otherwise multiply the base by the result for exponent minus one. This direct recurrence uses one call frame per positive exponent and is slower than exponentiation by squaring.',
      time: 'O(e)',
      space: 'O(e)',
    },
  },
  'prep-math-random-number': {
    'seeded-linear-congruential-draw': {
      summary:
        'Normalize the interval, advance a 64-bit linear-congruential state from the seed, and reject states below the modulo-safe threshold before mapping to an offset. Rejection removes modulo bias; this seeded generator gives repeatable results that may differ from the reference generator.',
      time: 'O(1) expected',
      space: 'O(1)',
    },
  },
  'prep-math-random-number-not-in-array': {
    'blacklist-remapping': {
      summary:
        'Deduplicate valid blocked values, map blocked positions in the low available range to free high positions, then draw an unbiased seeded rank and remap it when needed. This implementation scans the whole low range while building the map; M is maxVal+1 and B is the blocked array length.',
      time: 'O(M + B) expected',
      space: 'O(B)',
    },
  },
  'prep-strings-find-all-subset-words': {
    'sorted-multiset-scan': {
      summary:
        'Sort the available letters once, then sort each candidate and advance two indices to prove that every required occurrence has a distinct matching occurrence in text. Each word is checked independently. Let T be text length, m the number of words, and w each word length.',
      time: 'O(T log T + mT + Σ w log w)',
      space: 'O(T + max w + m)',
    },
  },
  'prep-strings-find-first-unique-character': {
    'nested-byte-scan': {
      summary:
        'For each position, scan the entire ASCII string for another occurrence of that character. Return the first position with none, or −1 after all positions fail. This trades the reference count table for a quadratic scan.',
      time: 'O(n²)',
      space: 'O(1)',
      languages: {
        java: { space: 'O(n)', note: 'UTF-8 encoding copies the input before the nested scan.' },
        python: { space: 'O(n)', note: 'UTF-8 encoding copies the input before the nested scan.' },
      },
    },
  },
  'prep-strings-group-anagrams': {
    'sorted-byte-signature': {
      summary:
        'Sort the letters of each lowercase word and use that sorted sequence as a grouping key. Anagrams share exactly the same key; the map stores one bucket per distinct signature. Let l range over word lengths.',
      time: 'O(Σ l log l)',
      space: 'O(Σ l + n)',
    },
  },
  'prep-strings-is-isomorphic': {
    'last-seen-pairing': {
      summary:
        'At each ASCII position, compare when the source character and target character last appeared. Their histories must match for a one-to-one mapping; then record the current position in both fixed-size tables.',
      time: 'O(n)',
      space: 'O(1)',
      languages: {
        java: { space: 'O(n)', note: 'UTF-8 byte arrays copy both inputs before scanning.' },
        python: { space: 'O(n)', note: 'UTF-8 byte arrays copy both inputs before scanning.' },
      },
    },
  },
  'prep-strings-longest-common-prefix': {
    'lexicographic-endpoints': {
      summary:
        'Find the lexicographically smallest and largest ASCII strings, then compare only those two from the start. Every string lies between them, so whatever prefix both extremes share is shared by all. Let n be the number of strings and L the longest length.',
      time: 'O(nL)',
      space: 'O(L)',
      languages: {
        go: { space: 'O(1)', note: 'The returned prefix slices an existing immutable string.' },
      },
    },
  },
  'prep-strings-find-and-replace-in-string': {
    'right-to-left-replacements': {
      summary:
        'Check every source against the original ASCII text, keep applicable operations by position, then apply them from highest index to lowest. Replacing later spans first preserves the original offsets of earlier spans. Let k be operation count, L total source length, and N the largest intermediate string length.',
      time: 'O(kN + L + k log k)',
      space: 'O(N + k + L)',
    },
  },
  'prep-strings-longest-substring-with-unique': {
    'set-window': {
      summary:
        'Keep the current ASCII window’s characters in a set. On a repeated character, remove characters from the left until it is unique again; each boundary moves forward at most n times.',
      time: 'O(n)',
      space: 'O(1)',
      languages: {
        java: {
          space: 'O(n)',
          note: 'UTF-8 encoding copies the input before the fixed-size window scan.',
        },
        python: { space: 'O(n)', note: 'UTF-8 encoding copies the input before the set scan.' },
      },
    },
  },
  'prep-strings-ransom-note': {
    'sorted-two-pointers': {
      summary:
        'Sort both ASCII-letter multisets, then advance through the magazine letters until each needed note letter can be consumed once. A needed letter with no remaining match proves the note cannot be formed. Let a and b be the two string lengths.',
      time: 'O(a log a + b log b)',
      space: 'O(a + b)',
    },
  },
  'prep-strings-rotate-string': {
    'exhaustive-rotation-check': {
      summary:
        'Try every possible starting offset and compare the entire ASCII string through modular indices. A full match proves one rotation produces the goal; equal empty strings match immediately.',
      time: 'O(n²)',
      space: 'O(1)',
      languages: {
        java: { space: 'O(n)', note: 'UTF-8 byte arrays copy both strings.' },
        python: { space: 'O(n)', note: 'UTF-8 byte arrays copy both strings.' },
      },
    },
  },
  'prep-strings-run-length-encoding': {
    'run-boundary-scan': {
      summary:
        'Walk the ASCII text by maximal runs, append one character and that run’s decimal length, then continue at the next boundary. Every input byte is visited once, and the output buffer grows with the encoded result.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-strings-minimum-remove-to-make-valid-parentheses': {
    'bidirectional-balance-filter': {
      summary:
        'Scan left to right, keeping letters and matched closing parentheses while counting open parentheses. Scan the kept text backward and discard exactly the surplus openings. The two passes preserve the order of everything retained.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-strings-minimum-time-difference': {
    'minute-occupancy': {
      summary:
        'Mark each clock minute in a 1,440-slot table; a duplicate time gives a zero gap. Scan marked minutes in order, comparing neighboring times and the wraparound gap from the last to the first.',
      time: 'O(n + 1440)',
      space: 'O(1440)',
    },
  },
  'prep-strings-minimum-time-to-make-rope-colorful': {
    'pairwise-cheaper-removal': {
      summary:
        'Within each run of equal ASCII colors, keep the balloon with the greatest removal cost and pay for every cheaper one. Comparing each new balloon with the current survivor yields the minimum cost for that run.',
      time: 'O(n)',
      space: 'O(1)',
    },
  },
  'prep-strings-reverse-words': {
    'reverse-token-chunks': {
      summary:
        'Trim outer spaces, split the remaining text into alternating word and space chunks, then reverse the chunks. Reversal moves each original gap to the corresponding gap between reversed words without changing its width.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-strings-reverse-words-in-a-string': {
    'backward-word-scan': {
      summary:
        'Scan backward past spaces to the end of each word, then to its start; append that word to the result, inserting one space between words. This reverses word order and collapses every gap.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-strings-find-repeated-substrings-size-k': {
    'collision-checked-rolling-hash': {
      summary:
        'Update a fixed-width fingerprint when each ASCII length-k window moves, then count exact window strings inside that fingerprint’s bucket. Exact keys prevent hash collisions from producing false repeats, and a window is returned only when its count reaches two.',
      time: 'O(nk) including exact-key hashing and copying',
      space: 'O(nk) for copied keys',
      languages: {
        go: {
          space: 'O(n)',
          note: 'Substring keys and results slice the original immutable input.',
        },
      },
    },
  },
  'prep-strings-longest-palindromic-substring': {
    'dynamic-programming-table': {
      summary:
        'Mark every one-character interval as a palindrome, then grow intervals by length. An interval qualifies when its ends match and its interior is already marked; keep the first interval found at the greatest length.',
      time: 'O(n²)',
      space: 'O(n²)',
    },
  },
  'prep-strings-min-insertions-to-form-palin': {
    'rolling-interval-dp': {
      summary:
        'Solve intervals from shorter to longer using one array: matching ends reuse the interior answer, while mismatched ends require one insertion plus the cheaper neighboring interval. Save the old diagonal cell before overwriting it.',
      time: 'O(n²)',
      space: 'O(n)',
    },
  },
  'prep-strings-min-window-substring': {
    'filtered-index-window': {
      summary:
        'Count the ASCII characters required by t and keep only positions in s whose characters appear in t. Expand over that filtered list until every required count is met, then shrink from its left to test the shortest original span.',
      time: 'O(|s| + |t|)',
      space: 'O(|s| + 256)',
    },
  },
  'prep-strings-number-of-matching-subsequences': {
    'position-index-binary-search': {
      summary:
        'Index every ASCII character’s positions in s. For each word, binary-search the next occurrence after the previously matched position; a failed search rejects that word. Duplicate words are processed separately. Let W be the total word length.',
      time: 'O(|s| + W log |s|)',
      space: 'O(|s| + 256)',
    },
  },
  'prep-strings-shortest-subarray-contains-all': {
    'monotonic-prefix-deque': {
      summary:
        'Build prefix sums and keep candidate start indices in a deque with increasing prefix values. Remove front candidates once their sum reaches target, updating the shortest length; discard back candidates dominated by the current prefix.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-strings-shortest-way-to-form-string': {
    'next-occurrence-table': {
      summary:
        'Precompute, for every source position and ASCII byte, where that byte next appears. Consume target in order, restarting at source position zero only when the next byte cannot finish the current subsequence; an absent byte makes the task impossible.',
      time: 'O(256|source| + |target|)',
      space: 'O(256|source|)',
    },
  },
  'prep-strings-strings-differ-by-one-character': {
    'pairwise-mismatch-count': {
      summary:
        'Compare each pair of equal-length ASCII words from left to right, stopping a pair after its second mismatch. Exactly one mismatch proves the required pair exists. Let n be the word count and L the common length.',
      time: 'O(n²L)',
      space: 'O(1) beyond the input',
      languages: {
        java: { space: 'O(nL)', note: 'All input words are copied into UTF-8 byte arrays first.' },
        python: {
          space: 'O(nL)',
          note: 'All input words are copied into UTF-8 byte arrays first.',
        },
      },
    },
  },
  'prep-strings-sum-of-prefix-scores-of-strings': {
    'prefix-frequency-map': {
      summary:
        'Count every non-empty prefix of each lowercase word, then sum those prefix counts for each word. Creating or hashing a length-j prefix costs O(j), so the full cost depends on squared word lengths. Let P be the total word length.',
      time: 'O(Σ |word|²)',
      space: 'O(Σ |word|²) for copied prefix keys',
      languages: {
        go: { space: 'O(P + n)', note: 'Prefix keys slice existing immutable word strings.' },
      },
    },
  },
  'prep-strings-swap-adjacent-in-lr-string': {
    'piece-position-lists': {
      summary:
        'Remove X slots conceptually and pair the remaining pieces in order. Their symbols must agree, each L may move only left, and each R may move only right; these conditions are sufficient because pieces never cross.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-strings-swap-even-odd': {
    'index-partner-reconstruction': {
      summary:
        'Build a new ASCII string by reading the partner of each even or odd index from the original. Copy an unmatched final character from its own index so writes cannot disturb later reads.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-strings-text-justification': {
    'cyclic-gap-distribution': {
      summary:
        'Pack the most words that fit on each line. For an interior line, cycle through its gaps once per required space so the leftmost gaps receive extras; pad the final or single-word line on the right. Let T be the total output length.',
      time: 'O(T + n)',
      space: 'O(T + maxWidth) including output',
    },
  },
  'prep-strings-valid-number': {
    'regular-expression-validator': {
      summary:
        'Match the entire string against optional sign, an integer or decimal mantissa, and an optional exponent with an integer payload. The digit and decimal branches have no ambiguous overlapping repetition.',
      time: 'O(n)',
      space: 'O(1) beyond the regular-expression engine',
    },
  },
  'prep-strings-word-break': {
    'memoized-dfs': {
      summary:
        'From each starting byte offset, try dictionary membership for every following substring and recurse after a match. Cache the answer for each offset so it is solved once; hashing or copying candidate substrings makes the worst case cubic. Let D be dictionary storage.',
      time: 'O(n³ + D)',
      space: 'O(n + D)',
    },
  },
  'prep-strings-word-wrap': {
    'top-down-layout': {
      summary:
        'For each starting word, try every following word that still fits on the line. Memoize the cheapest squared slack plus the remaining layout cost, charging zero for the last line, then follow saved breakpoints to build the lines. Let T be total output length.',
      time: 'O(n² + T)',
      space: 'O(n + T) including output',
    },
  },
  'prep-linked-lists-add-two-numbers': {
    'recursive-carry': {
      summary:
        'At each digit position, add both available digits and the incoming carry. Emit the ones digit as a new node, then recurse on the next pair with the tens digit as carry until both lists and carry are exhausted.',
      time: 'O(max(m, n))',
      space: 'O(max(m, n)) including output and call stack',
    },
  },
  'prep-linked-lists-copy-list-with-random-pointer': {
    'identity-map-clone': {
      summary:
        'First create one new node for each original node and index clones by original node identity. A second pass connects each clone’s next and random pointers through that map, so no copied pointer reaches the original list.',
      time: 'O(n)',
      space: 'O(n) including clones and identity map',
    },
  },
  'prep-linked-lists-deep-copy-random-pointers': {
    'two-pass-identity-map': {
      summary:
        'Create and index a clone for every original node in one pass. In the second pass, set each cloned next and random pointer by looking up the original pointer’s identity; missing pointers stay null.',
      time: 'O(n)',
      space: 'O(n) including clones and identity map',
    },
  },
  'prep-linked-lists-delete-every-kth-node-in-dll': {
    'single-pass-index': {
      summary:
        'Count original positions while walking the doubly linked list once. At every multiple of k, join the surviving predecessor and successor through both next and prev links, updating the head when needed.',
      time: 'O(n)',
      space: 'O(1)',
    },
  },
  'prep-linked-lists-delete-node': {
    'shift-values-to-tail': {
      summary:
        'Copy each successor’s value into the current node until reaching the penultimate node, then copy the tail value and unlink the tail. This preserves the visible list after the target even without a head pointer, but touches every following node.',
      time: 'O(t), where t is the distance from target to tail',
      space: 'O(1)',
    },
  },
  'prep-linked-lists-detect-loop': {
    'visited-node-set': {
      summary:
        'Walk next pointers while storing node identities in a set. The first identity encountered twice is the cycle entry; reaching null proves there is no loop.',
      time: 'O(n)',
      space: 'O(n)',
    },
  },
  'prep-linked-lists-find-intersection-of-two-lists': {
    'visited-node-set': {
      summary:
        'Store identities from the first list, then walk the second until a node already in the set appears. Identity rather than equal values identifies the first shared physical node.',
      time: 'O(m + n)',
      space: 'O(m)',
    },
  },
  'prep-linked-lists-find-node': {
    'recursive-node-search': {
      summary:
        'Compare the current node’s value with the target, returning that node on a match. Otherwise recurse on next until a match or null; recursion stores one frame for each visited node.',
      time: 'O(n)',
      space: 'O(n) call stack',
    },
  },
  'prep-linked-lists-flatten-doubly-linked-list': {
    'iterative-stack': {
      summary:
        'Use a stack for depth-first traversal, pushing each node’s original next before its child so the child is visited first. Relink each visited node after the previous one, clear child links, and finish with consistent head and tail pointers.',
      time: 'O(n)',
      space: 'O(n) stack',
      languages: {
        java: {
          note: 'The Java entry point also constructs the nodes from the input node table before flattening.',
        },
      },
    },
  },
  'prep-linked-lists-insert-into-a-sorted-circular-linked-list': {
    'min-max-pivot': {
      summary:
        'Scan the circle to find its minimum and maximum. Insert an extreme value at the wrap edge after the last maximum, or scan forward from the minimum to place an interior value before its first greater or equal successor.',
      time: 'O(n)',
      space: 'O(1)',
    },
  },
  'prep-linked-lists-last-men-standing': {
    'josephus-recurrence': {
      summary:
        'Track the survivor’s zero-based position as the circle grows from one person to n: the position at size i is the previous position plus k modulo i. Convert the final position to the requested one-based label.',
      time: 'O(n)',
      space: 'O(1)',
    },
  },
  'prep-linked-lists-merge-k-sorted-lists': {
    'min-heap-heads': {
      summary:
        'Keep the current head of each nonempty sorted list in a min-heap. Repeatedly detach the smallest head, append that node to the result, and offer its former successor. Let N be total nodes and k the list count.',
      time: 'O((N + k) log(k + 1))',
      space: 'O(k) heap',
    },
  },
  'prep-linked-lists-merge-two-sorted-lists': {
    'recursive-merge': {
      summary:
        'Choose the smaller current head, recursively merge its successor with the other list, and attach the returned head. Once either list ends, the untouched remainder is already sorted.',
      time: 'O(m + n)',
      space: 'O(m + n) call stack',
    },
  },
  'prep-linked-lists-print-from-end': {
    'explicit-stack': {
      summary:
        'Read all node values into a stack, then pop or traverse it backward to produce tail-to-head order. The list links stay intact.',
      time: 'O(n)',
      space: 'O(n) including output',
    },
  },
  'prep-linked-lists-reverse-linked-list': {
    'recursive-reversal': {
      summary:
        'Recurse to the old tail, which becomes the new head. As calls unwind, point each successor back to its predecessor and clear the predecessor’s old next link.',
      time: 'O(n)',
      space: 'O(n) call stack',
    },
  },
  'prep-linked-lists-reverse-nodes-in-k-group': {
    'recursive-groups': {
      summary:
        'Count k nodes before changing any links. Reverse that complete group in place, recursively process the remainder, and join the old group head to the returned remainder; a short final group stays untouched.',
      time: 'O(n)',
      space: 'O(ceil(n/k)) call stack',
    },
  },
  'prep-linked-lists-sort-linked-list': {
    'insertion-sort': {
      summary:
        'Remove each node from the input and scan the growing sorted list from a dummy head to its insertion point. Relink the existing node there; repeated scans make the worst case quadratic.',
      time: 'O(n²)',
      space: 'O(1)',
    },
  },
};

// Primary ports that allocate beyond the shared reference method's auxiliary-space claim.
export const PRIMARY_SOLUTION_SPACE_COMPLEXITY_OVERRIDES: Readonly<
  Record<string, Readonly<Record<string, string>>>
> = {
  'max-subarray-sum-k': { python: 'O(k)' },
  'imp-2-alien-dictionary': { java: 'O(max word length)', python: 'O(max word length)' },
  'prep-arrays-max-product-of-subarray': { python: 'O(n)' },
  'prep-sliding-window-minimum-window-substring': { python: 'O(|s| + |t|)' },
  'prep-sorting-minimum-deletions-to-make-character-frequencies-unique': { python: 'O(n)' },
  'prep-strings-find-all-subset-words': { python: 'O(|text| + max |word|)' },
  'prep-strings-find-anagram-substring-indices': { python: 'O(|s| + |p|)' },
  'prep-strings-find-first-unique-character': { python: 'O(n)' },
  'prep-strings-is-anagram': { python: 'O(|s| + |t|)' },
  'prep-strings-is-isomorphic': { python: 'O(|s| + |t|)' },
  'prep-strings-longest-palindromic-substring': { python: 'O(n)' },
  'prep-strings-longest-substring-with-unique': { python: 'O(n)' },
  'prep-strings-min-window-substring': { python: 'O(|s| + |t|)' },
  'prep-strings-minimum-add-to-make-parentheses-valid': { python: 'O(n)' },
  'prep-strings-minimum-time-to-make-rope-colorful': { python: 'O(n)' },
  'prep-strings-ransom-note': { python: 'O(|ransom| + |magazine|)' },
  'prep-strings-shortest-way-to-form-string': { python: 'O(|source| + |target|)' },
  'prep-strings-swap-adjacent-in-lr-string': { python: 'O(|start| + |target|)' },
  'prep-strings-swap-even-odd': { go: 'O(n)', java: 'O(n)', python: 'O(n)' },
  'prep-strings-valid-number': { python: 'O(n)' },
};
