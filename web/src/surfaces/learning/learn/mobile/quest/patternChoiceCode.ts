import type {
  PatternIconKey,
  PatternQuestChoice,
  PatternQuestQuestion,
} from '@/content/patternQuests/types';

const COMBO_PATTERNS: readonly [RegExp, PatternIconKey][] = [
  [/window/i, 'sliding-window'],
  [/binary/i, 'binary-search'],
  [/pointer|fast.?slow|scan ends|from ends|both ends/i, 'two-pointers'],
  [/prefix/i, 'prefix-sum'],
  [/sort|ordered?|reverse suffix/i, 'sorting'],
  [/bfs|level order/i, 'bfs'],
  [/dfs|depth first/i, 'dfs'],
  [/dijkstra|shortest path/i, 'dijkstra'],
  [/topological|indegree/i, 'topo'],
  [/union.?find|disjoint/i, 'union-find'],
  [/backtrack|permutation|combination/i, 'backtracking'],
  [/memo|dynamic programming|\bdp\b|kadane/i, 'dp'],
  [/heap|priority/i, 'heap'],
  [/stack/i, 'stack'],
  [/queue/i, 'queue'],
  [/trie|prefix tree/i, 'trie'],
  [/linked|rewire|\bnext\b/i, 'linked-list'],
  [/tree|ancestor|subtree|segment/i, 'tree'],
  [/matrix|grid|row.?column/i, 'matrix'],
  [/interval|overlap/i, 'intervals'],
  [/hash|last.?seen|frequency|count map|\bset\b|dedupe/i, 'hash-map'],
  [/bit|mask/i, 'bitmask'],
  [/greedy/i, 'greedy'],
  [/stream/i, 'stream'],
  [/math|gcd|modulo/i, 'math'],
];

