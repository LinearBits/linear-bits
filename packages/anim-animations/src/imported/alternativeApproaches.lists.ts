import type { AlternativeApproach } from './alternativeApproaches';

export const LINKED_LIST_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-linked-lists-detect-loop': [
    {
      id: 'visited-node-set',
      label: 'Visited node set',
      goFile: 'visited-set.go',
      go: `type ListNode struct {
\tVal  int
\tNext *ListNode
}

func detectLoop(head *ListNode) *ListNode {
\tseen := make(map[*ListNode]struct{})
\tfor current := head; current != nil; current = current.Next {
\t\tif _, exists := seen[current]; exists {
\t\t\treturn current
\t\t}
\t\tseen[current] = struct{}{}
\t}
\treturn nil
}`,
      python: `from typing import Optional

class ListNode:
    def __init__(self, val: int = 0, next: Optional["ListNode"] = None):
        self.val = val
        self.next = next

def detectLoop(head: Optional[ListNode]) -> Optional[ListNode]:
    seen = set()
    current = head
    while current is not None:
        if current in seen:
            return current
        seen.add(current)
        current = current.next
    return None`,
      java: `import java.util.*;

class Solution {
    static class ListNode {
        long val;
        ListNode next;
        ListNode(long val) {
            this.val = val;
        }
    }

    public ListNode detectLoop(ListNode head) {
        Set<ListNode> seen = Collections.newSetFromMap(new IdentityHashMap<>());
        ListNode current = head;
        while (current != null) {
            if (!seen.add(current)) {
                return current;
            }
            current = current.next;
        }
        return null;
    }
}`,
    },
  ],
  'prep-linked-lists-find-intersection-of-two-lists': [
    {
      id: 'visited-node-set',
      label: 'Visited node set',
      goFile: 'visited-set.go',
      go: `type ListNode struct {
\tVal  int
\tNext *ListNode
}

func findIntersectionOfTwoLists(a *ListNode, b *ListNode) *ListNode {
\tseen := make(map[*ListNode]struct{})
\tfor current := a; current != nil; current = current.Next {
\t\tseen[current] = struct{}{}
\t}
\tfor current := b; current != nil; current = current.Next {
\t\tif _, exists := seen[current]; exists {
\t\t\treturn current
\t\t}
\t}
\treturn nil
}`,
      python: `from typing import Optional

class ListNode:
    def __init__(self, val: int = 0, next: Optional["ListNode"] = None):
        self.val = val
        self.next = next

def findIntersectionOfTwoLists(
    a: Optional[ListNode], b: Optional[ListNode]
) -> Optional[ListNode]:
    seen = set()
    current = a
    while current is not None:
        seen.add(current)
        current = current.next
    current = b
    while current is not None:
        if current in seen:
            return current
        current = current.next
    return None`,
      java: `import java.util.*;

class Solution {
    static class ListNode {
        long val;
        ListNode next;
        ListNode(long val) {
            this.val = val;
        }
    }

    public ListNode findIntersectionOfTwoLists(ListNode a, ListNode b) {
        Set<ListNode> seen = Collections.newSetFromMap(new IdentityHashMap<>());
        for (ListNode current = a; current != null; current = current.next) {
            seen.add(current);
        }
        for (ListNode current = b; current != null; current = current.next) {
            if (seen.contains(current)) {
                return current;
            }
        }
        return null;
    }
}`,
    },
  ],
  'prep-linked-lists-last-men-standing': [
    {
      id: 'josephus-recurrence',
      label: 'Josephus recurrence',
      goFile: 'josephus-recurrence.go',
      go: `func lastMenStanding(n int, k int) int {
\tsurvivor := 0
\tfor size := 2; size <= n; size++ {
\t\tsurvivor = (survivor + k%size) % size
\t}
\treturn survivor + 1
}`,
      python: `def last_men_standing(n, k):
    survivor = 0
    for size in range(2, n + 1):
        survivor = (survivor + k) % size
    return survivor + 1`,
      java: `class Solution {
    public int lastMenStanding(int n, int k) {
        int survivor = 0;
        for (int size = 2; size <= n; size++) {
            survivor = (survivor + k % size) % size;
        }
        return survivor + 1;
    }
}`,
    },
  ],
  'prep-linked-lists-print-from-end': [
    {
      id: 'explicit-stack',
      label: 'Explicit stack',
      goFile: 'explicit-stack.go',
      go: `type ListNode struct {
\tVal  int
\tNext *ListNode
}

func printFromEnd(head *ListNode) []int {
\tif head == nil {
\t\treturn []int{}
\t}
\tstack := make([]int, 0)
\tfor current := head; current != nil; current = current.Next {
\t\tstack = append(stack, current.Val)
\t}
\tresult := make([]int, 0, len(stack))
\tfor index := len(stack) - 1; index >= 0; index-- {
\t\tresult = append(result, stack[index])
\t}
\treturn result
}`,
      python: `from typing import List, Optional

class ListNode:
    def __init__(self, val: int = 0, next: Optional["ListNode"] = None):
        self.val = val
        self.next = next

def printFromEnd(head: Optional[ListNode]) -> List[int]:
    stack = []
    current = head
    while current is not None:
        stack.append(current.val)
        current = current.next
    return list(reversed(stack))`,
      java: `import java.util.*;

class Solution {
    static class ListNode {
        long val;
        ListNode next;
        ListNode(long val, ListNode next) {
            this.val = val;
            this.next = next;
        }
    }

    List<Long> printFromEnd(ListNode head) {
        Deque<Long> stack = new ArrayDeque<>();
        for (ListNode current = head; current != null; current = current.next) {
            stack.push(current.val);
        }
        List<Long> result = new ArrayList<>();
        while (!stack.isEmpty()) {
            result.add(stack.pop());
        }
        return result;
    }
}`,
    },
  ],
  'prep-linked-lists-sort-linked-list': [
    {
      id: 'insertion-sort',
      label: 'Insertion sort',
      goFile: 'insertion-sort.go',
      go: `type ListNode struct {
\tVal  int
\tNext *ListNode
}

func sortLinkedList(head *ListNode) *ListNode {
\tdummy := &ListNode{}
\tfor current := head; current != nil; {
\t\tnext := current.Next
\t\tprevious := dummy
\t\tfor previous.Next != nil && previous.Next.Val < current.Val {
\t\t\tprevious = previous.Next
\t\t}
\t\tcurrent.Next = previous.Next
\t\tprevious.Next = current
\t\tcurrent = next
\t}
\treturn dummy.Next
}`,
      python: `from typing import Optional

class ListNode:
    def __init__(self, val: int = 0, next: Optional["ListNode"] = None):
        self.val = val
        self.next = next

def sortLinkedList(head: Optional[ListNode]) -> Optional[ListNode]:
    dummy = ListNode()
    current = head
    while current is not None:
        next_node = current.next
        previous = dummy
        while previous.next is not None and previous.next.val < current.val:
            previous = previous.next
        current.next = previous.next
        previous.next = current
        current = next_node
    return dummy.next`,
      java: `class Solution {
    static class ListNode {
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

    ListNode sortLinkedList(ListNode head) {
        ListNode dummy = new ListNode();
        ListNode current = head;
        while (current != null) {
            ListNode next = current.next;
            ListNode previous = dummy;
            while (previous.next != null && previous.next.val < current.val) {
                previous = previous.next;
            }
            current.next = previous.next;
            previous.next = current;
            current = next;
        }
        return dummy.next;
    }
}`,
    },
  ],
  'prep-linked-lists-reverse-nodes-in-k-group': [
    {
      id: 'recursive-groups',
      label: 'Recursive group reversal',
      goFile: 'recursive-groups.go',
      go: `type ListNode struct {
\tVal  int
\tNext *ListNode
}

func reverseKGroup(head *ListNode, k int) *ListNode {
\tif head == nil || k <= 1 {
\t\treturn head
\t}
\tnode := head
\tfor count := 0; count < k; count++ {
\t\tif node == nil {
\t\t\treturn head
\t\t}
\t\tnode = node.Next
\t}
\tvar previous *ListNode
\tcurrent := head
\tfor count := 0; count < k; count++ {
\t\tnext := current.Next
\t\tcurrent.Next = previous
\t\tprevious = current
\t\tcurrent = next
\t}
\thead.Next = reverseKGroup(node, k)
\treturn previous
}`,
      python: `from typing import Optional

class ListNode:
    def __init__(self, val: int = 0, next: Optional["ListNode"] = None):
        self.val = val
        self.next = next

def reverseKGroup(head: Optional[ListNode], k: int) -> Optional[ListNode]:
    if head is None or k <= 1:
        return head
    node = head
    for _ in range(k):
        if node is None:
            return head
        node = node.next
    previous = None
    current = head
    for _ in range(k):
        next_node = current.next
        current.next = previous
        previous = current
        current = next_node
    head.next = reverseKGroup(node, k)
    return previous`,
      java: `class Solution {
    static class ListNode {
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

    public ListNode reverseKGroup(ListNode head, int k) {
        if (head == null || k <= 1) {
            return head;
        }
        ListNode node = head;
        for (int count = 0; count < k; count++) {
            if (node == null) {
                return head;
            }
            node = node.next;
        }
        ListNode previous = null;
        ListNode current = head;
        for (int count = 0; count < k; count++) {
            ListNode next = current.next;
            current.next = previous;
            previous = current;
            current = next;
        }
        head.next = reverseKGroup(node, k);
        return previous;
    }
}`,
    },
  ],
};
