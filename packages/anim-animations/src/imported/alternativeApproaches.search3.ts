import type { AlternativeApproach } from './alternativeApproaches';

export const SEARCH_THIRD_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'imp-52-missing-number': [
    {
      id: 'consecutive-range-xor',
      label: 'Consecutive-range XOR',
      goFile: 'consecutive-range-xor.go',
      go: `func findMissingInConsecNums(a []int) int {
	missing := len(a)
	for index, value := range a {
		missing ^= index ^ value
	}
	return missing
}
`,
      python: `from typing import List

def find_missing_in_consec_nums(values: List[int]) -> int:
    missing = len(values)
    for index, value in enumerate(values):
        missing ^= index ^ value
    return missing
`,
      java: `class Solution {
    public int findMissingInConsecNums(int[] values) {
        int missing = values.length;
        for (int index = 0; index < values.length; index++) {
            missing ^= index ^ values[index];
        }
        return missing;
    }
}
`,
    },
  ],
  'imp-53-find-first-and-last-position-of-element-in-sorte': [
    {
      id: 'match-then-expand',
      label: 'Match then expand',
      goFile: 'match-then-expand.go',
      go: `func searchRange(nums []int, target int) []int {
	low, high := 0, len(nums)-1
	match := -1
	for low <= high {
		middle := low + (high-low)/2
		if nums[middle] == target {
			match = middle
			break
		}
		if nums[middle] < target {
			low = middle + 1
		} else {
			high = middle - 1
		}
	}
	if match == -1 {
		return []int{-1, -1}
	}
	left, right := match, match
	for left > 0 && nums[left-1] == target {
		left--
	}
	for right+1 < len(nums) && nums[right+1] == target {
		right++
	}
	return []int{left, right}
}
`,
      python: `from typing import List

def search_range(nums: List[int], target: int) -> List[int]:
    low = 0
    high = len(nums) - 1
    match = -1
    while low <= high:
        middle = low + (high - low) // 2
        if nums[middle] == target:
            match = middle
            break
        if nums[middle] < target:
            low = middle + 1
        else:
            high = middle - 1
    if match == -1:
        return [-1, -1]
    left = match
    right = match
    while left > 0 and nums[left - 1] == target:
        left -= 1
    while right + 1 < len(nums) and nums[right + 1] == target:
        right += 1
    return [left, right]
`,
      java: `class Solution {
    public int[] searchRange(int[] nums, int target) {
        int low = 0;
        int high = nums.length - 1;
        int match = -1;
        while (low <= high) {
            int middle = low + (high - low) / 2;
            if (nums[middle] == target) {
                match = middle;
                break;
            }
            if (nums[middle] < target) {
                low = middle + 1;
            } else {
                high = middle - 1;
            }
        }
        if (match == -1) {
            return new int[]{-1, -1};
        }
        int left = match;
        int right = match;
        while (left > 0 && nums[left - 1] == target) {
            left--;
        }
        while (right + 1 < nums.length && nums[right + 1] == target) {
            right++;
        }
        return new int[]{left, right};
    }
}
`,
    },
  ],
  'imp-54-find-peak-element': [
    {
      id: 'linear-local-maximum-scan',
      label: 'Linear local-maximum scan',
      goFile: 'linear-local-maximum-scan.go',
      go: `func findPeakElement(nums []int) int {
	for index, value := range nums {
		greaterThanLeft := index == 0 || value > nums[index-1]
		greaterThanRight := index == len(nums)-1 || value > nums[index+1]
		if greaterThanLeft && greaterThanRight {
			return index
		}
	}
	return -1
}
`,
      python: `from typing import List

def find_peak_element(nums: List[int]) -> int:
    for index, value in enumerate(nums):
        greater_than_left = index == 0 or value > nums[index - 1]
        greater_than_right = index == len(nums) - 1 or value > nums[index + 1]
        if greater_than_left and greater_than_right:
            return index
    return -1
`,
      java: `class Solution {
    public int findPeakElement(int[] nums) {
        for (int index = 0; index < nums.length; index++) {
            boolean greaterThanLeft = index == 0 || nums[index] > nums[index - 1];
            boolean greaterThanRight = index == nums.length - 1 || nums[index] > nums[index + 1];
            if (greaterThanLeft && greaterThanRight) {
                return index;
            }
        }
        return -1;
    }
}
`,
    },
  ],
  'imp-55-leftmost-column-with-at-least-a-one': [
    {
      id: 'per-row-first-one-binary-search',
      label: 'Per-row first-one binary search',
      goFile: 'per-row-first-one-binary-search.go',
      go: `type BinaryMatrix struct {
	grid [][]int
}

func (b BinaryMatrix) Get(row int, col int) int {
	return b.grid[row][col]
}

func (b BinaryMatrix) Dimensions() []int {
	return []int{len(b.grid), len(b.grid[0])}
}

func leftMostColumnWithOne(matrix BinaryMatrix) int {
	dimensions := matrix.Dimensions()
	rows, columns := dimensions[0], dimensions[1]
	answer := columns
	for row := 0; row < rows; row++ {
		low, high := 0, columns-1
		firstOne := columns
		for low <= high {
			middle := low + (high-low)/2
			if matrix.Get(row, middle) == 1 {
				firstOne = middle
				high = middle - 1
			} else {
				low = middle + 1
			}
		}
		if firstOne < answer {
			answer = firstOne
		}
	}
	if answer == columns {
		return -1
	}
	return answer
}
`,
      python: `from typing import List

class BinaryMatrix:
    def __init__(self, grid: List[List[int]]):
        self.grid = grid

    def get(self, row: int, column: int) -> int:
        return self.grid[row][column]

    def dimensions(self) -> List[int]:
        return [len(self.grid), len(self.grid[0])]

def left_most_column_with_one(matrix: BinaryMatrix) -> int:
    rows, columns = matrix.dimensions()
    answer = columns
    for row in range(rows):
        low = 0
        high = columns - 1
        first_one = columns
        while low <= high:
            middle = low + (high - low) // 2
            if matrix.get(row, middle) == 1:
                first_one = middle
                high = middle - 1
            else:
                low = middle + 1
        answer = min(answer, first_one)
    return -1 if answer == columns else answer
`,
      java: `class Solution {
    static class BinaryMatrix {
        private final int[][] grid;
        BinaryMatrix(int[][] grid) {
            this.grid = grid;
        }

        int get(int row, int column) {
            return grid[row][column];
        }

        int[] dimensions() {
            return new int[]{grid.length, grid[0].length};
        }
    }

    public int leftMostColumnWithOne(BinaryMatrix matrix) {
        int[] dimensions = matrix.dimensions();
        int rows = dimensions[0];
        int columns = dimensions[1];
        int answer = columns;
        for (int row = 0; row < rows; row++) {
            int low = 0;
            int high = columns - 1;
            int firstOne = columns;
            while (low <= high) {
                int middle = low + (high - low) / 2;
                if (matrix.get(row, middle) == 1) {
                    firstOne = middle;
                    high = middle - 1;
                } else {
                    low = middle + 1;
                }
            }
            answer = Math.min(answer, firstOne);
        }
        return answer == columns ? -1 : answer;
    }
}
`,
    },
  ],
  'imp-56-squares-of-a-sorted-array': [
    {
      id: 'square-then-sort',
      label: 'Square then sort',
      goFile: 'square-then-sort.go',
      go: `import "sort"

func sortSquares(a []int) []int {
	squares := make([]int, len(a))
	for index, value := range a {
		squares[index] = value * value
	}
	sort.Ints(squares)
	return squares
}
`,
      python: `from typing import List

def sort_squares(values: List[int]) -> List[int]:
    return sorted(value * value for value in values)
`,
      java: `import java.util.Arrays;

class Solution {
    public int[] sortSquares(int[] values) {
        int[] squares = new int[values.length];
        for (int index = 0; index < values.length; index++) {
            squares[index] = values[index] * values[index];
        }
        Arrays.sort(squares);
        return squares;
    }
}
`,
    },
  ],
  'imp-57-check-if-an-original-string-exists-given-two-enc': [
    {
      id: 'breadth-first-encoded-state-search',
      label: 'Breadth-first encoded-state search',
      goFile: 'breadth-first-encoded-state-search.go',
      go: `type encodedState struct {
	firstIndex  int
	secondIndex int
	difference  int
}

func possiblyEquals(s1 string, s2 string) bool {
	queue := []encodedState{{}}
	seen := map[encodedState]bool{{}: true}
	enqueue := func(state encodedState) {
		if !seen[state] {
			seen[state] = true
			queue = append(queue, state)
		}
	}
	for head := 0; head < len(queue); head++ {
		state := queue[head]
		if state.firstIndex == len(s1) && state.secondIndex == len(s2) {
			if state.difference == 0 {
				return true
			}
			continue
		}
		if state.firstIndex < len(s1) && s1[state.firstIndex] >= '0' && s1[state.firstIndex] <= '9' {
			value := 0
			for index := state.firstIndex; index < len(s1) && s1[index] >= '0' && s1[index] <= '9'; index++ {
				value = value*10 + int(s1[index]-'0')
				enqueue(encodedState{index + 1, state.secondIndex, state.difference + value})
			}
		}
		if state.secondIndex < len(s2) && s2[state.secondIndex] >= '0' && s2[state.secondIndex] <= '9' {
			value := 0
			for index := state.secondIndex; index < len(s2) && s2[index] >= '0' && s2[index] <= '9'; index++ {
				value = value*10 + int(s2[index]-'0')
				enqueue(encodedState{state.firstIndex, index + 1, state.difference - value})
			}
		}
		if state.difference > 0 && state.secondIndex < len(s2) && s2[state.secondIndex] >= 'a' && s2[state.secondIndex] <= 'z' {
			enqueue(encodedState{state.firstIndex, state.secondIndex + 1, state.difference - 1})
		}
		if state.difference < 0 && state.firstIndex < len(s1) && s1[state.firstIndex] >= 'a' && s1[state.firstIndex] <= 'z' {
			enqueue(encodedState{state.firstIndex + 1, state.secondIndex, state.difference + 1})
		}
		if state.difference == 0 && state.firstIndex < len(s1) && state.secondIndex < len(s2) &&
			s1[state.firstIndex] >= 'a' && s1[state.firstIndex] <= 'z' &&
			s2[state.secondIndex] >= 'a' && s2[state.secondIndex] <= 'z' &&
			s1[state.firstIndex] == s2[state.secondIndex] {
			enqueue(encodedState{state.firstIndex + 1, state.secondIndex + 1, 0})
		}
	}
	return false
}
`,
      python: `from collections import deque

def possibly_equals(s1: str, s2: str) -> bool:
    queue = deque([(0, 0, 0)])
    seen = {(0, 0, 0)}

    def enqueue(first_index: int, second_index: int, difference: int) -> None:
        state = (first_index, second_index, difference)
        if state not in seen:
            seen.add(state)
            queue.append(state)
    while queue:
        first_index, second_index, difference = queue.popleft()
        if first_index == len(s1) and second_index == len(s2):
            if difference == 0:
                return True
            continue
        if first_index < len(s1) and s1[first_index].isdigit():
            value = 0
            for index in range(first_index, len(s1)):
                if not s1[index].isdigit():
                    break
                value = value * 10 + int(s1[index])
                enqueue(index + 1, second_index, difference + value)
        if second_index < len(s2) and s2[second_index].isdigit():
            value = 0
            for index in range(second_index, len(s2)):
                if not s2[index].isdigit():
                    break
                value = value * 10 + int(s2[index])
                enqueue(first_index, index + 1, difference - value)
        if difference > 0 and second_index < len(s2) and s2[second_index].isalpha():
            enqueue(first_index, second_index + 1, difference - 1)
        if difference < 0 and first_index < len(s1) and s1[first_index].isalpha():
            enqueue(first_index + 1, second_index, difference + 1)
        if (
            difference == 0
            and first_index < len(s1)
            and second_index < len(s2)
            and s1[first_index].isalpha()
            and s2[second_index].isalpha()
            and s1[first_index] == s2[second_index]
        ):
            enqueue(first_index + 1, second_index + 1, 0)
    return False
`,
      java: `import java.util.ArrayDeque;
import java.util.HashSet;
import java.util.Set;

class Solution {
    private static final class State {
        final int firstIndex;
        final int secondIndex;
        final int difference;
        State(int firstIndex, int secondIndex, int difference) {
            this.firstIndex = firstIndex;
            this.secondIndex = secondIndex;
            this.difference = difference;
        }
    }

    public boolean possiblyEquals(String first, String second) {
        ArrayDeque<State> queue = new ArrayDeque<>();
        Set<String> seen = new HashSet<>();
        enqueue(queue, seen, new State(0, 0, 0));
        while (!queue.isEmpty()) {
            State state = queue.removeFirst();
            if (state.firstIndex == first.length() && state.secondIndex == second.length()) {
                if (state.difference == 0) {
                    return true;
                }
                continue;
            }
            if (state.firstIndex < first.length() && Character.isDigit(first.charAt(state.firstIndex))) {
                int value = 0;
                for (int index = state.firstIndex; index < first.length() && Character.isDigit(first.charAt(index)); index++) {
                    value = value * 10 + first.charAt(index) - '0';
                    enqueue(queue, seen, new State(index + 1, state.secondIndex, state.difference + value));
                }
            }
            if (state.secondIndex < second.length() && Character.isDigit(second.charAt(state.secondIndex))) {
                int value = 0;
                for (int index = state.secondIndex; index < second.length() && Character.isDigit(second.charAt(index)); index++) {
                    value = value * 10 + second.charAt(index) - '0';
                    enqueue(queue, seen, new State(state.firstIndex, index + 1, state.difference - value));
                }
            }
            if (
                state.difference > 0
                    && state.secondIndex < second.length()
                    && Character.isLetter(second.charAt(state.secondIndex))
            ) {
                enqueue(queue, seen, new State(state.firstIndex, state.secondIndex + 1, state.difference - 1));
            }
            if (
                state.difference < 0
                    && state.firstIndex < first.length()
                    && Character.isLetter(first.charAt(state.firstIndex))
            ) {
                enqueue(queue, seen, new State(state.firstIndex + 1, state.secondIndex, state.difference + 1));
            }
            if (
                state.difference == 0
                    && state.firstIndex < first.length()
                    && state.secondIndex < second.length()
                    && Character.isLetter(first.charAt(state.firstIndex))
                    && Character.isLetter(second.charAt(state.secondIndex))
                    && first.charAt(state.firstIndex) == second.charAt(state.secondIndex)
            ) {
                enqueue(queue, seen, new State(state.firstIndex + 1, state.secondIndex + 1, 0));
            }
        }
        return false;
    }

    private void enqueue(ArrayDeque<State> queue, Set<String> seen, State state) {
        String key = state.firstIndex + ":" + state.secondIndex + ":" + state.difference;
        if (seen.add(key)) {
            queue.addLast(state);
        }
    }
}
`,
    },
  ],
};
