import { PREP_PORTS } from './prep.generated';
import type { RequiredLanguagePorts } from './coreCompletion';

const port = (python: string, java: string): RequiredLanguagePorts => ({
  python: python.trim(),
  java: java.trim(),
});

const existing = (id: string): RequiredLanguagePorts => {
  const value = PREP_PORTS[id];
  if (!value?.python || !value.java) throw new Error(`Missing language ports for ${id}`);
  return { python: value.python, java: value.java };
};

export const PREP_COMPLETION_PORTS: Record<string, RequiredLanguagePorts> = {
  'prep-linked-lists-flatten-doubly-linked-list': {
    ...existing('prep-linked-lists-flatten-doubly-linked-list'),
    java: String.raw`
import java.util.*;

class Solution {
    static class MultilevelNode {
        long val;
        MultilevelNode prev, next, child;
        MultilevelNode(long value) { val = value; }
    }

    MultilevelNode flattenDoublyLinkedList(int[][] nodes) {
        if (nodes.length == 0) return null;
        MultilevelNode[] list = new MultilevelNode[nodes.length];
        for (int i = 0; i < nodes.length; i++) list[i] = new MultilevelNode(nodes[i][0]);
        for (int i = 0; i < nodes.length; i++) {
            int next = nodes[i][1], child = nodes[i][2];
            if (next >= 0) {
                list[i].next = list[next];
                list[next].prev = list[i];
            }
            if (child >= 0) list[i].child = list[child];
        }
        Deque<MultilevelNode> stack = new ArrayDeque<>();
        stack.push(list[0]);
        MultilevelNode previous = null;
        while (!stack.isEmpty()) {
            MultilevelNode node = stack.pop();
            if (previous != null) {
                previous.next = node;
                node.prev = previous;
            } else {
                node.prev = null;
            }
            if (node.next != null) stack.push(node.next);
            if (node.child != null) {
                stack.push(node.child);
                node.child = null;
            }
            previous = node;
        }
        return list[0];
    }
}
`.trim(),
  },
  'prep-arrays-max-product-of-subarray': port(
    String.raw`
def max_product_of_subarray(nums: list[int]) -> int:
    best = high = low = nums[0]
    for value in nums[1:]:
        if value < 0:
            high, low = low, high
        high = max(value, high * value)
        low = min(value, low * value)
        best = max(best, high)
    return best
`,
    String.raw`
class Solution {
    int maxProductOfSubarray(int[] nums) {
        int best = nums[0], high = nums[0], low = nums[0];
        for (int i = 1; i < nums.length; i++) {
            int value = nums[i];
            if (value < 0) {
                int swap = high;
                high = low;
                low = swap;
            }
            high = Math.max(value, high * value);
            low = Math.min(value, low * value);
            best = Math.max(best, high);
        }
        return best;
    }
}
`,
  ),
  'prep-database-department-top-three-salaries': port(
    String.raw`
from dataclasses import dataclass

@dataclass
class Employee:
    id: int
    name: str
    salary: int
    department_id: int

def audit_high_earners(employees: list[Employee], departments) -> list[dict]:
    dept_names = {}
    for dept in departments:
        if isinstance(dept, dict):
            dept_names[dept.get("id")] = dept.get("name")
        else:
            dept_names[dept.id] = dept.name
    grouped: dict[int, list[Employee]] = {}
    for emp in employees:
        if emp.department_id in dept_names:
            grouped.setdefault(emp.department_id, []).append(emp)
    results = []
    for dept_id in sorted(grouped):
        group = grouped[dept_id]
        top = set(sorted({emp.salary for emp in group}, reverse=True)[:3])
        for emp in group:
            if emp.salary in top:
                results.append({"Department": dept_names[dept_id], "Employee": emp.name, "Salary": emp.salary})
    return results
`,
    String.raw`
import java.util.*;

class Solution {
    static class Employee {
        final int id, salary, departmentId;
        final String name;
        Employee(int id, String name, int salary, int departmentId) {
            this.id = id; this.name = name; this.salary = salary; this.departmentId = departmentId;
        }
    }
    static class Result {
        final String department, employee;
        final int salary;
        Result(String department, String employee, int salary) {
            this.department = department; this.employee = employee; this.salary = salary;
        }
    }

    List<Result> auditHighEarners(List<Employee> employees, Map<Integer, String> departments) {
        Map<Integer, List<Employee>> groups = new HashMap<>();
        for (Employee employee : employees) {
            if (!departments.containsKey(employee.departmentId)) continue;
            groups.computeIfAbsent(employee.departmentId, ignored -> new ArrayList<>()).add(employee);
        }
        List<Result> result = new ArrayList<>();
        for (Map.Entry<Integer, List<Employee>> entry : groups.entrySet()) {
            List<Integer> salaries = entry.getValue().stream()
                .map(employee -> employee.salary).distinct().sorted(Comparator.reverseOrder())
                .limit(3).collect(java.util.stream.Collectors.toList());
            for (Employee employee : entry.getValue()) {
                if (salaries.contains(employee.salary)) {
                    result.add(new Result(departments.get(entry.getKey()), employee.name, employee.salary));
                }
            }
        }
        result.sort(Comparator.comparing((Result row) -> row.department)
            .thenComparing((Result row) -> row.salary, Comparator.reverseOrder())
            .thenComparing(row -> row.employee));
        return result;
    }
}
`,
  ),
  'prep-hash-maps-find-top-k-frequent-elements': existing('prep-sorting-top-k-frequent-elements'),
  'prep-hash-maps-find-top-k-tweet-words-in-last': port(
    String.raw`
from collections import Counter

def find_top_k_tweet_words_in_last(
    tweets: list[tuple[str, int]], now: int, window: int, k: int
) -> list[str]:
    counts = Counter(word for word, timestamp in tweets if now - window <= timestamp <= now)
    return [word for word, _ in sorted(counts.items(), key=lambda item: (-item[1], item[0]))[:k]]
`,
    String.raw`
import java.util.*;
import java.util.stream.Collectors;

class Solution {
    static class Tweet {
        final String word;
        final int time;

        Tweet(String word, int time) {
            this.word = word;
            this.time = time;
        }
    }

    List<String> findTopKTweetWordsInLast(List<Tweet> tweets, int now, int window, int k) {
        Map<String, Integer> counts = new HashMap<>();
        for (Tweet tweet : tweets) {
            if (tweet.time >= now - window && tweet.time <= now) {
                counts.merge(tweet.word, 1, Integer::sum);
            }
        }
        return counts.entrySet().stream()
            .sorted(Comparator.<Map.Entry<String, Integer>>comparingInt(Map.Entry::getValue)
                .reversed().thenComparing(Map.Entry::getKey))
            .limit(k).map(Map.Entry::getKey).collect(Collectors.toList());
    }
}
`,
  ),
  'prep-intervals-insert-interval': port(
    String.raw`
def insert_interval(intervals: list[list[int]], new_interval: list[int]) -> list[list[int]]:
    result, index = [], 0
    while index < len(intervals) and intervals[index][1] < new_interval[0]:
        result.append(intervals[index])
        index += 1
    while index < len(intervals) and intervals[index][0] <= new_interval[1]:
        new_interval[0] = min(new_interval[0], intervals[index][0])
        new_interval[1] = max(new_interval[1], intervals[index][1])
        index += 1
    return result + [new_interval] + intervals[index:]
`,
    String.raw`
import java.util.*;

class Solution {
    int[][] insertInterval(int[][] intervals, int[] next) {
        List<int[]> result = new ArrayList<>();
        int index = 0;
        while (index < intervals.length && intervals[index][1] < next[0]) {
            result.add(intervals[index++]);
        }
        while (index < intervals.length && intervals[index][0] <= next[1]) {
            next[0] = Math.min(next[0], intervals[index][0]);
            next[1] = Math.max(next[1], intervals[index][1]);
            index++;
        }
        result.add(next);
        while (index < intervals.length) result.add(intervals[index++]);
        return result.toArray(int[][]::new);
    }
}
`,
  ),
  'prep-intervals-schedule-meetings': port(
    String.raw`
def can_attend_all(intervals: list[tuple[int, int]]) -> bool:
    intervals.sort()
    return all(intervals[index - 1][1] <= intervals[index][0] for index in range(1, len(intervals)))
`,
    String.raw`
import java.util.*;

class Solution {
    boolean canAttendAll(int[][] intervals) {
        Arrays.sort(intervals, Comparator.comparingInt(interval -> interval[0]));
        for (int i = 1; i < intervals.length; i++) {
            if (intervals[i - 1][1] > intervals[i][0]) return false;
        }
        return true;
    }
}
`,
  ),
  // Its own interweave port: the deep-copy problem's port is a recursive hash-map clone,
  // which contradicts this problem's "Interweave (3-pass, no map)" primary.
  'prep-linked-lists-copy-list-with-random-pointer': port(
    String.raw`
class Node:
    def __init__(self, val=0, next=None, random=None):
        self.val = val
        self.next = next
        self.random = random

def copy_random_list(head):
    if head is None:
        return None
    cur = head
    while cur is not None:
        clone = Node(cur.val, cur.next)
        cur.next = clone
        cur = clone.next
    cur = head
    while cur is not None:
        if cur.random is not None:
            cur.next.random = cur.random.next
        cur = cur.next.next
    dummy = Node()
    tail = dummy
    cur = head
    while cur is not None:
        tail.next = cur.next
        tail = tail.next
        cur.next = cur.next.next
        cur = cur.next
    return dummy.next
`,
    String.raw`
class Solution {
    static class Node {
        long val;
        Node next;
        Node random;
        Node(long val) {
            this.val = val;
        }
    }

    public Node copyRandomList(Node head) {
        if (head == null) {
            return null;
        }
        for (Node cur = head; cur != null; cur = cur.next.next) {
            Node clone = new Node(cur.val);
            clone.next = cur.next;
            cur.next = clone;
        }
        for (Node cur = head; cur != null; cur = cur.next.next) {
            if (cur.random != null) {
                cur.next.random = cur.random.next;
            }
        }
        Node dummy = new Node(0);
        Node tail = dummy;
        for (Node cur = head; cur != null; cur = cur.next) {
            tail.next = cur.next;
            tail = tail.next;
            cur.next = cur.next.next;
        }
        return dummy.next;
    }
}
`,
  ),
  'prep-math-convert-integer-to-roman-numeral': existing(
    'prep-math-convert-integer-to-roman-numeral',
  ),
  'prep-math-fibonacci-number': port(
    String.raw`
def fibonacci_number(n: int) -> int:
    if n <= 1:
        return n
    prev, cur = 0, 1
    for _ in range(2, n + 1):
        prev, cur = cur, prev + cur
    return cur
`,
    String.raw`
class Solution {
    long fibonacciNumber(int n) {
        if (n <= 1) {
            return n;
        }
        long prev = 0, cur = 1;
        for (int i = 2; i <= n; i++) {
            long next = prev + cur;
            prev = cur;
            cur = next;
        }
        return cur;
    }
}
`,
  ),
  'prep-sorting-3sum': port(
    String.raw`
def three_sum(nums: list[int]) -> list[list[int]]:
    nums.sort()
    result = []
    for index, value in enumerate(nums):
        if index and value == nums[index - 1]:
            continue
        low, high = index + 1, len(nums) - 1
        while low < high:
            total = value + nums[low] + nums[high]
            if total < 0:
                low += 1
            elif total > 0:
                high -= 1
            else:
                result.append([value, nums[low], nums[high]])
                low += 1
                high -= 1
                while low < high and nums[low] == nums[low - 1]:
                    low += 1
    return result
`,
    String.raw`
import java.util.*;

class Solution {
    List<List<Integer>> threeSum(int[] nums) {
        Arrays.sort(nums);
        List<List<Integer>> result = new ArrayList<>();
        for (int i = 0; i < nums.length; i++) {
            if (i > 0 && nums[i] == nums[i - 1]) continue;
            int low = i + 1, high = nums.length - 1;
            while (low < high) {
                int sum = nums[i] + nums[low] + nums[high];
                if (sum < 0) low++;
                else if (sum > 0) high--;
                else {
                    result.add(List.of(nums[i], nums[low++], nums[high--]));
                    while (low < high && nums[low] == nums[low - 1]) low++;
                }
            }
        }
        return result;
    }
}
`,
  ),
  'prep-stacks-queues-decode-string': port(
    String.raw`
def decode_string(text: str) -> str:
    counts, parts, current, number = [], [], [], 0
    for char in text:
        if char.isdigit():
            number = number * 10 + int(char)
        elif char == "[":
            counts.append(number)
            parts.append(current)
            current, number = [], 0
        elif char == "]":
            current = parts.pop() + current * counts.pop()
        else:
            current.append(char)
    return "".join(current)
`,
    String.raw`
import java.util.*;

class Solution {
    String decodeString(String text) {
        Deque<Integer> counts = new ArrayDeque<>();
        Deque<StringBuilder> parts = new ArrayDeque<>();
        StringBuilder current = new StringBuilder();
        int number = 0;
        for (char ch : text.toCharArray()) {
            if (Character.isDigit(ch)) number = number * 10 + ch - '0';
            else if (ch == '[') {
                counts.push(number);
                parts.push(current);
                current = new StringBuilder();
                number = 0;
            } else if (ch == ']') {
                String value = current.toString();
                current = parts.pop();
                current.append(value.repeat(counts.pop()));
            } else current.append(ch);
        }
        return current.toString();
    }
}
`,
  ),
  'prep-stacks-queues-prefix-to-postfix': port(
    String.raw`
def prefix_to_postfix(expression: str) -> str:
    stack = []
    for ch in reversed(expression):
        if ch == " ":
            continue
        if ch in {"+", "-", "*", "/"}:
            left, right = stack.pop(), stack.pop()
            stack.append(left + right + ch)
        else:
            stack.append(ch)
    return stack[-1]
`,
    String.raw`
import java.util.*;

class Solution {
    String prefixToPostfix(String expression) {
        Deque<String> stack = new ArrayDeque<>();
        for (int i = expression.length() - 1; i >= 0; i--) {
            char ch = expression.charAt(i);
            if (ch == ' ') continue;
            if (ch == '+' || ch == '-' || ch == '*' || ch == '/') {
                String left = stack.pop(), right = stack.pop();
                stack.push(left + right + ch);
            } else stack.push(String.valueOf(ch));
        }
        return stack.pop();
    }
}
`,
  ),
  'prep-strings-count-words-obtained-after-adding-a-letter': port(
    String.raw`
def word_count(start_words: list[str], target_words: list[str]) -> int:
    masks = set()
    for word in start_words:
        mask = 0
        for char in word:
            mask |= 1 << (ord(char) - ord("a"))
        masks.add(mask)
    total = 0
    for word in target_words:
        mask = 0
        for char in word:
            mask |= 1 << (ord(char) - ord("a"))
        total += any(mask ^ (1 << (ord(char) - ord("a"))) in masks for char in word)
    return total
`,
    String.raw`
import java.util.*;

class Solution {
    int wordCount(String[] startWords, String[] targetWords) {
        Set<Integer> masks = new HashSet<>();
        for (String word : startWords) masks.add(mask(word));
        int total = 0;
        for (String word : targetWords) {
            int value = mask(word);
            for (char ch : word.toCharArray()) {
                if (masks.contains(value ^ 1 << (ch - 'a'))) {
                    total++;
                    break;
                }
            }
        }
        return total;
    }

    private int mask(String word) {
        int value = 0;
        for (char ch : word.toCharArray()) value |= 1 << (ch - 'a');
        return value;
    }
}
`,
  ),
  'prep-strings-group-shifted-strings': port(
    String.raw`
def group_strings(strings: list[str]) -> list[list[str]]:
    groups: dict[tuple[int, ...], list[str]] = {}
    for text in strings:
        key = tuple(
            (ord(text[index]) - ord(text[index - 1])) % 26 for index in range(1, len(text))
        )
        groups.setdefault(key, []).append(text)
    return list(groups.values())
`,
    String.raw`
import java.util.*;

class Solution {
    List<List<String>> groupStrings(String[] strings) {
        Map<String, List<String>> groups = new HashMap<>();
        for (String text : strings) {
            StringBuilder key = new StringBuilder();
            for (int i = 1; i < text.length(); i++) {
                key.append((text.charAt(i) - text.charAt(i - 1) + 26) % 26).append(',');
            }
            groups.computeIfAbsent(key.toString(), ignored -> new ArrayList<>()).add(text);
        }
        return new ArrayList<>(groups.values());
    }
}
`,
  ),
  'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation': port(
    String.raw`
def num_steps(binary: str) -> int:
    steps, carry = 0, 0
    for index in range(len(binary) - 1, 0, -1):
        bit = int(binary[index]) + carry
        if bit == 1:
            carry = 1
            steps += 2
        else:
            steps += 1
    return steps + carry
`,
    String.raw`
class Solution {
    int numSteps(String binary) {
        int steps = 0, carry = 0;
        for (int i = binary.length() - 1; i > 0; i--) {
            int bit = binary.charAt(i) - '0' + carry;
            if (bit == 1) {
                carry = 1;
                steps += 2;
            } else steps++;
        }
        return steps + carry;
    }
}
`,
  ),
  // NOT existing('prep-strings-reverse-words'): that problem reverses in place and
  // preserves inner space runs; this one collapses whitespace (strings.Fields + Join).
  'prep-strings-reverse-words-in-a-string': port(
    String.raw`
def reverse_words(s: str) -> str:
    words = s.split()
    words.reverse()
    return " ".join(words)
`,
    String.raw`
class Solution {
    public String reverseWords(String s) {
        String[] words = s.trim().split("\\s+");
        StringBuilder out = new StringBuilder();
        for (int i = words.length - 1; i >= 0; i--) {
            out.append(words[i]);
            if (i > 0) {
                out.append(' ');
            }
        }
        return out.toString();
    }
}
`,
  ),
  'prep-trees-binary-tree-traversal-iteratively': port(
    String.raw`
class TreeNode:
    def __init__(self, val: int = 0, left=None, right=None):
        self.val, self.left, self.right = val, left, right

def binary_tree_traversal_iteratively(root: TreeNode | None) -> list[int]:
    result, stack = [], []
    node = root
    while node or stack:
        while node:
            stack.append(node)
            node = node.left
        node = stack.pop()
        result.append(node.val)
        node = node.right
    return result
`,
    String.raw`
import java.util.*;

class Solution {
    static class TreeNode {
        int value;
        TreeNode left, right;
    }

    List<Integer> binaryTreeTraversalIteratively(TreeNode root) {
        List<Integer> result = new ArrayList<>();
        Deque<TreeNode> stack = new ArrayDeque<>();
        TreeNode node = root;
        while (node != null || !stack.isEmpty()) {
            while (node != null) {
                stack.push(node);
                node = node.left;
            }
            node = stack.pop();
            result.add(node.value);
            node = node.right;
        }
        return result;
    }
}
`,
  ),
  'prep-trees-lowest-common-ancestor-of-a-binary-tree': port(
    String.raw`
class TreeNode:
    def __init__(self, val: int = 0, left=None, right=None):
        self.val, self.left, self.right = val, left, right

def lowest_common_ancestor(root, p, q):
    if root is None or root is p or root is q:
        return root
    left = lowest_common_ancestor(root.left, p, q)
    right = lowest_common_ancestor(root.right, p, q)
    return root if left and right else left or right
`,
    String.raw`
class Solution {
    static class TreeNode {
        int val;
        TreeNode left, right;
        TreeNode(int val) { this.val = val; }
    }

    TreeNode lowestCommonAncestor(TreeNode root, TreeNode p, TreeNode q) {
        if (root == null || root == p || root == q) return root;
        TreeNode left = lowestCommonAncestor(root.left, p, q);
        TreeNode right = lowestCommonAncestor(root.right, p, q);
        return left != null && right != null ? root : left != null ? left : right;
    }
}
`,
  ),
  'prep-trees-nary-tree-traversal-iteratively': port(
    String.raw`
class NaryNode:
    def __init__(self, val: int = 0, children=None):
        self.val = val
        self.children = children or []

def nary_tree_traversal_iteratively(root: NaryNode | None) -> list[int]:
    if root is None:
        return []
    result, stack = [], [root]
    while stack:
        node = stack.pop()
        result.append(node.val)
        stack.extend(reversed(node.children))
    return result
`,
    String.raw`
import java.util.*;

class Solution {
    static class NaryNode {
        int value;
        List<NaryNode> children = new ArrayList<>();
    }

    List<Integer> naryTreeTraversalIteratively(NaryNode root) {
        List<Integer> result = new ArrayList<>();
        if (root == null) return result;
        Deque<NaryNode> stack = new ArrayDeque<>();
        stack.push(root);
        while (!stack.isEmpty()) {
            NaryNode node = stack.pop();
            result.add(node.value);
            for (int i = node.children.size() - 1; i >= 0; i--) stack.push(node.children.get(i));
        }
        return result;
    }
}
`,
  ),
  'prep-trees-path-sum-to-k': port(
    String.raw`
class TreeNode:
    def __init__(self, val: int = 0, left=None, right=None):
        self.val, self.left, self.right = val, left, right

def path_sum_to_k(root, target: int) -> int:
    prefix = {0: 1}

    def visit(node, total: int) -> int:
        if node is None:
            return 0
        total += node.val
        count = prefix.get(total - target, 0)
        prefix[total] = prefix.get(total, 0) + 1
        count += visit(node.left, total) + visit(node.right, total)
        prefix[total] -= 1
        return count
    return visit(root, 0)
`,
    String.raw`
import java.util.*;

class Solution {
    static class TreeNode {
        int value;
        TreeNode left, right;
    }

    int pathSumToK(TreeNode root, int target) {
        Map<Long, Integer> prefix = new HashMap<>();
        prefix.put(0L, 1);
        return visit(root, 0, target, prefix);
    }

    private int visit(TreeNode node, long total, int target, Map<Long, Integer> prefix) {
        if (node == null) return 0;
        total += node.value;
        int count = prefix.getOrDefault(total - target, 0);
        prefix.merge(total, 1, Integer::sum);
        count += visit(node.left, total, target, prefix) + visit(node.right, total, target, prefix);
        prefix.put(total, prefix.get(total) - 1);
        return count;
    }
}
`,
  ),
  'prep-trees-print-all-root-to-leaf-paths': port(
    String.raw`
class TreeNode:
    def __init__(self, val: int = 0, left=None, right=None):
        self.val, self.left, self.right = val, left, right

def print_all_root_to_leaf_paths(root) -> list[list[int]]:
    result, path = [], []

    def visit(node) -> None:
        if node is None:
            return
        path.append(node.val)
        if node.left is None and node.right is None:
            result.append(path.copy())
        else:
            visit(node.left)
            visit(node.right)
        path.pop()
    visit(root)
    return result
`,
    String.raw`
import java.util.*;

class Solution {
    static class TreeNode {
        int value;
        TreeNode left, right;
    }

    List<List<Integer>> printAllRootToLeafPaths(TreeNode root) {
        List<List<Integer>> result = new ArrayList<>();
        visit(root, new ArrayList<>(), result);
        return result;
    }

    private void visit(TreeNode node, List<Integer> path, List<List<Integer>> result) {
        if (node == null) return;
        path.add(node.value);
        if (node.left == null && node.right == null) result.add(new ArrayList<>(path));
        else {
            visit(node.left, path, result);
            visit(node.right, path, result);
        }
        path.remove(path.size() - 1);
    }
}
`,
  ),
  'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another': port(
    String.raw`
class TreeNode:
    def __init__(self, val: int = 0, left=None, right=None):
        self.val, self.left, self.right = val, left, right

def get_directions(root, start: int, destination: int) -> str:
    def path(node, target: int, out: list[str]) -> bool:
        if node is None:
            return False
        if node.val == target:
            return True
        out.append("L")
        if path(node.left, target, out):
            return True
        out[-1] = "R"
        if path(node.right, target, out):
            return True
        out.pop()
        return False
    first, second = [], []
    path(root, start, first)
    path(root, destination, second)
    common = 0
    while common < min(len(first), len(second)) and first[common] == second[common]:
        common += 1
    return "U" * (len(first) - common) + "".join(second[common:])
`,
    String.raw`
class Solution {
    static class TreeNode {
        int value;
        TreeNode left, right;
    }

    String getDirections(TreeNode root, int start, int destination) {
        StringBuilder first = new StringBuilder(), second = new StringBuilder();
        path(root, start, first);
        path(root, destination, second);
        int common = 0;
        while (common < first.length() && common < second.length()
            && first.charAt(common) == second.charAt(common)) common++;
        return "U".repeat(first.length() - common) + second.substring(common);
    }

    private boolean path(TreeNode node, int target, StringBuilder out) {
        if (node == null) return false;
        if (node.value == target) return true;
        out.append('L');
        if (path(node.left, target, out)) return true;
        out.setCharAt(out.length() - 1, 'R');
        if (path(node.right, target, out)) return true;
        out.deleteCharAt(out.length() - 1);
        return false;
    }
}
`,
  ),
  'prep-tries-longest-repeated-substring': port(
    String.raw`
def longest_repeated_substring(text: str) -> str:
    suffixes = sorted(text[index:] for index in range(len(text)))
    best = ""
    for first, second in zip(suffixes, suffixes[1:]):
        length = 0
        while length < min(len(first), len(second)) and first[length] == second[length]:
            length += 1
        if length > len(best):
            best = first[:length]
    return best
`,
    String.raw`
import java.util.*;

class Solution {
    String longestRepeatedSubstring(String text) {
        String[] suffixes = new String[text.length()];
        for (int i = 0; i < text.length(); i++) suffixes[i] = text.substring(i);
        Arrays.sort(suffixes);
        String best = "";
        for (int i = 1; i < suffixes.length; i++) {
            int length = 0;
            while (length < suffixes[i - 1].length() && length < suffixes[i].length()
                && suffixes[i - 1].charAt(length) == suffixes[i].charAt(length)) length++;
            if (length > best.length()) best = suffixes[i].substring(0, length);
        }
        return best;
    }
}
`,
  ),
};
