import type { AlternativeApproach } from './alternativeApproaches';

export const TREE_EXTRA_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-trees-flip-tree': [
    {
      id: 'iterative-depth-first',
      label: 'Iterative depth-first traversal',
      goFile: 'iterative-dfs.go',
      go: `type TreeNode struct {
\tVal         int
\tLeft, Right *TreeNode
}

func flipTree(root *TreeNode) *TreeNode {
\tif root == nil {
\t\treturn nil
\t}
\tstack := []*TreeNode{root}
\tfor len(stack) > 0 {
\t\tlast := len(stack) - 1
\t\tnode := stack[last]
\t\tstack = stack[:last]
\t\tnode.Left, node.Right = node.Right, node.Left
\t\tif node.Left != nil {
\t\t\tstack = append(stack, node.Left)
\t\t}
\t\tif node.Right != nil {
\t\t\tstack = append(stack, node.Right)
\t\t}
\t}
\treturn root
}`,
      python: `from typing import Optional

class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def flipTree(root: Optional[TreeNode]) -> Optional[TreeNode]:
    if root is None:
        return None
    stack = [root]
    while stack:
        node = stack.pop()
        node.left, node.right = node.right, node.left
        if node.left is not None:
            stack.append(node.left)
        if node.right is not None:
            stack.append(node.right)
    return root`,
      java: `import java.util.*;

class Solution {
    static class TreeNode {
        long val;
        TreeNode left, right;
        TreeNode(long val) {
            this.val = val;
        }
    }

    static TreeNode flipTree(TreeNode root) {
        if (root == null) {
            return null;
        }
        Deque<TreeNode> stack = new ArrayDeque<>();
        stack.push(root);
        while (!stack.isEmpty()) {
            TreeNode node = stack.pop();
            TreeNode left = node.left;
            node.left = node.right;
            node.right = left;
            if (node.left != null) {
                stack.push(node.left);
            }
            if (node.right != null) {
                stack.push(node.right);
            }
        }
        return root;
    }
}`,
    },
  ],
  'prep-trees-get-height': [
    {
      id: 'breadth-first-levels',
      label: 'Breadth-first levels',
      goFile: 'breadth-first.go',
      go: `type TreeNode struct {
\tVal         int
\tLeft, Right *TreeNode
}

func getHeight(root *TreeNode) int {
\tif root == nil {
\t\treturn 0
\t}
\tqueue := []*TreeNode{root}
\theight := 0
\tfor len(queue) > 0 {
\t\tlevelSize := len(queue)
\t\theight++
\t\tfor count := 0; count < levelSize; count++ {
\t\t\tnode := queue[0]
\t\t\tqueue = queue[1:]
\t\t\tif node.Left != nil {
\t\t\t\tqueue = append(queue, node.Left)
\t\t\t}
\t\t\tif node.Right != nil {
\t\t\t\tqueue = append(queue, node.Right)
\t\t\t}
\t\t}
\t}
\treturn height
}`,
      python: `from typing import Optional
from collections import deque

class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def get_height(root: Optional[TreeNode]) -> int:
    if root is None:
        return 0
    queue = deque([root])
    height = 0
    while queue:
        height += 1
        for _ in range(len(queue)):
            node = queue.popleft()
            if node.left is not None:
                queue.append(node.left)
            if node.right is not None:
                queue.append(node.right)
    return height`,
      java: `import java.util.*;

class Solution {
    static class TreeNode {
        int val;
        TreeNode left, right;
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

    public int getHeight(TreeNode root) {
        if (root == null) {
            return 0;
        }
        Deque<TreeNode> queue = new ArrayDeque<>();
        queue.addLast(root);
        int height = 0;
        while (!queue.isEmpty()) {
            int levelSize = queue.size();
            height++;
            for (int count = 0; count < levelSize; count++) {
                TreeNode node = queue.removeFirst();
                if (node.left != null) {
                    queue.addLast(node.left);
                }
                if (node.right != null) {
                    queue.addLast(node.right);
                }
            }
        }
        return height;
    }
}`,
    },
  ],
  'prep-trees-level-order': [
    {
      id: 'depth-first-by-level',
      label: 'Depth-first grouping by level',
      goFile: 'depth-first-levels.go',
      go: `type TreeNode struct {
\tVal         int
\tLeft, Right *TreeNode
}

func levelOrder(root *TreeNode) [][]int {
\tif root == nil {
\t\treturn nil
\t}
\tlevels := [][]int{}
\tvar visit func(*TreeNode, int)
\tvisit = func(node *TreeNode, depth int) {
\t\tif node == nil {
\t\t\treturn
\t\t}
\t\tif depth == len(levels) {
\t\t\tlevels = append(levels, []int{})
\t\t}
\t\tlevels[depth] = append(levels[depth], node.Val)
\t\tvisit(node.Left, depth+1)
\t\tvisit(node.Right, depth+1)
\t}
\tvisit(root, 0)
\treturn levels
}`,
      python: `from typing import List, Optional

class TreeNode:
    def __init__(
        self,
        val: int = 0,
        left: 'Optional[TreeNode]' = None,
        right: 'Optional[TreeNode]' = None,
    ):
        self.val = val
        self.left = left
        self.right = right

def levelOrder(root: Optional[TreeNode]) -> Optional[List[List[int]]]:
    if root is None:
        return None
    levels: List[List[int]] = []

    def visit(node: Optional[TreeNode], depth: int) -> None:
        if node is None:
            return
        if depth == len(levels):
            levels.append([])
        levels[depth].append(node.val)
        visit(node.left, depth + 1)
        visit(node.right, depth + 1)
    visit(root, 0)
    return levels`,
      java: `import java.util.*;

class Solution {
    public static class TreeNode {
        long val;
        TreeNode left, right;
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

    public List<List<Long>> levelOrder(TreeNode root) {
        if (root == null) {
            return null;
        }
        List<List<Long>> levels = new ArrayList<>();
        visit(root, 0, levels);
        return levels;
    }

    private void visit(TreeNode node, int depth, List<List<Long>> levels) {
        if (node == null) {
            return;
        }
        if (depth == levels.size()) {
            levels.add(new ArrayList<>());
        }
        levels.get(depth).add(node.val);
        visit(node.left, depth + 1, levels);
        visit(node.right, depth + 1, levels);
    }
}`,
    },
  ],
  'prep-trees-is-bst': [
    {
      id: 'iterative-inorder',
      label: 'Iterative inorder traversal',
      goFile: 'iterative-inorder.go',
      go: `type TreeNode struct {
\tVal         int
\tLeft, Right *TreeNode
}

func isBst(root *TreeNode) bool {
\tstack := []*TreeNode{}
\tvar previous *TreeNode
\tcurrent := root
\tfor current != nil || len(stack) > 0 {
\t\tfor current != nil {
\t\t\tstack = append(stack, current)
\t\t\tcurrent = current.Left
\t\t}
\t\tlast := len(stack) - 1
\t\tcurrent = stack[last]
\t\tstack = stack[:last]
\t\tif previous != nil && current.Val <= previous.Val {
\t\t\treturn false
\t\t}
\t\tprevious = current
\t\tcurrent = current.Right
\t}
\treturn true
}`,
      python: `from typing import Optional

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

def is_bst(root: Optional[TreeNode]) -> bool:
    stack = []
    previous = None
    current = root
    while current is not None or stack:
        while current is not None:
            stack.append(current)
            current = current.left
        current = stack.pop()
        if previous is not None and current.val <= previous.val:
            return False
        previous = current
        current = current.right
    return True`,
      java: `import java.util.*;

class Solution {
    static class TreeNode {
        long val;
        TreeNode left, right;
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

    public boolean isBst(TreeNode root) {
        Deque<TreeNode> stack = new ArrayDeque<>();
        TreeNode previous = null;
        TreeNode current = root;
        while (current != null || !stack.isEmpty()) {
            while (current != null) {
                stack.push(current);
                current = current.left;
            }
            current = stack.pop();
            if (previous != null && current.val <= previous.val) {
                return false;
            }
            previous = current;
            current = current.right;
        }
        return true;
    }
}`,
    },
  ],
  'prep-trees-find-kth-largest-in-bst': [
    {
      id: 'morris-reverse-inorder',
      label: 'Morris reverse inorder',
      goFile: 'morris-reverse-inorder.go',
      go: `type TreeNode struct {
\tVal         int
\tLeft, Right *TreeNode
}

func findKthLargestInBst(root *TreeNode, k int) int {
\tanswer := 0
\tcurrent := root
\tfor current != nil {
\t\tif current.Right == nil {
\t\t\tif k > 0 {
\t\t\t\tk--
\t\t\t\tif k == 0 {
\t\t\t\t\tanswer = current.Val
\t\t\t\t}
\t\t\t}
\t\t\tcurrent = current.Left
\t\t\tcontinue
\t\t}
\t\tpredecessor := current.Right
\t\tfor predecessor.Left != nil && predecessor.Left != current {
\t\t\tpredecessor = predecessor.Left
\t\t}
\t\tif predecessor.Left == nil {
\t\t\tpredecessor.Left = current
\t\t\tcurrent = current.Right
\t\t\tcontinue
\t\t}
\t\tpredecessor.Left = nil
\t\tif k > 0 {
\t\t\tk--
\t\t\tif k == 0 {
\t\t\t\tanswer = current.Val
\t\t\t}
\t\t}
\t\tcurrent = current.Left
\t}
\treturn answer
}`,
      python: `from typing import Optional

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

def find_kth_largest_in_bst(root: Optional[TreeNode], k: int) -> int:
    answer = 0
    current = root
    while current is not None:
        if current.right is None:
            if k > 0:
                k -= 1
                if k == 0:
                    answer = current.val
            current = current.left
            continue
        predecessor = current.right
        while predecessor.left is not None and predecessor.left is not current:
            predecessor = predecessor.left
        if predecessor.left is None:
            predecessor.left = current
            current = current.right
            continue
        predecessor.left = None
        if k > 0:
            k -= 1
            if k == 0:
                answer = current.val
        current = current.left
    return answer`,
      java: `import java.util.*;

class Solution {
    public static class TreeNode {
        long val;
        TreeNode left, right;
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

    public long findKthLargestInBst(TreeNode root, long k) {
        long answer = 0;
        TreeNode current = root;
        while (current != null) {
            if (current.right == null) {
                if (k > 0) {
                    k--;
                    if (k == 0) {
                        answer = current.val;
                    }
                }
                current = current.left;
                continue;
            }
            TreeNode predecessor = current.right;
            while (predecessor.left != null && predecessor.left != current) {
                predecessor = predecessor.left;
            }
            if (predecessor.left == null) {
                predecessor.left = current;
                current = current.right;
                continue;
            }
            predecessor.left = null;
            if (k > 0) {
                k--;
                if (k == 0) {
                    answer = current.val;
                }
            }
            current = current.left;
        }
        return answer;
    }
}`,
    },
  ],
  'prep-trees-sum-of-nodes': [
    {
      id: 'iterative-stack-sum',
      label: 'Iterative stack sum',
      goFile: 'iterative-stack.go',
      go: `type TreeNode struct {
\tVal         int
\tLeft, Right *TreeNode
}

func sumOfNodes(root *TreeNode) int {
\tif root == nil {
\t\treturn 0
\t}
\ttotal := 0
\tstack := []*TreeNode{root}
\tfor len(stack) > 0 {
\t\tlast := len(stack) - 1
\t\tnode := stack[last]
\t\tstack = stack[:last]
\t\ttotal += node.Val
\t\tif node.Left != nil {
\t\t\tstack = append(stack, node.Left)
\t\t}
\t\tif node.Right != nil {
\t\t\tstack = append(stack, node.Right)
\t\t}
\t}
\treturn total
}`,
      python: `class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def _wrap64(value):
    value &= (1 << 64) - 1
    if value >= 1 << 63:
        value -= 1 << 64
    return value

def sum_of_nodes(root):
    if root is None:
        return 0
    total = 0
    stack = [root]
    while stack:
        node = stack.pop()
        total = _wrap64(total + node.val)
        if node.left is not None:
            stack.append(node.left)
        if node.right is not None:
            stack.append(node.right)
    return total`,
      java: `import java.util.*;

class Solution {
    static class TreeNode {
        long val;
        TreeNode left, right;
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

    public long sumOfNodes(TreeNode root) {
        if (root == null) {
            return 0;
        }
        long total = 0;
        Deque<TreeNode> stack = new ArrayDeque<>();
        stack.push(root);
        while (!stack.isEmpty()) {
            TreeNode node = stack.pop();
            total += node.val;
            if (node.left != null) {
                stack.push(node.left);
            }
            if (node.right != null) {
                stack.push(node.right);
            }
        }
        return total;
    }
}`,
    },
  ],
};
