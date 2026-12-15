import type { AlternativeApproach } from './alternativeApproaches';

export const BACKTRACKING_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-hash-maps-find-kth-largest': [
    {
      id: 'bounded-min-heap',
      label: 'Bounded min-heap',
      goFile: 'min-heap.go',
      go: `import "container/heap"

type kthLargestMinHeap []int

func (values kthLargestMinHeap) Len() int {
	return len(values)
}

func (values kthLargestMinHeap) Less(left, right int) bool {
	return values[left] < values[right]
}

func (values kthLargestMinHeap) Swap(left, right int) {
	values[left], values[right] = values[right], values[left]
}

func (values *kthLargestMinHeap) Push(value any) {
	*values = append(*values, value.(int))
}

func (values *kthLargestMinHeap) Pop() any {
	old := *values
	last := len(old) - 1
	value := old[last]
	*values = old[:last]
	return value
}

func findKthLargest(a []int, k int) int {
	values := &kthLargestMinHeap{}
	heap.Init(values)
	for _, value := range a {
		heap.Push(values, value)
		if values.Len() > k {
			heap.Pop(values)
		}
	}
	return (*values)[0]
}
`,
      python: `import heapq
from typing import List

def find_kth_largest(values: List[int], k: int) -> int:
    heap: List[int] = []
    for value in values:
        heapq.heappush(heap, value)
        if len(heap) > k:
            heapq.heappop(heap)
    return heap[0]
`,
      java: `import java.util.PriorityQueue;

class Solution {
    static long findKthLargest(long[] values, int k) {
        PriorityQueue<Long> heap = new PriorityQueue<>();
        for (long value : values) {
            heap.offer(value);
            if (heap.size() > k) {
                heap.poll();
            }
        }
        return heap.peek();
    }
}
`,
    },
  ],
  'prep-math-power-x-of-y': [
    {
      id: 'linear-recursive-multiplication',
      label: 'Linear recursive multiplication',
      goFile: 'recursive-multiplication.go',
      go: `func powerXOfY(base int, exp int) int {
	if exp < 0 {
		return 0
	}
	if exp == 0 {
		return 1
	}
	return base * powerXOfY(base, exp-1)
}
`,
      python: `def powerXOfY(base: int, exp: int) -> int:
    if exp < 0:
        return 0
    if exp == 0:
        return 1
    return base * powerXOfY(base, exp - 1)
`,
      java: `class Solution {
    public long powerXOfY(long base, long exp) {
        if (exp < 0) {
            return 0;
        }
        if (exp == 0) {
            return 1;
        }
        return base * powerXOfY(base, exp - 1);
    }
}
`,
    },
  ],
  'prep-math-square-root': [
    {
      id: 'integer-newton-iteration',
      label: 'Integer Newton iteration',
      goFile: 'newton.go',
      go: `func squareRoot(x int) int {
	if x < 2 {
		return x
	}
	current := x
	for {
		next := x/current + (current-x/current)/2
		if next >= current {
			return current
		}
		current = next
	}
}
`,
      python: `def square_root(x: int) -> int:
    if x < 2:
        return x
    current = x
    while True:
        next_value = x // current + (current - x // current) // 2
        if next_value >= current:
            return current
        current = next_value
`,
      java: `class Solution {
    long squareRoot(long x) {
        if (x < 2) {
            return x;
        }
        long current = x;
        while (true) {
            long next = x / current + (current - x / current) / 2;
            if (next >= current) {
                return current;
            }
            current = next;
        }
    }
}
`,
    },
  ],
  'prep-matrices-search-in-sorted-matrix': [
    {
      id: 'per-row-binary-search',
      label: 'Per-row binary search',
      goFile: 'per-row-binary-search.go',
      go: `func searchInSortedMatrix(mat [][]int, key int) [2]int {
	for rowIndex, row := range mat {
		if len(row) == 0 || key < row[0] || key > row[len(row)-1] {
			continue
		}
		left, right := 0, len(row)-1
		for left <= right {
			middle := left + (right-left)/2
			if row[middle] == key {
				return [2]int{rowIndex, middle}
			}
			if row[middle] < key {
				left = middle + 1
			} else {
				right = middle - 1
			}
		}
	}
	return [2]int{-1, -1}
}
`,
      python: `from typing import List, Tuple

def search_in_sorted_matrix(mat: List[List[int]], key: int) -> Tuple[int, int]:
    for row_index, row in enumerate(mat):
        if not row or key < row[0] or key > row[-1]:
            continue
        left, right = 0, len(row) - 1
        while left <= right:
            middle = left + (right - left) // 2
            if row[middle] == key:
                return (row_index, middle)
            if row[middle] < key:
                left = middle + 1
            else:
                right = middle - 1
    return (-1, -1)
`,
      java: `class Solution {
    long[] searchInSortedMatrix(long[][] mat, long key) {
        for (int rowIndex = 0; rowIndex < mat.length; rowIndex++) {
            long[] row = mat[rowIndex];
            if (row.length == 0 || key < row[0] || key > row[row.length - 1]) {
                continue;
            }
            int left = 0, right = row.length - 1;
            while (left <= right) {
                int middle = left + (right - left) / 2;
                if (row[middle] == key) {
                    return new long[]{rowIndex, middle};
                }
                if (row[middle] < key) {
                    left = middle + 1;
                } else {
                    right = middle - 1;
                }
            }
        }
        return new long[]{-1, -1};
    }
}
`,
    },
  ],
  'prep-matrices-search-a-2d-matrix-ii': [
    {
      id: 'row-wise-binary-search',
      label: 'Row-wise binary search',
      goFile: 'row-binary-search.go',
      go: `func searchMatrix(matrix [][]int, target int) bool {
	for _, row := range matrix {
		if len(row) == 0 || target < row[0] || target > row[len(row)-1] {
			continue
		}
		left, right := 0, len(row)-1
		for left <= right {
			middle := left + (right-left)/2
			if row[middle] == target {
				return true
			}
			if row[middle] < target {
				left = middle + 1
			} else {
				right = middle - 1
			}
		}
	}
	return false
}
`,
      python: `from typing import List

def searchMatrix(matrix: List[List[int]], target: int) -> bool:
    for row in matrix:
        if not row or target < row[0] or target > row[-1]:
            continue
        left, right = 0, len(row) - 1
        while left <= right:
            middle = left + (right - left) // 2
            if row[middle] == target:
                return True
            if row[middle] < target:
                left = middle + 1
            else:
                right = middle - 1
    return False
`,
      java: `class Solution {
    boolean searchMatrix(int[][] matrix, int target) {
        for (int[] row : matrix) {
            if (row.length == 0 || target < row[0] || target > row[row.length - 1]) {
                continue;
            }
            int left = 0, right = row.length - 1;
            while (left <= right) {
                int middle = left + (right - left) / 2;
                if (row[middle] == target) {
                    return true;
                }
                if (row[middle] < target) {
                    left = middle + 1;
                } else {
                    right = middle - 1;
                }
            }
        }
        return false;
    }
}
`,
    },
  ],
  'prep-matrices-word-search-on-board': [
    {
      id: 'iterative-backtracking-stack',
      label: 'Iterative backtracking stack',
      goFile: 'iterative-backtracking.go',
      go: `type wordSearchFrame struct {
	row           int
	col           int
	index         int
	nextDirection int
}

func wordSearchOnBoard(board [][]byte, word string) bool {
	if len(word) == 0 {
		return true
	}
	if len(board) == 0 || len(board[0]) == 0 {
		return false
	}
	rows, columns := len(board), len(board[0])
	directions := [4][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}}
	visited := make([][]bool, rows)
	for row := range visited {
		visited[row] = make([]bool, columns)
	}
	for startRow := 0; startRow < rows; startRow++ {
		for startCol := 0; startCol < columns; startCol++ {
			if board[startRow][startCol] != word[0] {
				continue
			}
			visited[startRow][startCol] = true
			stack := []wordSearchFrame{{row: startRow, col: startCol, index: 0}}
			for len(stack) > 0 {
				top := &stack[len(stack)-1]
				if top.index == len(word)-1 {
					return true
				}
				if top.nextDirection == len(directions) {
					visited[top.row][top.col] = false
					stack = stack[:len(stack)-1]
					continue
				}
				direction := directions[top.nextDirection]
				top.nextDirection++
				nextRow, nextCol := top.row+direction[0], top.col+direction[1]
				nextIndex := top.index + 1
				if nextRow < 0 || nextRow >= rows || nextCol < 0 || nextCol >= columns || visited[nextRow][nextCol] || board[nextRow][nextCol] != word[nextIndex] {
					continue
				}
				visited[nextRow][nextCol] = true
				stack = append(stack, wordSearchFrame{row: nextRow, col: nextCol, index: nextIndex})
			}
		}
	}
	return false
}
`,
      python: `from typing import List

def word_search_on_board(board: List[bytes], word: bytes) -> bool:
    if not word:
        return True
    if not board or not board[0]:
        return False
    rows, columns = len(board), len(board[0])
    directions = ((0, 1), (1, 0), (0, -1), (-1, 0))
    visited = [[False] * columns for _ in range(rows)]
    for start_row in range(rows):
        for start_column in range(columns):
            if board[start_row][start_column] != word[0]:
                continue
            visited[start_row][start_column] = True
            stack = [[start_row, start_column, 0, 0]]
            while stack:
                row, column, index, next_direction = stack[-1]
                if index == len(word) - 1:
                    return True
                if next_direction == len(directions):
                    visited[row][column] = False
                    stack.pop()
                    continue
                stack[-1][3] += 1
                row_delta, column_delta = directions[next_direction]
                next_row, next_column = row + row_delta, column + column_delta
                next_index = index + 1
                if (
                    next_row < 0
                    or next_row >= rows
                    or next_column < 0
                    or next_column >= columns
                    or visited[next_row][next_column]
                    or board[next_row][next_column] != word[next_index]
                ):
                    continue
                visited[next_row][next_column] = True
                stack.append([next_row, next_column, next_index, 0])
    return False
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    static class Frame {
        int row;
        int column;
        int index;
        int nextDirection;
        Frame(int row, int column, int index) {
            this.row = row;
            this.column = column;
            this.index = index;
        }
    }

    public boolean wordSearchOnBoard(byte[][] board, byte[] word) {
        if (word.length == 0) {
            return true;
        }
        if (board.length == 0 || board[0].length == 0) {
            return false;
        }
        int rows = board.length, columns = board[0].length;
        int[][] directions = {{0, 1}, {1, 0}, {0, -1}, {-1, 0}};
        boolean[][] visited = new boolean[rows][columns];
        for (int startRow = 0; startRow < rows; startRow++) {
            for (int startColumn = 0; startColumn < columns; startColumn++) {
                if (board[startRow][startColumn] != word[0]) {
                    continue;
                }
                visited[startRow][startColumn] = true;
                List<Frame> stack = new ArrayList<>();
                stack.add(new Frame(startRow, startColumn, 0));
                while (!stack.isEmpty()) {
                    Frame top = stack.get(stack.size() - 1);
                    if (top.index == word.length - 1) {
                        return true;
                    }
                    if (top.nextDirection == directions.length) {
                        visited[top.row][top.column] = false;
                        stack.remove(stack.size() - 1);
                        continue;
                    }
                    int[] direction = directions[top.nextDirection++];
                    int nextRow = top.row + direction[0];
                    int nextColumn = top.column + direction[1];
                    int nextIndex = top.index + 1;
                    if (
                        nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns
                        || visited[nextRow][nextColumn] || board[nextRow][nextColumn] != word[nextIndex]
                    ) {
                        continue;
                    }
                    visited[nextRow][nextColumn] = true;
                    stack.add(new Frame(nextRow, nextColumn, nextIndex));
                }
            }
        }
        return false;
    }
}
`,
    },
  ],
};
