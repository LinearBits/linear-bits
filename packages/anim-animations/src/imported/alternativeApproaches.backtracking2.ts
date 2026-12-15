import type { AlternativeApproach } from './alternativeApproaches';

export const BACKTRACKING_EXTRA_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-trees-binary-tree-maximum-path-sum': [
    {
      id: 'iterative-postorder-gains',
      label: 'Iterative postorder gains',
      goFile: 'iterative-postorder-gains.go',
      go: `type TreeNode struct {
	Val         int
	Left, Right *TreeNode
}

func maxPathSum(root *TreeNode) int {
	if root == nil {
		return 0
	}
	type frame struct {
		node *TreeNode
		done bool
	}
	best := root.Val
	gains := map[*TreeNode]int{}
	stack := []frame{{root, false}}
	for len(stack) > 0 {
		f := stack[len(stack)-1]
		stack = stack[:len(stack)-1]
		if f.node == nil {
			continue
		}
		if !f.done {
			stack = append(stack, frame{f.node, true}, frame{f.node.Right, false}, frame{f.node.Left, false})
			continue
		}
		left, right := gains[f.node.Left], gains[f.node.Right]
		if left < 0 {
			left = 0
		}
		if right < 0 {
			right = 0
		}
		if f.node.Val+left+right > best {
			best = f.node.Val + left + right
		}
		if left > right {
			gains[f.node] = f.node.Val + left
		} else {
			gains[f.node] = f.node.Val + right
		}
	}
	return best
}
`,
      python: `class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val, self.left, self.right = val, left, right

class Solution:
    def maxPathSum(self, root):
        if root is None:
            return 0
        best = root.val
        gains = {}
        stack = [(root, False)]
        while stack:
            node, done = stack.pop()
            if node is None:
                continue
            if not done:
                stack.extend(((node, True), (node.right, False), (node.left, False)))
                continue
            left = max(0, gains.get(node.left, 0))
            right = max(0, gains.get(node.right, 0))
            best = max(best, node.val + left + right)
            gains[node] = node.val + max(left, right)
        return best
`,
      java: `import java.util.*;
class TreeNode { int val; TreeNode left, right; TreeNode(int v) { val = v; } }
class Solution {
    private static class Frame { TreeNode node; boolean done; Frame(TreeNode n, boolean d) { node=n; done=d; } }
    public long maxPathSum(TreeNode root) {
        if (root == null) return 0;
        long best = root.val;
        Map<TreeNode, Long> gains = new IdentityHashMap<>();
        Deque<Frame> stack = new ArrayDeque<>(); stack.push(new Frame(root, false));
        while (!stack.isEmpty()) {
            Frame frame = stack.pop(); TreeNode node = frame.node;
            if (frame.done) {
                long left = Math.max(0, gains.getOrDefault(node.left, 0L));
                long right = Math.max(0, gains.getOrDefault(node.right, 0L));
                best = Math.max(best, node.val + left + right);
                gains.put(node, node.val + Math.max(left, right));
            } else {
                stack.push(new Frame(node, true));
                if (node.right != null) stack.push(new Frame(node.right, false));
                if (node.left != null) stack.push(new Frame(node.left, false));
            }
        }
        return best;
    }
}
`,
    },
  ],
  'prep-trees-find-leaves-of-binary-tree': [
    {
      id: 'successive-leaf-pruning',
      label: 'Successive leaf pruning',
      goFile: 'successive-leaf-pruning.go',
      go: `type TreeNode struct {
	Val         int
	Left, Right *TreeNode
}

func findLeaves(root *TreeNode) [][]int {
	result := [][]int{}
	var trim func(*TreeNode, *[]int) *TreeNode
	trim = func(node *TreeNode, leaves *[]int) *TreeNode {
		if node == nil {
			return nil
		}
		if node.Left == nil && node.Right == nil {
			*leaves = append(*leaves, node.Val)
			return nil
		}
		node.Left = trim(node.Left, leaves)
		node.Right = trim(node.Right, leaves)
		return node
	}
	for root != nil {
		layer := []int{}
		root = trim(root, &layer)
		result = append(result, layer)
	}
	return result
}
`,
      python: `class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val, self.left, self.right = val, left, right
class Solution:
    def findLeaves(self, root):
        result = []
        def trim(node, leaves):
            if node is None: return None
            if node.left is None and node.right is None:
                leaves.append(node.val); return None
            node.left = trim(node.left, leaves); node.right = trim(node.right, leaves)
            return node
        while root is not None:
            layer = []; root = trim(root, layer); result.append(layer)
        return result
`,
      java: `import java.util.*;
class Solution {
    static class TreeNode { long val; TreeNode left,right; TreeNode(long v){val=v;} }
    public List<List<Long>> findLeaves(TreeNode root) {
        List<List<Long>> result = new ArrayList<>();
        while (root != null) { List<Long> layer = new ArrayList<>(); root = trim(root, layer); result.add(layer); }
        return result;
    }
    private TreeNode trim(TreeNode node, List<Long> leaves) {
        if (node == null) return null;
        if (node.left == null && node.right == null) { leaves.add(node.val); return null; }
        node.left = trim(node.left, leaves); node.right = trim(node.right, leaves); return node;
    }
}
`,
    },
  ],
  'prep-trees-get-diameter': [
    {
      id: 'node-height-diameter',
      label: 'Node-height diameter',
      goFile: 'node-height-diameter.go',
      go: `type TreeNode struct {
	Val         int
	Left, Right *TreeNode
}

func getDiameter(root *TreeNode) int {
	best := 0
	var nodes func(*TreeNode) int
	nodes = func(node *TreeNode) int {
		if node == nil {
			return 0
		}
		left, right := nodes(node.Left), nodes(node.Right)
		if left+right+1 > best {
			best = left + right + 1
		}
		if left > right {
			return left + 1
		}
		return right + 1
	}
	if root == nil {
		return 0
	}
	nodes(root)
	return best - 1
}
`,
      python: `class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val, self.left, self.right = val, left, right
def get_diameter(root):
    best = 0
    def nodes(node):
        nonlocal best
        if node is None: return 0
        left, right = nodes(node.left), nodes(node.right)
        best = max(best, left + right + 1)
        return 1 + max(left, right)
    return 0 if root is None else nodes(root) and best - 1
`,
      java: `class Solution {
    static class TreeNode { int val; TreeNode left,right; TreeNode(int v){val=v;} }
    public int getDiameter(TreeNode root) {
        if (root == null) return 0;
        int[] best = {0}; nodes(root, best); return best[0] - 1;
    }
    private int nodes(TreeNode node, int[] best) {
        if (node == null) return 0;
        int left=nodes(node.left,best), right=nodes(node.right,best);
        best[0]=Math.max(best[0],left+right+1); return 1+Math.max(left,right);
    }
}
`,
    },
  ],
  'prep-trees-print-all-root-to-leaf-paths': [
    {
      id: 'explicit-path-stack',
      label: 'Explicit path stack',
      goFile: 'explicit-path-stack.go',
      go: `type TreeNode struct {
	Val         int
	Left, Right *TreeNode
}

func printAllRootToLeafPaths(root *TreeNode) [][]int {
	if root == nil {
		return [][]int{}
	}
	type entry struct {
		node *TreeNode
		path []int
	}
	out := [][]int{}
	stack := []entry{{root, []int{root.Val}}}
	for len(stack) > 0 {
		cur := stack[len(stack)-1]
		stack = stack[:len(stack)-1]
		if cur.node.Left == nil && cur.node.Right == nil {
			out = append(out, cur.path)
			continue
		}
		if cur.node.Right != nil {
			p := append(append([]int{}, cur.path...), cur.node.Right.Val)
			stack = append(stack, entry{cur.node.Right, p})
		}
		if cur.node.Left != nil {
			p := append(append([]int{}, cur.path...), cur.node.Left.Val)
			stack = append(stack, entry{cur.node.Left, p})
		}
	}
	return out
}
`,
      python: `class TreeNode:
    def __init__(self, val: int = 0, left=None, right=None):
        self.val, self.left, self.right = val, left, right

def print_all_root_to_leaf_paths(root) -> list[list[int]]:
    if root is None:
        return []
    result = []
    stack = [(root, [root.val])]
    while stack:
        node, path = stack.pop()
        if node.left is None and node.right is None:
            result.append(path)
            continue
        if node.right is not None:
            stack.append((node.right, path + [node.right.val]))
        if node.left is not None:
            stack.append((node.left, path + [node.left.val]))
    return result`,
      java: `import java.util.*;

class Solution {
    static class TreeNode {
        int value;
        TreeNode left, right;

        TreeNode(int value) {
            this.value = value;
        }
    }

    static class Entry {
        TreeNode node;
        List<Integer> path;

        Entry(TreeNode node, List<Integer> path) {
            this.node = node;
            this.path = path;
        }
    }

    List<List<Integer>> printAllRootToLeafPaths(TreeNode root) {
        List<List<Integer>> out = new ArrayList<>();
        if (root == null) {
            return out;
        }
        Deque<Entry> stack = new ArrayDeque<>();
        stack.push(new Entry(root, List.of(root.value)));
        while (!stack.isEmpty()) {
            Entry entry = stack.pop();
            TreeNode node = entry.node;
            if (node.left == null && node.right == null) {
                out.add(entry.path);
                continue;
            }
            if (node.right != null) {
                List<Integer> path = new ArrayList<>(entry.path);
                path.add(node.right.value);
                stack.push(new Entry(node.right, path));
            }
            if (node.left != null) {
                List<Integer> path = new ArrayList<>(entry.path);
                path.add(node.left.value);
                stack.push(new Entry(node.left, path));
            }
        }
        return out;
    }
}
`,
    },
  ],
  'prep-trees-print-leaves': [
    {
      id: 'breadth-first-leaf-filter',
      label: 'Breadth-first leaf filter',
      goFile: 'breadth-first-leaf-filter.go',
      go: `type TreeNode struct {
	Val         int
	Left, Right *TreeNode
}

// The frontier lists, left to right, the leaves found so far and the nodes still
// to expand. Each round replaces every inner node by its children in place, so
// leaves keep their left-to-right order. Rounds rewrite the frontier: O(n*h) time.
func printLeaves(root *TreeNode) []int {
	if root == nil {
		return []int{}
	}
	frontier := []*TreeNode{root}
	for expanded := true; expanded; {
		expanded = false
		next := make([]*TreeNode, 0, len(frontier))
		for _, node := range frontier {
			if node.Left == nil && node.Right == nil {
				next = append(next, node)
				continue
			}
			expanded = true
			if node.Left != nil {
				next = append(next, node.Left)
			}
			if node.Right != nil {
				next = append(next, node.Right)
			}
		}
		frontier = next
	}
	out := make([]int, 0, len(frontier))
	for _, leaf := range frontier {
		out = append(out, leaf.Val)
	}
	return out
}
`,
      python: `class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def printLeaves(root):
    if root is None:
        return []
    # The frontier lists, left to right, the leaves found so far and the nodes
    # still to expand; each round expands every inner node in place, so leaves
    # keep their left-to-right order. Rounds rewrite the frontier: O(n*h) time.
    frontier = [root]
    expanded = True
    while expanded:
        expanded = False
        next_frontier = []
        for node in frontier:
            if node.left is None and node.right is None:
                next_frontier.append(node)
                continue
            expanded = True
            if node.left is not None:
                next_frontier.append(node.left)
            if node.right is not None:
                next_frontier.append(node.right)
        frontier = next_frontier
    return [leaf.val for leaf in frontier]`,
      java: `import java.util.*;

class Solution {
    static class TreeNode {
        long val;
        TreeNode left, right;

        TreeNode(long v) {
            val = v;
        }
    }
    // The frontier lists, left to right, the leaves found so far and the nodes still
    // to expand. Each round replaces every inner node by its children in place, so
    // leaves keep their left-to-right order. Rounds rewrite the frontier: O(n*h) time.
    public List<Long> printLeaves(TreeNode root) {
        List<Long> out = new ArrayList<>();
        if (root == null) {
            return out;
        }
        List<TreeNode> frontier = new ArrayList<>();
        frontier.add(root);
        boolean expanded = true;
        while (expanded) {
            expanded = false;
            List<TreeNode> next = new ArrayList<>();
            for (TreeNode node : frontier) {
                if (node.left == null && node.right == null) {
                    next.add(node);
                    continue;
                }
                expanded = true;
                if (node.left != null) {
                    next.add(node.left);
                }
                if (node.right != null) {
                    next.add(node.right);
                }
            }
            frontier = next;
        }
        for (TreeNode leaf : frontier) {
            out.add(leaf.val);
        }
        return out;
    }
}`,
    },
  ],
  'prep-trees-nary-tree-height': [
    {
      id: 'level-order-height',
      label: 'Level-order height',
      goFile: 'level-order-height.go',
      go: `type NaryNode struct {
	Val      int
	Children []*NaryNode
}

func getHeight(root *NaryNode) int {
	if root == nil {
		return 0
	}
	queue := []*NaryNode{root}
	height := 0
	for head := 0; head < len(queue); {
		end := len(queue)
		for head < end {
			node := queue[head]
			head++
			queue = append(queue, node.Children...)
		}
		height++
	}
	return height
}
`,
      python: `from collections import deque
class NaryNode:
    def __init__(self,val=0,children=None):self.val=val;self.children=children or []
def get_height(root):
    if root is None:return 0
    queue=deque([root]);height=0
    while queue:
        for _ in range(len(queue)):queue.extend(queue.popleft().children)
        height+=1
    return height
`,
      java: `import java.util.*;
class Solution {
    static class NaryNode { int val; List<NaryNode> children; NaryNode(int v,List<NaryNode> c){val=v;children=c;} }
    public int getHeight(NaryNode root) {
        if(root==null)return 0; Deque<NaryNode> q=new ArrayDeque<>();q.add(root);int height=0;
        while(!q.isEmpty()){int n=q.size();while(n-->0)q.addAll(q.remove().children);height++;}return height;
    }
}
`,
    },
  ],
};
