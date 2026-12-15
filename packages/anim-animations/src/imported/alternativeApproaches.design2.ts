import type { AlternativeApproach } from './alternativeApproaches';

export const DESIGN_EXTRA_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-design-design-tic-tac-toe': [
    {
      id: 'board-line-scan',
      label: 'Board line scan',
      goFile: 'board-line-scan.go',
      go: `type TicTacToe struct {
	board [][]int
	n     int
}

func Constructor(n int) TicTacToe {
	board := make([][]int, n)
	for row := range board {
		board[row] = make([]int, n)
	}
	return TicTacToe{board: board, n: n}
}

func (t *TicTacToe) Move(row int, col int, player int) int {
	t.board[row][col] = player
	rowWon := true
	colWon := true
	diagonalWon := true
	antiDiagonalWon := true
	for index := 0; index < t.n; index++ {
		rowWon = rowWon && t.board[row][index] == player
		colWon = colWon && t.board[index][col] == player
		diagonalWon = diagonalWon && t.board[index][index] == player
		antiDiagonalWon = antiDiagonalWon && t.board[index][t.n-1-index] == player
	}
	if rowWon || colWon || diagonalWon || antiDiagonalWon {
		return player
	}
	return 0
}
`,
      python: `class TicTacToe:
    def __init__(self, size: int):
        self.size = size
        self.board = [[0] * size for _ in range(size)]

    def move(self, row: int, column: int, player: int) -> int:
        self.board[row][column] = player
        row_won = all(self.board[row][index] == player for index in range(self.size))
        column_won = all(self.board[index][column] == player for index in range(self.size))
        diagonal_won = all(self.board[index][index] == player for index in range(self.size))
        anti_diagonal_won = all(
            self.board[index][self.size - 1 - index] == player for index in range(self.size)
        )
        return player if row_won or column_won or diagonal_won or anti_diagonal_won else 0
`,
      java: `class TicTacToe {
    private final int[][] board;
    private final int size;
    TicTacToe(int size) {
        this.size = size;
        this.board = new int[size][size];
    }

    int move(int row, int column, int player) {
        board[row][column] = player;
        boolean rowWon = true;
        boolean columnWon = true;
        boolean diagonalWon = true;
        boolean antiDiagonalWon = true;
        for (int index = 0; index < size; index++) {
            rowWon &= board[row][index] == player;
            columnWon &= board[index][column] == player;
            diagonalWon &= board[index][index] == player;
            antiDiagonalWon &= board[index][size - 1 - index] == player;
        }
        return rowWon || columnWon || diagonalWon || antiDiagonalWon ? player : 0;
    }
}
`,
    },
  ],
  'prep-design-dot-product-of-two-sparse-vectors': [
    {
      id: 'dense-vector-scan',
      label: 'Dense vector scan',
      goFile: 'dense-vector-scan.go',
      go: `type SparseVector struct {
	values []int
}

func Constructor(nums []int) SparseVector {
	return SparseVector{values: append([]int(nil), nums...)}
}

func (sv *SparseVector) DotProduct(vec SparseVector) int {
	length := len(sv.values)
	if len(vec.values) < length {
		length = len(vec.values)
	}
	total := 0
	for index := 0; index < length; index++ {
		total += sv.values[index] * vec.values[index]
	}
	return total
}
`,
      python: `class SparseVector:
    def __init__(self, nums: list[int]):
        self.values = list(nums)

    def dot_product(self, other) -> int:
        return sum(left * right for left, right in zip(self.values, other.values))
`,
      java: `import java.util.Arrays;

class SparseVector {
    private final int[] values;
    SparseVector(int[] nums) {
        values = Arrays.copyOf(nums, nums.length);
    }

    int dotProduct(SparseVector other) {
        int length = Math.min(values.length, other.values.length);
        int total = 0;
        for (int index = 0; index < length; index++) {
            total += values[index] * other.values[index];
        }
        return total;
    }
}
`,
    },
  ],
  'prep-design-rle-iterator': [
    {
      id: 'expanded-value-buffer',
      label: 'Expanded value buffer',
      goFile: 'expanded-value-buffer.go',
      go: `type RLEIterator struct {
	values []int
	index  int
}

func Constructor(encoding []int) RLEIterator {
	values := []int{}
	for index := 0; index+1 < len(encoding); index += 2 {
		for count := 0; count < encoding[index]; count++ {
			values = append(values, encoding[index+1])
		}
	}
	return RLEIterator{values: values}
}

func (it *RLEIterator) Next(n int) int {
	if n > len(it.values)-it.index {
		it.index = len(it.values)
		return -1
	}
	it.index += n
	return it.values[it.index-1]
}
`,
      python: `class RLEIterator:
    def __init__(self, encoding: list[int]):
        self.values = []
        for index in range(0, len(encoding), 2):
            self.values.extend([encoding[index + 1]] * encoding[index])
        self.index = 0

    def next(self, count: int) -> int:
        if count > len(self.values) - self.index:
            self.index = len(self.values)
            return -1
        self.index += count
        return self.values[self.index - 1]
`,
      java: `import java.util.ArrayList;
import java.util.List;

class RLEIterator {
    private final List<Integer> values = new ArrayList<>();
    private int index;
    RLEIterator(int[] encoding) {
        for (int position = 0; position + 1 < encoding.length; position += 2) {
            for (int count = 0; count < encoding[position]; count++) {
                values.add(encoding[position + 1]);
            }
        }
    }

    int next(int count) {
        if (count > values.size() - index) {
            index = values.size();
            return -1;
        }
        index += count;
        return values.get(index - 1);
    }
}
`,
    },
  ],
  'prep-design-lru-cache': [
    {
      id: 'timestamp-eviction-scan',
      label: 'Timestamp eviction scan',
      goFile: 'timestamp-eviction-scan.go',
      go: `type cacheEntry struct {
	value int
	used  int
}

type LRUCache struct {
	capacity int
	clock    int
	entries  map[int]cacheEntry
}

func Constructor(capacity int) LRUCache {
	return LRUCache{capacity: capacity, entries: map[int]cacheEntry{}}
}

func (c *LRUCache) Get(key int) int {
	entry, found := c.entries[key]
	if !found {
		return -1
	}
	c.clock++
	entry.used = c.clock
	c.entries[key] = entry
	return entry.value
}

func (c *LRUCache) Put(key int, value int) {
	if c.capacity == 0 {
		return
	}
	c.clock++
	if entry, found := c.entries[key]; found {
		entry.value = value
		entry.used = c.clock
		c.entries[key] = entry
		return
	}
	if len(c.entries) == c.capacity {
		oldestKey := 0
		oldestUse := c.clock
		for candidate, entry := range c.entries {
			if entry.used < oldestUse {
				oldestKey = candidate
				oldestUse = entry.used
			}
		}
		delete(c.entries, oldestKey)
	}
	c.entries[key] = cacheEntry{value: value, used: c.clock}
}
`,
      python: `class LRUCache:
    def __init__(self, capacity: int):
        self.capacity = capacity
        self.clock = 0
        self.entries: dict[int, tuple[int, int]] = {}

    def get(self, key: int) -> int:
        entry = self.entries.get(key)
        if entry is None:
            return -1
        self.clock += 1
        value, _ = entry
        self.entries[key] = (value, self.clock)
        return value

    def put(self, key: int, value: int) -> None:
        if self.capacity == 0:
            return
        self.clock += 1
        if key in self.entries:
            self.entries[key] = (value, self.clock)
            return
        if len(self.entries) == self.capacity:
            oldest_key = min(self.entries, key=lambda candidate: self.entries[candidate][1])
            del self.entries[oldest_key]
        self.entries[key] = (value, self.clock)
`,
      java: `import java.util.HashMap;
import java.util.Map;

class LRUCache {
    private static final class Entry {
        int value;
        long used;
        Entry(int value, long used) {
            this.value = value;
            this.used = used;
        }
    }

    private final int capacity;
    private final Map<Integer, Entry> entries = new HashMap<>();
    private long clock;
    LRUCache(int capacity) {
        this.capacity = capacity;
    }

    int get(int key) {
        Entry entry = entries.get(key);
        if (entry == null) {
            return -1;
        }
        entry.used = ++clock;
        return entry.value;
    }

    void put(int key, int value) {
        if (capacity == 0) {
            return;
        }
        Entry existing = entries.get(key);
        if (existing != null) {
            existing.value = value;
            existing.used = ++clock;
            return;
        }
        if (entries.size() == capacity) {
            int oldestKey = -1;
            long oldestUse = Long.MAX_VALUE;
            for (Map.Entry<Integer, Entry> candidate : entries.entrySet()) {
                if (candidate.getValue().used < oldestUse) {
                    oldestKey = candidate.getKey();
                    oldestUse = candidate.getValue().used;
                }
            }
            entries.remove(oldestKey);
        }
        entries.put(key, new Entry(value, ++clock));
    }
}
`,
    },
  ],
  'prep-design-snapshot-array': [
    {
      id: 'full-state-snapshots',
      label: 'Full-state snapshots',
      goFile: 'full-state-snapshots.go',
      go: `type SnapshotArray struct {
	values    []int
	snapshots [][]int
}

func Constructor(length int) SnapshotArray {
	return SnapshotArray{values: make([]int, length)}
}

func (s *SnapshotArray) Set(index int, val int) {
	s.values[index] = val
}

func (s *SnapshotArray) Snap() int {
	snapshot := append([]int(nil), s.values...)
	s.snapshots = append(s.snapshots, snapshot)
	return len(s.snapshots) - 1
}

func (s *SnapshotArray) Get(index int, snapId int) int {
	return s.snapshots[snapId][index]
}
`,
      python: `class SnapshotArray:
    def __init__(self, length: int):
        self.values = [0] * length
        self.snapshots: list[list[int]] = []

    def set(self, index: int, value: int) -> None:
        self.values[index] = value

    def snap(self) -> int:
        self.snapshots.append(self.values.copy())
        return len(self.snapshots) - 1

    def get(self, index: int, snap_id: int) -> int:
        return self.snapshots[snap_id][index]
`,
      java: `import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

class SnapshotArray {
    private final int[] values;
    private final List<int[]> snapshots = new ArrayList<>();
    SnapshotArray(int length) {
        values = new int[length];
    }

    void set(int index, int value) {
        values[index] = value;
    }

    int snap() {
        snapshots.add(Arrays.copyOf(values, values.length));
        return snapshots.size() - 1;
    }

    int get(int index, int snapId) {
        return snapshots.get(snapId)[index];
    }
}
`,
    },
  ],
  'prep-streams-io-merge-k-sorted-streams-in-one': [
    {
      id: 'pairwise-divide-and-conquer',
      label: 'Pairwise divide and conquer',
      goFile: 'pairwise-divide-and-conquer.go',
      go: `func mergeTwoStreams(left []int, right []int) []int {
	merged := make([]int, 0, len(left)+len(right))
	leftIndex := 0
	rightIndex := 0
	for leftIndex < len(left) && rightIndex < len(right) {
		if left[leftIndex] <= right[rightIndex] {
			merged = append(merged, left[leftIndex])
			leftIndex++
		} else {
			merged = append(merged, right[rightIndex])
			rightIndex++
		}
	}
	merged = append(merged, left[leftIndex:]...)
	merged = append(merged, right[rightIndex:]...)
	return merged
}

func mergeKSortedStreamsInOne(streams [][]int) []int {
	if len(streams) == 0 {
		return []int{}
	}
	current := streams
	for len(current) > 1 {
		next := make([][]int, 0, (len(current)+1)/2)
		for index := 0; index < len(current); index += 2 {
			if index+1 == len(current) {
				next = append(next, current[index])
			} else {
				next = append(next, mergeTwoStreams(current[index], current[index+1]))
			}
		}
		current = next
	}
	return current[0]
}
`,
      python: `def _merge_two_streams(left: list[int], right: list[int]) -> list[int]:
    merged = []
    left_index = 0
    right_index = 0
    while left_index < len(left) and right_index < len(right):
        if left[left_index] <= right[right_index]:
            merged.append(left[left_index])
            left_index += 1
        else:
            merged.append(right[right_index])
            right_index += 1
    merged.extend(left[left_index:])
    merged.extend(right[right_index:])
    return merged

def merge_k_sorted_streams(streams: list[list[int]]) -> list[int]:
    if not streams:
        return []
    current = [list(stream) for stream in streams]
    while len(current) > 1:
        next_round = []
        for index in range(0, len(current), 2):
            if index + 1 == len(current):
                next_round.append(current[index])
            else:
                next_round.append(_merge_two_streams(current[index], current[index + 1]))
        current = next_round
    return current[0]
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    List<Integer> mergeKSortedStreams(List<List<Integer>> streams) {
        if (streams.isEmpty()) {
            return new ArrayList<>();
        }
        List<List<Integer>> current = new ArrayList<>();
        for (List<Integer> stream : streams) {
            current.add(new ArrayList<>(stream));
        }
        while (current.size() > 1) {
            List<List<Integer>> next = new ArrayList<>();
            for (int index = 0; index < current.size(); index += 2) {
                if (index + 1 == current.size()) {
                    next.add(current.get(index));
                } else {
                    next.add(mergeTwoStreams(current.get(index), current.get(index + 1)));
                }
            }
            current = next;
        }
        return current.get(0);
    }

    private List<Integer> mergeTwoStreams(List<Integer> left, List<Integer> right) {
        List<Integer> merged = new ArrayList<>(left.size() + right.size());
        int leftIndex = 0;
        int rightIndex = 0;
        while (leftIndex < left.size() && rightIndex < right.size()) {
            if (left.get(leftIndex) <= right.get(rightIndex)) {
                merged.add(left.get(leftIndex++));
            } else {
                merged.add(right.get(rightIndex++));
            }
        }
        while (leftIndex < left.size()) {
            merged.add(left.get(leftIndex++));
        }
        while (rightIndex < right.size()) {
            merged.add(right.get(rightIndex++));
        }
        return merged;
    }
}
`,
    },
  ],
};
