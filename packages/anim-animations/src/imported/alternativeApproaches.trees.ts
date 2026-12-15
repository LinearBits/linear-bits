import type { AlternativeApproach } from './alternativeApproaches';

export const TREE_ALTERNATIVE_APPROACHES: Readonly<Record<string, readonly AlternativeApproach[]>> =
  {
    'prep-trees-binary-tree-zigzag-level-order-traversal': [
      {
        id: 'recursive-depth-first',
        label: 'Recursive depth-first traversal',
        goFile: 'recursive-depth-first.go',
        go: `type TreeNode struct {
	Val   int
	Left  *TreeNode
	Right *TreeNode
}

func zigzagLevelOrder(root *TreeNode) [][]int {
	if root == nil {
		return [][]int{}
	}
	result := [][]int{}
	var visit func(*TreeNode, int)
	visit = func(node *TreeNode, depth int) {
		if node == nil {
			return
		}
		if depth == len(result) {
			result = append(result, []int{})
		}
		result[depth] = append(result[depth], node.Val)
		visit(node.Left, depth+1)
		visit(node.Right, depth+1)
	}
	visit(root, 0)
	for depth := 1; depth < len(result); depth += 2 {
		level := result[depth]
		for left, right := 0, len(level)-1; left < right; left, right = left+1, right-1 {
			level[left], level[right] = level[right], level[left]
		}
	}
	return result
}
`,
        python: `from typing import List, Optional

class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def zigzagLevelOrder(root: Optional[TreeNode]) -> List[List[int]]:
    if root is None:
        return []
    result: List[List[int]] = []

    def visit(node: Optional[TreeNode], depth: int) -> None:
        if node is None:
            return
        if depth == len(result):
            result.append([])
        result[depth].append(node.val)
        visit(node.left, depth + 1)
        visit(node.right, depth + 1)
    visit(root, 0)
    for depth in range(1, len(result), 2):
        result[depth].reverse()
    return result
`,
        java: `import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

class Solution {
    public static class TreeNode {
        int val;
        TreeNode left;
        TreeNode right;
        TreeNode() {}
        TreeNode(int val) {
            this.val = val;
        }
        TreeNode(int val, TreeNode left, TreeNode right) {
            this.val = val;
            this.left = left;
            this.right = right;
        }
    }

    public List<List<Integer>> zigzagLevelOrder(TreeNode root) {
        List<List<Integer>> result = new ArrayList<>();
        visit(root, 0, result);
        for (int depth = 1; depth < result.size(); depth += 2) {
            Collections.reverse(result.get(depth));
        }
        return result;
    }

    private void visit(TreeNode node, int depth, List<List<Integer>> result) {
        if (node == null) {
            return;
        }
        if (depth == result.size()) {
            result.add(new ArrayList<>());
        }
        result.get(depth).add(node.val);
        visit(node.left, depth + 1, result);
        visit(node.right, depth + 1, result);
    }
}
`,
      },
    ],
    'prep-trees-count-good-nodes-in-binary-tree': [
      {
        id: 'iterative-depth-first',
        label: 'Iterative depth-first stack',
        goFile: 'iterative-depth-first.go',
        go: `type TreeNode struct {
	Val   int
	Left  *TreeNode
	Right *TreeNode
}

func goodNodes(root *TreeNode) int {
	if root == nil {
		return 0
	}
	type entry struct {
		node   *TreeNode
		maxVal int
	}
	count := 0
	stack := []entry{{node: root, maxVal: root.Val}}
	for len(stack) > 0 {
		current := stack[len(stack)-1]
		stack = stack[:len(stack)-1]
		nextMax := current.maxVal
		if current.node.Val >= nextMax {
			count++
			nextMax = current.node.Val
		}
		if current.node.Right != nil {
			stack = append(stack, entry{node: current.node.Right, maxVal: nextMax})
		}
		if current.node.Left != nil {
			stack = append(stack, entry{node: current.node.Left, maxVal: nextMax})
		}
	}
	return count
}
`,
        python: `from typing import Optional

class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def goodNodes(root: Optional[TreeNode]) -> int:
    if root is None:
        return 0
    count = 0
    stack = [(root, root.val)]
    while stack:
        node, path_maximum = stack.pop()
        next_maximum = path_maximum
        if node.val >= next_maximum:
            count += 1
            next_maximum = node.val
        if node.right is not None:
            stack.append((node.right, next_maximum))
        if node.left is not None:
            stack.append((node.left, next_maximum))
    return count
`,
        java: `import java.util.ArrayDeque;
import java.util.Deque;

class Solution {
    public static class TreeNode {
        int val;
        TreeNode left;
        TreeNode right;
        TreeNode() {}
        TreeNode(int val) {
            this.val = val;
        }
        TreeNode(int val, TreeNode left, TreeNode right) {
            this.val = val;
            this.left = left;
            this.right = right;
        }
    }

    private static class Entry {
        TreeNode node;
        long pathMaximum;
        Entry(TreeNode node, long pathMaximum) {
            this.node = node;
            this.pathMaximum = pathMaximum;
        }
    }

    public int goodNodes(TreeNode root) {
        if (root == null) {
            return 0;
        }
        int count = 0;
        Deque<Entry> stack = new ArrayDeque<>();
        stack.push(new Entry(root, root.val));
        while (!stack.isEmpty()) {
            Entry current = stack.pop();
            long nextMaximum = current.pathMaximum;
            if (current.node.val >= nextMaximum) {
                count++;
                nextMaximum = current.node.val;
            }
            if (current.node.right != null) {
                stack.push(new Entry(current.node.right, nextMaximum));
            }
            if (current.node.left != null) {
                stack.push(new Entry(current.node.left, nextMaximum));
            }
        }
        return count;
    }
}
`,
      },
    ],
    'prep-trees-is-balanced': [
      {
        id: 'top-down-height-check',
        label: 'Top-down height checks',
        goFile: 'top-down-height-check.go',
        go: `type TreeNode struct {
	Val         int
	Left, Right *TreeNode
}

func isBalanced(root *TreeNode) bool {
	var height func(*TreeNode) int
	height = func(node *TreeNode) int {
		if node == nil {
			return 0
		}
		left := height(node.Left)
		right := height(node.Right)
		if left > right {
			return left + 1
		}
		return right + 1
	}
	var balanced func(*TreeNode) bool
	balanced = func(node *TreeNode) bool {
		if node == nil {
			return true
		}
		difference := height(node.Left) - height(node.Right)
		if difference < -1 || difference > 1 {
			return false
		}
		return balanced(node.Left) && balanced(node.Right)
	}
	return balanced(root)
}
`,
        python: `from typing import Optional

class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def isBalanced(root: Optional[TreeNode]) -> bool:
    def height(node: Optional[TreeNode]) -> int:
        if node is None:
            return 0
        return 1 + max(height(node.left), height(node.right))

    def balanced(node: Optional[TreeNode]) -> bool:
        if node is None:
            return True
        if abs(height(node.left) - height(node.right)) > 1:
            return False
        return balanced(node.left) and balanced(node.right)
    return balanced(root)
`,
        java: `class Solution {
    public static class TreeNode {
        int val;
        TreeNode left;
        TreeNode right;
        TreeNode() {}
        TreeNode(int val) {
            this.val = val;
        }
        TreeNode(int val, TreeNode left, TreeNode right) {
            this.val = val;
            this.left = left;
            this.right = right;
        }
    }

    public boolean isBalanced(TreeNode root) {
        if (root == null) {
            return true;
        }
        if (Math.abs(height(root.left) - height(root.right)) > 1) {
            return false;
        }
        return isBalanced(root.left) && isBalanced(root.right);
    }

    private int height(TreeNode node) {
        if (node == null) {
            return 0;
        }
        return 1 + Math.max(height(node.left), height(node.right));
    }
}
`,
      },
    ],
    'prep-trees-is-symmetric': [
      {
        id: 'iterative-pair-queue',
        label: 'Iterative mirror-pair queue',
        goFile: 'iterative-pair-queue.go',
        go: `type TreeNode struct {
	Val         int
	Left, Right *TreeNode
}

func isSymmetric(root *TreeNode) bool {
	if root == nil {
		return true
	}
	type pair struct {
		left  *TreeNode
		right *TreeNode
	}
	queue := []pair{{left: root.Left, right: root.Right}}
	for len(queue) > 0 {
		current := queue[0]
		queue = queue[1:]
		if current.left == nil && current.right == nil {
			continue
		}
		if current.left == nil || current.right == nil || current.left.Val != current.right.Val {
			return false
		}
		queue = append(queue,
			pair{left: current.left.Left, right: current.right.Right},
			pair{left: current.left.Right, right: current.right.Left},
		)
	}
	return true
}
`,
        python: `from collections import deque
from typing import Optional

class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def isSymmetric(root: Optional[TreeNode]) -> bool:
    if root is None:
        return True
    queue = deque([(root.left, root.right)])
    while queue:
        left, right = queue.popleft()
        if left is None and right is None:
            continue
        if left is None or right is None or left.val != right.val:
            return False
        queue.append((left.left, right.right))
        queue.append((left.right, right.left))
    return True
`,
        java: `import java.util.ArrayDeque;
import java.util.Deque;

class Solution {
    public static class TreeNode {
        int val;
        TreeNode left;
        TreeNode right;
        TreeNode() {}
        TreeNode(int val) {
            this.val = val;
        }
        TreeNode(int val, TreeNode left, TreeNode right) {
            this.val = val;
            this.left = left;
            this.right = right;
        }
    }

    public boolean isSymmetric(TreeNode root) {
        if (root == null) {
            return true;
        }
        Deque<TreeNode[]> queue = new ArrayDeque<>();
        queue.add(new TreeNode[] {root.left, root.right});
        while (!queue.isEmpty()) {
            TreeNode[] pair = queue.remove();
            TreeNode left = pair[0];
            TreeNode right = pair[1];
            if (left == null && right == null) {
                continue;
            }
            if (left == null || right == null || left.val != right.val) {
                return false;
            }
            queue.add(new TreeNode[] {left.left, right.right});
            queue.add(new TreeNode[] {left.right, right.left});
        }
        return true;
    }
}
`,
      },
    ],
    'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii': [
      {
        id: 'ancestor-set',
        label: 'Ancestor set',
        goFile: 'ancestor-set.go',
        go: `type Node struct {
	Val    int
	Left   *Node
	Right  *Node
	Parent *Node
}

func lowestCommonAncestor(p *Node, q *Node) *Node {
	ancestors := map[*Node]bool{}
	for node := p; node != nil; node = node.Parent {
		ancestors[node] = true
	}
	for node := q; node != nil; node = node.Parent {
		if ancestors[node] {
			return node
		}
	}
	return nil
}
`,
        python: `class Node:
    def __init__(self, val=0, left=None, right=None, parent=None):
        self.val = val
        self.left = left
        self.right = right
        self.parent = parent

def lowestCommonAncestor(p, q):
    ancestors = set()
    node = p
    while node is not None:
        ancestors.add(node)
        node = node.parent
    node = q
    while node is not None:
        if node in ancestors:
            return node
        node = node.parent
    return None
`,
        java: `import java.util.HashSet;
import java.util.Set;

class Solution {
    static class Node {
        long val;
        Node left;
        Node right;
        Node parent;
        Node(long val) {
            this.val = val;
        }
    }

    public Node lowestCommonAncestor(Node p, Node q) {
        Set<Node> ancestors = new HashSet<>();
        for (Node node = p; node != null; node = node.parent) {
            ancestors.add(node);
        }
        for (Node node = q; node != null; node = node.parent) {
            if (ancestors.contains(node)) {
                return node;
            }
        }
        return null;
    }
}
`,
      },
    ],
    'prep-trees-print-side-view': [
      {
        id: 'right-first-depth-first',
        label: 'Right-first depth-first traversal',
        goFile: 'right-first-depth-first.go',
        go: `type TreeNode struct {
	Val         int
	Left, Right *TreeNode
}

func printSideView(root *TreeNode) []int {
	if root == nil {
		return nil
	}
	result := []int{}
	var visit func(*TreeNode, int)
	visit = func(node *TreeNode, depth int) {
		if node == nil {
			return
		}
		if depth == len(result) {
			result = append(result, node.Val)
		}
		visit(node.Right, depth+1)
		visit(node.Left, depth+1)
	}
	visit(root, 0)
	return result
}
`,
        python: `from typing import List, Optional

class TreeNode:
    def __init__(
        self,
        val: int = 0,
        left: "Optional[TreeNode]" = None,
        right: "Optional[TreeNode]" = None,
    ):
        self.val = val
        self.left = left
        self.right = right

def printSideView(root: Optional[TreeNode]) -> Optional[List[int]]:
    if root is None:
        return None
    result: List[int] = []

    def visit(node: Optional[TreeNode], depth: int) -> None:
        if node is None:
            return
        if depth == len(result):
            result.append(node.val)
        visit(node.right, depth + 1)
        visit(node.left, depth + 1)
    visit(root, 0)
    return result
`,
        java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    static class TreeNode {
        long val;
        TreeNode left;
        TreeNode right;
        TreeNode() {}
        TreeNode(long val) {
            this.val = val;
        }
        TreeNode(long val, TreeNode left, TreeNode right) {
            this.val = val;
            this.left = left;
            this.right = right;
        }
    }

    public List<Long> printSideView(TreeNode root) {
        if (root == null) {
            return null;
        }
        List<Long> result = new ArrayList<>();
        visit(root, 0, result);
        return result;
    }

    private void visit(TreeNode node, int depth, List<Long> result) {
        if (node == null) {
            return;
        }
        if (depth == result.size()) {
            result.add(node.val);
        }
        visit(node.right, depth + 1, result);
        visit(node.left, depth + 1, result);
    }
}
`,
      },
    ],
  };