const SNIPPETS: Record<PatternIconKey, string> = {
  bfs: `from collections import deque

def bfs(start, neighbors):
    queue, seen = deque([start]), {start}
    while queue:
        node = queue.popleft()
        for nxt in neighbors(node):
            if nxt not in seen:
                seen.add(nxt)
                queue.append(nxt)
    return seen`,
  dfs: `def dfs(node, graph, seen):
    if node in seen:
        return
    seen.add(node)
    for nxt in graph[node]:
        dfs(nxt, graph, seen)`,
  'binary-search': `def binary_search(values, target):
    low, high = 0, len(values) - 1
    while low <= high:
        mid = (low + high) // 2
        if values[mid] == target:
            return mid
        if values[mid] < target:
            low = mid + 1
        else:
            high = mid - 1
    return -1`,
  'two-pointers': `def scan_from_both_ends(values, target):
    left, right = 0, len(values) - 1
    while left < right:
        total = values[left] + values[right]
        if total == target:
            return left, right
        if total < target:
            left += 1
        else:
            right -= 1`,
  'sliding-window': `def best_window(values, limit):
    left = total = best = 0
    for right, value in enumerate(values):
        total += value
        while total > limit:
            total -= values[left]
            left += 1
        best = max(best, right - left + 1)
    return best`,
  sorting: `def ordered_scan(values):
    values = sorted(values)
    answer = []
    for value in values:
        if not answer or answer[-1] != value:
            answer.append(value)
    return answer`,
  dp: `def solve(states):
    dp = [0] * (len(states) + 1)
    for i, state in enumerate(states, start=1):
        take = state + dp[max(0, i - 2)]
        skip = dp[i - 1]
        dp[i] = max(take, skip)
    return dp[-1]`,
  greedy: `def choose_greedily(options):
    answer = []
    for option in sorted(options, key=lambda x: x.cost):
        if is_safe(answer, option):
            answer.append(option)
    return answer`,
  backtracking: `def search(path, choices, answers):
    if complete(path):
        answers.append(path.copy())
        return
    for choice in choices:
        if valid(path, choice):
            path.append(choice)
            search(path, choices, answers)
            path.pop()`,
  'union-find': `class UnionFind:
    def __init__(self, size):
        self.parent = list(range(size))

    def find(self, node):
        if self.parent[node] != node:
            self.parent[node] = self.find(self.parent[node])
        return self.parent[node]

    def union(self, a, b):
        self.parent[self.find(a)] = self.find(b)`,
  heap: `from heapq import heappop, heappush

def keep_best(values, count):
    heap = []
    for value in values:
        heappush(heap, value)
        if len(heap) > count:
            heappop(heap)
    return heap[0]`,
  stack: `def monotonic_stack(values):
    stack = []
    for value in values:
        while stack and stack[-1] > value:
            stack.pop()
        stack.append(value)
    return stack`,
  queue: `from collections import deque

def process_in_order(items):
    queue = deque(items)
    while queue:
        item = queue.popleft()
        visit(item)`,
  'hash-map': `def find_pair(values, target):
    seen = {}
    for index, value in enumerate(values):
        needed = target - value
        if needed in seen:
            return seen[needed], index
        seen[value] = index`,
  trie: `class TrieNode:
    def __init__(self):
        self.children = {}
        self.is_word = False

def insert(root, word):
    node = root
    for char in word:
        node = node.children.setdefault(char, TrieNode())
    node.is_word = True`,
  tree: `def solve_tree(node):
    if node is None:
        return 0
    left = solve_tree(node.left)
    right = solve_tree(node.right)
    return combine(node.value, left, right)`,
  bitmask: `def enumerate_subsets(values):
    subsets = []
    for mask in range(1 << len(values)):
        subset = [
            value for i, value in enumerate(values)
            if mask & (1 << i)
        ]
        subsets.append(subset)
    return subsets`,
  'prefix-sum': `def range_sums(values, queries):
    prefix = [0]
    for value in values:
        prefix.append(prefix[-1] + value)
    return [
        prefix[right + 1] - prefix[left]
        for left, right in queries
    ]`,
  math: `def gcd(a, b):
    while b:
        a, b = b, a % b
    return a`,
  intervals: `def merge(intervals):
    merged = []
    for start, end in sorted(intervals):
        if not merged or start > merged[-1][1]:
            merged.append([start, end])
        else:
            merged[-1][1] = max(merged[-1][1], end)
    return merged`,
  topo: `from collections import deque

def topological_order(graph, indegree):
    queue = deque(node for node in graph if indegree[node] == 0)
    order = []
    while queue:
        node = queue.popleft()
        order.append(node)
        for nxt in graph[node]:
            indegree[nxt] -= 1
            if indegree[nxt] == 0:
                queue.append(nxt)
    return order`,
  dijkstra: `from heapq import heappop, heappush

def shortest_paths(graph, start):
    distance = {start: 0}
    heap = [(0, start)]
    while heap:
        cost, node = heappop(heap)
        if cost != distance[node]:
            continue
        for nxt, weight in graph[node]:
            new_cost = cost + weight
            if new_cost < distance.get(nxt, float("inf")):
                distance[nxt] = new_cost
                heappush(heap, (new_cost, nxt))
    return distance`,
  combo: `def combined_approach(values):
    state = build_first_pass(values)
    answer = []
    for value in values:
        answer.append(apply_second_pattern(value, state))
    return answer`,
  recursion: `def solve(problem):
    if is_base_case(problem):
        return base_answer(problem)
    smaller = reduce_problem(problem)
    return combine(problem, solve(smaller))`,
  'linked-list': `def reverse(head):
    previous, current = None, head
    while current:
        following = current.next
        current.next = previous
        previous, current = current, following
    return previous`,
  matrix: `def walk_grid(grid):
    rows, cols = len(grid), len(grid[0])
    seen = set()
    for row in range(rows):
        for col in range(cols):
            if (row, col) not in seen:
                explore(grid, row, col, seen)
    return seen`,
  stream: `def process_stream(events):
    state = initial_state()
    for event in events:
        state = update(state, event)
        yield summarize(state)`,
};

function snippetIcon(choice: PatternQuestChoice): PatternIconKey {
  if (choice.icon !== 'combo') return choice.icon;
  return COMBO_PATTERNS.find(([pattern]) => pattern.test(choice.label))?.[1] ?? 'combo';
}

// Matchers for the quest banks' approach labels (courses/*/src/quests.json).
// They key on the technique's own words, not one bank's phrasing.
const SORT_THEN_CONVERGE =
  /\bsort\b[^:;]*?\b(?:converg\w*|two pointers?|(?:both|opposite|scan) ends)\b/i;
