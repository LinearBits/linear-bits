import type { AlternativeApproach } from './alternativeApproaches';

export const LINKED_LIST_THIRD_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-linked-lists-copy-list-with-random-pointer': [
    {
      id: 'identity-map-clone',
      label: 'Identity-map clone',
      goFile: 'identity-map-clone.go',
      go: `type Node struct {
	Val    int
	Next   *Node
	Random *Node
}

func copyRandomList(head *Node) *Node {
	if head == nil {
		return nil
	}
	clones := make(map[*Node]*Node)
	for current := head; current != nil; current = current.Next {
		clones[current] = &Node{Val: current.Val}
	}
	for current := head; current != nil; current = current.Next {
		clone := clones[current]
		clone.Next = clones[current.Next]
		clone.Random = clones[current.Random]
	}
	return clones[head]
}
`,
      python: `class Node:
    def __init__(self, val=0, next=None, random=None):
        self.val = val
        self.next = next
        self.random = random

def copy_random_list(head):
    if head is None:
        return None
    clones = {}
    current = head
    while current is not None:
        clones[current] = Node(current.val)
        current = current.next
    current = head
    while current is not None:
        clone = clones[current]
        clone.next = clones.get(current.next)
        clone.random = clones.get(current.random)
        current = current.next
    return clones[head]
`,
      java: `import java.util.IdentityHashMap;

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
        IdentityHashMap<Node, Node> clones = new IdentityHashMap<>();
        for (Node current = head; current != null; current = current.next) {
            clones.put(current, new Node(current.val));
        }
        for (Node current = head; current != null; current = current.next) {
            Node clone = clones.get(current);
            clone.next = clones.get(current.next);
            clone.random = clones.get(current.random);
        }
        return clones.get(head);
    }
}
`,
    },
  ],
  'prep-linked-lists-delete-node': [
    {
      id: 'shift-values-to-tail',
      label: 'Shift values to tail',
      goFile: 'shift-values-to-tail.go',
      go: `type ListNode struct {
	Val  int
	Next *ListNode
}

func deleteNode(node *ListNode) {
	if node == nil || node.Next == nil {
		return
	}
	for node.Next.Next != nil {
		node.Val = node.Next.Val
		node = node.Next
	}
	node.Val = node.Next.Val
	node.Next = nil
}
`,
      python: `class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next

def deleteNode(node: ListNode) -> None:
    if node is None or node.next is None:
        return
    while node.next.next is not None:
        node.val = node.next.val
        node = node.next
    node.val = node.next.val
    node.next = None
`,
      java: `class Solution {
    static class ListNode {
        long val;
        ListNode next;
        ListNode(long val) {
            this.val = val;
        }
    }

    public void deleteNode(ListNode node) {
        if (node == null || node.next == null) {
            return;
        }
        while (node.next.next != null) {
            node.val = node.next.val;
            node = node.next;
        }
        node.val = node.next.val;
        node.next = null;
    }
}
`,
    },
  ],
  'prep-linked-lists-find-node': [
    {
      id: 'recursive-node-search',
      label: 'Recursive node search',
      goFile: 'recursive-node-search.go',
      go: `type ListNode struct {
	Val  int
	Next *ListNode
}

func findNode(head *ListNode, val int) *ListNode {
	if head == nil || head.Val == val {
		return head
	}
	return findNode(head.Next, val)
}
`,
      python: `class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next

def findNode(head, val):
    if head is None or head.val == val:
        return head
    return findNode(head.next, val)
`,
      java: `class Solution {
    static class ListNode {
        long val;
        ListNode next;
        ListNode(long val) {
            this.val = val;
        }
    }

    ListNode findNode(ListNode head, long val) {
        if (head == null || head.val == val) {
            return head;
        }
        return findNode(head.next, val);
    }
}
`,
    },
  ],
  'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list': [
    {
      id: 'iterative-inorder-relink',
      label: 'Iterative inorder relink',
      goFile: 'iterative-inorder-relink.go',
      go: `type TreeNode struct {
	Val   int
	Left  *TreeNode
	Right *TreeNode
}

func treeToDoublyList(root *TreeNode) *TreeNode {
	if root == nil {
		return nil
	}
	stack := []*TreeNode{}
	current := root
	var first, previous *TreeNode
	for current != nil || len(stack) > 0 {
		for current != nil {
			stack = append(stack, current)
			current = current.Left
		}
		current = stack[len(stack)-1]
		stack = stack[:len(stack)-1]
		if previous == nil {
			first = current
		} else {
			previous.Right = current
			current.Left = previous
		}
		previous = current
		current = current.Right
	}
	first.Left = previous
	previous.Right = first
	return first
}
`,
      python: `class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

class Solution:
    def treeToDoublyList(self, root):
        if root is None:
            return None
        stack = []
        current = root
        first = None
        previous = None
        while current is not None or stack:
            while current is not None:
                stack.append(current)
                current = current.left
            current = stack.pop()
            if previous is None:
                first = current
            else:
                previous.right = current
                current.left = previous
            previous = current
            current = current.right
        first.left = previous
        previous.right = first
        return first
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

    public TreeNode treeToDoublyList(TreeNode root) {
        if (root == null) {
            return null;
        }
        Deque<TreeNode> stack = new ArrayDeque<>();
        TreeNode current = root;
        TreeNode first = null;
        TreeNode previous = null;
        while (current != null || !stack.isEmpty()) {
            while (current != null) {
                stack.push(current);
                current = current.left;
            }
            current = stack.pop();
            if (previous == null) {
                first = current;
            } else {
                previous.right = current;
                current.left = previous;
            }
            previous = current;
            current = current.right;
        }
        first.left = previous;
        previous.right = first;
        return first;
    }
}
`,
    },
  ],
  'prep-trees-convert-binary-tree-to-doubly': [
    {
      id: 'stacked-inorder-copy',
      label: 'Stacked inorder copy',
      goFile: 'stacked-inorder-copy.go',
      go: `type TreeNode struct {
	Val         int
	Left, Right *TreeNode
}

type DoublyNode struct {
	Val        int
	Prev, Next *DoublyNode
}

func convertBinaryTreeToDoubly(root *TreeNode) *DoublyNode {
	stack := []*TreeNode{}
	current := root
	var head, tail *DoublyNode
	for current != nil || len(stack) > 0 {
		for current != nil {
			stack = append(stack, current)
			current = current.Left
		}
		current = stack[len(stack)-1]
		stack = stack[:len(stack)-1]
		node := &DoublyNode{Val: current.Val, Prev: tail}
		if tail == nil {
			head = node
		} else {
			tail.Next = node
		}
		tail = node
		current = current.Right
	}
	return head
}
`,
      python: `class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

class DoublyNode:
    def __init__(self, val=0, prev=None, nxt=None):
        self.val = val
        self.prev = prev
        self.next = nxt

def convertBinaryTreeToDoubly(root):
    stack = []
    current = root
    head = None
    tail = None
    while current is not None or stack:
        while current is not None:
            stack.append(current)
            current = current.left
        current = stack.pop()
        node = DoublyNode(current.val, tail)
        if tail is None:
            head = node
        else:
            tail.next = node
        tail = node
        current = current.right
    return head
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

    static class DoublyNode {
        long val;
        DoublyNode prev;
        DoublyNode next;
        DoublyNode(long val) {
            this.val = val;
        }
    }

    public DoublyNode convertBinaryTreeToDoubly(TreeNode root) {
        Deque<TreeNode> stack = new ArrayDeque<>();
        TreeNode current = root;
        DoublyNode head = null;
        DoublyNode tail = null;
        while (current != null || !stack.isEmpty()) {
            while (current != null) {
                stack.push(current);
                current = current.left;
            }
            current = stack.pop();
            DoublyNode node = new DoublyNode(current.val);
            node.prev = tail;
            if (tail == null) {
                head = node;
            } else {
                tail.next = node;
            }
            tail = node;
            current = current.right;
        }
        return head;
    }
}
`,
    },
  ],
  'prep-trees-recover-binary-search-tree': [
    {
      id: 'morris-inorder-recovery',
      label: 'Morris inorder recovery',
      goFile: 'morris-inorder-recovery.go',
      go: `type TreeNode struct {
	Val   int
	Left  *TreeNode
	Right *TreeNode
}

func recoverTree(root *TreeNode) {
	var first, second, previous *TreeNode
	current := root
	for current != nil {
		if current.Left == nil {
			if previous != nil && previous.Val > current.Val {
				if first == nil {
					first = previous
				}
				second = current
			}
			previous = current
			current = current.Right
			continue
		}
		predecessor := current.Left
		for predecessor.Right != nil && predecessor.Right != current {
			predecessor = predecessor.Right
		}
		if predecessor.Right == nil {
			predecessor.Right = current
			current = current.Left
			continue
		}
		predecessor.Right = nil
		if previous != nil && previous.Val > current.Val {
			if first == nil {
				first = previous
			}
			second = current
		}
		previous = current
		current = current.Right
	}
	if first != nil && second != nil {
		first.Val, second.Val = second.Val, first.Val
	}
}
`,
      python: `class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val
        self.left = left
        self.right = right

class Solution:
    def recoverTree(self, root):
        first = None
        second = None
        previous = None
        current = root
        while current is not None:
            if current.left is None:
                if previous is not None and previous.val > current.val:
                    if first is None:
                        first = previous
                    second = current
                previous = current
                current = current.right
                continue
            predecessor = current.left
            while predecessor.right is not None and predecessor.right is not current:
                predecessor = predecessor.right
            if predecessor.right is None:
                predecessor.right = current
                current = current.left
                continue
            predecessor.right = None
            if previous is not None and previous.val > current.val:
                if first is None:
                    first = previous
                second = current
            previous = current
            current = current.right
        if first is not None and second is not None:
            first.val, second.val = second.val, first.val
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

    public void recoverTree(TreeNode root) {
        TreeNode first = null;
        TreeNode second = null;
        TreeNode previous = null;
        TreeNode current = root;
        while (current != null) {
            if (current.left == null) {
                if (previous != null && previous.val > current.val) {
                    if (first == null) {
                        first = previous;
                    }
                    second = current;
                }
                previous = current;
                current = current.right;
                continue;
            }
            TreeNode predecessor = current.left;
            while (predecessor.right != null && predecessor.right != current) {
                predecessor = predecessor.right;
            }
            if (predecessor.right == null) {
                predecessor.right = current;
                current = current.left;
                continue;
            }
            predecessor.right = null;
            if (previous != null && previous.val > current.val) {
                if (first == null) {
                    first = previous;
                }
                second = current;
            }
            previous = current;
            current = current.right;
        }
        if (first != null && second != null) {
            int value = first.val;
            first.val = second.val;
            second.val = value;
        }
    }
}
`,
    },
  ],
};
