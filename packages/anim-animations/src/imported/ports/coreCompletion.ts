export interface RequiredLanguagePorts {
  python: string;
  java: string;
}

const port = (python: string, java: string): RequiredLanguagePorts => ({
  python: python.trim(),
  java: java.trim(),
});

export const CORE_COMPLETION_PORTS: Record<string, RequiredLanguagePorts> = {
  'union-find': port(
    String.raw`
class DSU:
    def __init__(self, n: int):
        self.parent = list(range(n))
        self.rank = [0] * n

    def find(self, x: int) -> int:
        while self.parent[x] != x:
            self.parent[x] = self.parent[self.parent[x]]
            x = self.parent[x]
        return x

    def union(self, a: int, b: int) -> bool:
        a, b = self.find(a), self.find(b)
        if a == b:
            return False
        if self.rank[a] < self.rank[b]:
            a, b = b, a
        self.parent[b] = a
        if self.rank[a] == self.rank[b]:
            self.rank[a] += 1
        return True

def kruskal(n: int, edges: list[tuple[int, int, int]]) -> tuple[list[tuple[int, int, int]], int]:
    dsu = DSU(n)
    tree, total = [], 0
    for edge in sorted(edges, key=lambda item: item[2]):
        if len(tree) == n - 1:
            break
        if dsu.union(edge[0], edge[1]):
            tree.append(edge)
            total += edge[2]
    return tree, total
`,
    String.raw`
import java.util.*;

class Solution {
    static class DSU {
        int[] parent, rank;
        DSU(int n) {
            parent = new int[n];
            rank = new int[n];
            for (int i = 0; i < n; i++) parent[i] = i;
        }

        int find(int x) {
            while (parent[x] != x) {
                parent[x] = parent[parent[x]];
                x = parent[x];
            }
            return x;
        }

        boolean union(int a, int b) {
            a = find(a);
            b = find(b);
            if (a == b) return false;
            if (rank[a] < rank[b]) {
                int value = a;
                a = b;
                b = value;
            }
            parent[b] = a;
            if (rank[a] == rank[b]) rank[a]++;
            return true;
        }
    }

    Object[] kruskal(int n, int[][] edges) {
        Arrays.sort(edges, Comparator.comparingInt(edge -> edge[2]));
        DSU dsu = new DSU(n);
        List<int[]> tree = new ArrayList<>();
        int total = 0;
        for (int[] edge : edges) {
            if (tree.size() == n - 1) break;
            if (dsu.union(edge[0], edge[1])) {
                tree.add(edge);
                total += edge[2];
            }
        }
        return new Object[]{tree, total};
    }
}
`,
  ),
  'tree-traversals': port(
    String.raw`
from collections import deque

class Node:
    def __init__(self, value: int, left=None, right=None):
        self.value, self.left, self.right = value, left, right

def preorder(node: Node | None, out: list[int]) -> None:
    if node is None:
        return
    out.append(node.value)
    preorder(node.left, out)
    preorder(node.right, out)

def inorder(node: Node | None, out: list[int]) -> None:
    if node is None:
        return
    inorder(node.left, out)
    out.append(node.value)
    inorder(node.right, out)

def postorder(node: Node | None, out: list[int]) -> None:
    if node is None:
        return
    postorder(node.left, out)
    postorder(node.right, out)
    out.append(node.value)

def level_order(root: Node | None) -> list[int]:
    if root is None:
        return []
    out, queue = [], deque([root])
    while queue:
        node = queue.popleft()
        out.append(node.value)
        if node.left:
            queue.append(node.left)
        if node.right:
            queue.append(node.right)
    return out

def tree_traversals(root: Node | None, order: str) -> list[int]:
    if order == "levelorder":
        return level_order(root)
    walks = {"preorder": preorder, "inorder": inorder, "postorder": postorder}
    out: list[int] = []
    if order in walks:
        walks[order](root, out)
    return out
`,
    String.raw`
import java.util.*;

class Solution {
    static class Node {
        int value;
        Node left, right;
        Node(int value) { this.value = value; }
    }

    void preorder(Node node, List<Integer> out) {
        if (node == null) return;
        out.add(node.value);
        preorder(node.left, out);
        preorder(node.right, out);
    }

    void inorder(Node node, List<Integer> out) {
        if (node == null) return;
        inorder(node.left, out);
        out.add(node.value);
        inorder(node.right, out);
    }

    void postorder(Node node, List<Integer> out) {
        if (node == null) return;
        postorder(node.left, out);
        postorder(node.right, out);
        out.add(node.value);
    }

    List<Integer> levelOrder(Node root) {
        List<Integer> out = new ArrayList<>();
        if (root == null) return out;
        Deque<Node> queue = new ArrayDeque<>();
        queue.add(root);
        while (!queue.isEmpty()) {
            Node node = queue.remove();
            out.add(node.value);
            if (node.left != null) queue.add(node.left);
            if (node.right != null) queue.add(node.right);
        }
        return out;
    }

    List<Integer> treeTraversals(Node root, String order) {
        List<Integer> out = new ArrayList<>();
        switch (order) {
            case "preorder": preorder(root, out); break;
            case "inorder": inorder(root, out); break;
            case "postorder": postorder(root, out); break;
            case "levelorder": return levelOrder(root);
            default: break;
        }
        return out;
    }
}
`,
  ),
  trie: port(
    String.raw`
class TrieNode:
    def __init__(self):
        self.children: dict[str, TrieNode] = {}
        self.is_end = False

class Trie:
    def __init__(self):
        self.root = TrieNode()

    def insert(self, word: str) -> None:
        node = self.root
        for char in word:
            node = node.children.setdefault(char, TrieNode())
        node.is_end = True

    def search(self, word: str) -> bool:
        node = self.root
        for char in word:
            if char not in node.children:
                return False
            node = node.children[char]
        return node.is_end

def trie_search(insert: list[str], search: str) -> bool:
    trie = Trie()
    for word in insert:
        trie.insert(word)
    return trie.search(search)
`,
    String.raw`
import java.util.*;

class Trie {
    static class Node {
        Map<Character, Node> children = new HashMap<>();
        boolean end;
    }

    private final Node root = new Node();
    void insert(String word) {
        Node node = root;
        for (char ch : word.toCharArray()) {
            node = node.children.computeIfAbsent(ch, ignored -> new Node());
        }
        node.end = true;
    }

    boolean search(String word) {
        Node node = root;
        for (char ch : word.toCharArray()) {
            node = node.children.get(ch);
            if (node == null) return false;
        }
        return node.end;
    }
}

class Solution {
    boolean trieSearch(String[] insert, String search) {
        Trie trie = new Trie();
        for (String word : insert) trie.insert(word);
        return trie.search(search);
    }
}
`,
  ),
  'binary-search-recursive': port(
    String.raw`
def search(nums: list[int], target: int) -> int:
    def visit(low: int, high: int) -> int:
        if low > high:
            return -1
        mid = low + (high - low) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            return visit(mid + 1, high)
        return visit(low, mid - 1)
    return visit(0, len(nums) - 1)
`,
    String.raw`
class Solution {
    int search(int[] nums, int target) {
        return search(nums, target, 0, nums.length - 1);
    }

    private int search(int[] nums, int target, int low, int high) {
        if (low > high) return -1;
        int mid = low + (high - low) / 2;
        if (nums[mid] == target) return mid;
        if (nums[mid] < target) return search(nums, target, mid + 1, high);
        return search(nums, target, low, mid - 1);
    }
}
`,
  ),
  'two-sum-sorted': port(
    String.raw`
def two_sum(numbers: list[int], target: int) -> list[int] | None:
    low, high = 0, len(numbers) - 1
    while low < high:
        total = numbers[low] + numbers[high]
        if total == target:
            return [low + 1, high + 1]
        if total < target:
            low += 1
        else:
            high -= 1
    return None
`,
    String.raw`
class Solution {
    int[] twoSum(int[] numbers, int target) {
        int low = 0, high = numbers.length - 1;
        while (low < high) {
            int sum = numbers[low] + numbers[high];
            if (sum == target) return new int[]{low + 1, high + 1};
            if (sum < target) low++;
            else high--;
        }
        return null;
    }
}
`,
  ),
  'max-subarray-sum-k': port(
    String.raw`
def max_subarray_sum_k(values: list[int], k: int) -> int:
    window = sum(values[:k])
    best = window
    for right in range(k, len(values)):
        window += values[right] - values[right - k]
        best = max(best, window)
    return best
`,
    String.raw`
class Solution {
    int maxSubarraySumK(int[] values, int k) {
        int window = 0;
        for (int i = 0; i < k; i++) window += values[i];
        int best = window;
        for (int right = k; right < values.length; right++) {
            window += values[right] - values[right - k];
            best = Math.max(best, window);
        }
        return best;
    }
}
`,
  ),
  'longest-substring': port(
    String.raw`
def length_of_longest_substring(text: str) -> int:
    seen, left, best = {}, 0, 0
    for right, char in enumerate(text):
        if char in seen and seen[char] >= left:
            left = seen[char] + 1
        seen[char] = right
        best = max(best, right - left + 1)
    return best
`,
    String.raw`
import java.util.*;

class Solution {
    int lengthOfLongestSubstring(String text) {
        Map<Character, Integer> seen = new HashMap<>();
        int left = 0, best = 0;
        for (int right = 0; right < text.length(); right++) {
            char ch = text.charAt(right);
            Integer previous = seen.put(ch, right);
            if (previous != null && previous >= left) left = previous + 1;
            best = Math.max(best, right - left + 1);
        }
        return best;
    }
}
`,
  ),
  'reverse-linked-list': port(
    String.raw`
class ListNode:
    def __init__(self, val: int, next_node=None):
        self.val, self.next = val, next_node

def reverse_list(head: ListNode | None) -> ListNode | None:
    previous = None
    while head:
        following = head.next
        head.next = previous
        previous, head = head, following
    return previous
`,
    String.raw`
class Solution {
    static class ListNode {
        int val;
        ListNode next;
        ListNode(int val) { this.val = val; }
    }

    ListNode reverseList(ListNode head) {
        ListNode previous = null;
        while (head != null) {
            ListNode following = head.next;
            head.next = previous;
            previous = head;
            head = following;
        }
        return previous;
    }
}
`,
  ),
  'linked-list-cycle': port(
    String.raw`
class ListNode:
    def __init__(self, value: int, next_node=None):
        self.value, self.next = value, next_node

def has_cycle(head: ListNode | None) -> bool:
    slow = fast = head
    while fast and fast.next:
        slow = slow.next
        fast = fast.next.next
        if slow is fast:
            return True
    return False
`,
    String.raw`
class Solution {
    static class ListNode {
        int value;
        ListNode next;
    }

    boolean hasCycle(ListNode head) {
        ListNode slow = head, fast = head;
        while (fast != null && fast.next != null) {
            slow = slow.next;
            fast = fast.next.next;
            if (slow == fast) return true;
        }
        return false;
    }
}
`,
  ),
  'heap-operations': port(
    String.raw`
class MinHeap:
    def __init__(self):
        self.values: list[int] = []

    def insert(self, value: int) -> None:
        self.values.append(value)
        index = len(self.values) - 1
        while index:
            parent = (index - 1) // 2
            if self.values[parent] <= self.values[index]:
                break
            self.values[parent], self.values[index] = self.values[index], self.values[parent]
            index = parent

    def extract_min(self) -> int | None:
        if not self.values:
            return None
        minimum = self.values[0]
        last = self.values.pop()
        if self.values:
            self.values[0] = last
            index = 0
            while True:
                left, right = 2 * index + 1, 2 * index + 2
                smallest = min((index, left, right), key=lambda i: self.values[i] if i < len(self.values) else float("inf"))
                if smallest == index:
                    break
                self.values[index], self.values[smallest] = self.values[smallest], self.values[index]
                index = smallest
        return minimum
`,
    String.raw`
import java.util.*;

class MinHeap {
    private final List<Integer> values = new ArrayList<>();
    void insert(int value) {
        values.add(value);
        int index = values.size() - 1;
        while (index > 0) {
            int parent = (index - 1) / 2;
            if (values.get(parent) <= values.get(index)) break;
            Collections.swap(values, parent, index);
            index = parent;
        }
    }

    Integer extractMin() {
        if (values.isEmpty()) return null;
        int minimum = values.get(0);
        int last = values.remove(values.size() - 1);
        if (!values.isEmpty()) {
            values.set(0, last);
            int index = 0;
            while (true) {
                int left = 2 * index + 1, right = left + 1, smallest = index;
                if (left < values.size() && values.get(left) < values.get(smallest)) smallest = left;
                if (right < values.size() && values.get(right) < values.get(smallest)) smallest = right;
                if (smallest == index) break;
                Collections.swap(values, index, smallest);
                index = smallest;
            }
        }
        return minimum;
    }
}
`,
  ),
  'n-queens': port(
    String.raw`
def solve_n_queens(n: int) -> tuple[list[int] | None, bool]:
    queens = [-1] * n

    def place(row: int) -> bool:
        if row == n:
            return True
        for column in range(n):
            if all(column != queens[r] and abs(column - queens[r]) != row - r for r in range(row)):
                queens[row] = column
                if place(row + 1):
                    return True
                queens[row] = -1
        return False
    return (queens, True) if place(0) else (None, False)
`,
    String.raw`
class Solution {
    Object[] solveNQueens(int n) {
        int[] queens = new int[n];
        java.util.Arrays.fill(queens, -1);
        return place(queens, 0)
            ? new Object[]{queens, true}
            : new Object[]{null, false};
    }

    private boolean place(int[] queens, int row) {
        if (row == queens.length) return true;
        for (int column = 0; column < queens.length; column++) {
            if (!safe(queens, row, column)) continue;
            queens[row] = column;
            if (place(queens, row + 1)) return true;
            queens[row] = -1;
        }
        return false;
    }

    private boolean safe(int[] queens, int row, int column) {
        for (int r = 0; r < row; r++) {
            if (queens[r] == column || Math.abs(queens[r] - column) == row - r) return false;
        }
        return true;
    }
}
`,
  ),
  'interval-scheduling': port(
    String.raw`
def max_non_overlapping(intervals: list[tuple[int, int]]) -> list[tuple[int, int]]:
    intervals = sorted(intervals, key=lambda item: (item[1], item[0]))
    chosen = []
    last_end = intervals[0][0] if intervals else 0
    for interval in intervals:
        if interval[0] >= last_end:
            chosen.append(interval)
            last_end = interval[1]
    return chosen
`,
    String.raw`
import java.util.*;

class Solution {
    List<int[]> maxNonOverlapping(int[][] intervals) {
        Arrays.sort(intervals, (left, right) -> left[1] != right[1]
                ? Integer.compare(left[1], right[1])
                : Integer.compare(left[0], right[0]));
        List<int[]> chosen = new ArrayList<>();
        int lastEnd = intervals.length == 0 ? 0 : intervals[0][0];
        for (int[] interval : intervals) {
            if (interval[0] >= lastEnd) {
                chosen.add(interval);
                lastEnd = interval[1];
            }
        }
        return chosen;
    }
}
`,
  ),
  'imp-1-subset-component': port(
    String.raw`
def find_connected_components(values: list[int]) -> int:
    active = [value for value in values if value.bit_count() >= 2]

    def visit(index: int, parent: list[int], count: int) -> int:
        if index == len(active):
            return count
        total = visit(index + 1, parent, count)
        next_parent = parent.copy()

        def find(x: int) -> int:
            while next_parent[x] != x:
                x = next_parent[x]
            return x
        bits = [bit for bit in range(64) if active[index] >> bit & 1]
        next_count = count
        for bit in bits[1:]:
            a, b = find(bits[0]), find(bit)
            if a != b:
                next_parent[a] = b
                next_count -= 1
        return total + visit(index + 1, next_parent, next_count)
    return visit(0, list(range(64)), 64) << (len(values) - len(active))
`,
    String.raw`
import java.util.*;

class Solution {
    long findConnectedComponents(long[] values) {
        List<Long> active = new ArrayList<>();
        for (long value : values) {
            if (Long.bitCount(value) >= 2) active.add(value);
        }
        int[] parent = new int[64];
        for (int i = 0; i < 64; i++) parent[i] = i;
        return visit(active, 0, parent, 64) << (values.length - active.size());
    }

    private long visit(List<Long> values, int index, int[] parent, int count) {
        if (index == values.size()) return count;
        long total = visit(values, index + 1, parent, count);
        int[] next = parent.clone();
        long value = values.get(index);
        int first = Long.numberOfTrailingZeros(value);
        for (value &= value - 1; value != 0; value &= value - 1) {
            int bit = Long.numberOfTrailingZeros(value);
            int a = find(next, first), b = find(next, bit);
            if (a != b) {
                next[a] = b;
                count--;
            }
        }
        return total + visit(values, index + 1, next, count);
    }

    private int find(int[] parent, int x) {
        while (parent[x] != x) x = parent[x];
        return x;
    }
}
`,
  ),
};
