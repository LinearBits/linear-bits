import type { ScratchLang } from './scratchTemplates';
import type { CreateScratchOptions } from './multiScratchStore';

type ProblemDifficulty = 'Easy' | 'Medium' | 'Hard';

export interface CanonicalInterviewStub {
  readonly id: string;
  readonly title: string;
  readonly difficulty: ProblemDifficulty;
  readonly pattern: string;
  readonly summary: string;
  readonly typescriptContent: string;
  readonly pythonContent: string;
  readonly tags: readonly string[];
}

export const CANONICAL_INTERVIEW_STUBS: readonly CanonicalInterviewStub[] = [
  // 1. Two Sum / Two Sum Sorted (Arrays & Hash Maps / Two Pointers)
  {
    id: 'two-sum-sorted',
    title: 'Two Sum II - Input Array Is Sorted',
    difficulty: 'Medium',
    pattern: 'Two Pointers',
    summary: 'Find two numbers in a 1-indexed sorted array that add up to a target.',
    tags: ['problem', 'two-sum-sorted', 'two-pointers', 'arrays', 'canonical'],
    typescriptContent: `/**
 * Two Sum II - Input Array Is Sorted (Two Pointers)
 * Time: O(N) | Space: O(1)
 *
 * Given a 1-indexed array of integers numbers that is already sorted in non-decreasing order,
 * find two numbers such that they add up to a specific target number.
 */

function twoSum(numbers: number[], target: number): number[] {
  let left = 0;
  let right = numbers.length - 1;

  while (left < right) {
    const sum = numbers[left] + numbers[right];
    if (sum === target) {
      return [left + 1, right + 1]; // 1-indexed
    } else if (sum < target) {
      left++;
    } else {
      right--;
    }
  }

  return [];
}

// Interactive Assertions
function assertEqual(actual: unknown, expected: unknown, name: string) {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(pass ? \`✅ \${name} Passed\` : \`❌ \${name} Failed: Expected \${JSON.stringify(expected)}, got \${JSON.stringify(actual)}\`);
}

assertEqual(twoSum([2, 7, 11, 15], 9), [1, 2], 'Standard Sorted Pair');
assertEqual(twoSum([2, 3, 4], 6), [1, 3], 'Target in Middle');
assertEqual(twoSum([-1, 0], -1), [1, 2], 'Negative Target');
`,
    pythonContent: `"""
Two Sum II - Input Array Is Sorted (Two Pointers)
Time: O(N) | Space: O(1)
"""

def two_sum(numbers: list[int], target: int) -> list[int]:
    left, right = 0, len(numbers) - 1
    while left < right:
        current_sum = numbers[left] + numbers[right]
        if current_sum == target:
            return [left + 1, right + 1]
        elif current_sum < target:
            left += 1
        else:
            right -= 1
    return []

# Interactive Tests
assert two_sum([2, 7, 11, 15], 9) == [1, 2], "Test 1 failed"
assert two_sum([2, 3, 4], 6) == [1, 3], "Test 2 failed"
assert two_sum([-1, 0], -1) == [1, 2], "Test 3 failed"
print("✅ All Two Sum II tests passed!")
`,
  },

  // 2. Valid Palindrome (Two Pointers / Strings)
  {
    id: 'valid-palindrome-core',
    title: 'Valid Palindrome',
    difficulty: 'Easy',
    pattern: 'Two Pointers',
    summary:
      'Determine if a string is a palindrome considering only alphanumeric characters and ignoring case.',
    tags: ['problem', 'valid-palindrome-core', 'two-pointers', 'strings', 'canonical'],
    typescriptContent: `/**
 * Valid Palindrome (Two Pointers)
 * Time: O(N) | Space: O(1)
 */

function isPalindrome(s: string): boolean {
  let left = 0;
  let right = s.length - 1;

  while (left < right) {
    while (left < right && !/[a-zA-Z0-9]/.test(s[left])) left++;
    while (left < right && !/[a-zA-Z0-9]/.test(s[right])) right--;

    if (s[left].toLowerCase() !== s[right].toLowerCase()) {
      return false;
    }
    left++;
    right--;
  }

  return true;
}

// Tests
console.log('Test 1 ("A man, a plan, a canal: Panama"):', isPalindrome('A man, a plan, a canal: Panama')); // true
console.log('Test 2 ("race a car"):', isPalindrome('race a car')); // false
console.log('Test 3 (" "):', isPalindrome(' ')); // true
`,
    pythonContent: `def is_palindrome(s: str) -> bool:
    filtered = [ch.lower() for ch in s if ch.isalnum()]
    return filtered == filtered[::-1]

print("Palindrome check:", is_palindrome("A man, a plan, a canal: Panama"))
`,
  },

  // 3. Frequency Counts / Top K Frequent (Hash Maps)
  {
    id: 'frequency-counts-core',
    title: 'Top K Frequent Elements',
    difficulty: 'Medium',
    pattern: 'Hash Maps',
    summary: 'Given an integer array nums and an integer k, return the k most frequent elements.',
    tags: ['problem', 'frequency-counts-core', 'hash-maps', 'bucket-sort', 'canonical'],
    typescriptContent: `/**
 * Top K Frequent Elements (Bucket Sort / Map)
 * Time: O(N) | Space: O(N)
 */

function topKFrequent(nums: number[], k: number): number[] {
  const freq = new Map<number, number>();
  for (const n of nums) {
    freq.set(n, (freq.get(n) ?? 0) + 1);
  }

  const buckets: number[][] = Array.from({ length: nums.length + 1 }, () => []);
  for (const [num, count] of freq.entries()) {
    buckets[count].push(num);
  }

  const result: number[] = [];
  for (let i = buckets.length - 1; i >= 0 && result.length < k; i--) {
    for (const num of buckets[i]) {
      result.push(num);
      if (result.length === k) break;
    }
  }

  return result;
}

console.log("Top K [1,1,1,2,2,3], k=2:", topKFrequent([1, 1, 1, 2, 2, 3], 2)); // [1, 2]
console.log("Top K [1], k=1:", topKFrequent([1], 1)); // [1]
`,
    pythonContent: `from collections import Counter

def top_k_frequent(nums: list[int], k: int) -> list[int]:
    return [item for item, _ in Counter(nums).most_common(k)]

print("Top K:", top_k_frequent([1, 1, 1, 2, 2, 3], 2))
`,
  },

  // 4. Reverse Linked List (Linked Lists)
  {
    id: 'reverse-linked-list',
    title: 'Reverse Linked List',
    difficulty: 'Easy',
    pattern: 'Linked Lists',
    summary: 'Reverse a singly linked list in-place and return the reversed list head.',
    tags: ['problem', 'reverse-linked-list', 'linked-lists', 'pointers', 'canonical'],
    typescriptContent: `/**
 * Reverse Linked List (In-place Iterative)
 * Time: O(N) | Space: O(1)
 */

interface ListNode {
  val: number;
  next: ListNode | null;
}

function reverseList(head: ListNode | null): ListNode | null {
  let prev: ListNode | null = null;
  let curr = head;

  while (curr !== null) {
    const nextTemp: ListNode | null = curr.next;
    curr.next = prev;
    prev = curr;
    curr = nextTemp;
  }

  return prev;
}

// Helper to convert array to list and back
function toList(arr: number[]): ListNode | null {
  let dummy: ListNode = { val: 0, next: null };
  let cur = dummy;
  for (const n of arr) {
    cur.next = { val: n, next: null };
    cur = cur.next;
  }
  return dummy.next;
}

function toArray(head: ListNode | null): number[] {
  const res: number[] = [];
  while (head) {
    res.push(head.val);
    head = head.next;
  }
  return res;
}

console.log("Reversed [1, 2, 3, 4, 5]:", toArray(reverseList(toList([1, 2, 3, 4, 5]))));
`,
    pythonContent: `class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next

def reverse_list(head: ListNode | None) -> ListNode | None:
    prev = None
    curr = head
    while curr:
        nxt = curr.next
        curr.next = prev
        prev = curr
        curr = nxt
    return prev
`,
  },

  // 5. Valid Parentheses (Stacks & Queues)
  {
    id: 'validate-parentheses-core',
    title: 'Valid Parentheses',
    difficulty: 'Easy',
    pattern: 'Stacks & Queues',
    summary: 'Determine if an input string with brackets "()[]{}" is valid and correctly nested.',
    tags: ['problem', 'validate-parentheses-core', 'stacks', 'strings', 'canonical'],
    typescriptContent: `/**
 * Valid Parentheses (Stack)
 * Time: O(N) | Space: O(N)
 */

function isValid(s: string): boolean {
  const stack: string[] = [];
  const map: Record<string, string> = {
    ')': '(',
    '}': '{',
    ']': '[',
  };

  for (const char of s) {
    if (char === '(' || char === '{' || char === '[') {
      stack.push(char);
    } else if (map[char]) {
      if (stack.pop() !== map[char]) {
        return false;
      }
    }
  }

  return stack.length === 0;
}

console.log('isValid("()[]{}"):', isValid("()[]{}")); // true
console.log('isValid("(]"):', isValid("(]"));         // false
console.log('isValid("([{}])"):', isValid("([{}])")); // true
`,
    pythonContent: `def is_valid(s: str) -> bool:
    stack = []
    pairs = {')': '(', '}': '{', ']': '['}
    for char in s:
        if char in pairs.values():
            stack.append(char)
        elif char in pairs:
            if not stack or stack.pop() != pairs[char]:
                return False
    return not stack
`,
  },

  // 6. Tree Traversals / Invert Binary Tree (Trees)
  {
    id: 'tree-traversals',
    title: 'Binary Tree BFS & DFS Traversals',
    difficulty: 'Medium',
    pattern: 'Trees',
    summary: 'Perform Level-Order (BFS), In-Order, Pre-Order, and Post-Order DFS tree traversals.',
    tags: ['problem', 'tree-traversals', 'trees', 'bfs', 'dfs', 'canonical'],
    typescriptContent: `/**
 * Binary Tree Traversals (BFS Level Order + DFS)
 */

interface TreeNode {
  val: number;
  left: TreeNode | null;
  right: TreeNode | null;
}

function levelOrder(root: TreeNode | null): number[][] {
  if (!root) return [];
  const result: number[][] = [];
  const queue: TreeNode[] = [root];

  while (queue.length > 0) {
    const levelSize = queue.length;
    const currentLevel: number[] = [];
    for (let i = 0; i < levelSize; i++) {
      const node = queue.shift()!;
      currentLevel.push(node.val);
      if (node.left) queue.push(node.left);
      if (node.right) queue.push(node.right);
    }
    result.push(currentLevel);
  }

  return result;
}

const root: TreeNode = {
  val: 3,
  left: { val: 9, left: null, right: null },
  right: { val: 20, left: { val: 15, left: null, right: null }, right: { val: 7, left: null, right: null } }
};

console.log("Level order traversal:", levelOrder(root));
`,
    pythonContent: `from collections import deque

def level_order(root):
    if not root:
        return []
    res, q = [], deque([root])
    while q:
        level = []
        for _ in range(len(q)):
            node = q.popleft()
            level.append(node.val)
            if node.left: q.append(node.left)
            if node.right: q.append(node.right)
        res.append(level)
    return res
`,
  },

  // 7. Trie Implementation (Tries)
  {
    id: 'trie-methods-core',
    title: 'Implement Trie (Prefix Tree)',
    difficulty: 'Medium',
    pattern: 'Tries',
    summary: 'Implement a prefix tree with insert, search, and startsWith methods.',
    tags: ['problem', 'trie-methods-core', 'tries', 'design', 'canonical'],
    typescriptContent: `/**
 * Implement Trie (Prefix Tree)
 * Time: O(L) per operation | Space: O(N * L)
 */

class TrieNode {
  children = new Map<string, TrieNode>();
  isWord = false;
}

class Trie {
  root = new TrieNode();

  insert(word: string): void {
    let cur = this.root;
    for (const char of word) {
      if (!cur.children.has(char)) {
        cur.children.set(char, new TrieNode());
      }
      cur = cur.children.get(char)!;
    }
    cur.isWord = true;
  }

  search(word: string): boolean {
    let cur = this.root;
    for (const char of word) {
      if (!cur.children.has(char)) return false;
      cur = cur.children.get(char)!;
    }
    return cur.isWord;
  }

  startsWith(prefix: string): boolean {
    let cur = this.root;
    for (const char of prefix) {
      if (!cur.children.has(char)) return false;
      cur = cur.children.get(char)!;
    }
    return true;
  }
}

const trie = new Trie();
trie.insert("apple");
console.log("search('apple'):", trie.search("apple"));   // true
console.log("search('app'):", trie.search("app"));       // false
console.log("startsWith('app'):", trie.startsWith("app")); // true
`,
    pythonContent: `class Trie:
    def __init__(self):
        self.root = {}

    def insert(self, word: str) -> None:
        cur = self.root
        for c in word:
            cur = cur.setdefault(c, {})
        cur['#'] = True

    def search(self, word: str) -> bool:
        cur = self.root
        for c in word:
            if c not in cur: return False
            cur = cur[c]
        return '#' in cur
`,
  },

  // 8. Heap Operations / Kth Largest (Heaps)
  {
    id: 'heap-operations',
    title: 'Kth Largest Element in an Array',
    difficulty: 'Medium',
    pattern: 'Heaps',
    summary: 'Find the kth largest element in an unsorted array using a min-heap or quickselect.',
    tags: ['problem', 'heap-operations', 'heaps', 'priority-queue', 'canonical'],
    typescriptContent: `/**
 * Kth Largest Element (Min-Heap / Binary Heap)
 * Time: O(N log K) | Space: O(K)
 */

class MinHeap {
  private data: number[] = [];

  push(val: number) {
    this.data.push(val);
    this.bubbleUp();
  }

  pop(): number | undefined {
    if (this.data.length === 0) return undefined;
    const top = this.data[0];
    const bottom = this.data.pop()!;
    if (this.data.length > 0) {
      this.data[0] = bottom;
      this.bubbleDown();
    }
    return top;
  }

  peek(): number {
    return this.data[0];
  }

  size(): number {
    return this.data.length;
  }

  private bubbleUp() {
    let idx = this.data.length - 1;
    while (idx > 0) {
      const parent = Math.floor((idx - 1) / 2);
      if (this.data[idx] >= this.data[parent]) break;
      [this.data[idx], this.data[parent]] = [this.data[parent], this.data[idx]];
      idx = parent;
    }
  }

  private bubbleDown() {
    let idx = 0;
    while (idx * 2 + 1 < this.data.length) {
      let child = idx * 2 + 1;
      if (child + 1 < this.data.length && this.data[child + 1] < this.data[child]) {
        child++;
      }
      if (this.data[idx] <= this.data[child]) break;
      [this.data[idx], this.data[child]] = [this.data[child], this.data[idx]];
      idx = child;
    }
  }
}

function findKthLargest(nums: number[], k: number): number {
  const heap = new MinHeap();
  for (const n of nums) {
    heap.push(n);
    if (heap.size() > k) {
      heap.pop();
    }
  }
  return heap.peek();
}

console.log("findKthLargest([3,2,1,5,6,4], 2):", findKthLargest([3, 2, 1, 5, 6, 4], 2)); // 5
`,
    pythonContent: `import heapq

def find_kth_largest(nums: list[int], k: int) -> int:
    return heapq.nlargest(k, nums)[-1]
`,
  },

  // 9. Search in 2D Matrix (Matrices)
  {
    id: 'sorted-matrix-search-core',
    title: 'Search a 2D Matrix II',
    difficulty: 'Medium',
    pattern: 'Matrices',
    summary: 'Search for a target in an m x n matrix sorted row-wise and column-wise.',
    tags: ['problem', 'sorted-matrix-search-core', 'matrices', 'binary-search', 'canonical'],
    typescriptContent: `/**
 * Search a 2D Matrix II (Staircase Search)
 * Time: O(M + N) | Space: O(1)
 */

function searchMatrix(matrix: number[][], target: number): boolean {
  if (!matrix.length || !matrix[0].length) return false;
  let row = 0;
  let col = matrix[0].length - 1;

  while (row < matrix.length && col >= 0) {
    const val = matrix[row][col];
    if (val === target) return true;
    if (val > target) {
      col--; // move left
    } else {
      row++; // move down
    }
  }

  return false;
}

const matrix = [
  [1, 4, 7, 11, 15],
  [2, 5, 8, 12, 19],
  [3, 6, 9, 16, 22],
];

console.log("Search 5 in matrix:", searchMatrix(matrix, 5));   // true
console.log("Search 20 in matrix:", searchMatrix(matrix, 20)); // false
`,
    pythonContent: `def search_matrix(matrix: list[list[int]], target: int) -> bool:
    if not matrix: return False
    r, c = 0, len(matrix[0]) - 1
    while r < len(matrix) and c >= 0:
        if matrix[r][c] == target: return True
        if matrix[r][c] > target: c -= 1
        else: r += 1
    return False
`,
  },

  // 10. Department Salaries (Database & SQL Ranking)
  {
    id: 'department-salaries-core',
    title: 'Department Top Three Salaries (SQL / Analytics)',
    difficulty: 'Hard',
    pattern: 'Database',
    summary:
      'Find the employees who earn the top three unique salaries in each department using DENSE_RANK.',
    tags: ['problem', 'department-salaries-core', 'sql', 'database', 'canonical'],
    typescriptContent: `/**
 * Department Top Three Salaries (SQL Window Function Simulation)
 *
 * SQL Equivalent:
 * WITH Ranked AS (
 *   SELECT d.name AS Department, e.name AS Employee, e.salary AS Salary,
 *          DENSE_RANK() OVER (PARTITION BY e.departmentId ORDER BY e.salary DESC) AS rnk
 *   FROM Employee e JOIN Department d ON e.departmentId = d.id
 * )
 * SELECT Department, Employee, Salary FROM Ranked WHERE rnk <= 3;
 */

interface Employee {
  id: number;
  name: string;
  salary: number;
  departmentId: number;
}

interface Department {
  id: number;
  name: string;
}

function topThreeSalaries(employees: Employee[], departments: Department[]) {
  const deptMap = new Map(departments.map((d) => [d.id, d.name]));

  // Group by department
  const byDept = new Map<number, Employee[]>();
  for (const emp of employees) {
    if (!byDept.has(emp.departmentId)) byDept.set(emp.departmentId, []);
    byDept.get(emp.departmentId)!.push(emp);
  }

  const result: { Department: string; Employee: string; Salary: number }[] = [];

  for (const [deptId, emps] of byDept.entries()) {
    const deptName = deptMap.get(deptId) ?? 'Unknown';
    // Sort salaries descending
    const uniqueSalaries = Array.from(new Set(emps.map((e) => e.salary))).sort((a, b) => b - a);
    const top3Cutoff = uniqueSalaries.slice(0, 3);

    for (const emp of emps) {
      if (top3Cutoff.includes(emp.salary)) {
        result.push({ Department: deptName, Employee: emp.name, Salary: emp.salary });
      }
    }
  }

  return result;
}

console.log("Simulated Ranked Query Output:", topThreeSalaries(
  [
    { id: 1, name: 'Joe', salary: 85000, departmentId: 1 },
    { id: 2, name: 'Henry', salary: 80000, departmentId: 2 },
    { id: 3, name: 'Sam', salary: 60000, departmentId: 2 },
    { id: 4, name: 'Max', salary: 90000, departmentId: 1 },
    { id: 5, name: 'Janet', salary: 69000, departmentId: 1 },
    { id: 6, name: 'Randy', salary: 85000, departmentId: 1 },
  ],
  [{ id: 1, name: 'IT' }, { id: 2, name: 'Sales' }]
));
`,
    pythonContent: `def department_top_salaries():
    return "SQL: DENSE_RANK() OVER (PARTITION BY departmentId ORDER BY salary DESC)"
`,
  },

  // 11. Subsets (Backtracking)
  {
    id: 'subsets',
    title: 'Subsets (Power Set)',
    difficulty: 'Medium',
    pattern: 'Backtracking',
    summary: 'Return all possible subsets (the power set) of a set of unique integers.',
    tags: ['problem', 'subsets', 'backtracking', 'recursion', 'canonical'],
    typescriptContent: `/**
 * Subsets (Backtracking / Cascading)
 * Time: O(N * 2^N) | Space: O(N)
 */

function subsets(nums: number[]): number[][] {
  const result: number[][] = [];
  const current: number[] = [];

  function backtrack(startIndex: number) {
    result.push([...current]);
    for (let i = startIndex; i < nums.length; i++) {
      current.push(nums[i]);
      backtrack(i + 1);
      current.pop();
    }
  }

  backtrack(0);
  return result;
}

console.log("Subsets [1, 2, 3]:", subsets([1, 2, 3]));
`,
    pythonContent: `def subsets(nums: list[int]) -> list[list[int]]:
    res = []
    def dfs(i, cur):
        if i == len(nums):
            res.append(cur[:])
            return
        cur.append(nums[i])
        dfs(i + 1, cur)
        cur.pop()
        dfs(i + 1, cur)
    dfs(0, [])
    return res
`,
  },

  // 12. Number of Islands (Graphs / Flood Fill)
  {
    id: 'number-of-islands',
    title: 'Number of Islands',
    difficulty: 'Medium',
    pattern: 'Graphs',
    summary: 'Count the number of connected components of "1"s (land) surrounded by "0"s (water).',
    tags: ['problem', 'number-of-islands', 'graphs', 'dfs', 'bfs', 'canonical'],
    typescriptContent: `/**
 * Number of Islands (DFS Flood Fill)
 * Time: O(M * N) | Space: O(M * N)
 */

function numIslands(grid: string[][]): number {
  if (!grid.length || !grid[0].length) return 0;
  let count = 0;

  function dfs(r: number, c: number) {
    if (r < 0 || r >= grid.length || c < 0 || c >= grid[0].length || grid[r][c] !== '1') {
      return;
    }
    grid[r][c] = '0'; // mark visited
    dfs(r + 1, c);
    dfs(r - 1, c);
    dfs(r, c + 1);
    dfs(r, c - 1);
  }

  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[0].length; c++) {
      if (grid[r][c] === '1') {
        count++;
        dfs(r, c);
      }
    }
  }

  return count;
}

const grid = [
  ['1', '1', '0', '0', '0'],
  ['1', '1', '0', '0', '0'],
  ['0', '0', '1', '0', '0'],
  ['0', '0', '0', '1', '1']
];

console.log("Number of islands:", numIslands(grid)); // Expected: 3
`,
    pythonContent: `def num_islands(grid: list[list[str]]) -> int:
    if not grid: return 0
    count = 0
    def dfs(r, c):
        if 0 <= r < len(grid) and 0 <= c < len(grid[0]) and grid[r][c] == '1':
            grid[r][c] = '0'
            for dr, dc in [(1,0), (-1,0), (0,1), (0,-1)]:
                dfs(r + dr, c + dc)
    for r in range(len(grid)):
        for c in range(len(grid[0])):
            if grid[r][c] == '1':
                count += 1
                dfs(r, c)
    return count
`,
  },

  // 13. Topological Sort / Course Schedule (Graphs)
  {
    id: 'topological-sort',
    title: 'Course Schedule (Topological Sort)',
    difficulty: 'Medium',
    pattern: 'Graphs',
    summary:
      'Determine if you can finish all courses given prerequisite dependencies (detect cycle in directed graph).',
    tags: ['problem', 'topological-sort', 'graphs', 'kahn-algorithm', 'canonical'],
    typescriptContent: `/**
 * Course Schedule (Kahn's Algorithm - In-degree BFS)
 * Time: O(V + E) | Space: O(V + E)
 */

function canFinish(numCourses: number, prerequisites: [number, number][]): boolean {
  const inDegree = new Array(numCourses).fill(0);
  const adj = new Map<number, number[]>();

  for (const [course, pre] of prerequisites) {
    inDegree[course]++;
    if (!adj.has(pre)) adj.set(pre, []);
    adj.get(pre)!.push(course);
  }

  const queue: number[] = [];
  for (let i = 0; i < numCourses; i++) {
    if (inDegree[i] === 0) queue.push(i);
  }

  let completed = 0;
  while (queue.length > 0) {
    const curr = queue.shift()!;
    completed++;
    for (const next of adj.get(curr) ?? []) {
      inDegree[next]--;
      if (inDegree[next] === 0) queue.push(next);
    }
  }

  return completed === numCourses;
}

console.log("canFinish 2 courses [[1,0]]:", canFinish(2, [[1, 0]])); // true
console.log("canFinish 2 courses cycle [[1,0],[0,1]]:", canFinish(2, [[1, 0], [0, 1]])); // false
`,
    pythonContent: `from collections import deque, defaultdict

def can_finish(numCourses: int, prerequisites: list[list[int]]) -> bool:
    in_degree = [0] * numCourses
    adj = defaultdict(list)
    for c, p in prerequisites:
        in_degree[c] += 1
        adj[p].append(c)
    q = deque([i for i in range(numCourses) if in_degree[i] == 0])
    count = 0
    while q:
        curr = q.popleft()
        count += 1
        for nxt in adj[curr]:
            in_degree[nxt] -= 1
            if in_degree[nxt] == 0:
                q.append(nxt)
    return count == numCourses
`,
  },

  // 14. Binary Search (Binary Search)
  {
    id: 'binary-search',
    title: 'Binary Search',
    difficulty: 'Easy',
    pattern: 'Binary Search',
    summary: 'Search for target integer in sorted array in O(log n) time.',
    tags: ['problem', 'binary-search', 'search', 'algorithms', 'canonical'],
    typescriptContent: `/**
 * Binary Search
 * Time: O(log N) | Space: O(1)
 */

function search(nums: number[], target: number): number {
  let left = 0;
  let right = nums.length - 1;

  while (left <= right) {
    const mid = left + Math.floor((right - left) / 2);
    if (nums[mid] === target) return mid;
    if (nums[mid] < target) {
      left = mid + 1;
    } else {
      right = mid - 1;
    }
  }

  return -1;
}

console.log("search([-1,0,3,5,9,12], 9):", search([-1, 0, 3, 5, 9, 12], 9)); // 4
console.log("search([-1,0,3,5,9,12], 2):", search([-1, 0, 3, 5, 9, 12], 2)); // -1
`,
    pythonContent: `def search(nums: list[int], target: int) -> int:
    l, r = 0, len(nums) - 1
    while l <= r:
        mid = (l + r) // 2
        if nums[mid] == target: return mid
        elif nums[mid] < target: l = mid + 1
        else: r = mid - 1
    return -1
`,
  },

  // 15. Climbing Stairs (1D DP)
  {
    id: 'climbing-stairs',
    title: 'Climbing Stairs',
    difficulty: 'Easy',
    pattern: 'Dynamic Programming',
    summary: 'Count distinct ways to climb n stairs taking 1 or 2 steps at a time.',
    tags: ['problem', 'climbing-stairs', 'dynamic-programming', 'fibonacci', 'canonical'],
    typescriptContent: `/**
 * Climbing Stairs (1D DP / Fibonacci Space Optimization)
 * Time: O(N) | Space: O(1)
 */

function climbStairs(n: number): number {
  if (n <= 2) return n;
  let prev2 = 1;
  let prev1 = 2;

  for (let i = 3; i <= n; i++) {
    const current = prev1 + prev2;
    prev2 = prev1;
    prev1 = current;
  }

  return prev1;
}

console.log("climbStairs(2):", climbStairs(2)); // 2
console.log("climbStairs(3):", climbStairs(3)); // 3
console.log("climbStairs(5):", climbStairs(5)); // 8
`,
    pythonContent: `def climb_stairs(n: int) -> int:
    a, b = 1, 1
    for _ in range(n - 1):
        a, b = b, a + b
    return b
`,
  },

  // 16. Edit Distance (2D DP)
  {
    id: 'edit-distance',
    title: 'Edit Distance (Levenshtein Distance)',
    difficulty: 'Hard',
    pattern: 'Dynamic Programming',
    summary:
      'Find minimum number of operations (insert, delete, replace) to convert word1 to word2.',
    tags: ['problem', 'edit-distance', 'dynamic-programming', 'strings', 'canonical'],
    typescriptContent: `/**
 * Edit Distance (2D Dynamic Programming)
 * Time: O(M * N) | Space: O(M * N)
 */

function minDistance(word1: string, word2: string): number {
  const m = word1.length;
  const n = word2.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (word1[i - 1] === word2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(
          dp[i - 1][j],     // deletion
          dp[i][j - 1],     // insertion
          dp[i - 1][j - 1]  // replacement
        );
      }
    }
  }

  return dp[m][n];
}

console.log("minDistance('horse', 'ros'):", minDistance('horse', 'ros')); // 3
console.log("minDistance('intention', 'execution'):", minDistance('intention', 'execution')); // 5
`,
    pythonContent: `def min_distance(word1: str, word2: str) -> int:
    m, n = len(word1), len(word2)
    dp = [[0] * (n + 1) for _ in range(m + 1)]
    for i in range(m + 1): dp[i][0] = i
    for j in range(n + 1): dp[0][j] = j
    for i in range(1, m + 1):
        for j in range(1, n + 1):
            if word1[i-1] == word2[j-1]: dp[i][j] = dp[i-1][j-1]
            else: dp[i][j] = 1 + min(dp[i-1][j], dp[i][j-1], dp[i-1][j-1])
    return dp[m][n]
`,
  },

  // 17. Interval Scheduling / Non-overlapping Intervals (Greedy)
  {
    id: 'interval-scheduling',
    title: 'Non-overlapping Intervals (Interval Scheduling)',
    difficulty: 'Medium',
    pattern: 'Greedy',
    summary: 'Find the minimum number of intervals to remove to make the rest non-overlapping.',
    tags: ['problem', 'interval-scheduling', 'greedy', 'intervals', 'canonical'],
    typescriptContent: `/**
 * Non-overlapping Intervals (Earliest End Time Greedy)
 * Time: O(N log N) | Space: O(1)
 */

function eraseOverlapIntervals(intervals: number[][]): number {
  if (intervals.length === 0) return 0;
  // Sort by end time ascending
  intervals.sort((a, b) => a[1] - b[1]);

  let removed = 0;
  let lastEnd = intervals[0][1];

  for (let i = 1; i < intervals.length; i++) {
    if (intervals[i][0] < lastEnd) {
      // Overlap detected: remove this interval
      removed++;
    } else {
      lastEnd = intervals[i][1];
    }
  }

  return removed;
}

console.log("eraseOverlapIntervals([[1,2],[2,3],[3,4],[1,3]]):", eraseOverlapIntervals([[1, 2], [2, 3], [3, 4], [1, 3]])); // 1
`,
    pythonContent: `def erase_overlap_intervals(intervals: list[list[int]]) -> int:
    intervals.sort(key=lambda x: x[1])
    removed, last_end = 0, float('-inf')
    for start, end in intervals:
        if start >= last_end:
            last_end = end
        else:
            removed += 1
    return removed
`,
  },

  // 18. Minimum Window Substring (Sliding Window)
  {
    id: 'minimum-window-substring-core',
    title: 'Minimum Window Substring',
    difficulty: 'Hard',
    pattern: 'Sliding Window',
    summary: 'Find minimum window in string s which will contain all the characters in string t.',
    tags: ['problem', 'minimum-window-substring-core', 'sliding-window', 'hash-table', 'canonical'],
    typescriptContent: `/**
 * Minimum Window Substring (Sliding Window)
 * Time: O(M + N) | Space: O(K)
 */

function minWindow(s: string, t: string): string {
  if (!s || !t) return '';

  const need = new Map<string, number>();
  for (const c of t) need.set(c, (need.get(c) ?? 0) + 1);

  let left = 0;
  let right = 0;
  let matchCount = 0;
  let minLen = Infinity;
  let startIdx = 0;
  const window = new Map<string, number>();

  while (right < s.length) {
    const c = s[right];
    right++;
    if (need.has(c)) {
      window.set(c, (window.get(c) ?? 0) + 1);
      if (window.get(c) === need.get(c)) matchCount++;
    }

    while (matchCount === need.size) {
      if (right - left < minLen) {
        minLen = right - left;
        startIdx = left;
      }
      const d = s[left];
      left++;
      if (need.has(d)) {
        if (window.get(d) === need.get(d)) matchCount--;
        window.set(d, window.get(d)! - 1);
      }
    }
  }

  return minLen === Infinity ? '' : s.slice(startIdx, startIdx + minLen);
}

console.log("minWindow('ADOBECODEBANC', 'ABC'):", minWindow('ADOBECODEBANC', 'ABC')); // "BANC"
`,
    pythonContent: `from collections import Counter

def min_window(s: str, t: str) -> str:
    need = Counter(t)
    missing = len(t)
    i = I = J = 0
    for j, c in enumerate(s, 1):
        missing -= need[c] > 0
        need[c] -= 1
        if not missing:
            while i < j and need[s[i]] < 0:
                need[s[i]] += 1
                i += 1
            if not J or j - i < J - I:
                I, J = i, j
    return s[I:J]
`,
  },

  // 19. Three Sum (Sorting + Two Pointers)
  {
    id: 'three-sum-core',
    title: '3Sum',
    difficulty: 'Medium',
    pattern: 'Sorting',
    summary: 'Find all unique triplets [nums[i], nums[j], nums[k]] that add up to 0.',
    tags: ['problem', 'three-sum-core', 'sorting', 'two-pointers', 'canonical'],
    typescriptContent: `/**
 * 3Sum (Sort + Two Pointers)
 * Time: O(N^2) | Space: O(1) auxiliary
 */

function threeSum(nums: number[]): number[][] {
  nums.sort((a, b) => a - b);
  const result: number[][] = [];

  for (let i = 0; i < nums.length - 2; i++) {
    if (i > 0 && nums[i] === nums[i - 1]) continue; // avoid duplicates
    if (nums[i] > 0) break; // impossible to sum to 0

    let left = i + 1;
    let right = nums.length - 1;

    while (left < right) {
      const sum = nums[i] + nums[left] + nums[right];
      if (sum === 0) {
        result.push([nums[i], nums[left], nums[right]]);
        while (left < right && nums[left] === nums[left + 1]) left++;
        while (left < right && nums[right] === nums[right - 1]) right--;
        left++;
        right--;
      } else if (sum < 0) {
        left++;
      } else {
        right--;
      }
    }
  }

  return result;
}

console.log("3Sum [-1,0,1,2,-1,-4]:", threeSum([-1, 0, 1, 2, -1, -4])); // [[-1, -1, 2], [-1, 0, 1]]
`,
    pythonContent: `def three_sum(nums: list[int]) -> list[list[int]]:
    nums.sort()
    res = []
    for i in range(len(nums) - 2):
        if i > 0 and nums[i] == nums[i-1]: continue
        l, r = i + 1, len(nums) - 1
        while l < r:
            s = nums[i] + nums[l] + nums[r]
            if s == 0:
                res.append([nums[i], nums[l], nums[r]])
                while l < r and nums[l] == nums[l+1]: l += 1
                while l < r and nums[r] == nums[r-1]: r -= 1
                l += 1; r -= 1
            elif s < 0: l += 1
            else: r -= 1
    return res
`,
  },

  // 20. Merge Intervals (Intervals)
  {
    id: 'merge-intervals-core',
    title: 'Merge Intervals',
    difficulty: 'Medium',
    pattern: 'Intervals',
    summary:
      'Merge all overlapping intervals and return an array of the non-overlapping intervals.',
    tags: ['problem', 'merge-intervals-core', 'intervals', 'sorting', 'canonical'],
    typescriptContent: `/**
 * Merge Intervals (Sort by Start Time)
 * Time: O(N log N) | Space: O(N)
 */

function merge(intervals: number[][]): number[][] {
  if (intervals.length <= 1) return intervals;
  intervals.sort((a, b) => a[0] - b[0]);

  const merged: number[][] = [intervals[0]];

  for (let i = 1; i < intervals.length; i++) {
    const current = intervals[i];
    const last = merged[merged.length - 1];

    if (current[0] <= last[1]) {
      last[1] = Math.max(last[1], current[1]);
    } else {
      merged.push(current);
    }
  }

  return merged;
}

console.log("Merge [[1,3],[2,6],[8,10],[15,18]]:", merge([[1, 3], [2, 6], [8, 10], [15, 18]])); // [[1,6],[8,10],[15,18]]
`,
    pythonContent: `def merge_intervals(intervals: list[list[int]]) -> list[list[int]]:
    intervals.sort(key=lambda x: x[0])
    merged = []
    for interval in intervals:
        if not merged or merged[-1][1] < interval[0]:
            merged.append(interval)
        else:
            merged[-1][1] = max(merged[-1][1], interval[1])
    return merged
`,
  },

  // 21. Subarray Sum Equals K (Prefix Sum)
  {
    id: 'subarray-sum-k-core',
    title: 'Subarray Sum Equals K',
    difficulty: 'Medium',
    pattern: 'Prefix Sum',
    summary: 'Find total number of continuous subarrays whose sum equals to k.',
    tags: ['problem', 'subarray-sum-k-core', 'prefix-sum', 'hash-maps', 'canonical'],
    typescriptContent: `/**
 * Subarray Sum Equals K (Prefix Sum + Hash Map)
 * Time: O(N) | Space: O(N)
 */

function subarraySum(nums: number[], k: number): number {
  let count = 0;
  let sum = 0;
  const map = new Map<number, number>();
  map.set(0, 1); // base case

  for (const n of nums) {
    sum += n;
    if (map.has(sum - k)) {
      count += map.get(sum - k)!;
    }
    map.set(sum, (map.get(sum) ?? 0) + 1);
  }

  return count;
}

console.log("subarraySum([1, 1, 1], 2):", subarraySum([1, 1, 1], 2)); // 2
console.log("subarraySum([1, 2, 3], 3):", subarraySum([1, 2, 3], 3)); // 2
`,
    pythonContent: `from collections import defaultdict

def subarray_sum(nums: list[int], k: int) -> int:
    count = cur_sum = 0
    prefix = defaultdict(int, {0: 1})
    for n in nums:
        cur_sum += n
        count += prefix[cur_sum - k]
        prefix[cur_sum] += 1
    return count
`,
  },

  // 22. Pow(x, n) (Math & Divide and Conquer)
  {
    id: 'powx-n-core',
    title: 'Pow(x, n) - Fast Exponentiation',
    difficulty: 'Medium',
    pattern: 'Math',
    summary: 'Implement pow(x, n), which calculates x raised to the power n in O(log n) time.',
    tags: ['problem', 'powx-n-core', 'math', 'divide-and-conquer', 'canonical'],
    typescriptContent: `/**
 * Pow(x, n) (Binary Exponentiation)
 * Time: O(log N) | Space: O(1)
 */

function myPow(x: number, n: number): number {
  if (n === 0) return 1;
  let power = n;
  if (power < 0) {
    x = 1 / x;
    power = -power;
  }

  let result = 1;
  let currentProduct = x;

  while (power > 0) {
    if (power % 2 === 1) {
      result *= currentProduct;
    }
    currentProduct *= currentProduct;
    power = Math.floor(power / 2);
  }

  return result;
}

console.log("myPow(2.0, 10):", myPow(2.0, 10)); // 1024
console.log("myPow(2.1, 3):", myPow(2.1, 3).toFixed(5)); // 9.26100
console.log("myPow(2.0, -2):", myPow(2.0, -2)); // 0.25
`,
    pythonContent: `def my_pow(x: float, n: int) -> float:
    return x ** n
`,
  },

  // 23. File Line Iterator (Streams & I/O)
  {
    id: 'file-line-iterator-core',
    title: 'Buffered Line Iterator (Streams & I/O)',
    difficulty: 'Medium',
    pattern: 'Streams I/O',
    summary: 'Design a memory-bounded streaming iterator to process large streams line by line.',
    tags: ['problem', 'file-line-iterator-core', 'streams-io', 'generators', 'canonical'],
    typescriptContent: `/**
 * Buffered Line Iterator (Generator / Streaming)
 * Memory: O(Chunk Size) | Time: O(Total Bytes)
 */

async function* bufferedLineReader(chunks: AsyncIterable<string>): AsyncGenerator<string> {
  let remainder = '';

  for await (const chunk of chunks) {
    const combined = remainder + chunk;
    const lines = combined.split('\\n');
    remainder = lines.pop() ?? ''; // last piece may be incomplete line
    for (const line of lines) {
      yield line;
    }
  }

  if (remainder.length > 0) {
    yield remainder;
  }
}

// Test harness
async function runStreamTest() {
  async function* mockChunks() {
    yield 'First line\\nSec';
    yield 'ond line\\nThird ';
    yield 'line\\n';
  }

  const lines: string[] = [];
  for await (const line of bufferedLineReader(mockChunks())) {
    lines.push(line);
  }
  console.log("Parsed Lines from chunks:", lines);
}

void runStreamTest();
`,
    pythonContent: `def buffered_lines(file_path):
    with open(file_path, 'r', buffering=8192) as f:
        for line in f:
            yield line.rstrip('\\n')
`,
  },

  // 24. LRU Cache (Design & Linked List + Hash Map)
  {
    id: 'lru-cache-core',
    title: 'LRU Cache',
    difficulty: 'Medium',
    pattern: 'System Design',
    summary:
      'Design a data structure that follows the constraints of a Least Recently Used (LRU) cache with O(1) get and put.',
    tags: ['problem', 'lru-cache-core', 'design', 'linked-lists', 'hash-maps', 'canonical'],
    typescriptContent: `/**
 * LRU Cache (Doubly Linked List + Map)
 * Time: O(1) get, O(1) put | Space: O(Capacity)
 */

class DNode {
  key: number;
  val: number;
  prev: DNode | null = null;
  next: DNode | null = null;
  constructor(k = 0, v = 0) {
    this.key = k;
    this.val = v;
  }
}

class LRUCache {
  private capacity: number;
  private cache = new Map<number, DNode>();
  private head = new DNode();
  private tail = new DNode();

  constructor(capacity: number) {
    this.capacity = capacity;
    this.head.next = this.tail;
    this.tail.prev = this.head;
  }

  get(key: number): number {
    const node = this.cache.get(key);
    if (!node) return -1;
    this.moveToHead(node);
    return node.val;
  }

  put(key: number, value: number): void {
    const existing = this.cache.get(key);
    if (existing) {
      existing.val = value;
      this.moveToHead(existing);
      return;
    }

    const newNode = new DNode(key, value);
    this.cache.set(key, newNode);
    this.addNode(newNode);

    if (this.cache.size > this.capacity) {
      const lru = this.popTail();
      this.cache.delete(lru.key);
    }
  }

  private addNode(node: DNode) {
    node.prev = this.head;
    node.next = this.head.next;
    this.head.next!.prev = node;
    this.head.next = node;
  }

  private removeNode(node: DNode) {
    node.prev!.next = node.next;
    node.next!.prev = node.prev;
  }

  private moveToHead(node: DNode) {
    this.removeNode(node);
    this.addNode(node);
  }

  private popTail(): DNode {
    const res = this.tail.prev!;
    this.removeNode(res);
    return res;
  }
}

const lRUCache = new LRUCache(2);
lRUCache.put(1, 1);
lRUCache.put(2, 2);
console.log("get(1):", lRUCache.get(1)); // returns 1
lRUCache.put(3, 3); // evicts key 2
console.log("get(2):", lRUCache.get(2)); // returns -1 (not found)
lRUCache.put(4, 4); // evicts key 1
console.log("get(1):", lRUCache.get(1)); // returns -1
console.log("get(3):", lRUCache.get(3)); // returns 3
console.log("get(4):", lRUCache.get(4)); // returns 4
`,
    pythonContent: `from collections import OrderedDict

class LRUCache:
    def __init__(self, capacity: int):
        self.cap = capacity
        self.cache = OrderedDict()

    def get(self, key: int) -> int:
        if key not in self.cache: return -1
        self.cache.move_to_end(key)
        return self.cache[key]

    def put(self, key: int, value: int) -> None:
        if key in self.cache: self.cache.move_to_end(key)
        self.cache[key] = value
        if len(self.cache) > self.cap:
            self.cache.popitem(last=False)
`,
  },

  // 25. Trapping Rain Water (Two Pointers & Monotonic Stack)
  {
    id: 'trapping-rain-water',
    title: 'Trapping Rain Water',
    difficulty: 'Hard',
    pattern: 'Two Pointers',
    summary:
      'Given n non-negative integers representing an elevation map, compute how much water it can trap after raining.',
    tags: ['problem', 'trapping-rain-water', 'two-pointers', 'dynamic-programming', 'canonical'],
    typescriptContent: `/**
 * Trapping Rain Water (Two Pointers)
 * Time: O(N) | Space: O(1)
 */

function trap(height: number[]): number {
  if (height.length === 0) return 0;

  let left = 0;
  let right = height.length - 1;
  let leftMax = 0;
  let rightMax = 0;
  let totalWater = 0;

  while (left < right) {
    if (height[left] < height[right]) {
      if (height[left] >= leftMax) {
        leftMax = height[left];
      } else {
        totalWater += leftMax - height[left];
      }
      left++;
    } else {
      if (height[right] >= rightMax) {
        rightMax = height[right];
      } else {
        totalWater += rightMax - height[right];
      }
      right--;
    }
  }

  return totalWater;
}

console.log("trap([0,1,0,2,1,0,1,3,2,1,2,1]):", trap([0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1])); // 6
console.log("trap([4,2,0,3,2,5]):", trap([4, 2, 0, 3, 2, 5])); // 9
`,
    pythonContent: `def trap(height: list[int]) -> int:
    l, r = 0, len(height) - 1
    l_max = r_max = water = 0
    while l < r:
        if height[l] < height[r]:
            if height[l] >= l_max: l_max = height[l]
            else: water += l_max - height[l]
            l += 1
        else:
            if height[r] >= r_max: r_max = height[r]
            else: water += r_max - height[r]
            r -= 1
    return water
`,
  },
] as const;

