type SummarySource = {
  id: string;
  pattern?: string;
  visual?: string;
};

export const PROBLEM_SUMMARY_OVERRIDES: Readonly<Record<string, string>> = {
  'imp-69-longest-valid-parentheses':
    'Scan the string with an index stack to measure the longest contiguous well-formed parentheses span.',
  'prep-arrays-two-sum':
    'Use a complement hash map to return the two indices whose values add to the target.',
  'prep-database-department-top-three-salaries':
    "Rank distinct salaries within each department and return employees whose salary falls in that department's top three.",
  'prep-design-design-an-expression-tree-with-evaluate-function':
    'Build an expression tree from postfix tokens so each operator node can recursively evaluate its operands.',
  'prep-design-design-in-memory-file-system':
    'Model directories as trie nodes and support path lookup, mkdir, file append, and lexicographically sorted listing.',
  'prep-design-design-parking-system':
    'Track remaining spaces by car type and accept a car only when its matching capacity is available.',
  'prep-design-design-tic-tac-toe':
    'Maintain row, column, and diagonal counters so each move can report a winner in O(1).',
  'prep-design-detect-squares':
    'Store point frequencies and count axis-aligned squares containing each queried point, including duplicate multiplicities.',
  'prep-design-dot-product-of-two-sparse-vectors':
    'Store only nonzero entries and intersect their indices to compute the sparse-vector dot product.',
  'prep-design-exclusive-time-of-functions':
    "Use a call stack and timestamps to compute each function's exclusive execution time from nested logs.",
  'prep-design-find-median-from-data-stream':
    'Balance a max-heap and min-heap so the stream median is available after every insertion.',
  'prep-design-find-servers-that-handled-most-number-of-requests':
    'Route request i to the first free server at or after i mod k, wrapping around, and return every server tied for the most handled requests.',
  'prep-design-guess-the-word':
    'Guess the candidate whose largest match-count group is smallest, then keep only the words with the same positional-match count as the reply.',
  'prep-design-insert-delete-getrandom-o1':
    'Combine an array with a value-to-index map so insert, remove, and uniform random choice are O(1).',
  'prep-design-load-balancer':
    'Hand out servers in round-robin order with a wrapping cursor, keeping the rotation fair as servers are added or removed.',
  'prep-design-log-analyzer':
    'Count every ingested log line and bucket it by its upper-cased first token, then report the total with the per-level counts.',
  'prep-design-logger-rate-limiter':
    "Remember each message's last accepted timestamp and suppress repeats for the next ten seconds.",
  'prep-design-meeting-rooms-iii':
    'Assign meetings to the lowest-numbered available room, delaying when necessary, then return the most-used room.',
  'prep-design-my-calendar-i':
    'Store non-overlapping bookings and reject any new interval that intersects an existing event.',
  'prep-design-phone-directory':
    'Keep a number-to-name map for exact lookup and a digit trie whose nodes list the names below them, so a prefix suggestion is one walk.',
  'prep-design-random-pick-index':
    'Return a uniformly random index among every occurrence of the requested target value.',
  'prep-design-random-pick-with-weight':
    'Build prefix weights and binary-search a random ticket to sample an index in proportion to its weight.',
  'prep-design-range-module':
    'Maintain sorted disjoint intervals to add, query, and remove tracked half-open ranges.',
  'prep-design-read-n-characters-given-read4-ii-call-multiple-times':
    'Buffer unread characters across calls so repeated read requests neither lose nor duplicate read4 output.',
  'prep-design-rle-iterator':
    'Consume counts from run-length pairs and return the value covering each requested advance.',
  'prep-design-tiny-url':
    'Number each new long URL with a counter, write the id in base 62 as its short code, and keep both link maps for decode.',
  'prep-design-version-control-snapshot':
    'Keep one immutable map per version: each set copies the newest map, writes a key, and appends it; get reads any version.',
  'prep-design-sequentially-ordinal-rank-tracker':
    'Maintain two ordered heaps so each query returns the next location by descending score and lexicographic name.',
  'prep-design-snapshot-array':
    'Record versioned writes per index and binary-search snapshot ids to read historical values.',
  'prep-design-stock-price-fluctuation':
    'Keep prices by timestamp plus lazy min/max heaps so corrections do not require deleting stale heap entries.',
  'prep-math-basic-calculator-ii':
    'Parse integers and arithmetic operators in one pass, resolving multiplication and division before summing terms.',
  'prep-math-k-closest-points-to-origin':
    'Order points by squared Euclidean distance and return the k nearest to the origin.',
  'prep-math-maximum-split-of-positive-even-integers':
    'Greedily choose distinct positive even integers, then add the leftover sum to the largest choice.',
  'prep-math-sum-of-digits':
    'Repeatedly extract the final decimal digit and divide by ten to sum every digit.',
  'prep-stacks-queues-simplify-path':
    "Normalize an absolute Unix path with a stack, ignoring '.' and resolving '..' without moving above root.",
  'prep-strings-custom-sort-string':
    'Count target characters, emit those named by the custom order first, then append the remaining characters.',
  'prep-strings-find-and-replace-in-string':
    'Index valid replacements by start position and rebuild the string in one left-to-right pass without overlap.',
  'prep-strings-minimum-add-to-make-parentheses-valid':
    'Scan with an open-parenthesis balance and count unmatched closes plus leftover opens.',
  'prep-trees-inorder-successor-in-bst':
    'Walk the BST from the root, retaining the smallest node whose value is greater than the target.',
  'prep-trees-print-all-root-to-leaf-paths':
    'Depth-first search while backtracking a path buffer, copying it whenever a leaf is reached.',
  'prep-trees-sum-of-nodes':
    "Recursively return each node's value plus the sums of its left and right subtrees.",
};

export function problemSummaryFor(problem: SummarySource, categoryTitle: string): string {
  const curated = PROBLEM_SUMMARY_OVERRIDES[problem.id];
  if (curated) return curated;
  const pattern = problem.pattern?.trim();
  if (pattern) return pattern;
  const visual = problem.visual?.trim();
  return visual || `${categoryTitle} problem.`;
}