const REVERSAL_ROTATE =
  /reverse segments|three reversals|\brevers\w* (?:all|the whole|everything)\b.*\b(?:first|last) (?:k|n\s*-\s*k)\b/i;
const MIN_MAX_PRODUCT =
  /kadane-style dp min\/max|\b(?:max(?:imum)? and min(?:imum)?|min(?:imum)? and max(?:imum)?)\b.*\bproduct/i;

function specificPythonSnippet(label: string): string | undefined {
  if (SORT_THEN_CONVERGE.test(label) && !/same.?direction/i.test(label)) {
    return `def sort_then_scan(values, target):
    values = sorted(values)
    left, right = 0, len(values) - 1
    while left < right:
        total = values[left] + values[right]
        if total == target:
            return values[left], values[right]
        if total < target:
            left += 1
        else:
            right -= 1`;
  }
  if (REVERSAL_ROTATE.test(label)) {
    return `def rotate_right(values, steps):
    steps %= len(values)
    values.reverse()
    values[:steps] = reversed(values[:steps])
    values[steps:] = reversed(values[steps:])
    return values`;
  }
  if (/boyer.?moore/i.test(label)) {
    return `def majority(values):
    candidate = count = 0
    for value in values:
        if count == 0:
            candidate = value
        count += 1 if value == candidate else -1
    return candidate`;
  }
  if (MIN_MAX_PRODUCT.test(label)) {
    return `def max_product(values):
    best = low = high = values[0]
    for value in values[1:]:
        low, high = min(value, value * low, value * high), max(value, value * low, value * high)
        best = max(best, high)
    return best`;
  }
  if (/index-as-hash|cyclic (?:sort|swaps?|placement)/i.test(label)) {
    return `def first_missing_positive(values):
    index = 0
    while index < len(values):
        target = values[index] - 1
        if 0 <= target < len(values) and values[target] != values[index]:
            values[index], values[target] = values[target], values[index]
        else:
            index += 1
    return next((i + 1 for i, value in enumerate(values) if value != i + 1), len(values) + 1)`;
  }
  if (/expand around centers/i.test(label)) {
    return `def longest_palindrome(text):
    best = ""
    for center in range(len(text)):
        for left, right in ((center, center), (center, center + 1)):
            while left >= 0 and right < len(text) and text[left] == text[right]:
                best = max(best, text[left:right + 1], key=len)
                left, right = left - 1, right + 1
    return best`;
  }
  if (/kmp|prefix function|failure table/i.test(label)) {
    return `def prefix_table(pattern):
    table = [0] * len(pattern)
    matched = 0
    for index in range(1, len(pattern)):
        while matched and pattern[index] != pattern[matched]:
            matched = table[matched - 1]
        if pattern[index] == pattern[matched]:
            matched += 1
            table[index] = matched
    return table`;
  }
  if (/two heaps/i.test(label)) {
    return `from heapq import heappop, heappush

def add_number(low, high, value):
    heappush(low, -value)
    heappush(high, -heappop(low))
    if len(high) > len(low):
        heappush(low, -heappop(high))`;
  }
  if (/dutch (?:national )?flag|three-way partition/i.test(label)) {
    return `def sort_colors(values):
    low = index = 0
    high = len(values) - 1
    while index <= high:
        if values[index] == 0:
            values[low], values[index] = values[index], values[low]
            low, index = low + 1, index + 1
        elif values[index] == 2:
            values[index], values[high] = values[high], values[index]
            high -= 1
        else:
            index += 1`;
  }
  if (/\bsieve\b/i.test(label)) {
    return `def primes_below(limit):
    prime = [True] * limit
    for value in range(2, int(limit ** 0.5) + 1):
        if prime[value]:
            prime[value * value:limit:value] = [False] * len(range(value * value, limit, value))
    return [value for value in range(2, limit) if prime[value]]`;
  }
  if (/binary exp|square[- ]and[- ]multiply|exponentiation by squaring/i.test(label)) {
    return `def power(base, exponent, modulus=None):
    answer = 1
    while exponent:
        if exponent & 1:
            answer = answer * base if modulus is None else answer * base % modulus
        base = base * base if modulus is None else base * base % modulus
        exponent >>= 1
    return answer`;
  }
  return undefined;
}

