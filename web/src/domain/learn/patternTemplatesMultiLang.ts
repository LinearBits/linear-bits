export type TemplateLang = 'python' | 'typescript' | 'go' | 'java';

export const TEMPLATE_LANGS: readonly { readonly id: TemplateLang; readonly label: string }[] = [
  { id: 'python', label: 'Python' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'go', label: 'Go' },
  { id: 'java', label: 'Java' },
];

type LangTemplateMap = Readonly<Record<TemplateLang, string>>;

/**
 * Idiomatic Python, TypeScript, Go, and Java templates for the Pattern Flowchart's
 * core algorithmic patterns. Falls back cleanly to the authored reference skeleton if unmapped.
 */
const MULTI_LANG_TEMPLATES: Readonly<Record<string, LangTemplateMap>> = {
  'res-binary-search': {
    python: `lo, hi = 0, len(nums) - 1
while lo <= hi:
    mid = lo + (hi - lo) // 2
    if nums[mid] == target:
        return mid
    if nums[mid] < target:
        lo = mid + 1
    else:
        hi = mid - 1
return -1`,
    typescript: `let lo = 0, hi = nums.length - 1;
while (lo <= hi) {
  const mid = lo + Math.floor((hi - lo) / 2);
  if (nums[mid] === target) return mid;
  if (nums[mid]! < target) lo = mid + 1;
  else hi = mid - 1;
}
return -1;`,
    go: `lo, hi := 0, len(nums)-1
for lo <= hi {
    mid := lo + (hi-lo)/2
    if nums[mid] == target { return mid }
    if nums[mid] < target { lo = mid + 1 } else { hi = mid - 1 }
}
return -1`,
    java: `int lo = 0, hi = nums.length - 1;
while (lo <= hi) {
    int mid = lo + (hi - lo) / 2;
    if (nums[mid] == target) return mid;
    if (nums[mid] < target) lo = mid + 1;
    else hi = mid - 1;
}
return -1;`,
  },
  'res-sliding-window': {
    python: `left = best = 0
freq: dict[str, int] = {}
for right, ch in enumerate(s):
    freq[ch] = freq.get(ch, 0) + 1
    while invalid(freq):
        freq[s[left]] -= 1
        left += 1
    best = max(best, right - left + 1)`,
    typescript: `let left = 0, best = 0;
const freq = new Map<string, number>();
for (let right = 0; right < s.length; right++) {
  freq.set(s[right]!, (freq.get(s[right]!) ?? 0) + 1);
  while (invalid(freq)) {
    const ch = s[left++]!;
    freq.set(ch, freq.get(ch)! - 1);
  }
  best = Math.max(best, right - left + 1);
}`,
    go: `left, best := 0, 0
freq := map[byte]int{}
for right := 0; right < len(s); right++ {
    freq[s[right]]++
    for invalid(freq) {
        freq[s[left]]--
        left++
    }
    best = max(best, right-left+1)
}`,
    java: `int left = 0, best = 0;
Map<Character, Integer> freq = new HashMap<>();
for (int right = 0; right < s.length(); right++) {
    freq.merge(s.charAt(right), 1, Integer::sum);
    while (invalid(freq)) {
        char c = s.charAt(left++);
        freq.merge(c, -1, Integer::sum);
    }
    best = Math.max(best, right - left + 1);
}`,
  },
  'res-prefix-sum': {
    python: `seen = {0: 1}
curr = ans = 0
for x in nums:
    curr += x
    ans += seen.get(curr - k, 0)
    seen[curr] = seen.get(curr, 0) + 1`,
    typescript: `const seen = new Map<number, number>([[0, 1]]);
let curr = 0, ans = 0;
for (const x of nums) {
  curr += x;
  ans += seen.get(curr - k) ?? 0;
  seen.set(curr, (seen.get(curr) ?? 0) + 1);
}`,
    go: `seen := map[int]int{0: 1}
curr, ans := 0, 0
for _, x := range nums {
    curr += x
    ans += seen[curr-k]
    seen[curr]++
}`,
    java: `Map<Integer, Integer> seen = new HashMap<>();
seen.put(0, 1);
int curr = 0, ans = 0;
for (int x : nums) {
    curr += x;
    ans += seen.getOrDefault(curr - k, 0);
    seen.merge(curr, 1, Integer::sum);
}`,
  },
  'res-two-pointers': {
    python: `l, r = 0, len(nums) - 1
while l < r:
    total = nums[l] + nums[r]
    if total == target:
        return [l, r]
    if total < target:
        l += 1
    else:
        r -= 1`,
    typescript: `let l = 0, r = nums.length - 1;
while (l < r) {
  const sum = nums[l]! + nums[r]!;
  if (sum === target) return [l, r];
  if (sum < target) l++;
  else r--;
}`,
    go: `l, r := 0, len(nums)-1
for l < r {
    sum := nums[l] + nums[r]
    if sum == target { return []int{l, r} }
    if sum < target { l++ } else { r-- }
}`,
    java: `int l = 0, r = nums.length - 1;
while (l < r) {
    int sum = nums[l] + nums[r];
    if (sum == target) return new int[]{l, r};
    if (sum < target) l++;
    else r--;
}`,
  },
  'res-monotonic-stack': {
    python: `ans = [0] * len(nums)
st: list[int] = []
for i, v in enumerate(nums):
    while st and nums[st[-1]] < v:
        idx = st.pop()
        ans[idx] = i - idx
    st.append(i)`,
    typescript: `const ans = new Array<number>(nums.length).fill(0);
const st: number[] = [];
for (let i = 0; i < nums.length; i++) {
  while (st.length && nums[st[st.length - 1]!]! < nums[i]!) {
    const idx = st.pop()!;
    ans[idx] = i - idx;
  }
  st.push(i);
}`,
    go: `ans := make([]int, len(nums))
st := []int{}
for i, v := range nums {
    for len(st) > 0 && nums[st[len(st)-1]] < v {
        idx := st[len(st)-1]
        st = st[:len(st)-1]
        ans[idx] = i - idx
    }
    st = append(st, i)
}`,
    java: `int[] ans = new int[nums.length];
Deque<Integer> st = new ArrayDeque<>();
for (int i = 0; i < nums.length; i++) {
    while (!st.isEmpty() && nums[st.peek()] < nums[i]) {
        int idx = st.pop();
        ans[idx] = i - idx;
    }
    st.push(i);
}`,
  },
  'res-graph-bfs': {
    python: `from collections import deque

q = deque([(start, 0)])
seen = {start}
while q:
    node, dist = q.popleft()
    if node == target:
        return dist
    for nxt in adj[node]:
        if nxt not in seen:
            seen.add(nxt)
            q.append((nxt, dist + 1))`,
    typescript: `const q: [number, number][] = [[start, 0]];
const seen = new Set<number>([start]);
for (let head = 0; head < q.length; head++) {
  const [node, dist] = q[head]!;
  if (node === target) return dist;
  for (const nxt of adj[node] ?? []) {
    if (!seen.has(nxt)) { seen.add(nxt); q.push([nxt, dist + 1]); }
  }
}`,
    go: `q := [][2]int{{start, 0}}
seen := map[int]bool{start: true}
for len(q) > 0 {
    cur := q[0]; q = q[1:]
    if cur[0] == target { return cur[1] }
    for _, nxt := range adj[cur[0]] {
        if !seen[nxt] { seen[nxt] = true; q = append(q, [2]int{nxt, cur[1] + 1}) }
    }
}`,
    java: `Queue<int[]> q = new ArrayDeque<>();
q.offer(new int[]{start, 0});
Set<Integer> seen = new HashSet<>(List.of(start));
while (!q.isEmpty()) {
    int[] cur = q.poll();
    if (cur[0] == target) return cur[1];
    for (int nxt : adj.get(cur[0])) {
        if (seen.add(nxt)) q.offer(new int[]{nxt, cur[1] + 1});
    }
}`,
  },
  'res-intervals': {
    python: `intervals.sort(key=lambda iv: iv[0])
merged: list[list[int]] = []
for s, e in intervals:
    if not merged or merged[-1][1] < s:
        merged.append([s, e])
    else:
        merged[-1][1] = max(merged[-1][1], e)`,
    typescript: `intervals.sort((a, b) => a[0] - b[0]);
const merged: [number, number][] = [];
for (const [s, e] of intervals) {
  if (!merged.length || merged[merged.length - 1]![1] < s) merged.push([s, e]);
  else merged[merged.length - 1]![1] = Math.max(merged[merged.length - 1]![1], e);
}`,
    go: `slices.SortFunc(intervals, func(a, b []int) int { return a[0] - b[0] })
var merged [][]int
for _, iv := range intervals {
    if len(merged) == 0 || merged[len(merged)-1][1] < iv[0] {
        merged = append(merged, iv)
    } else {
        merged[len(merged)-1][1] = max(merged[len(merged)-1][1], iv[1])
    }
}`,
    java: `Arrays.sort(intervals, Comparator.comparingInt(a -> a[0]));
List<int[]> merged = new ArrayList<>();
for (int[] iv : intervals) {
    if (merged.isEmpty() || merged.get(merged.size() - 1)[1] < iv[0]) merged.add(iv);
    else merged.get(merged.size() - 1)[1] = Math.max(merged.get(merged.size() - 1)[1], iv[1]);
}`,
  },
  'res-backtracking': {
    python: `out: list[list[int]] = []
path: list[int] = []

def dfs(start: int) -> None:
    out.append(path.copy())
    for i in range(start, len(nums)):
        path.append(nums[i])
        dfs(i + 1)
        path.pop()

dfs(0)`,
    typescript: `const out: number[][] = [];
const path: number[] = [];
function dfs(start: number) {
  out.push([...path]);
  for (let i = start; i < nums.length; i++) {
    path.push(nums[i]!);
    dfs(i + 1);
    path.pop();
  }
}
dfs(0);`,
    go: `var out [][]int
var path []int
var dfs func(int)
dfs = func(start int) {
    out = append(out, slices.Clone(path))
    for i := start; i < len(nums); i++ {
        path = append(path, nums[i])
        dfs(i + 1)
        path = path[:len(path)-1]
    }
}
dfs(0)`,
    java: `List<List<Integer>> out = new ArrayList<>();
void dfs(int start, int[] nums, List<Integer> path) {
    out.add(new ArrayList<>(path));
    for (int i = start; i < nums.length; i++) {
        path.add(nums[i]);
        dfs(i + 1, nums, path);
        path.remove(path.size() - 1);
    }
}`,
  },
};

