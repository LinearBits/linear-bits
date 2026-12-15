import type { AlternativeApproach } from './alternativeApproaches';

export const CORE_SIXTH_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'union-find': [
    {
      id: 'prim-cut-scan',
      label: 'Prim cut scan',
      goFile: 'prim-cut-scan.go',
      go: `import "sort"

func kruskal(n int, edges [][3]int) (mst [][3]int, total int) {
	mst = [][3]int{} // an edgeless graph returns an empty list, not nil
	inForest := make([]bool, n)
	chosen := make([]bool, len(edges))
	for start := 0; start < n; start++ {
		if inForest[start] {
			continue
		}
		inForest[start] = true
		for {
			best := -1
			for i, edge := range edges {
				if inForest[edge[0]] == inForest[edge[1]] {
					continue
				}
				if best == -1 || edge[2] < edges[best][2] {
					best = i
				}
			}
			if best == -1 {
				break
			}
			chosen[best] = true
			inForest[edges[best][0]] = true
			inForest[edges[best][1]] = true
		}
	}
	// Report the tree the way Kruskal emits it: by weight, ties in input order.
	order := make([]int, len(edges))
	for i := range order {
		order[i] = i
	}
	sort.SliceStable(order, func(a, b int) bool { return edges[order[a]][2] < edges[order[b]][2] })
	for _, i := range order {
		if chosen[i] {
			mst = append(mst, edges[i])
			total += edges[i][2]
		}
	}
	return mst, total
}
`,
      python: `from typing import List, Tuple

Edge = Tuple[int, int, int]

def kruskal(n: int, edges: List[Edge]) -> Tuple[List[Edge], int]:
    in_forest = [False] * n
    chosen = [False] * len(edges)
    for start in range(n):
        if in_forest[start]:
            continue
        in_forest[start] = True
        while True:
            best = -1
            for index, edge in enumerate(edges):
                if in_forest[edge[0]] == in_forest[edge[1]]:
                    continue
                if best == -1 or edge[2] < edges[best][2]:
                    best = index
            if best == -1:
                break
            chosen[best] = True
            in_forest[edges[best][0]] = True
            in_forest[edges[best][1]] = True
    # Report the tree the way Kruskal emits it: by weight, ties in input order.
    by_weight = sorted(range(len(edges)), key=lambda index: edges[index][2])
    mst = [edges[index] for index in by_weight if chosen[index]]
    return mst, sum(edge[2] for edge in mst)
`,
      java: `import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;

class Solution {
    public Object[] kruskal(int n, int[][] edges) {
        boolean[] inForest = new boolean[n];
        boolean[] chosen = new boolean[edges.length];
        for (int start = 0; start < n; start++) {
            if (inForest[start]) {
                continue;
            }
            inForest[start] = true;
            while (true) {
                int best = -1;
                for (int i = 0; i < edges.length; i++) {
                    if (inForest[edges[i][0]] == inForest[edges[i][1]]) {
                        continue;
                    }
                    if (best == -1 || edges[i][2] < edges[best][2]) {
                        best = i;
                    }
                }
                if (best == -1) {
                    break;
                }
                chosen[best] = true;
                inForest[edges[best][0]] = true;
                inForest[edges[best][1]] = true;
            }
        }
        // Report the tree the way Kruskal emits it: by weight, ties in input order.
        Integer[] order = new Integer[edges.length];
        for (int i = 0; i < edges.length; i++) {
            order[i] = i;
        }
        Arrays.sort(order, Comparator.comparingInt(i -> edges[i][2]));
        List<int[]> mst = new ArrayList<>();
        int total = 0;
        for (int i : order) {
            if (chosen[i]) {
                mst.add(edges[i]);
                total += edges[i][2];
            }
        }
        return new Object[] {mst, total};
    }
}
`,
    },
  ],
  'tree-traversals': [
    {
      id: 'iterative-stack-and-indexed-queue',
      label: 'Iterative stack and indexed queue',
      goFile: 'iterative-stack-and-indexed-queue.go',
      go: `type Node struct {
	Val         int
	Left, Right *Node
}

func preorder(root *Node) []int {
	output := make([]int, 0)
	if root == nil {
		return output
	}
	stack := []*Node{root}
	for len(stack) > 0 {
		current := stack[len(stack)-1]
		stack = stack[:len(stack)-1]
		output = append(output, current.Val)
		if current.Right != nil {
			stack = append(stack, current.Right)
		}
		if current.Left != nil {
			stack = append(stack, current.Left)
		}
	}
	return output
}

func inorder(root *Node) []int {
	output := make([]int, 0)
	stack := make([]*Node, 0)
	current := root
	for current != nil || len(stack) > 0 {
		for current != nil {
			stack = append(stack, current)
			current = current.Left
		}
		current = stack[len(stack)-1]
		stack = stack[:len(stack)-1]
		output = append(output, current.Val)
		current = current.Right
	}
	return output
}

func postorder(root *Node) []int {
	output := make([]int, 0)
	if root == nil {
		return output
	}
	stack := []*Node{root}
	for len(stack) > 0 {
		current := stack[len(stack)-1]
		stack = stack[:len(stack)-1]
		output = append(output, current.Val)
		if current.Left != nil {
			stack = append(stack, current.Left)
		}
		if current.Right != nil {
			stack = append(stack, current.Right)
		}
	}
	for left, right := 0, len(output)-1; left < right; left, right = left+1, right-1 {
		output[left], output[right] = output[right], output[left]
	}
	return output
}

func levelOrder(root *Node) []int {
	if root == nil {
		return []int{}
	}
	queue := []*Node{root}
	output := make([]int, 0)
	for head := 0; head < len(queue); head++ {
		current := queue[head]
		output = append(output, current.Val)
		if current.Left != nil {
			queue = append(queue, current.Left)
		}
		if current.Right != nil {
			queue = append(queue, current.Right)
		}
	}
	return output
}

func treeTraversals(root *Node, order string) []int {
	switch order {
	case "preorder":
		return preorder(root)
	case "inorder":
		return inorder(root)
	case "postorder":
		return postorder(root)
	case "levelorder":
		return levelOrder(root)
	default:
		return []int{}
	}
}
`,
      python: `from typing import List, Optional

class Node:
    def __init__(
        self,
        val: int,
        left: Optional["Node"] = None,
        right: Optional["Node"] = None,
    ):
        self.val = val
        self.left = left
        self.right = right

def preorder(root: Optional[Node]) -> List[int]:
    output: List[int] = []
    stack = [root] if root is not None else []
    while stack:
        current = stack.pop()
        output.append(current.val)
        if current.right is not None:
            stack.append(current.right)
        if current.left is not None:
            stack.append(current.left)
    return output

def inorder(root: Optional[Node]) -> List[int]:
    output: List[int] = []
    stack: List[Node] = []
    current = root
    while current is not None or stack:
        while current is not None:
            stack.append(current)
            current = current.left
        current = stack.pop()
        output.append(current.val)
        current = current.right
    return output

def postorder(root: Optional[Node]) -> List[int]:
    output: List[int] = []
    stack = [root] if root is not None else []
    while stack:
        current = stack.pop()
        output.append(current.val)
        if current.left is not None:
            stack.append(current.left)
        if current.right is not None:
            stack.append(current.right)
    output.reverse()
    return output

def level_order(root: Optional[Node]) -> List[int]:
    if root is None:
        return []
    queue = [root]
    output: List[int] = []
    for current in queue:
        output.append(current.val)
        if current.left is not None:
            queue.append(current.left)
        if current.right is not None:
            queue.append(current.right)
    return output

def tree_traversals(root: Optional[Node], order: str) -> List[int]:
    walks = {
        "preorder": preorder,
        "inorder": inorder,
        "postorder": postorder,
        "levelorder": level_order,
    }
    walk = walks.get(order)
    return walk(root) if walk is not None else []
`,
      java: `import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Deque;
import java.util.List;

class Solution {
    static class Node {
        int val;
        Node left;
        Node right;
        Node(int val) {
            this.val = val;
        }
    }

    public List<Integer> preorder(Node root) {
        List<Integer> output = new ArrayList<>();
        Deque<Node> stack = new ArrayDeque<>();
        if (root != null) {
            stack.push(root);
        }
        while (!stack.isEmpty()) {
            Node current = stack.pop();
            output.add(current.val);
            if (current.right != null) {
                stack.push(current.right);
            }
            if (current.left != null) {
                stack.push(current.left);
            }
        }
        return output;
    }

    public List<Integer> inorder(Node root) {
        List<Integer> output = new ArrayList<>();
        Deque<Node> stack = new ArrayDeque<>();
        Node current = root;
        while (current != null || !stack.isEmpty()) {
            while (current != null) {
                stack.push(current);
                current = current.left;
            }
            current = stack.pop();
            output.add(current.val);
            current = current.right;
        }
        return output;
    }

    public List<Integer> postorder(Node root) {
        List<Integer> output = new ArrayList<>();
        Deque<Node> stack = new ArrayDeque<>();
        if (root != null) {
            stack.push(root);
        }
        while (!stack.isEmpty()) {
            Node current = stack.pop();
            output.add(current.val);
            if (current.left != null) {
                stack.push(current.left);
            }
            if (current.right != null) {
                stack.push(current.right);
            }
        }
        Collections.reverse(output);
        return output;
    }

    public List<Integer> levelOrder(Node root) {
        List<Integer> output = new ArrayList<>();
        if (root == null) {
            return output;
        }
        Deque<Node> queue = new ArrayDeque<>();
        queue.addLast(root);
        while (!queue.isEmpty()) {
            Node current = queue.removeFirst();
            output.add(current.val);
            if (current.left != null) {
                queue.addLast(current.left);
            }
            if (current.right != null) {
                queue.addLast(current.right);
            }
        }
        return output;
    }

    public List<Integer> treeTraversals(Node root, String order) {
        switch (order) {
            case "preorder":
                return preorder(root);
            case "inorder":
                return inorder(root);
            case "postorder":
                return postorder(root);
            case "levelorder":
                return levelOrder(root);
            default:
                return new ArrayList<>();
        }
    }
}
`,
    },
  ],
  trie: [
    {
      id: 'fixed-alphabet-child-array',
      label: 'Fixed alphabet child array',
      goFile: 'fixed-alphabet-child-array.go',
      go: `type trieNode struct {
	children [26]*trieNode
	isEnd    bool
}

type Trie struct {
	root *trieNode
}

func NewTrie() *Trie {
	return &Trie{root: &trieNode{}}
}

func (t *Trie) Insert(word string) {
	current := t.root
	for index := 0; index < len(word); index++ {
		child := word[index] - 'a'
		if current.children[child] == nil {
			current.children[child] = &trieNode{}
		}
		current = current.children[child]
	}
	current.isEnd = true
}

func (t *Trie) Search(word string) bool {
	current := t.root
	for index := 0; index < len(word); index++ {
		child := word[index] - 'a'
		if current.children[child] == nil {
			return false
		}
		current = current.children[child]
	}
	return current.isEnd
}

func trieSearch(insert []string, search string) bool {
	trie := NewTrie()
	for _, word := range insert {
		trie.Insert(word)
	}
	return trie.Search(search)
}
`,
      python: `from typing import List, Optional

class _TrieNode:
    def __init__(self) -> None:
        self.children: List[Optional[_TrieNode]] = [None] * 26
        self.is_end = False

class Trie:
    def __init__(self) -> None:
        self.root = _TrieNode()

    def insert(self, word: str) -> None:
        current = self.root
        for character in word:
            index = ord(character) - ord("a")
            if current.children[index] is None:
                current.children[index] = _TrieNode()
            current = current.children[index]
        current.is_end = True

    def search(self, word: str) -> bool:
        node = self._find(word)
        return node is not None and node.is_end

    def _find(self, text: str) -> Optional[_TrieNode]:
        current = self.root
        for character in text:
            index = ord(character) - ord("a")
            child = current.children[index]
            if child is None:
                return None
            current = child
        return current

def trie_search(insert: List[str], search: str) -> bool:
    trie = Trie()
    for word in insert:
        trie.insert(word)
    return trie.search(search)
`,
      java: `class Trie {
    private static class Node {
        final Node[] children = new Node[26];
        boolean isEnd;
    }

    private final Node root = new Node();
    public void insert(String word) {
        Node current = root;
        for (int index = 0; index < word.length(); index++) {
            int child = word.charAt(index) - 'a';
            if (current.children[child] == null) {
                current.children[child] = new Node();
            }
            current = current.children[child];
        }
        current.isEnd = true;
    }

    public boolean search(String word) {
        Node current = root;
        for (int index = 0; index < word.length(); index++) {
            int child = word.charAt(index) - 'a';
            if (current.children[child] == null) {
                return false;
            }
            current = current.children[child];
        }
        return current.isEnd;
    }
}

class Solution {
    public boolean trieSearch(String[] insert, String search) {
        Trie trie = new Trie();
        for (String word : insert) {
            trie.insert(word);
        }
        return trie.search(search);
    }
}
`,
    },
  ],
  'binary-search': [
    {
      id: 'half-open-lower-bound',
      label: 'Half-open lower bound',
      goFile: 'half-open-lower-bound.go',
      go: `func search(nums []int, target int) int {
	left, right := 0, len(nums)
	for left < right {
		middle := left + (right-left)/2
		if nums[middle] < target {
			left = middle + 1
		} else {
			right = middle
		}
	}
	if left < len(nums) && nums[left] == target {
		return left
	}
	return -1
}
`,
      python: `def search(nums: list[int], target: int) -> int:
    left, right = 0, len(nums)
    while left < right:
        middle = left + (right - left) // 2
        if nums[middle] < target:
            left = middle + 1
        else:
            right = middle
    if left < len(nums) and nums[left] == target:
        return left
    return -1
`,
      java: `class Solution {
    public int search(int[] nums, int target) {
        int left = 0;
        int right = nums.length;
        while (left < right) {
            int middle = left + (right - left) / 2;
            if (nums[middle] < target) {
                left = middle + 1;
            } else {
                right = middle;
            }
        }
        return left < nums.length && nums[left] == target ? left : -1;
    }
}
`,
    },
  ],
  'binary-search-recursive': [
    {
      id: 'recursive-half-open-lower-bound',
      label: 'Recursive half-open lower bound',
      goFile: 'recursive-half-open-lower-bound.go',
      go: `func search(nums []int, target int) int {
	var lowerBound func(int, int) int
	lowerBound = func(left int, right int) int {
		if left == right {
			return left
		}
		middle := left + (right-left)/2
		if nums[middle] < target {
			return lowerBound(middle+1, right)
		}
		return lowerBound(left, middle)
	}
	index := lowerBound(0, len(nums))
	if index < len(nums) && nums[index] == target {
		return index
	}
	return -1
}
`,
      python: `def search(nums: list[int], target: int) -> int:
    def lower_bound(left: int, right: int) -> int:
        if left == right:
            return left
        middle = left + (right - left) // 2
        if nums[middle] < target:
            return lower_bound(middle + 1, right)
        return lower_bound(left, middle)
    index = lower_bound(0, len(nums))
    return index if index < len(nums) and nums[index] == target else -1
`,
      java: `class Solution {
    public int search(int[] nums, int target) {
        int index = lowerBound(nums, target, 0, nums.length);
        return index < nums.length && nums[index] == target ? index : -1;
    }

    private int lowerBound(int[] nums, int target, int left, int right) {
        if (left == right) {
            return left;
        }
        int middle = left + (right - left) / 2;
        if (nums[middle] < target) {
            return lowerBound(nums, target, middle + 1, right);
        }
        return lowerBound(nums, target, left, middle);
    }
}
`,
    },
  ],
  'two-sum-sorted': [
    {
      id: 'per-index-complement-search',
      label: 'Per-index complement search',
      goFile: 'per-index-complement-search.go',
      go: `func twoSum(numbers []int, target int) []int {
	for left, value := range numbers {
		complement := target - value
		low, high := left+1, len(numbers)
		for low < high {
			middle := low + (high-low)/2
			if numbers[middle] < complement {
				low = middle + 1
			} else {
				high = middle
			}
		}
		if low < len(numbers) && numbers[low] == complement {
			return []int{left + 1, low + 1}
		}
	}
	return nil
}
`,
      python: `from typing import List, Optional

def two_sum(numbers: List[int], target: int) -> Optional[List[int]]:
    for left, value in enumerate(numbers):
        complement = target - value
        low, high = left + 1, len(numbers)
        while low < high:
            middle = low + (high - low) // 2
            if numbers[middle] < complement:
                low = middle + 1
            else:
                high = middle
        if low < len(numbers) and numbers[low] == complement:
            return [left + 1, low + 1]
    return None
`,
      java: `class Solution {
    public int[] twoSum(int[] numbers, int target) {
        for (int left = 0; left < numbers.length; left++) {
            int complement = target - numbers[left];
            int low = left + 1;
            int high = numbers.length;
            while (low < high) {
                int middle = low + (high - low) / 2;
                if (numbers[middle] < complement) {
                    low = middle + 1;
                } else {
                    high = middle;
                }
            }
            if (low < numbers.length && numbers[low] == complement) {
                return new int[] {left + 1, low + 1};
            }
        }
        return null;
    }
}
`,
    },
  ],
};