function databaseSnippet(label: string): string {
  if (/left join/i.test(label)) {
    return `SELECT customer.id
FROM customer
LEFT JOIN orders ON orders.customer_id = customer.id
WHERE orders.id IS NULL;`;
  }
  if (/dense_rank|rank window|second highest/i.test(label)) {
    return `WITH ranked AS (
  SELECT value, DENSE_RANK() OVER (ORDER BY value DESC) AS position
  FROM records
)
SELECT value FROM ranked WHERE position = 2;`;
  }
  if (/sum over/i.test(label)) {
    return `SELECT day,
       SUM(amount) OVER (ORDER BY day) AS running_total
FROM daily_sales
ORDER BY day;`;
  }
  if (/group by|having count/i.test(label)) {
    return `SELECT email, COUNT(*) AS occurrences
FROM users
GROUP BY email
HAVING COUNT(*) > 1;`;
  }
  if (/row_number/i.test(label)) {
    return `WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY natural_key ORDER BY id) AS copy_number
  FROM records
)
DELETE FROM records WHERE id IN (SELECT id FROM ranked WHERE copy_number > 1);`;
  }
  if (/conditional aggregation|sum case/i.test(label)) {
    return `SELECT account_id,
       SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END) AS paid_total
FROM invoices
GROUP BY account_id;`;
  }
  if (/window avg|preceding/i.test(label)) {
    return `SELECT day,
       AVG(amount) OVER (
         ORDER BY day ROWS BETWEEN 6 PRECEDING AND CURRENT ROW
       ) AS seven_day_average
FROM daily_sales;`;
  }
  if (/composite index/i.test(label)) {
    return `CREATE INDEX records_user_created_idx
ON records (user_id, created_at);`;
  }
  if (/partition by region/i.test(label)) {
    return `WITH ranked AS (
  SELECT region, seller, revenue,
         ROW_NUMBER() OVER (PARTITION BY region ORDER BY revenue DESC) AS position
  FROM sales
)
SELECT * FROM ranked WHERE position <= 3;`;
  }
  if (/lead\/lag|lag|seat\+1|n\+1/i.test(label)) {
    return `SELECT id, value,
       LAG(value) OVER (ORDER BY id) AS previous_value,
       LEAD(value) OVER (ORDER BY id) AS next_value
FROM records;`;
  }
  if (/case when|swap neighbor/i.test(label)) {
    return `SELECT CASE
         WHEN MOD(id, 2) = 1 THEN id + 1
         ELSE id - 1
       END AS swapped_id,
       occupant
FROM seats
ORDER BY swapped_id;`;
  }
  if (/self join/i.test(label)) {
    return `SELECT child.id, parent.id AS related_id
FROM records AS child
JOIN records AS parent ON parent.id = child.parent_id;`;
  }
  if (/offset|limit/i.test(label)) {
    return `SELECT value
FROM records
ORDER BY value DESC
LIMIT 1 OFFSET 1;`;
  }
  if (/exists/i.test(label)) {
    return `SELECT outer_row.*
FROM records AS outer_row
WHERE EXISTS (
  SELECT 1 FROM related WHERE related.record_id = outer_row.id
);`;
  }
  return `SELECT key, COUNT(*) AS occurrences
FROM records
WHERE matches_constraint = TRUE
GROUP BY key
ORDER BY occurrences DESC;`;
}

export interface PatternChoiceSnippet {
  code: string;
  language: 'python' | 'sql';
  languageLabel: 'Python' | 'SQL';
}

export function patternChoiceSnippet(
  topicId: string,
  question: PatternQuestQuestion,
  choice: PatternQuestChoice,
): PatternChoiceSnippet {
  if (topicId === 'database') {
    return {
      code: `-- ${choice.label}\n-- Cue: ${question.prompt}\n${databaseSnippet(choice.label)}`,
      language: 'sql',
      languageLabel: 'SQL',
    };
  }

  const body = specificPythonSnippet(choice.label) ?? SNIPPETS[snippetIcon(choice)];
  return {
    code: `# ${choice.label}\n# Cue: ${question.prompt}\n${body}`,
    language: 'python',
    languageLabel: 'Python',
  };
}
