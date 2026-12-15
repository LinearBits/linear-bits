import type { AlternativeApproach } from './alternativeApproaches';

export const DP_THIRD_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-trees-convert-sorted-linked-list-to-bst': [
    {
      id: 'slow-fast-midpoint-splitting',
      label: 'Slow-fast midpoint splitting',
      goFile: 'slow-fast-midpoint-splitting.go',
      go: `type TreeNode struct {
	Val         int
	Left, Right *TreeNode
}

type ListNode struct {
	Val  int
	Next *ListNode
}

func convertSortedLinkedListToBst(head *ListNode) *TreeNode {
	if head == nil {
		return nil
	}
	var beforeMiddle *ListNode
	slow, fast := head, head
	for fast != nil && fast.Next != nil {
		beforeMiddle = slow
		slow = slow.Next
		fast = fast.Next.Next
	}
	if beforeMiddle != nil {
		beforeMiddle.Next = nil
	}
	root := &TreeNode{Val: slow.Val}
	if slow != head {
		root.Left = convertSortedLinkedListToBst(head)
	}
	root.Right = convertSortedLinkedListToBst(slow.Next)
	return root
}
`,
      python: `from typing import Optional

class ListNode:
    def __init__(self, val: int = 0, next=None):
        self.val = val
        self.next = next

class TreeNode:
    def __init__(self, val: int = 0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def convert_sorted_linked_list_to_bst(head: Optional[ListNode]) -> Optional[TreeNode]:
    if head is None:
        return None
    before_middle = None
    slow = head
    fast = head
    while fast is not None and fast.next is not None:
        before_middle = slow
        slow = slow.next
        fast = fast.next.next
    if before_middle is not None:
        before_middle.next = None
    root = TreeNode(slow.val)
    if slow is not head:
        root.left = convert_sorted_linked_list_to_bst(head)
    root.right = convert_sorted_linked_list_to_bst(slow.next)
    return root
`,
      java: `class Solution {
    public static class ListNode {
        long val;
        ListNode next;
        ListNode(long val) {
            this.val = val;
        }
        ListNode(long val, ListNode next) {
            this.val = val;
            this.next = next;
        }
    }

    public static class TreeNode {
        long val;
        TreeNode left;
        TreeNode right;
        TreeNode(long val) {
            this.val = val;
        }
    }

    public TreeNode convertSortedLinkedListToBst(ListNode head) {
        if (head == null) {
            return null;
        }
        ListNode beforeMiddle = null;
        ListNode slow = head;
        ListNode fast = head;
        while (fast != null && fast.next != null) {
            beforeMiddle = slow;
            slow = slow.next;
            fast = fast.next.next;
        }
        if (beforeMiddle != null) {
            beforeMiddle.next = null;
        }
        TreeNode root = new TreeNode(slow.val);
        if (slow != head) {
            root.left = convertSortedLinkedListToBst(head);
        }
        root.right = convertSortedLinkedListToBst(slow.next);
        return root;
    }
}
`,
    },
  ],
  'prep-trees-find-distance-of-two-nodes': [
    {
      id: 'root-to-node-path-comparison',
      label: 'Root-to-node path comparison',
      goFile: 'root-to-node-path-comparison.go',
      go: `type TreeNode struct {
	Val         int
	Left, Right *TreeNode
}

func findDistanceOfTwoNodes(root *TreeNode, p *TreeNode, q *TreeNode) int {
	firstPath := make([]*TreeNode, 0)
	secondPath := make([]*TreeNode, 0)
	findNodePath(root, p, &firstPath)
	findNodePath(root, q, &secondPath)
	shared := 0
	for shared < len(firstPath) && shared < len(secondPath) && firstPath[shared] == secondPath[shared] {
		shared++
	}
	return len(firstPath) + len(secondPath) - 2*shared
}

func findNodePath(root *TreeNode, target *TreeNode, path *[]*TreeNode) bool {
	if root == nil {
		return false
	}
	*path = append(*path, root)
	if root == target {
		return true
	}
	if findNodePath(root.Left, target, path) || findNodePath(root.Right, target, path) {
		return true
	}
	*path = (*path)[:len(*path)-1]
	return false
}
`,
      python: `from typing import List, Optional

class TreeNode:
    def __init__(self, val: int = 0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def findDistanceOfTwoNodes(root: Optional[TreeNode], p: TreeNode, q: TreeNode) -> int:
    first_path: List[TreeNode] = []
    second_path: List[TreeNode] = []
    _find_node_path(root, p, first_path)
    _find_node_path(root, q, second_path)
    shared = 0
    while (
        shared < len(first_path)
        and shared < len(second_path)
        and first_path[shared] is second_path[shared]
    ):
        shared += 1
    return len(first_path) + len(second_path) - 2 * shared

def _find_node_path(root: Optional[TreeNode], target: TreeNode, path: List[TreeNode]) -> bool:
    if root is None:
        return False
    path.append(root)
    if root is target:
        return True
    if _find_node_path(root.left, target, path) or _find_node_path(root.right, target, path):
        return True
    path.pop()
    return False
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    static class TreeNode {
        long val;
        TreeNode left;
        TreeNode right;
        TreeNode(long val) {
            this.val = val;
        }
    }

    public int findDistanceOfTwoNodes(TreeNode root, TreeNode p, TreeNode q) {
        List<TreeNode> firstPath = new ArrayList<>();
        List<TreeNode> secondPath = new ArrayList<>();
        findNodePath(root, p, firstPath);
        findNodePath(root, q, secondPath);
        int shared = 0;
        while (
            shared < firstPath.size()
                && shared < secondPath.size()
                && firstPath.get(shared) == secondPath.get(shared)
        ) {
            shared++;
        }
        return firstPath.size() + secondPath.size() - 2 * shared;
    }

    private boolean findNodePath(TreeNode root, TreeNode target, List<TreeNode> path) {
        if (root == null) {
            return false;
        }
        path.add(root);
        if (root == target) {
            return true;
        }
        if (findNodePath(root.left, target, path) || findNodePath(root.right, target, path)) {
            return true;
        }
        path.remove(path.size() - 1);
        return false;
    }
}
`,
    },
  ],
  'prep-trees-nary-tree-distance-of-two-nodes': [
    {
      id: 'nary-root-path-comparison',
      label: 'N-ary root-path comparison',
      goFile: 'nary-root-path-comparison.go',
      go: `type NaryNode struct {
	Val      int
	Children []*NaryNode
}

func findDistanceOfTwoNodes(root *NaryNode, a *NaryNode, b *NaryNode) int {
	firstPath := make([]*NaryNode, 0)
	secondPath := make([]*NaryNode, 0)
	findNaryPath(root, a, &firstPath)
	findNaryPath(root, b, &secondPath)
	shared := 0
	for shared < len(firstPath) && shared < len(secondPath) && firstPath[shared] == secondPath[shared] {
		shared++
	}
	return len(firstPath) + len(secondPath) - 2*shared
}

func findNaryPath(root *NaryNode, target *NaryNode, path *[]*NaryNode) bool {
	if root == nil {
		return false
	}
	*path = append(*path, root)
	if root == target {
		return true
	}
	for _, child := range root.Children {
		if findNaryPath(child, target, path) {
			return true
		}
	}
	*path = (*path)[:len(*path)-1]
	return false
}
`,
      python: `from typing import List, Optional

class NaryNode:
    def __init__(self, val: int = 0, children: Optional[List["NaryNode"]] = None):
        self.val = val
        self.children = children if children is not None else []

def find_distance_of_two_nodes(root: Optional[NaryNode], a: NaryNode, b: NaryNode) -> int:
    first_path: List[NaryNode] = []
    second_path: List[NaryNode] = []
    _find_path(root, a, first_path)
    _find_path(root, b, second_path)
    shared = 0
    while (
        shared < len(first_path)
        and shared < len(second_path)
        and first_path[shared] is second_path[shared]
    ):
        shared += 1
    return len(first_path) + len(second_path) - 2 * shared

def _find_path(root: Optional[NaryNode], target: NaryNode, path: List[NaryNode]) -> bool:
    if root is None:
        return False
    path.append(root)
    if root is target:
        return True
    for child in root.children:
        if _find_path(child, target, path):
            return True
    path.pop()
    return False
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    static class NaryNode {
        long val;
        List<NaryNode> children;
        NaryNode(long val, List<NaryNode> children) {
            this.val = val;
            this.children = children;
        }
    }

    public int findDistanceOfTwoNodes(NaryNode root, NaryNode a, NaryNode b) {
        List<NaryNode> firstPath = new ArrayList<>();
        List<NaryNode> secondPath = new ArrayList<>();
        findPath(root, a, firstPath);
        findPath(root, b, secondPath);
        int shared = 0;
        while (
            shared < firstPath.size()
                && shared < secondPath.size()
                && firstPath.get(shared) == secondPath.get(shared)
        ) {
            shared++;
        }
        return firstPath.size() + secondPath.size() - 2 * shared;
    }

    private boolean findPath(NaryNode root, NaryNode target, List<NaryNode> path) {
        if (root == null) {
            return false;
        }
        path.add(root);
        if (root == target) {
            return true;
        }
        for (NaryNode child : root.children) {
            if (findPath(child, target, path)) {
                return true;
            }
        }
        path.remove(path.size() - 1);
        return false;
    }
}
`,
    },
  ],
  'prep-trees-nary-tree-diameter': [
    {
      id: 'single-pass-postorder-diameter',
      label: 'Single-pass postorder diameter',
      goFile: 'single-pass-postorder-diameter.go',
      go: `type NaryNode struct {
	Val      int
	Children []*NaryNode
}

func getDiameter(root *NaryNode) int {
	diameter := 0
	var height func(*NaryNode) int
	height = func(node *NaryNode) int {
		if node == nil {
			return -1
		}
		longest, secondLongest := 0, 0
		for _, child := range node.Children {
			candidate := height(child) + 1
			if candidate > longest {
				secondLongest = longest
				longest = candidate
			} else if candidate > secondLongest {
				secondLongest = candidate
			}
		}
		if longest+secondLongest > diameter {
			diameter = longest + secondLongest
		}
		return longest
	}
	height(root)
	return diameter
}
`,
      python: `from typing import List, Optional

class NaryNode:
    def __init__(self, val: int = 0, children: Optional[List["NaryNode"]] = None):
        self.val = val
        self.children = children if children is not None else []

def get_diameter(root: Optional[NaryNode]) -> int:
    diameter = 0

    def height(node: Optional[NaryNode]) -> int:
        nonlocal diameter
        if node is None:
            return -1
        longest = 0
        second_longest = 0
        for child in node.children:
            candidate = height(child) + 1
            if candidate > longest:
                second_longest = longest
                longest = candidate
            elif candidate > second_longest:
                second_longest = candidate
        diameter = max(diameter, longest + second_longest)
        return longest
    height(root)
    return diameter
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    static class NaryNode {
        int val;
        List<NaryNode> children;
        NaryNode(int val, List<NaryNode> children) {
            this.val = val;
            this.children = children != null ? children : new ArrayList<>();
        }
    }

    private int diameter;
    public int getDiameter(NaryNode root) {
        diameter = 0;
        height(root);
        return diameter;
    }

    private int height(NaryNode node) {
        if (node == null) {
            return -1;
        }
        int longest = 0;
        int secondLongest = 0;
        for (NaryNode child : node.children) {
            int candidate = height(child) + 1;
            if (candidate > longest) {
                secondLongest = longest;
                longest = candidate;
            } else if (candidate > secondLongest) {
                secondLongest = candidate;
            }
        }
        diameter = Math.max(diameter, longest + secondLongest);
        return longest;
    }
}
`,
    },
  ],
  'prep-trees-longest-path-with-different-adjacent-characters': [
    {
      id: 'bottom-up-leaf-dynamic-programming',
      label: 'Bottom-up leaf dynamic programming',
      goFile: 'bottom-up-leaf-dynamic-programming.go',
      go: `func longestPath(parent []int, s string) int {
	n := len(parent)
	children := make([][]int, n)
	pending := make([]int, n)
	for node := 1; node < n; node++ {
		parentNode := parent[node]
		children[parentNode] = append(children[parentNode], node)
	}
	for node := range children {
		pending[node] = len(children[node])
	}
	queue := make([]int, 0, n)
	for node := 0; node < n; node++ {
		if pending[node] == 0 {
			queue = append(queue, node)
		}
	}
	down := make([]int, n)
	first := make([]int, n)
	second := make([]int, n)
	for node := range down {
		down[node] = 1
	}
	answer := 1
	for head := 0; head < len(queue); head++ {
		node := queue[head]
		if first[node]+second[node]+1 > answer {
			answer = first[node] + second[node] + 1
		}
		down[node] = first[node] + 1
		if node == 0 {
			continue
		}
		parentNode := parent[node]
		if s[node] != s[parentNode] {
			candidate := down[node]
			if candidate > first[parentNode] {
				second[parentNode] = first[parentNode]
				first[parentNode] = candidate
			} else if candidate > second[parentNode] {
				second[parentNode] = candidate
			}
		}
		pending[parentNode]--
		if pending[parentNode] == 0 {
			queue = append(queue, parentNode)
		}
	}
	return answer
}
`,
      python: `from typing import List

class Solution:
    def longestPath(self, parent: List[int], s: str) -> int:
        n = len(parent)
        labels = s.encode("utf-8")
        children: List[List[int]] = [[] for _ in range(n)]
        for node in range(1, n):
            children[parent[node]].append(node)
        pending = [len(nodes) for nodes in children]
        queue = [node for node in range(n) if pending[node] == 0]
        down = [1] * n
        first = [0] * n
        second = [0] * n
        answer = 1
        for head, node in enumerate(queue):
            answer = max(answer, first[node] + second[node] + 1)
            down[node] = first[node] + 1
            if node == 0:
                continue
            parent_node = parent[node]
            if labels[node] != labels[parent_node]:
                candidate = down[node]
                if candidate > first[parent_node]:
                    second[parent_node] = first[parent_node]
                    first[parent_node] = candidate
                elif candidate > second[parent_node]:
                    second[parent_node] = candidate
            pending[parent_node] -= 1
            if pending[parent_node] == 0:
                queue.append(parent_node)
        return answer
`,
      java: `import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

class Solution {
    public int longestPath(int[] parent, String s) {
        int n = parent.length;
        byte[] labels = s.getBytes(StandardCharsets.UTF_8);
        List<List<Integer>> children = new ArrayList<>();
        for (int node = 0; node < n; node++) {
            children.add(new ArrayList<>());
        }
        for (int node = 1; node < n; node++) {
            children.get(parent[node]).add(node);
        }
        int[] pending = new int[n];
        int[] queue = new int[n];
        int tail = 0;
        for (int node = 0; node < n; node++) {
            pending[node] = children.get(node).size();
            if (pending[node] == 0) {
                queue[tail++] = node;
            }
        }
        int[] down = new int[n];
        int[] first = new int[n];
        int[] second = new int[n];
        for (int node = 0; node < n; node++) {
            down[node] = 1;
        }
        int answer = 1;
        for (int head = 0; head < tail; head++) {
            int node = queue[head];
            answer = Math.max(answer, first[node] + second[node] + 1);
            down[node] = first[node] + 1;
            if (node == 0) {
                continue;
            }
            int parentNode = parent[node];
            if (labels[node] != labels[parentNode]) {
                int candidate = down[node];
                if (candidate > first[parentNode]) {
                    second[parentNode] = first[parentNode];
                    first[parentNode] = candidate;
                } else if (candidate > second[parentNode]) {
                    second[parentNode] = candidate;
                }
            }
            pending[parentNode]--;
            if (pending[parentNode] == 0) {
                queue[tail++] = parentNode;
            }
        }
        return answer;
    }
}
`,
    },
  ],
  'prep-trees-path-sum-to-k': [
    {
      id: 'all-downward-path-recursion',
      label: 'All downward path recursion',
      goFile: 'all-downward-path-recursion.go',
      go: `type TreeNode struct {
	Val         int
	Left, Right *TreeNode
}

func pathSumToK(root *TreeNode, k int) int {
	if root == nil {
		return 0
	}
	return countStartingAt(root, k) + pathSumToK(root.Left, k) + pathSumToK(root.Right, k)
}

func countStartingAt(root *TreeNode, remaining int) int {
	if root == nil {
		return 0
	}
	count := 0
	if root.Val == remaining {
		count = 1
	}
	next := remaining - root.Val
	return count + countStartingAt(root.Left, next) + countStartingAt(root.Right, next)
}
`,
      python: `from typing import Optional

class TreeNode:
    def __init__(self, val: int = 0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def pathSumToK(root: Optional[TreeNode], k: int) -> int:
    if root is None:
        return 0
    return _count_starting_at(root, k) + pathSumToK(root.left, k) + pathSumToK(root.right, k)

def _count_starting_at(root: Optional[TreeNode], remaining: int) -> int:
    if root is None:
        return 0
    count = 1 if root.val == remaining else 0
    next_remaining = remaining - root.val
    return count + _count_starting_at(root.left, next_remaining) + _count_starting_at(
        root.right, next_remaining
    )
`,
      java: `class Solution {
    static class TreeNode {
        long val;
        TreeNode left;
        TreeNode right;
        TreeNode(long val) {
            this.val = val;
        }
        TreeNode(long val, TreeNode left, TreeNode right) {
            this.val = val;
            this.left = left;
            this.right = right;
        }
    }

    public int pathSumToK(TreeNode root, int k) {
        if (root == null) {
            return 0;
        }
        return countStartingAt(root, k) + pathSumToK(root.left, k) + pathSumToK(root.right, k);
    }

    private int countStartingAt(TreeNode root, long remaining) {
        if (root == null) {
            return 0;
        }
        int count = root.val == remaining ? 1 : 0;
        long nextRemaining = remaining - root.val;
        return count
            + countStartingAt(root.left, nextRemaining)
            + countStartingAt(root.right, nextRemaining);
    }
}
`,
    },
  ],
};