export function templateForLanguage(
  resultId: string,
  defaultTemplate: string,
  lang: TemplateLang,
): { code: string; fallbackToDefault: boolean } {
  const mapped = MULTI_LANG_TEMPLATES[resultId]?.[lang];
  if (mapped) return { code: mapped, fallbackToDefault: false };
  return { code: defaultTemplate, fallbackToDefault: true };
}

export interface PatternFlashQuestion {
  readonly id: string;
  readonly prompt: string;
  readonly constraint: string;
  readonly correctResultId: string;
  readonly options: readonly { readonly resultId: string; readonly label: string }[];
  readonly why: string;
}

export const PATTERN_FLASH_QUESTIONS: readonly PatternFlashQuestion[] = [
  {
    id: 'flash-1',
    prompt:
      'Find the shortest contiguous subarray whose sum is at least K (all positive integers).',
    constraint: 'n ≤ 10⁵',
    correctResultId: 'res-sliding-window',
    options: [
      { resultId: 'res-sliding-window', label: 'Sliding Window' },
      { resultId: 'res-dp', label: '2D Dynamic Programming' },
      { resultId: 'res-backtracking', label: 'Backtracking' },
      { resultId: 'res-dijkstra', label: 'Dijkstra' },
    ],
    why: 'Positive values guarantee monotonicity: expanding increases sum and shrinking decreases it in O(n).',
  },
  {
    id: 'flash-2',
    prompt: 'Count subarrays whose sum equals K when values can be negative, zero, or positive.',
    constraint: 'n ≤ 10⁵',
    correctResultId: 'res-prefix-sum',
    options: [
      { resultId: 'res-sliding-window', label: 'Sliding Window' },
      { resultId: 'res-prefix-sum', label: 'Prefix Sum + Hash Map' },
      { resultId: 'res-two-pointers', label: 'Two Pointers' },
      { resultId: 'res-heap', label: 'Min-Heap' },
    ],
    why: 'Negatives break sliding-window monotonicity; tracking prefix sum frequencies gives O(n) exact lookup for curr - k.',
  },
  {
    id: 'flash-3',
    prompt: 'Ship packages within D days: find the minimum ship weight capacity needed.',
    constraint: 'weights ≤ 10⁵, sum ≤ 10⁹',
    correctResultId: 'res-binary-search',
    options: [
      { resultId: 'res-binary-search', label: 'Binary Search on Answer' },
      { resultId: 'res-monotonic-stack', label: 'Monotonic Stack' },
      { resultId: 'res-union-find', label: 'Union-Find' },
      { resultId: 'res-trie', label: 'Trie' },
    ],
    why: 'Feasibility is monotonic in capacity: if capacity C works, any capacity > C also works — O(n log(sum)).',
  },
  {
    id: 'flash-4',
    prompt: 'For each day, find how many days until a warmer temperature occurs.',
    constraint: 'n ≤ 10⁵',
    correctResultId: 'res-monotonic-stack',
    options: [
      { resultId: 'res-monotonic-stack', label: 'Monotonic Stack' },
      { resultId: 'res-binary-search', label: 'Binary Search' },
      { resultId: 'res-intervals', label: 'Merge Intervals' },
      { resultId: 'res-toposort', label: 'Topological Sort' },
    ],
    why: 'Next Greater Element in O(n): maintain a decreasing stack of unresolved indices.',
  },
  {
    id: 'flash-5',
    prompt: 'Determine if you can finish all courses given prerequisite pairs [a, b].',
    constraint: 'V, E ≤ 10⁵',
    correctResultId: 'res-toposort',
    options: [
      { resultId: 'res-toposort', label: 'Topological Sort (Kahn / DFS)' },
      { resultId: 'res-dijkstra', label: 'Dijkstra' },
      { resultId: 'res-sliding-window', label: 'Sliding Window' },
      { resultId: 'res-two-pointers', label: 'Two Pointers' },
    ],
    why: 'Directed dependency cycle detection and valid ordering is textbook Kahn’s BFS or 3-color DFS in O(V + E).',
  },
  {
    id: 'flash-6',
    prompt: 'Return the K most frequent elements from an unsorted stream.',
    constraint: 'n ≤ 10⁵',
    correctResultId: 'res-heap',
    options: [
      { resultId: 'res-heap', label: 'Heap / Top-K (or Bucket Sort)' },
      { resultId: 'res-backtracking', label: 'Backtracking' },
      { resultId: 'res-union-find', label: 'Union-Find' },
      { resultId: 'res-linked-list', label: 'Fast & Slow Pointers' },
    ],
    why: 'Maintaining a size-K min-heap over frequencies runs in O(n log k) without full O(n log n) sorting.',
  },
  {
    id: 'flash-7',
    prompt: 'Find the minimum cost to reach node N from node 1 with non-negative edge weights.',
    constraint: 'V, E ≤ 10⁵, w ≥ 0',
    correctResultId: 'res-dijkstra',
    options: [
      { resultId: 'res-graph-bfs', label: 'Unweighted BFS' },
      { resultId: 'res-dijkstra', label: 'Dijkstra (Min-Heap)' },
      { resultId: 'res-union-find', label: 'Union-Find' },
      { resultId: 'res-monotonic-stack', label: 'Monotonic Stack' },
    ],
    why: 'Weighted shortest paths with non-negative weights require Dijkstra’s greedy priority queue in O((V + E) log V).',
  },
  {
    id: 'flash-8',
    prompt: 'Generate all unique combinations of candidates summing to target.',
    constraint: 'n ≤ 20',
    correctResultId: 'res-backtracking',
    options: [
      { resultId: 'res-backtracking', label: 'Backtracking + Pruning' },
      { resultId: 'res-prefix-sum', label: 'Prefix Sum' },
      { resultId: 'res-intervals', label: 'Intervals' },
      { resultId: 'res-toposort', label: 'Topological Sort' },
    ],
    why: 'n ≤ 20 and enumerating every valid combination explicitly signals recursive backtracking with duplicate skipping.',
  },
];
