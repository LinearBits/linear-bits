import type { AlternativeApproach } from './alternativeApproaches';

export const FINAL_CORE_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'max-subarray-sum-k': [
    {
      id: 'prefix-sum-window-query',
      label: 'Prefix-sum window query',
      goFile: 'prefix-sum-window-query.go',
      go: `func maxSubarraySumK(values []int, k int) int {
	if k <= 0 || k > len(values) {
		return 0
	}
	prefix := make([]int, len(values)+1)
	for index, value := range values {
		prefix[index+1] = prefix[index] + value
	}
	best := prefix[k]
	for end := k + 1; end <= len(values); end++ {
		windowSum := prefix[end] - prefix[end-k]
		if windowSum > best {
			best = windowSum
		}
	}
	return best
}`,
      python: `def max_subarray_sum_k(values: list[int], k: int) -> int:
    if k <= 0 or k > len(values):
        return 0
    prefix = [0]
    for value in values:
        prefix.append(prefix[-1] + value)
    best = prefix[k]
    for end in range(k + 1, len(values) + 1):
        best = max(best, prefix[end] - prefix[end - k])
    return best`,
      java: `class Solution {
    public int maxSubarraySumK(int[] values, int k) {
        if (k <= 0 || k > values.length) {
            return 0;
        }
        int[] prefix = new int[values.length + 1];
        for (int index = 0; index < values.length; index++) {
            prefix[index + 1] = prefix[index] + values[index];
        }
        int best = prefix[k];
        for (int end = k + 1; end <= values.length; end++) {
            best = Math.max(best, prefix[end] - prefix[end - k]);
        }
        return best;
    }
}`,
    },
  ],
  'longest-substring': [
    {
      id: 'duplicate-shrinking-set',
      label: 'Duplicate-shrinking set',
      goFile: 'duplicate-shrinking-set.go',
      go: `func lengthOfLongestSubstring(s string) int {
	window := make(map[byte]bool)
	left, best := 0, 0
	for right := 0; right < len(s); right++ {
		for window[s[right]] {
			delete(window, s[left])
			left++
		}
		window[s[right]] = true
		length := right - left + 1
		if length > best {
			best = length
		}
	}
	return best
}`,
      python: `def length_of_longest_substring(s: str) -> int:
    window = set()
    left = 0
    best = 0
    for right, character in enumerate(s):
        while character in window:
            window.remove(s[left])
            left += 1
        window.add(character)
        best = max(best, right - left + 1)
    return best`,
      java: `import java.util.*;

class Solution {
    public int lengthOfLongestSubstring(String s) {
        Set<Character> window = new HashSet<>();
        int left = 0;
        int best = 0;
        for (int right = 0; right < s.length(); right++) {
            char character = s.charAt(right);
            while (window.contains(character)) {
                window.remove(s.charAt(left++));
            }
            window.add(character);
            best = Math.max(best, right - left + 1);
        }
        return best;
    }
}`,
    },
  ],
  'reverse-linked-list': [
    {
      id: 'recursive-tail-reversal',
      label: 'Recursive tail reversal',
      goFile: 'recursive-tail-reversal.go',
      go: `type ListNode struct {
	Val  int
	Next *ListNode
}

func reverseList(head *ListNode) *ListNode {
	if head == nil || head.Next == nil {
		return head
	}
	newHead := reverseList(head.Next)
	head.Next.Next = head
	head.Next = nil
	return newHead
}`,
      python: `class ListNode:
    def __init__(self, val: int = 0, next=None):
        self.val = val
        self.next = next

def reverse_list(head: ListNode | None) -> ListNode | None:
    if head is None or head.next is None:
        return head
    new_head = reverse_list(head.next)
    head.next.next = head
    head.next = None
    return new_head`,
      java: `class Solution {
    static class ListNode {
        int val;
        ListNode next;
        ListNode(int val) {
            this.val = val;
        }
    }

    public ListNode reverseList(ListNode head) {
        if (head == null || head.next == null) {
            return head;
        }
        ListNode newHead = reverseList(head.next);
        head.next.next = head;
        head.next = null;
        return newHead;
    }
}`,
    },
  ],
  'linked-list-cycle': [
    {
      id: 'identity-visited-set',
      label: 'Identity visited set',
      goFile: 'identity-visited-set.go',
      go: `type ListNode struct {
	Val  int
	Next *ListNode
}

func hasCycle(head *ListNode) bool {
	visited := make(map[*ListNode]struct{})
	for node := head; node != nil; node = node.Next {
		if _, seen := visited[node]; seen {
			return true
		}
		visited[node] = struct{}{}
	}
	return false
}`,
      python: `class ListNode:
    def __init__(self, val: int = 0, next=None):
        self.val = val
        self.next = next

def has_cycle(head: ListNode | None) -> bool:
    visited = set()
    node = head
    while node is not None:
        if node in visited:
            return True
        visited.add(node)
        node = node.next
    return False`,
      java: `import java.util.*;

class Solution {
    static class ListNode {
        int val;
        ListNode next;
        ListNode(int val) {
            this.val = val;
        }
    }

    public boolean hasCycle(ListNode head) {
        Set<ListNode> visited = Collections.newSetFromMap(new IdentityHashMap<>());
        for (ListNode node = head; node != null; node = node.next) {
            if (!visited.add(node)) {
                return true;
            }
        }
        return false;
    }
}`,
    },
  ],
  'n-queens': [
    {
      id: 'bitmask-column-search',
      label: 'Bitmask column search',
      goFile: 'bitmask-column-search.go',
      go: `func solveNQueens(n int) ([]int, bool) {
	if n < 1 {
		return nil, false
	}
	queens := make([]int, n)
	full := (1 << n) - 1
	var place func(int, int, int, int) bool
	place = func(row, columns, descending, ascending int) bool {
		if row == n {
			return true
		}
		available := full & ^(columns | descending | ascending)
		for available != 0 {
			bit := available & -available
			available -= bit
			queens[row] = bitIndex(bit)
			if place(row+1, columns|bit, (descending|bit)<<1, (ascending|bit)>>1) {
				return true
			}
		}
		return false
	}
	if place(0, 0, 0, 0) {
		return queens, true
	}
	return nil, false
}

func bitIndex(bit int) int {
	index := 0
	for bit > 1 {
		bit >>= 1
		index++
	}
	return index
}`,
      python: `def solve_n_queens(n: int) -> tuple[list[int] | None, bool]:
    if n < 1:
        return None, False
    queens = [-1] * n
    full = (1 << n) - 1

    def place(row: int, columns: int, descending: int, ascending: int) -> bool:
        if row == n:
            return True
        available = full & ~(columns | descending | ascending)
        while available:
            bit = available & -available
            available -= bit
            queens[row] = bit.bit_length() - 1
            if place(
                row + 1,
                columns | bit,
                (descending | bit) << 1,
                (ascending | bit) >> 1,
            ):
                return True
        return False
    return (queens, True) if place(0, 0, 0, 0) else (None, False)`,
      java: `class Solution {
    static Object[] solveNQueens(int n) {
        if (n < 1) {
            return new Object[]{null, false};
        }
        int[] queens = new int[n];
        int full = (1 << n) - 1;
        if (place(0, n, full, 0, 0, 0, queens)) {
            return new Object[]{queens, true};
        }
        return new Object[]{null, false};
    }

    private static boolean place(
        int row,
        int n,
        int full,
        int columns,
        int descending,
        int ascending,
        int[] queens
    ) {
        if (row == n) {
            return true;
        }
        int available = full & ~(columns | descending | ascending);
        while (available != 0) {
            int bit = available & -available;
            available -= bit;
            queens[row] = Integer.numberOfTrailingZeros(bit);
            if (place(
                row + 1,
                n,
                full,
                columns | bit,
                (descending | bit) << 1,
                (ascending | bit) >> 1,
                queens
            )) {
                return true;
            }
        }
        return false;
    }
}`,
    },
  ],
};
