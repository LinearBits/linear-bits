import type { AlternativeApproach } from './alternativeApproaches';

export const LINKED_LIST_EXTRA_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-linked-lists-add-two-numbers': [
    {
      id: 'recursive-carry',
      label: 'Recursive carry propagation',
      goFile: 'recursive-carry.go',
      go: `type ListNode struct {
\tVal  int
\tNext *ListNode
}

func addTwoNumbers(l1, l2 *ListNode) *ListNode {
\treturn addWithCarry(l1, l2, 0)
}

func addWithCarry(l1, l2 *ListNode, carry int) *ListNode {
\tif l1 == nil && l2 == nil && carry == 0 {
\t\treturn nil
\t}
\tsum := carry
\tvar nextL1, nextL2 *ListNode
\tif l1 != nil {
\t\tsum += l1.Val
\t\tnextL1 = l1.Next
\t}
\tif l2 != nil {
\t\tsum += l2.Val
\t\tnextL2 = l2.Next
\t}
\tnode := &ListNode{Val: sum % 10}
\tnode.Next = addWithCarry(nextL1, nextL2, sum/10)
\treturn node
}`,
      python: `from typing import Optional

class ListNode:
    def __init__(self, val: int = 0, next: "Optional[ListNode]" = None):
        self.val = val
        self.next = next

def addTwoNumbers(
    l1: Optional[ListNode], l2: Optional[ListNode]
) -> Optional[ListNode]:
    def add_with_carry(
        first: Optional[ListNode], second: Optional[ListNode], carry: int
    ) -> Optional[ListNode]:
        if first is None and second is None and carry == 0:
            return None
        total = carry
        next_first = None
        next_second = None
        if first is not None:
            total += first.val
            next_first = first.next
        if second is not None:
            total += second.val
            next_second = second.next
        node = ListNode(total % 10)
        node.next = add_with_carry(next_first, next_second, total // 10)
        return node
    return add_with_carry(l1, l2, 0)`,
      java: `import java.util.*;

class Solution {
    public static class ListNode {
        int val;
        ListNode next;
        ListNode() {}
        ListNode(int val) {
            this.val = val;
        }
        ListNode(int val, ListNode next) {
            this.val = val;
            this.next = next;
        }
    }

    public ListNode addTwoNumbers(ListNode l1, ListNode l2) {
        return addWithCarry(l1, l2, 0);
    }

    private ListNode addWithCarry(ListNode l1, ListNode l2, int carry) {
        if (l1 == null && l2 == null && carry == 0) {
            return null;
        }
        int sum = carry;
        ListNode nextL1 = null;
        ListNode nextL2 = null;
        if (l1 != null) {
            sum += l1.val;
            nextL1 = l1.next;
        }
        if (l2 != null) {
            sum += l2.val;
            nextL2 = l2.next;
        }
        ListNode node = new ListNode(sum % 10);
        node.next = addWithCarry(nextL1, nextL2, sum / 10);
        return node;
    }
}`,
    },
  ],
  'prep-linked-lists-deep-copy-random-pointers': [
    {
      id: 'two-pass-identity-map',
      label: 'Two-pass identity map',
      goFile: 'two-pass-map.go',
      go: `type RandomNode struct {
\tVal    int
\tNext   *RandomNode
\tRandom *RandomNode
}

func deepCopyRandomPointers(head *RandomNode) *RandomNode {
\tif head == nil {
\t\treturn nil
\t}
\tclones := map[*RandomNode]*RandomNode{}
\tfor current := head; current != nil; current = current.Next {
\t\tclones[current] = &RandomNode{Val: current.Val}
\t}
\tfor current := head; current != nil; current = current.Next {
\t\tclone := clones[current]
\t\tclone.Next = clones[current.Next]
\t\tclone.Random = clones[current.Random]
\t}
\treturn clones[head]
}`,
      python: `class RandomNode:
    __slots__ = ("val", "next", "random")

    def __init__(self, val=0, next=None, random=None):
        self.val = val
        self.next = next
        self.random = random

def deep_copy_random_pointers(head):
    if head is None:
        return None
    clones = {}
    current = head
    while current is not None:
        clones[current] = RandomNode(current.val)
        current = current.next
    current = head
    while current is not None:
        clone = clones[current]
        clone.next = clones.get(current.next)
        clone.random = clones.get(current.random)
        current = current.next
    return clones[head]`,
      java: `import java.util.*;

class Solution {
    static class RandomNode {
        long val;
        RandomNode next;
        RandomNode random;
        RandomNode(long val) {
            this.val = val;
        }
    }

    public RandomNode deepCopyRandomPointers(RandomNode head) {
        if (head == null) {
            return null;
        }
        IdentityHashMap<RandomNode, RandomNode> clones = new IdentityHashMap<>();
        for (RandomNode current = head; current != null; current = current.next) {
            clones.put(current, new RandomNode(current.val));
        }
        for (RandomNode current = head; current != null; current = current.next) {
            RandomNode clone = clones.get(current);
            clone.next = clones.get(current.next);
            clone.random = clones.get(current.random);
        }
        return clones.get(head);
    }
}`,
    },
  ],
  'prep-linked-lists-delete-every-kth-node-in-dll': [
    {
      id: 'single-pass-index',
      label: 'Single-pass indexed deletion',
      goFile: 'single-pass.go',
      go: `type DLLNode struct {
\tVal        int
\tPrev, Next *DLLNode
}

func deleteEveryKthNodeInDll(head *DLLNode, k int) *DLLNode {
\tif head == nil || k <= 0 {
\t\treturn head
\t}
\tindex := 1
\tfor current := head; current != nil; {
\t\tnext := current.Next
\t\tif index%k == 0 {
\t\t\tif current.Prev != nil {
\t\t\t\tcurrent.Prev.Next = current.Next
\t\t\t} else {
\t\t\t\thead = current.Next
\t\t\t}
\t\t\tif current.Next != nil {
\t\t\t\tcurrent.Next.Prev = current.Prev
\t\t\t}
\t\t}
\t\tcurrent = next
\t\tindex++
\t}
\treturn head
}`,
      python: `from typing import Optional

class DLLNode:
    def __init__(self, val: int = 0):
        self.val = val
        self.prev: Optional["DLLNode"] = None
        self.next: Optional["DLLNode"] = None

def deleteEveryKthNodeInDll(head: Optional[DLLNode], k: int) -> Optional[DLLNode]:
    if head is None or k <= 0:
        return head
    index = 1
    current = head
    while current is not None:
        next_node = current.next
        if index % k == 0:
            if current.prev is not None:
                current.prev.next = current.next
            else:
                head = current.next
            if current.next is not None:
                current.next.prev = current.prev
        current = next_node
        index += 1
    return head`,
      java: `import java.util.*;

class Solution {
    static class DLLNode {
        long val;
        DLLNode prev, next;
        DLLNode(long val) {
            this.val = val;
        }
    }

    public DLLNode deleteEveryKthNodeInDll(DLLNode head, int k) {
        if (head == null || k <= 0) {
            return head;
        }
        int index = 1;
        DLLNode current = head;
        while (current != null) {
            DLLNode next = current.next;
            if (index % k == 0) {
                if (current.prev != null) {
                    current.prev.next = current.next;
                } else {
                    head = current.next;
                }
                if (current.next != null) {
                    current.next.prev = current.prev;
                }
            }
            current = next;
            index++;
        }
        return head;
    }
}`,
    },
  ],
  'prep-linked-lists-flatten-doubly-linked-list': [
    {
      id: 'iterative-stack',
      label: 'Iterative depth-first stack',
      goFile: 'iterative-stack.go',
      go: `type MultilevelNode struct {
\tVal        int
\tPrev, Next *MultilevelNode
\tChild      *MultilevelNode
}

func flattenDoublyLinkedList(head *MultilevelNode) *MultilevelNode {
\tif head == nil {
\t\treturn nil
\t}
\tstack := []*MultilevelNode{head}
\tvar previous *MultilevelNode
\tfor len(stack) > 0 {
\t\tlast := len(stack) - 1
\t\tnode := stack[last]
\t\tstack = stack[:last]
\t\tif previous != nil {
\t\t\tprevious.Next = node
\t\t\tnode.Prev = previous
\t\t}
\t\tif node.Next != nil {
\t\t\tstack = append(stack, node.Next)
\t\t}
\t\tif node.Child != nil {
\t\t\tstack = append(stack, node.Child)
\t\t\tnode.Child = nil
\t\t}
\t\tprevious = node
\t}
\tif previous != nil {
\t\tprevious.Next = nil
\t}
\thead.Prev = nil
\treturn head
}`,
      python: `from typing import Optional

class MultilevelNode:
    def __init__(self, val: int = 0):
        self.val = val
        self.prev: Optional["MultilevelNode"] = None
        self.next: Optional["MultilevelNode"] = None
        self.child: Optional["MultilevelNode"] = None

def flatten_doubly_linked_list(head: Optional[MultilevelNode]) -> Optional[MultilevelNode]:
    if head is None:
        return None
    stack = [head]
    previous = None
    while stack:
        node = stack.pop()
        if previous is not None:
            previous.next = node
            node.prev = previous
        if node.next is not None:
            stack.append(node.next)
        if node.child is not None:
            stack.append(node.child)
            node.child = None
        previous = node
    previous.next = None
    head.prev = None
    return head`,
      java: `import java.util.*;

class Solution {
    static class MultilevelNode {
        long val;
        MultilevelNode prev, next, child;
        MultilevelNode(long v) {
            this.val = v;
        }
    }

    public MultilevelNode flattenDoublyLinkedList(int[][] nodes) {
        if (nodes.length == 0) {
            return null;
        }
        // nodes[i] = {val, next index, child index}; -1 means none, and node 0 is the head.
        MultilevelNode[] list = new MultilevelNode[nodes.length];
        for (int i = 0; i < nodes.length; i++) {
            list[i] = new MultilevelNode(nodes[i][0]);
        }
        for (int i = 0; i < nodes.length; i++) {
            if (nodes[i][1] >= 0) {
                list[i].next = list[nodes[i][1]];
                list[nodes[i][1]].prev = list[i];
            }
            if (nodes[i][2] >= 0) {
                list[i].child = list[nodes[i][2]];
            }
        }
        MultilevelNode head = list[0];
        Deque<MultilevelNode> stack = new ArrayDeque<>();
        stack.push(head);
        MultilevelNode previous = null;
        while (!stack.isEmpty()) {
            MultilevelNode node = stack.pop();
            if (previous != null) {
                previous.next = node;
                node.prev = previous;
            }
            if (node.next != null) {
                stack.push(node.next);
            }
            if (node.child != null) {
                stack.push(node.child);
                node.child = null;
            }
            previous = node;
        }
        previous.next = null;
        head.prev = null;
        return head;
    }
}`,
    },
  ],
  'prep-linked-lists-merge-k-sorted-lists': [
    {
      id: 'min-heap-heads',
      label: 'Min-heap of list heads',
      goFile: 'min-heap.go',
      go: `import "container/heap"

type listNodeHeap []*ListNode

func (h listNodeHeap) Len() int {
\treturn len(h)
}

func (h listNodeHeap) Less(i, j int) bool {
\treturn h[i].Val < h[j].Val
}

func (h listNodeHeap) Swap(i, j int) {
\th[i], h[j] = h[j], h[i]
}

func (h *listNodeHeap) Push(value any) {
\t*h = append(*h, value.(*ListNode))
}

func (h *listNodeHeap) Pop() any {
\titems := *h
\tlast := len(items) - 1
\tnode := items[last]
\t*h = items[:last]
\treturn node
}

type ListNode struct {
\tVal  int
\tNext *ListNode
}

func mergeKSortedLists(lists []*ListNode) *ListNode {
\tavailable := listNodeHeap{}
\theap.Init(&available)
\tfor _, node := range lists {
\t\tif node != nil {
\t\t\theap.Push(&available, node)
\t\t}
\t}
\tdummy := &ListNode{}
\ttail := dummy
\tfor available.Len() > 0 {
\t\tnode := heap.Pop(&available).(*ListNode)
\t\tnext := node.Next
\t\ttail.Next = node
\t\ttail = node
\t\ttail.Next = nil
\t\tif next != nil {
\t\t\theap.Push(&available, next)
\t\t}
\t}
\treturn dummy.Next
}`,
      python: `import heapq
from typing import List, Optional

class ListNode:
    def __init__(self, val: int = 0, next: "Optional[ListNode]" = None):
        self.val = val
        self.next = next

def mergeKSortedLists(lists: List[Optional[ListNode]]) -> Optional[ListNode]:
    available = []
    sequence = 0
    for node in lists:
        if node is not None:
            heapq.heappush(available, (node.val, sequence, node))
            sequence += 1
    dummy = ListNode()
    tail = dummy
    while available:
        _, _, node = heapq.heappop(available)
        next_node = node.next
        tail.next = node
        tail = node
        tail.next = None
        if next_node is not None:
            heapq.heappush(available, (next_node.val, sequence, next_node))
            sequence += 1
    return dummy.next`,
      java: `import java.util.*;

class Solution {
    public static class ListNode {
        long val;
        ListNode next;
        ListNode() {}
        ListNode(long val) {
            this.val = val;
        }
    }

    public static ListNode mergeKSortedLists(List<ListNode> lists) {
        PriorityQueue<ListNode> available = new PriorityQueue<>(
            (first, second) -> Long.compare(first.val, second.val)
        );
        for (ListNode node : lists) {
            if (node != null) {
                available.offer(node);
            }
        }
        ListNode dummy = new ListNode();
        ListNode tail = dummy;
        while (!available.isEmpty()) {
            ListNode node = available.poll();
            ListNode next = node.next;
            tail.next = node;
            tail = node;
            tail.next = null;
            if (next != null) {
                available.offer(next);
            }
        }
        return dummy.next;
    }
}`,
    },
  ],
  'prep-linked-lists-insert-into-a-sorted-circular-linked-list': [
    {
      id: 'min-max-pivot',
      label: 'Min/max pivot insertion',
      goFile: 'min-max-pivot.go',
      go: `type Node struct {
\tVal  int
\tNext *Node
}

func insert(head *Node, insertVal int) *Node {
\tnode := &Node{Val: insertVal}
\tif head == nil {
\t\tnode.Next = node
\t\treturn node
\t}
\tminimum, maximum := head, head
\tfor current := head.Next; current != head; current = current.Next {
\t\tif current.Val < minimum.Val {
\t\t\tminimum = current
\t\t}
\t\tif current.Val > maximum.Val {
\t\t\tmaximum = current
\t\t}
\t}
\tif insertVal <= minimum.Val || insertVal >= maximum.Val {
\t\t// The wrap edge leaves the LAST node of a repeated maximum.
\t\tfor maximum.Val != minimum.Val && maximum.Next.Val == maximum.Val {
\t\t\tmaximum = maximum.Next
\t\t}
\t\tnode.Next = maximum.Next
\t\tmaximum.Next = node
\t\treturn head
\t}
\tcurrent := minimum
\tfor current.Next != minimum && current.Next.Val < insertVal {
\t\tcurrent = current.Next
\t}
\tnode.Next = current.Next
\tcurrent.Next = node
\treturn head
}`,
      python: `class Node:
    def __init__(self, val=0, next=None):
        self.val = val
        self.next = next

def insert(head, insertVal):
    node = Node(insertVal)
    if head is None:
        node.next = node
        return node
    minimum = head
    maximum = head
    current = head.next
    while current is not head:
        if current.val < minimum.val:
            minimum = current
        if current.val > maximum.val:
            maximum = current
        current = current.next
    if insertVal <= minimum.val or insertVal >= maximum.val:
        # The wrap edge leaves the LAST node of a repeated maximum.
        while maximum.val != minimum.val and maximum.next.val == maximum.val:
            maximum = maximum.next
        node.next = maximum.next
        maximum.next = node
        return head
    current = minimum
    while current.next is not minimum and current.next.val < insertVal:
        current = current.next
    node.next = current.next
    current.next = node
    return head`,
      java: `import java.util.*;

class Solution {
    static class Node {
        long val;
        Node next;
        Node(long v) {
            val = v;
        }
    }

    Node insert(Node head, long insertVal) {
        Node node = new Node(insertVal);
        if (head == null) {
            node.next = node;
            return node;
        }
        Node minimum = head;
        Node maximum = head;
        Node current = head.next;
        while (current != head) {
            if (current.val < minimum.val) {
                minimum = current;
            }
            if (current.val > maximum.val) {
                maximum = current;
            }
            current = current.next;
        }
        if (insertVal <= minimum.val || insertVal >= maximum.val) {
            // The wrap edge leaves the LAST node of a repeated maximum.
            while (maximum.val != minimum.val && maximum.next.val == maximum.val) {
                maximum = maximum.next;
            }
            node.next = maximum.next;
            maximum.next = node;
            return head;
        }
        current = minimum;
        while (current.next != minimum && current.next.val < insertVal) {
            current = current.next;
        }
        node.next = current.next;
        current.next = node;
        return head;
    }
}`,
    },
  ],
};
