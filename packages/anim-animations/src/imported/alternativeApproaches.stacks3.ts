import type { AlternativeApproach } from './alternativeApproaches';

export const STACK_THIRD_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-strings-minimum-add-to-make-parentheses-valid': [
    {
      id: 'unmatched-parenthesis-stack',
      label: 'Unmatched-parenthesis stack',
      goFile: 'unmatched-parenthesis-stack.go',
      go: `func minAddToMakeValid(s string) int {
	stack := make([]byte, 0, len(s))
	additions := 0
	for i := 0; i < len(s); i++ {
		if s[i] == '(' {
			stack = append(stack, s[i])
		} else if len(stack) > 0 {
			stack = stack[:len(stack)-1]
		} else {
			additions++
		}
	}
	return additions + len(stack)
}
`,
      python: `def min_add_to_make_valid(s: str) -> int:
    stack: list[str] = []
    additions = 0
    for char in s:
        if char == "(":
            stack.append(char)
        elif stack:
            stack.pop()
        else:
            additions += 1
    return additions + len(stack)
`,
      java: `class Solution {
    public int minAddToMakeValid(String s) {
        int additions = 0;
        int[] stack = new int[s.length()];
        int size = 0;
        for (int i = 0; i < s.length(); i++) {
            if (s.charAt(i) == '(') {
                stack[size++] = i;
            } else if (size > 0) {
                size--;
            } else {
                additions++;
            }
        }
        return additions + size;
    }
}
`,
    },
  ],
  'prep-trees-nary-tree-level-order': [
    {
      id: 'indexed-breadth-first-queue',
      label: 'Indexed breadth-first queue',
      goFile: 'indexed-breadth-first-queue.go',
      go: `type NaryNode struct {
	Val      int
	Children []*NaryNode
}

func levelOrder(root *NaryNode) [][]int {
	if root == nil {
		return nil
	}
	queue := []*NaryNode{root}
	result := make([][]int, 0)
	head := 0
	for head < len(queue) {
		levelEnd := len(queue)
		row := make([]int, 0, levelEnd-head)
		for head < levelEnd {
			node := queue[head]
			head++
			row = append(row, node.Val)
			queue = append(queue, node.Children...)
		}
		result = append(result, row)
	}
	return result
}
`,
      python: `from typing import List, Optional

class NaryNode:
    def __init__(self, val: int = 0, children: Optional[List["NaryNode"]] = None):
        self.val = val
        self.children = children if children is not None else []

def level_order(root: Optional[NaryNode]) -> Optional[List[List[int]]]:
    if root is None:
        return None
    queue = [root]
    result: List[List[int]] = []
    head = 0
    while head < len(queue):
        level_end = len(queue)
        row: List[int] = []
        while head < level_end:
            node = queue[head]
            head += 1
            row.append(node.val)
            queue.extend(node.children)
        result.append(row)
    return result
`,
      java: `import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;

class Solution {
    static class NaryNode {
        long val;
        List<NaryNode> children;
        NaryNode() {
            this.children = new ArrayList<>();
        }
        NaryNode(long val, List<NaryNode> children) {
            this.val = val;
            this.children = children != null ? children : new ArrayList<>();
        }
    }

    public List<List<Long>> levelOrder(NaryNode root) {
        if (root == null) {
            return null;
        }
        ArrayDeque<NaryNode> queue = new ArrayDeque<>();
        queue.addLast(root);
        List<List<Long>> result = new ArrayList<>();
        while (!queue.isEmpty()) {
            int levelSize = queue.size();
            List<Long> row = new ArrayList<>(levelSize);
            for (int i = 0; i < levelSize; i++) {
                NaryNode node = queue.removeFirst();
                row.add(node.val);
                for (NaryNode child : node.children) {
                    queue.addLast(child);
                }
            }
            result.add(row);
        }
        return result;
    }
}
`,
    },
  ],
  'prep-trees-print-vertical': [
    {
      id: 'depth-first-global-coordinate-sort',
      label: 'Depth-first global coordinate sort',
      goFile: 'depth-first-global-coordinate-sort.go',
      go: `import "sort"

type TreeNode struct {
	Val         int
	Left, Right *TreeNode
}

type verticalEntry struct {
	column int
	row    int
	order  int
	value  int
}

func printVertical(root *TreeNode) [][]int {
	if root == nil {
		return nil
	}
	entries := make([]verticalEntry, 0)
	order := 0
	var visit func(*TreeNode, int, int)
	visit = func(node *TreeNode, row int, column int) {
		if node == nil {
			return
		}
		entries = append(entries, verticalEntry{column, row, order, node.Val})
		order++
		visit(node.Left, row+1, column-1)
		visit(node.Right, row+1, column+1)
	}
	visit(root, 0, 0)
	sort.Slice(entries, func(i, j int) bool {
		if entries[i].column != entries[j].column {
			return entries[i].column < entries[j].column
		}
		if entries[i].row != entries[j].row {
			return entries[i].row < entries[j].row
		}
		return entries[i].order < entries[j].order
	})
	result := make([][]int, 0)
	currentColumn := entries[0].column
	currentValues := make([]int, 0)
	for _, entry := range entries {
		if entry.column != currentColumn {
			result = append(result, currentValues)
			currentColumn = entry.column
			currentValues = make([]int, 0)
		}
		currentValues = append(currentValues, entry.value)
	}
	result = append(result, currentValues)
	return result
}
`,
      python: `from typing import List, Optional, Tuple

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

def printVertical(root: Optional[TreeNode]) -> Optional[List[List[int]]]:
    if root is None:
        return None
    entries: List[Tuple[int, int, int, int]] = []
    order = 0

    def visit(node: Optional[TreeNode], row: int, column: int) -> None:
        nonlocal order
        if node is None:
            return
        entries.append((column, row, order, node.val))
        order += 1
        visit(node.left, row + 1, column - 1)
        visit(node.right, row + 1, column + 1)
    visit(root, 0, 0)
    entries.sort(key=lambda entry: (entry[0], entry[1], entry[2]))
    result: List[List[int]] = []
    current_column = entries[0][0]
    current_values: List[int] = []
    for column, _, _, value in entries:
        if column != current_column:
            result.append(current_values)
            current_column = column
            current_values = []
        current_values.append(value)
    result.append(current_values)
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

    private static final class Entry {
        final int column;
        final int row;
        final int order;
        final long value;
        Entry(int column, int row, int order, long value) {
            this.column = column;
            this.row = row;
            this.order = order;
            this.value = value;
        }
    }

    public List<List<Long>> printVertical(TreeNode root) {
        if (root == null) {
            return null;
        }
        List<Entry> entries = new ArrayList<>();
        int[] order = {0};
        visit(root, 0, 0, entries, order);
        entries.sort((a, b) -> {
            if (a.column != b.column) {
                return Integer.compare(a.column, b.column);
            }
            if (a.row != b.row) {
                return Integer.compare(a.row, b.row);
            }
            return Integer.compare(a.order, b.order);
        });
        List<List<Long>> result = new ArrayList<>();
        int currentColumn = entries.get(0).column;
        List<Long> currentValues = new ArrayList<>();
        for (Entry entry : entries) {
            if (entry.column != currentColumn) {
                result.add(currentValues);
                currentColumn = entry.column;
                currentValues = new ArrayList<>();
            }
            currentValues.add(entry.value);
        }
        result.add(currentValues);
        return result;
    }

    private void visit(TreeNode node, int row, int column, List<Entry> entries, int[] order) {
        if (node == null) {
            return;
        }
        entries.add(new Entry(column, row, order[0]++, node.val));
        visit(node.left, row + 1, column - 1, entries, order);
        visit(node.right, row + 1, column + 1, entries, order);
    }
}
`,
    },
  ],
  'prep-trees-binary-tree-vertical-order-traversal': [
    {
      id: 'depth-first-column-ordering',
      label: 'Depth-first column ordering',
      goFile: 'depth-first-column-ordering.go',
      go: `import "sort"

type TreeNode struct {
	Val   int
	Left  *TreeNode
	Right *TreeNode
}

type verticalEntry struct {
	row   int
	order int
	value int
}

func verticalOrder(root *TreeNode) [][]int {
	if root == nil {
		return [][]int{}
	}
	columns := map[int][]verticalEntry{}
	minColumn, maxColumn := 0, 0
	order := 0
	var visit func(*TreeNode, int, int)
	visit = func(node *TreeNode, row int, column int) {
		if node == nil {
			return
		}
		columns[column] = append(columns[column], verticalEntry{row, order, node.Val})
		order++
		if column < minColumn {
			minColumn = column
		}
		if column > maxColumn {
			maxColumn = column
		}
		visit(node.Left, row+1, column-1)
		visit(node.Right, row+1, column+1)
	}
	visit(root, 0, 0)
	result := make([][]int, 0, maxColumn-minColumn+1)
	for column := minColumn; column <= maxColumn; column++ {
		entries := columns[column]
		sort.Slice(entries, func(i, j int) bool {
			if entries[i].row != entries[j].row {
				return entries[i].row < entries[j].row
			}
			return entries[i].order < entries[j].order
		})
		values := make([]int, len(entries))
		for i, entry := range entries {
			values[i] = entry.value
		}
		result = append(result, values)
	}
	return result
}
`,
      python: `from collections import defaultdict
from typing import DefaultDict, List, Optional, Tuple

class TreeNode:
    def __init__(self, val: int = 0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def verticalOrder(root: Optional[TreeNode]) -> List[List[int]]:
    if root is None:
        return []
    columns: DefaultDict[int, List[Tuple[int, int, int]]] = defaultdict(list)
    min_column = 0
    max_column = 0
    order = 0

    def visit(node: Optional[TreeNode], row: int, column: int) -> None:
        nonlocal min_column, max_column, order
        if node is None:
            return
        columns[column].append((row, order, node.val))
        order += 1
        min_column = min(min_column, column)
        max_column = max(max_column, column)
        visit(node.left, row + 1, column - 1)
        visit(node.right, row + 1, column + 1)
    visit(root, 0, 0)
    result: List[List[int]] = []
    for column in range(min_column, max_column + 1):
        entries = columns[column]
        entries.sort(key=lambda entry: (entry[0], entry[1]))
        result.append([value for _, _, value in entries])
    return result
`,
      java: `import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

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
        final int row;
        final int order;
        final long value;
        Entry(int row, int order, long value) {
            this.row = row;
            this.order = order;
            this.value = value;
        }
    }

    public List<List<Long>> verticalOrder(TreeNode root) {
        if (root == null) {
            return new ArrayList<>();
        }
        Map<Integer, List<Entry>> columns = new HashMap<>();
        int[] bounds = {0, 0};
        int[] order = {0};
        visit(root, 0, 0, columns, bounds, order);
        List<List<Long>> result = new ArrayList<>(bounds[1] - bounds[0] + 1);
        for (int column = bounds[0]; column <= bounds[1]; column++) {
            List<Entry> entries = columns.get(column);
            entries.sort((a, b) -> {
                if (a.row != b.row) {
                    return Integer.compare(a.row, b.row);
                }
                return Integer.compare(a.order, b.order);
            });
            List<Long> values = new ArrayList<>(entries.size());
            for (Entry entry : entries) {
                values.add(entry.value);
            }
            result.add(values);
        }
        return result;
    }

    private void visit(
        TreeNode node,
        int row,
        int column,
        Map<Integer, List<Entry>> columns,
        int[] bounds,
        int[] order
    ) {
        if (node == null) {
            return;
        }
        columns.computeIfAbsent(column, unused -> new ArrayList<>())
            .add(new Entry(row, order[0]++, node.val));
        bounds[0] = Math.min(bounds[0], column);
        bounds[1] = Math.max(bounds[1], column);
        visit(node.left, row + 1, column - 1, columns, bounds, order);
        visit(node.right, row + 1, column + 1, columns, bounds, order);
    }
}
`,
    },
  ],
  'prep-trees-serialize-and-deserialize-binary-tree': [
    {
      id: 'level-order-codec',
      label: 'Level-order codec',
      goFile: 'level-order-codec.go',
      go: `import (
	"strconv"
	"strings"
)

type TreeNode struct {
	Val   int
	Left  *TreeNode
	Right *TreeNode
}

type Codec struct{}

func Constructor() Codec {
	return Codec{}
}

func (c *Codec) serialize(root *TreeNode) string {
	if root == nil {
		return "null,"
	}
	values := make([]string, 0)
	queue := []*TreeNode{root}
	head := 0
	for head < len(queue) {
		node := queue[head]
		head++
		if node == nil {
			values = append(values, "null")
			continue
		}
		values = append(values, strconv.Itoa(node.Val))
		queue = append(queue, node.Left, node.Right)
	}
	return strings.Join(values, ",") + ","
}

func (c *Codec) deserialize(data string) *TreeNode {
	tokens := strings.Split(data, ",")
	if len(tokens) == 0 || tokens[0] == "" || tokens[0] == "null" {
		return nil
	}
	value, _ := strconv.Atoi(tokens[0])
	root := &TreeNode{Val: value}
	queue := []*TreeNode{root}
	head := 0
	index := 1
	for head < len(queue) && index < len(tokens) {
		parent := queue[head]
		head++
		if index < len(tokens) && tokens[index] != "" && tokens[index] != "null" {
			leftValue, _ := strconv.Atoi(tokens[index])
			parent.Left = &TreeNode{Val: leftValue}
			queue = append(queue, parent.Left)
		}
		index++
		if index < len(tokens) && tokens[index] != "" && tokens[index] != "null" {
			rightValue, _ := strconv.Atoi(tokens[index])
			parent.Right = &TreeNode{Val: rightValue}
			queue = append(queue, parent.Right)
		}
		index++
	}
	return root
}
`,
      python: `class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

class Codec:
    def serialize(self, root):
        if root is None:
            return "null,"
        values = []
        queue = [root]
        head = 0
        while head < len(queue):
            node = queue[head]
            head += 1
            if node is None:
                values.append("null")
                continue
            values.append(str(node.val))
            queue.extend((node.left, node.right))
        return ",".join(values) + ","

    def deserialize(self, data):
        tokens = data.split(",")
        if not tokens or tokens[0] in ("", "null"):
            return None
        root = TreeNode(int(tokens[0]))
        queue = [root]
        head = 0
        index = 1
        while head < len(queue) and index < len(tokens):
            parent = queue[head]
            head += 1
            if index < len(tokens) and tokens[index] not in ("", "null"):
                parent.left = TreeNode(int(tokens[index]))
                queue.append(parent.left)
            index += 1
            if index < len(tokens) and tokens[index] not in ("", "null"):
                parent.right = TreeNode(int(tokens[index]))
                queue.append(parent.right)
            index += 1
        return root
`,
      java: `import java.util.ArrayDeque;
import java.util.ArrayList;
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
    }

    public static class Codec {
        public String serialize(TreeNode root) {
            if (root == null) {
                return "null,";
            }
            List<String> values = new ArrayList<>();
            List<TreeNode> queue = new ArrayList<>();
            queue.add(root);
            for (int head = 0; head < queue.size(); head++) {
                TreeNode node = queue.get(head);
                if (node == null) {
                    values.add("null");
                    continue;
                }
                values.add(Long.toString(node.val));
                queue.add(node.left);
                queue.add(node.right);
            }
            return String.join(",", values) + ",";
        }

        public TreeNode deserialize(String data) {
            String[] tokens = data.split(",", -1);
            if (tokens.length == 0 || tokens[0].isEmpty() || tokens[0].equals("null")) {
                return null;
            }
            TreeNode root = new TreeNode(Long.parseLong(tokens[0]));
            ArrayDeque<TreeNode> queue = new ArrayDeque<>();
            queue.addLast(root);
            int index = 1;
            while (!queue.isEmpty() && index < tokens.length) {
                TreeNode parent = queue.removeFirst();
                if (index < tokens.length && !tokens[index].isEmpty() && !tokens[index].equals("null")) {
                    parent.left = new TreeNode(Long.parseLong(tokens[index]));
                    queue.addLast(parent.left);
                }
                index++;
                if (index < tokens.length && !tokens[index].isEmpty() && !tokens[index].equals("null")) {
                    parent.right = new TreeNode(Long.parseLong(tokens[index]));
                    queue.addLast(parent.right);
                }
                index++;
            }
            return root;
        }
    }
}
`,
    },
  ],
  'prep-trees-vertical-order-traversal-of-a-binary-tree': [
    {
      id: 'depth-first-coordinate-sorting',
      label: 'Depth-first coordinate sorting',
      goFile: 'depth-first-coordinate-sorting.go',
      go: `import "sort"

type TreeNode struct {
	Val   int
	Left  *TreeNode
	Right *TreeNode
}

type coordinateEntry struct {
	row   int
	value int
}

func verticalTraversal(root *TreeNode) [][]int {
	if root == nil {
		return nil
	}
	columns := map[int][]coordinateEntry{}
	minColumn, maxColumn := 0, 0
	var visit func(*TreeNode, int, int)
	visit = func(node *TreeNode, row int, column int) {
		if node == nil {
			return
		}
		columns[column] = append(columns[column], coordinateEntry{row, node.Val})
		if column < minColumn {
			minColumn = column
		}
		if column > maxColumn {
			maxColumn = column
		}
		visit(node.Left, row+1, column-1)
		visit(node.Right, row+1, column+1)
	}
	visit(root, 0, 0)
	result := make([][]int, 0, maxColumn-minColumn+1)
	for column := minColumn; column <= maxColumn; column++ {
		entries := columns[column]
		sort.Slice(entries, func(i, j int) bool {
			if entries[i].row != entries[j].row {
				return entries[i].row < entries[j].row
			}
			return entries[i].value < entries[j].value
		})
		values := make([]int, len(entries))
		for i, entry := range entries {
			values[i] = entry.value
		}
		result = append(result, values)
	}
	return result
}
`,
      python: `from collections import defaultdict
from typing import DefaultDict, List, Optional, Tuple

class TreeNode:
    def __init__(self, val: int = 0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

def verticalTraversal(root: Optional[TreeNode]) -> Optional[List[List[int]]]:
    if root is None:
        return None
    columns: DefaultDict[int, List[Tuple[int, int]]] = defaultdict(list)
    min_column = 0
    max_column = 0

    def visit(node: Optional[TreeNode], row: int, column: int) -> None:
        nonlocal min_column, max_column
        if node is None:
            return
        columns[column].append((row, node.val))
        min_column = min(min_column, column)
        max_column = max(max_column, column)
        visit(node.left, row + 1, column - 1)
        visit(node.right, row + 1, column + 1)
    visit(root, 0, 0)
    result: List[List[int]] = []
    for column in range(min_column, max_column + 1):
        entries = columns[column]
        entries.sort(key=lambda entry: (entry[0], entry[1]))
        result.append([value for _, value in entries])
    return result
`,
      java: `import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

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
        final long row;
        final long value;
        Entry(long row, long value) {
            this.row = row;
            this.value = value;
        }
    }

    public List<List<Long>> verticalTraversal(TreeNode root) {
        if (root == null) {
            return null;
        }
        Map<Long, List<Entry>> columns = new HashMap<>();
        long[] bounds = {0, 0};
        visit(root, 0, 0, columns, bounds);
        List<List<Long>> result = new ArrayList<>((int) (bounds[1] - bounds[0] + 1));
        for (long column = bounds[0]; column <= bounds[1]; column++) {
            List<Entry> entries = columns.get(column);
            entries.sort((a, b) -> {
                if (a.row != b.row) {
                    return Long.compare(a.row, b.row);
                }
                return Long.compare(a.value, b.value);
            });
            List<Long> values = new ArrayList<>(entries.size());
            for (Entry entry : entries) {
                values.add(entry.value);
            }
            result.add(values);
        }
        return result;
    }

    private void visit(
        TreeNode node,
        long row,
        long column,
        Map<Long, List<Entry>> columns,
        long[] bounds
    ) {
        if (node == null) {
            return;
        }
        columns.computeIfAbsent(column, unused -> new ArrayList<>()).add(new Entry(row, node.val));
        bounds[0] = Math.min(bounds[0], column);
        bounds[1] = Math.max(bounds[1], column);
        visit(node.left, row + 1, column - 1, columns, bounds);
        visit(node.right, row + 1, column + 1, columns, bounds);
    }
}
`,
    },
  ],
};
