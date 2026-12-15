import type { AlternativeApproach } from './alternativeApproaches';

export const TREE_THIRD_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-trees-binary-search-tree-iterator': [
    {
      id: 'eager-inorder-list',
      label: 'Eager inorder list',
      goFile: 'eager-inorder-list.go',
      go: `type TreeNode struct {
	Val   int
	Left  *TreeNode
	Right *TreeNode
}

type BSTIterator struct {
	values []int
	index  int
}

func Constructor(root *TreeNode) BSTIterator {
	iterator := BSTIterator{}
	var visit func(*TreeNode)
	visit = func(node *TreeNode) {
		if node == nil {
			return
		}
		visit(node.Left)
		iterator.values = append(iterator.values, node.Val)
		visit(node.Right)
	}
	visit(root)
	return iterator
}

func (it *BSTIterator) Next() int {
	value := it.values[it.index]
	it.index++
	return value
}

func (it *BSTIterator) HasNext() bool {
	return it.index < len(it.values)
}
`,
      python: `from typing import Optional

class TreeNode:
    def __init__(self, val: int = 0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

class BSTIterator:
    def __init__(self, root: Optional[TreeNode]):
        self.values: list[int] = []

        def visit(node: Optional[TreeNode]) -> None:
            if node is None:
                return
            visit(node.left)
            self.values.append(node.val)
            visit(node.right)
        visit(root)
        self.index = 0

    def next(self) -> int:
        value = self.values[self.index]
        self.index += 1
        return value

    def has_next(self) -> bool:
        return self.index < len(self.values)
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    public static class TreeNode {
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

    public static class BSTIterator {
        private final List<Long> values = new ArrayList<>();
        private int index;
        public BSTIterator(TreeNode root) {
            visit(root);
        }

        private void visit(TreeNode node) {
            if (node == null) {
                return;
            }
            visit(node.left);
            values.add(node.val);
            visit(node.right);
        }

        public long next() {
            return values.get(index++);
        }

        public boolean hasNext() {
            return index < values.size();
        }
    }
}
`,
    },
  ],
  'prep-trees-binary-tree-right-side-view': [
    {
      id: 'level-order-last-node',
      label: 'Level-order last node',
      goFile: 'level-order-last-node.go',
      go: `type TreeNode struct {
	Val   int
	Left  *TreeNode
	Right *TreeNode
}

func rightSideView(root *TreeNode) []int {
	if root == nil {
		return []int{}
	}
	result := []int{}
	queue := []*TreeNode{root}
	for head := 0; head < len(queue); {
		levelEnd := len(queue)
		for head < levelEnd {
			node := queue[head]
			head++
			if node.Left != nil {
				queue = append(queue, node.Left)
			}
			if node.Right != nil {
				queue = append(queue, node.Right)
			}
			if head == levelEnd {
				result = append(result, node.Val)
			}
		}
	}
	return result
}
`,
      python: `from collections import deque
from typing import Optional

class TreeNode:
    def __init__(self, val: int = 0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def rightSideView(root: Optional[TreeNode]) -> list[int]:
    if root is None:
        return []
    result = []
    queue = deque([root])
    while queue:
        level_size = len(queue)
        for index in range(level_size):
            node = queue.popleft()
            if node.left is not None:
                queue.append(node.left)
            if node.right is not None:
                queue.append(node.right)
            if index == level_size - 1:
                last = node.val
        result.append(last)
    return result
`,
      java: `import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;

class Solution {
    public static class TreeNode {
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

    public List<Long> rightSideView(TreeNode root) {
        if (root == null) {
            return new ArrayList<>();
        }
        List<Long> result = new ArrayList<>();
        Deque<TreeNode> queue = new ArrayDeque<>();
        queue.addLast(root);
        while (!queue.isEmpty()) {
            int levelSize = queue.size();
            TreeNode last = null;
            for (int index = 0; index < levelSize; index++) {
                TreeNode node = queue.removeFirst();
                if (node.left != null) {
                    queue.addLast(node.left);
                }
                if (node.right != null) {
                    queue.addLast(node.right);
                }
                last = node;
            }
            result.add(last.val);
        }
        return result;
    }
}
`,
    },
  ],
  'prep-trees-convert-sorted-array-to-bst': [
    {
      id: 'upper-midpoint-builder',
      label: 'Upper-midpoint builder',
      goFile: 'upper-midpoint-builder.go',
      go: `type TreeNode struct {
	Val   int
	Left  *TreeNode
	Right *TreeNode
}

func convertSortedArrayToBst(nums []int) *TreeNode {
	var build func(int, int) *TreeNode
	build = func(left int, right int) *TreeNode {
		if left > right {
			return nil
		}
		middle := left + (right-left+1)/2
		node := &TreeNode{Val: nums[middle]}
		node.Left = build(left, middle-1)
		node.Right = build(middle+1, right)
		return node
	}
	return build(0, len(nums)-1)
}
`,
      python: `class TreeNode:
    def __init__(self, val: int = 0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def convert_sorted_array_to_bst(nums: list[int]):
    def build(left: int, right: int):
        if left > right:
            return None
        middle = left + (right - left + 1) // 2
        node = TreeNode(nums[middle])
        node.left = build(left, middle - 1)
        node.right = build(middle + 1, right)
        return node
    return build(0, len(nums) - 1)
`,
      java: `class Solution {
    static class TreeNode {
        long val;
        TreeNode left;
        TreeNode right;
        TreeNode(long val) {
            this.val = val;
        }
    }

    public TreeNode convertSortedArrayToBst(long[] nums) {
        return build(nums, 0, nums.length - 1);
    }

    private TreeNode build(long[] nums, int left, int right) {
        if (left > right) {
            return null;
        }
        int middle = left + (right - left + 1) / 2;
        TreeNode node = new TreeNode(nums[middle]);
        node.left = build(nums, left, middle - 1);
        node.right = build(nums, middle + 1, right);
        return node;
    }
}
`,
    },
  ],
  'prep-trees-inorder-successor-in-bst': [
    {
      id: 'inorder-identity-scan',
      label: 'Inorder identity scan',
      goFile: 'inorder-identity-scan.go',
      go: `type TreeNode struct {
	Val   int
	Left  *TreeNode
	Right *TreeNode
}

func inorderSuccessor(root *TreeNode, p *TreeNode) *TreeNode {
	stack := []*TreeNode{}
	current := root
	found := false
	for current != nil || len(stack) > 0 {
		for current != nil {
			stack = append(stack, current)
			current = current.Left
		}
		current = stack[len(stack)-1]
		stack = stack[:len(stack)-1]
		if found {
			return current
		}
		if current == p {
			found = true
		}
		current = current.Right
	}
	return nil
}
`,
      python: `from typing import Optional

class TreeNode:
    def __init__(self, val: int = 0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def inorderSuccessor(root: Optional[TreeNode], p: TreeNode) -> Optional[TreeNode]:
    stack = []
    current = root
    found = False
    while current is not None or stack:
        while current is not None:
            stack.append(current)
            current = current.left
        current = stack.pop()
        if found:
            return current
        if current is p:
            found = True
        current = current.right
    return None
`,
      java: `import java.util.ArrayDeque;
import java.util.Deque;

class Solution {
    static class TreeNode {
        long val;
        TreeNode left;
        TreeNode right;
        TreeNode(long val) {
            this.val = val;
        }
    }

    public TreeNode inorderSuccessor(TreeNode root, TreeNode p) {
        Deque<TreeNode> stack = new ArrayDeque<>();
        TreeNode current = root;
        boolean found = false;
        while (current != null || !stack.isEmpty()) {
            while (current != null) {
                stack.push(current);
                current = current.left;
            }
            current = stack.pop();
            if (found) {
                return current;
            }
            if (current == p) {
                found = true;
            }
            current = current.right;
        }
        return null;
    }
}
`,
    },
  ],
  'prep-trees-is-complete': [
    {
      id: 'heap-index-count-check',
      label: 'Heap-index count check',
      goFile: 'heap-index-count-check.go',
      go: `type TreeNode struct {
	Val   int
	Left  *TreeNode
	Right *TreeNode
}

func isComplete(root *TreeNode) bool {
	if root == nil {
		return true
	}
	type entry struct {
		node  *TreeNode
		index int
	}
	queue := []entry{{node: root, index: 1}}
	nodes := 0
	for head := 0; head < len(queue); head++ {
		current := queue[head]
		nodes++
		// A complete tree dequeues heap indexes 1, 2, 3, ... with no skips. Stopping at
		// the first skip also keeps child indexes small, so they never overflow.
		if current.index != nodes {
			return false
		}
		if current.node.Left != nil {
			queue = append(queue, entry{node: current.node.Left, index: current.index * 2})
		}
		if current.node.Right != nil {
			queue = append(queue, entry{node: current.node.Right, index: current.index*2 + 1})
		}
	}
	return true
}
`,
      python: `from collections import deque
from typing import Optional

class TreeNode:
    def __init__(self, val: int = 0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def isComplete(root: Optional[TreeNode]) -> bool:
    if root is None:
        return True
    queue = deque([(root, 1)])
    nodes = 0
    while queue:
        node, index = queue.popleft()
        nodes += 1
        # A complete tree dequeues heap indexes 1, 2, 3, ... with no skips.
        if index != nodes:
            return False
        if node.left is not None:
            queue.append((node.left, index * 2))
        if node.right is not None:
            queue.append((node.right, index * 2 + 1))
    return True
`,
      java: `import java.util.ArrayDeque;
import java.util.Deque;

class Solution {
    public static class TreeNode {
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

    private static final class Entry {
        final TreeNode node;
        final long index;
        Entry(TreeNode node, long index) {
            this.node = node;
            this.index = index;
        }
    }

    public boolean isComplete(TreeNode root) {
        if (root == null) {
            return true;
        }
        Deque<Entry> queue = new ArrayDeque<>();
        queue.addLast(new Entry(root, 1));
        long nodes = 0;
        while (!queue.isEmpty()) {
            Entry current = queue.removeFirst();
            nodes++;
            // A complete tree dequeues heap indexes 1, 2, 3, ... with no skips. Stopping at
            // the first skip also keeps child indexes small, so they never overflow.
            if (current.index != nodes) {
                return false;
            }
            if (current.node.left != null) {
                queue.addLast(new Entry(current.node.left, current.index * 2));
            }
            if (current.node.right != null) {
                queue.addLast(new Entry(current.node.right, current.index * 2 + 1));
            }
        }
        return true;
    }
}
`,
    },
  ],
  'prep-trees-is-subtree': [
    {
      id: 'preorder-null-signature',
      label: 'Preorder null signature',
      goFile: 'preorder-null-signature.go',
      go: `import (
	"strconv"
	"strings"
)

type TreeNode struct {
	Val   int
	Left  *TreeNode
	Right *TreeNode
}

func preorderSignature(root *TreeNode) string {
	var output strings.Builder
	var visit func(*TreeNode)
	visit = func(node *TreeNode) {
		if node == nil {
			output.WriteString("N|")
			return
		}
		output.WriteString("V")
		output.WriteString(strconv.Itoa(node.Val))
		output.WriteString("|")
		visit(node.Left)
		visit(node.Right)
	}
	visit(root)
	return output.String()
}

func isSubtree(root *TreeNode, sub *TreeNode) bool {
	return strings.Contains(preorderSignature(root), preorderSignature(sub))
}
`,
      python: `from typing import Optional

class TreeNode:
    def __init__(self, val: int = 0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def _preorder_signature(root: Optional[TreeNode]) -> str:
    if root is None:
        return "N|"
    return f"V{root.val}|{_preorder_signature(root.left)}{_preorder_signature(root.right)}"

def isSubtree(root: Optional[TreeNode], sub: Optional[TreeNode]) -> bool:
    return _preorder_signature(sub) in _preorder_signature(root)
`,
      java: `class Solution {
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

    public boolean isSubtree(TreeNode root, TreeNode sub) {
        return preorderSignature(root).contains(preorderSignature(sub));
    }

    private String preorderSignature(TreeNode node) {
        if (node == null) {
            return "N|";
        }
        return "V" + node.val + "|" + preorderSignature(node.left) + preorderSignature(node.right);
    }
}
`,
    },
  ],
};