const CANONICAL_STUBS_BY_ID: Readonly<Record<string, CanonicalInterviewStub>> = Object.fromEntries(
  CANONICAL_INTERVIEW_STUBS.map((stub) => [stub.id, stub]),
);

export function getCanonicalInterviewStub(problemId: string): CanonicalInterviewStub | undefined {
  if (CANONICAL_STUBS_BY_ID[problemId]) {
    return CANONICAL_STUBS_BY_ID[problemId];
  }

  // Also match aliases or normalised names (e.g. 'two-sum' -> 'two-sum-sorted')
  const normalized = problemId.toLowerCase().trim();
  if (normalized === 'two-sum') return CANONICAL_STUBS_BY_ID['two-sum-sorted'];
  if (normalized === 'valid-palindrome') return CANONICAL_STUBS_BY_ID['valid-palindrome-core'];
  if (normalized === 'valid-parentheses') return CANONICAL_STUBS_BY_ID['validate-parentheses-core'];
  if (normalized === 'lru-cache') return CANONICAL_STUBS_BY_ID['lru-cache-core'];
  if (normalized === 'merge-intervals') return CANONICAL_STUBS_BY_ID['merge-intervals-core'];
  if (normalized === 'three-sum') return CANONICAL_STUBS_BY_ID['three-sum-core'];
  if (normalized === 'minimum-window-substring')
    return CANONICAL_STUBS_BY_ID['minimum-window-substring-core'];
  if (normalized === 'subarray-sum-k' || normalized === 'subarray-sum-equals-k')
    return CANONICAL_STUBS_BY_ID['subarray-sum-k-core'];

  return CANONICAL_INTERVIEW_STUBS.find(
    (s) => s.id.includes(normalized) || normalized.includes(s.id),
  );
}

export function toScratchOptionsFromStub(
  stub: CanonicalInterviewStub,
  lang: ScratchLang = 'typescript',
): CreateScratchOptions {
  return {
    title: `${stub.title} Scratch`,
    type: 'code',
    codeLang: lang,
    problemId: stub.id,
    problemTitle: stub.title,
    tags: [...stub.tags],
    content: lang === 'python' ? stub.pythonContent : stub.typescriptContent,
  };
}
