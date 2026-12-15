import type { AlternativeApproach } from './alternativeApproaches';

export const TREE_FOURTH_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-trees-nary-tree-lowest-common-ancestor': [
    {
      id: 'parent-ancestor-index',
      label: 'Parent ancestor index',
      goFile: 'parent-ancestor-index.go',
      go: `type NaryNode struct {
	Val      int
	Children []*NaryNode
}

func findLowestCommonAncestor(root, a, b *NaryNode) *NaryNode {
	if root == nil || a == nil || b == nil {
		return nil
	}
	parents := map[*NaryNode]*NaryNode{root: nil}
	stack := []*NaryNode{root}
	for len(stack) > 0 {
		last := len(stack) - 1
		node := stack[last]
		stack = stack[:last]
		for _, child := range node.Children {
			parents[child] = node
			stack = append(stack, child)
		}
	}
	if _, found := parents[a]; !found {
		return nil
	}
	if _, found := parents[b]; !found {
		return nil
	}
	ancestors := make(map[*NaryNode]bool)
	for node := a; node != nil; node = parents[node] {
		ancestors[node] = true
	}
	for node := b; node != nil; node = parents[node] {
		if ancestors[node] {
			return node
		}
	}
	return nil
}`,
      python: `from typing import Optional

class NaryNode:
    def __init__(self, val: int = 0, children=None):
        self.val = val
        self.children = children if children is not None else []

def find_lowest_common_ancestor(
    root: Optional[NaryNode], a: Optional[NaryNode], b: Optional[NaryNode]
) -> Optional[NaryNode]:
    if root is None or a is None or b is None:
        return None
    parents = {root: None}
    stack = [root]
    while stack:
        node = stack.pop()
        for child in node.children:
            parents[child] = node
            stack.append(child)
    if a not in parents or b not in parents:
        return None
    ancestors = set()
    node = a
    while node is not None:
        ancestors.add(node)
        node = parents[node]
    node = b
    while node is not None:
        if node in ancestors:
            return node
        node = parents[node]
    return None`,
      java: `import java.util.*;

class Solution {
    static class NaryNode {
        long val;
        List<NaryNode> children;
        NaryNode(long val) {
            this.val = val;
            this.children = new ArrayList<>();
        }
        NaryNode(long val, List<NaryNode> children) {
            this.val = val;
            this.children = children;
        }
    }

    public NaryNode findLowestCommonAncestor(NaryNode root, NaryNode a, NaryNode b) {
        if (root == null || a == null || b == null) {
            return null;
        }
        Map<NaryNode, NaryNode> parents = new IdentityHashMap<>();
        parents.put(root, null);
        Deque<NaryNode> stack = new ArrayDeque<>();
        stack.push(root);
        while (!stack.isEmpty()) {
            NaryNode node = stack.pop();
            for (NaryNode child : node.children) {
                parents.put(child, node);
                stack.push(child);
            }
        }
        if (!parents.containsKey(a) || !parents.containsKey(b)) {
            return null;
        }
        Set<NaryNode> ancestors = Collections.newSetFromMap(new IdentityHashMap<>());
        for (NaryNode node = a; node != null; node = parents.get(node)) {
            ancestors.add(node);
        }
        for (NaryNode node = b; node != null; node = parents.get(node)) {
            if (ancestors.contains(node)) {
                return node;
            }
        }
        return null;
    }
}`,
    },
  ],
  'prep-trees-nary-tree-monarchy-succession': [
    {
      id: 'adjacency-recursive-succession',
      label: 'Adjacency recursive succession',
      goFile: 'adjacency-recursive-succession.go',
      go: `import "strings"

func monarchySuccessionOrder(lines []string) []string {
	children := make(map[string][]string)
	king := ""
	for _, line := range lines {
		parts := strings.Fields(line)
		if len(parts) < 2 {
			continue
		}
		parent := parts[0]
		if king == "" {
			king = parent
		}
		children[parent] = append(children[parent], parts[1:]...)
	}
	if king == "" {
		return nil
	}
	order := make([]string, 0)
	var visit func(string)
	visit = func(member string) {
		order = append(order, member)
		for _, successor := range children[member] {
			visit(successor)
		}
	}
	visit(king)
	return order
}`,
      python: `def monarchy_succession_order(lines: list[str]) -> list[str] | None:
    children: dict[str, list[str]] = {}
    king = None
    for line in lines:
        parts = line.split()
        if len(parts) < 2:
            continue
        parent = parts[0]
        if king is None:
            king = parent
        children.setdefault(parent, []).extend(parts[1:])
    if king is None:
        return None
    order = []

    def visit(member: str) -> None:
        order.append(member)
        for successor in children.get(member, []):
            visit(successor)
    visit(king)
    return order`,
      java: `import java.util.*;

class Solution {
    static List<String> monarchySuccessionOrder(List<String> lines) {
        Map<String, List<String>> children = new HashMap<>();
        String king = null;
        for (String line : lines) {
            StringTokenizer tokens = new StringTokenizer(line);
            if (tokens.countTokens() < 2) {
                continue;
            }
            String parent = tokens.nextToken();
            if (king == null) {
                king = parent;
            }
            List<String> successors = children.computeIfAbsent(parent, ignored -> new ArrayList<>());
            while (tokens.hasMoreTokens()) {
                successors.add(tokens.nextToken());
            }
        }
        if (king == null) {
            return null;
        }
        List<String> order = new ArrayList<>();
        visitSuccession(king, children, order);
        return order;
    }

    private static void visitSuccession(
        String member,
        Map<String, List<String>> children,
        List<String> order
    ) {
        order.add(member);
        for (String successor : children.getOrDefault(member, List.of())) {
            visitSuccession(successor, children, order);
        }
    }
}`,
    },
  ],
  'prep-trees-nary-tree-traversal-iteratively': [
    {
      id: 'child-index-frame-stack',
      label: 'Child-index frame stack',
      goFile: 'child-index-frame-stack.go',
      go: `type NaryNode struct {
	Val      int
	Children []*NaryNode
}

type naryTraversalFrame struct {
	node      *NaryNode
	nextChild int
}

func naryTreeTraversalIteratively(root *NaryNode) []int {
	if root == nil {
		return nil
	}
	result := []int{root.Val}
	frames := []naryTraversalFrame{{node: root}}
	for len(frames) > 0 {
		last := len(frames) - 1
		frame := &frames[last]
		if frame.nextChild == len(frame.node.Children) {
			frames = frames[:last]
			continue
		}
		child := frame.node.Children[frame.nextChild]
		frame.nextChild++
		result = append(result, child.Val)
		frames = append(frames, naryTraversalFrame{node: child})
	}
	return result
}`,
      python: `class NaryNode:
    def __init__(self, value: int, children=None):
        self.value = value
        self.children = children or []

def nary_tree_traversal_iteratively(root: NaryNode | None) -> list[int]:
    if root is None:
        return []
    result = [root.value]
    frames = [(root, 0)]
    while frames:
        node, next_child = frames[-1]
        if next_child == len(node.children):
            frames.pop()
            continue
        child = node.children[next_child]
        frames[-1] = (node, next_child + 1)
        result.append(child.value)
        frames.append((child, 0))
    return result`,
      java: `import java.util.*;

class Solution {
    static class NaryNode {
        int value;
        List<NaryNode> children = new ArrayList<>();
        NaryNode(int value) {
            this.value = value;
        }
    }

    static class Frame {
        NaryNode node;
        int nextChild;
        Frame(NaryNode node) {
            this.node = node;
        }
    }

    List<Integer> naryTreeTraversalIteratively(NaryNode root) {
        List<Integer> result = new ArrayList<>();
        if (root == null) {
            return result;
        }
        result.add(root.value);
        Deque<Frame> frames = new ArrayDeque<>();
        frames.push(new Frame(root));
        while (!frames.isEmpty()) {
            Frame frame = frames.peek();
            if (frame.nextChild == frame.node.children.size()) {
                frames.pop();
                continue;
            }
            NaryNode child = frame.node.children.get(frame.nextChild++);
            result.add(child.value);
            frames.push(new Frame(child));
        }
        return result;
    }
}`,
    },
  ],
  'prep-trees-populate-next-pointers-to-right': [
    {
      id: 'breadth-first-level-linking',
      label: 'Breadth-first level linking',
      goFile: 'breadth-first-level-linking.go',
      go: `type TreeNode struct {
	Val         int
	Left, Right *TreeNode
	Next        *TreeNode
}

func populateNextPointersToRight(root *TreeNode) *TreeNode {
	if root == nil {
		return nil
	}
	queue := []*TreeNode{root}
	for head := 0; head < len(queue); {
		levelEnd := len(queue)
		var previous *TreeNode
		for head < levelEnd {
			node := queue[head]
			head++
			if previous != nil {
				previous.Next = node
			}
			previous = node
			if node.Left != nil {
				queue = append(queue, node.Left)
			}
			if node.Right != nil {
				queue = append(queue, node.Right)
			}
		}
		previous.Next = nil
	}
	return root
}`,
      python: `from typing import Optional

class TreeNode:
    def __init__(self, val: int = 0, left=None, right=None, next=None):
        self.val = val
        self.left = left
        self.right = right
        self.next = next

def populate_next_pointers_to_right(root: Optional[TreeNode]) -> Optional[TreeNode]:
    if root is None:
        return None
    queue = [root]
    head = 0
    while head < len(queue):
        level_end = len(queue)
        previous = None
        while head < level_end:
            node = queue[head]
            head += 1
            if previous is not None:
                previous.next = node
            previous = node
            if node.left is not None:
                queue.append(node.left)
            if node.right is not None:
                queue.append(node.right)
        previous.next = None
    return root`,
      java: `import java.util.*;

class Solution {
    static class TreeNode {
        long val;
        TreeNode left, right, next;
        TreeNode(long val) {
            this.val = val;
        }
    }

    public TreeNode populateNextPointersToRight(TreeNode root) {
        if (root == null) {
            return null;
        }
        Deque<TreeNode> queue = new ArrayDeque<>();
        queue.add(root);
        while (!queue.isEmpty()) {
            int levelSize = queue.size();
            TreeNode previous = null;
            for (int index = 0; index < levelSize; index++) {
                TreeNode node = queue.remove();
                if (previous != null) {
                    previous.next = node;
                }
                previous = node;
                if (node.left != null) {
                    queue.add(node.left);
                }
                if (node.right != null) {
                    queue.add(node.right);
                }
            }
            previous.next = null;
        }
        return root;
    }
}`,
    },
  ],
  'prep-trees-serialize-and-deserialize': [
    {
      id: 'preorder-round-trip-codec',
      label: 'Preorder round-trip codec',
      goFile: 'preorder-round-trip-codec.go',
      go: `import (
	"strconv"
	"strings"
)

type TreeNode struct {
	Val         int
	Left, Right *TreeNode
}

func serializeAndDeserialize(root *TreeNode) (string, *TreeNode) {
	if root == nil {
		return "", nil
	}
	tokens := make([]string, 0)
	var encode func(*TreeNode)
	encode = func(node *TreeNode) {
		if node == nil {
			tokens = append(tokens, "#")
			return
		}
		tokens = append(tokens, strconv.Itoa(node.Val))
		encode(node.Left)
		encode(node.Right)
	}
	encode(root)
	index := 0
	var decode func() *TreeNode
	decode = func() *TreeNode {
		token := tokens[index]
		index++
		if token == "#" {
			return nil
		}
		value, _ := strconv.Atoi(token)
		return &TreeNode{Val: value, Left: decode(), Right: decode()}
	}
	data := strings.Join(tokens, ",")
	return data, decode()
}`,
      python: `from typing import Optional

class TreeNode:
    def __init__(self, val: int = 0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def serializeAndDeserialize(root: Optional[TreeNode]) -> tuple[str, Optional[TreeNode]]:
    if root is None:
        return "", None
    tokens = []

    def encode(node: Optional[TreeNode]) -> None:
        if node is None:
            tokens.append("#")
            return
        tokens.append(str(node.val))
        encode(node.left)
        encode(node.right)
    encode(root)
    index = 0

    def decode() -> Optional[TreeNode]:
        nonlocal index
        token = tokens[index]
        index += 1
        if token == "#":
            return None
        node = TreeNode(int(token))
        node.left = decode()
        node.right = decode()
        return node
    data = ",".join(tokens)
    return data, decode()`,
      java: `import java.util.*;

class Solution {
    static class TreeNode {
        long val;
        TreeNode left, right;
        TreeNode(long val) {
            this.val = val;
        }
    }

    static Object[] serializeAndDeserialize(TreeNode root) {
        if (root == null) {
            return new Object[]{"", null};
        }
        List<String> tokens = new ArrayList<>();
        encode(root, tokens);
        String data = String.join(",", tokens);
        return new Object[]{data, decode(tokens, new int[]{0})};
    }

    private static void encode(TreeNode node, List<String> tokens) {
        if (node == null) {
            tokens.add("#");
            return;
        }
        tokens.add(Long.toString(node.val));
        encode(node.left, tokens);
        encode(node.right, tokens);
    }

    private static TreeNode decode(List<String> tokens, int[] index) {
        String token = tokens.get(index[0]++);
        if (token.equals("#")) {
            return null;
        }
        TreeNode node = new TreeNode(Long.parseLong(token));
        node.left = decode(tokens, index);
        node.right = decode(tokens, index);
        return node;
    }
}`,
    },
  ],
  'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another': [
    {
      id: 'parent-pointer-route',
      label: 'Parent-pointer route',
      goFile: 'parent-pointer-route.go',
      go: `type TreeNode struct {
	Val   int
	Left  *TreeNode
	Right *TreeNode
}

func getDirections(root *TreeNode, startValue int, destValue int) string {
	if root == nil {
		return ""
	}
	parents := map[*TreeNode]*TreeNode{root: nil}
	directions := make(map[*TreeNode]byte)
	nodes := map[int]*TreeNode{root.Val: root}
	stack := []*TreeNode{root}
	for len(stack) > 0 {
		last := len(stack) - 1
		node := stack[last]
		stack = stack[:last]
		if node.Left != nil {
			parents[node.Left] = node
			directions[node.Left] = 'L'
			nodes[node.Left.Val] = node.Left
			stack = append(stack, node.Left)
		}
		if node.Right != nil {
			parents[node.Right] = node
			directions[node.Right] = 'R'
			nodes[node.Right.Val] = node.Right
			stack = append(stack, node.Right)
		}
	}
	start, startFound := nodes[startValue]
	destination, destinationFound := nodes[destValue]
	if !startFound || !destinationFound {
		return ""
	}
	ancestorSteps := make(map[*TreeNode]int)
	for node, steps := start, 0; node != nil; node, steps = parents[node], steps+1 {
		ancestorSteps[node] = steps
	}
	down := make([]byte, 0)
	for {
		if _, found := ancestorSteps[destination]; found {
			break
		}
		down = append(down, directions[destination])
		destination = parents[destination]
	}
	result := make([]byte, 0, ancestorSteps[destination]+len(down))
	for step := 0; step < ancestorSteps[destination]; step++ {
		result = append(result, 'U')
	}
	for index := len(down) - 1; index >= 0; index-- {
		result = append(result, down[index])
	}
	return string(result)
}`,
      python: `class TreeNode:
    def __init__(self, value: int = 0, left=None, right=None):
        self.value = value
        self.left = left
        self.right = right

def get_directions(root, start: int, destination: int) -> str:
    if root is None:
        return ""
    parents = {root: None}
    directions = {}
    nodes = {root.value: root}
    stack = [root]
    while stack:
        node = stack.pop()
        if node.left is not None:
            parents[node.left] = node
            directions[node.left] = "L"
            nodes[node.left.value] = node.left
            stack.append(node.left)
        if node.right is not None:
            parents[node.right] = node
            directions[node.right] = "R"
            nodes[node.right.value] = node.right
            stack.append(node.right)
    start_node = nodes.get(start)
    destination_node = nodes.get(destination)
    if start_node is None or destination_node is None:
        return ""
    ancestor_steps = {}
    node = start_node
    steps = 0
    while node is not None:
        ancestor_steps[node] = steps
        node = parents[node]
        steps += 1
    down = []
    node = destination_node
    while node not in ancestor_steps:
        down.append(directions[node])
        node = parents[node]
    return "U" * ancestor_steps[node] + "".join(reversed(down))`,
      java: `import java.util.*;

class Solution {
    static class TreeNode {
        int value;
        TreeNode left, right;
        TreeNode(int value) {
            this.value = value;
        }
    }

    String getDirections(TreeNode root, int start, int destination) {
        if (root == null) {
            return "";
        }
        Map<TreeNode, TreeNode> parents = new IdentityHashMap<>();
        Map<TreeNode, Character> directions = new IdentityHashMap<>();
        Map<Integer, TreeNode> nodes = new HashMap<>();
        parents.put(root, null);
        nodes.put(root.value, root);
        Deque<TreeNode> stack = new ArrayDeque<>();
        stack.push(root);
        while (!stack.isEmpty()) {
            TreeNode node = stack.pop();
            if (node.left != null) {
                parents.put(node.left, node);
                directions.put(node.left, 'L');
                nodes.put(node.left.value, node.left);
                stack.push(node.left);
            }
            if (node.right != null) {
                parents.put(node.right, node);
                directions.put(node.right, 'R');
                nodes.put(node.right.value, node.right);
                stack.push(node.right);
            }
        }
        TreeNode startNode = nodes.get(start);
        TreeNode destinationNode = nodes.get(destination);
        if (startNode == null || destinationNode == null) {
            return "";
        }
        Map<TreeNode, Integer> ancestorSteps = new IdentityHashMap<>();
        int steps = 0;
        for (TreeNode node = startNode; node != null; node = parents.get(node)) {
            ancestorSteps.put(node, steps++);
        }
        List<Character> down = new ArrayList<>();
        TreeNode lca = destinationNode;
        while (!ancestorSteps.containsKey(lca)) {
            down.add(directions.get(lca));
            lca = parents.get(lca);
        }
        StringBuilder route = new StringBuilder();
        for (int index = 0; index < ancestorSteps.get(lca); index++) {
            route.append('U');
        }
        for (int index = down.size() - 1; index >= 0; index--) {
            route.append(down.get(index));
        }
        return route.toString();
    }
}`,
    },
  ],
};
