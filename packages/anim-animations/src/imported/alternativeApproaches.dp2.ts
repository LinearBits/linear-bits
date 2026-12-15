import type { AlternativeApproach } from './alternativeApproaches';

export const DP_EXTRA_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'imp-60-coin-change-ii': [
    {
      id: 'top-down-coin-index-memo',
      label: 'Top-down coin-index memo',
      goFile: 'top-down-coin-index.go',
      go: `func makeChange(n int, coins []int) int64 {
	if n < 0 {
		return 0
	}
	if n == 0 {
		return 1
	}
	if len(coins) == 0 {
		return 0
	}
	memo := make(map[[2]int]int64)
	var count func(index, remaining int) int64
	count = func(index, remaining int) int64 {
		if remaining == 0 {
			return 1
		}
		if remaining < 0 || index == len(coins) {
			return 0
		}
		key := [2]int{index, remaining}
		if cached, ok := memo[key]; ok {
			return cached
		}
		memo[key] = count(index+1, remaining) + count(index, remaining-coins[index])
		return memo[key]
	}
	return count(0, n)
}
`,
      python: `from typing import Dict, List, Tuple

def make_change(n: int, coins: List[int]) -> int:
    if n < 0:
        return 0
    if n == 0:
        return 1
    if not coins:
        return 0
    memo: Dict[Tuple[int, int], int] = {}

    def count(index: int, remaining: int) -> int:
        if remaining == 0:
            return 1
        if remaining < 0 or index == len(coins):
            return 0
        key = (index, remaining)
        if key not in memo:
            memo[key] = count(index + 1, remaining) + count(index, remaining - coins[index])
        return memo[key]
    return count(0, n)
`,
      java: `import java.util.Arrays;

class Solution {
    public long makeChange(int n, int[] coins) {
        if (n < 0) {
            return 0;
        }
        if (n == 0) {
            return 1;
        }
        if (coins.length == 0) {
            return 0;
        }
        long[][] memo = new long[coins.length][n + 1];
        for (long[] row : memo) {
            Arrays.fill(row, -1L);
        }
        return countWays(0, n, coins, memo);
    }

    private long countWays(int index, int remaining, int[] coins, long[][] memo) {
        if (remaining == 0) {
            return 1;
        }
        if (remaining < 0 || index == coins.length) {
            return 0;
        }
        if (memo[index][remaining] != -1L) {
            return memo[index][remaining];
        }
        memo[index][remaining] = countWays(index + 1, remaining, coins, memo)
                + countWays(index, remaining - coins[index], coins, memo);
        return memo[index][remaining];
    }
}
`,
    },
  ],
  'imp-62-filling-bookcase-shelves': [
    {
      id: 'top-down-shelf-breaks',
      label: 'Top-down shelf breaks',
      goFile: 'top-down-shelves.go',
      go: `func minHeightShelves(books [][]int, shelfWidth int) int {
	memo := make([]int, len(books))
	for index := range memo {
		memo[index] = -1
	}
	var place func(start int) int
	place = func(start int) int {
		if start == len(books) {
			return 0
		}
		if memo[start] != -1 {
			return memo[start]
		}
		width, height, best := 0, 0, 1<<30
		for end := start; end < len(books); end++ {
			width += books[end][0]
			if width > shelfWidth {
				break
			}
			if books[end][1] > height {
				height = books[end][1]
			}
			candidate := height + place(end+1)
			if candidate < best {
				best = candidate
			}
		}
		memo[start] = best
		return best
	}
	return place(0)
}
`,
      python: `from typing import List

def minHeightShelves(books: List[List[int]], shelfWidth: int) -> int:
    memo = {}

    def place(start: int) -> int:
        if start == len(books):
            return 0
        if start in memo:
            return memo[start]
        width = 0
        height = 0
        best = 1 << 30
        for end in range(start, len(books)):
            width += books[end][0]
            if width > shelfWidth:
                break
            height = max(height, books[end][1])
            best = min(best, height + place(end + 1))
        memo[start] = best
        return best
    return place(0)
`,
      java: `import java.util.Arrays;

class Solution {
    public int minHeightShelves(int[][] books, int shelfWidth) {
        int[] memo = new int[books.length];
        Arrays.fill(memo, -1);
        return place(0, books, shelfWidth, memo);
    }

    private int place(int start, int[][] books, int shelfWidth, int[] memo) {
        if (start == books.length) {
            return 0;
        }
        if (memo[start] != -1) {
            return memo[start];
        }
        int width = 0;
        int height = 0;
        int best = 1 << 30;
        for (int end = start; end < books.length; end++) {
            width += books[end][0];
            if (width > shelfWidth) {
                break;
            }
            height = Math.max(height, books[end][1]);
            best = Math.min(best, height + place(end + 1, books, shelfWidth, memo));
        }
        memo[start] = best;
        return best;
    }
}
`,
    },
  ],
  'imp-64-perfect-squares': [
    {
      id: 'breadth-first-square-removal',
      label: 'Breadth-first square removal',
      goFile: 'breadth-first-squares.go',
      go: `func leastSquareNumbersSumToK(n int) int {
	if n <= 0 {
		return 0
	}
	squares := make([]int, 0)
	for value := 1; value*value <= n; value++ {
		squares = append(squares, value*value)
	}
	visited := make([]bool, n+1)
	visited[n] = true
	queue := []int{n}
	steps := 0
	for len(queue) > 0 {
		levelSize := len(queue)
		steps++
		for count := 0; count < levelSize; count++ {
			remaining := queue[0]
			queue = queue[1:]
			for _, square := range squares {
				if square > remaining {
					break
				}
				if square == remaining {
					return steps
				}
				next := remaining - square
				if !visited[next] {
					visited[next] = true
					queue = append(queue, next)
				}
			}
		}
	}
	return 0
}
`,
      python: `from collections import deque

def least_square_numbers_sum_to_k(n: int) -> int:
    if n <= 0:
        return 0
    squares = []
    value = 1
    while value * value <= n:
        squares.append(value * value)
        value += 1
    queue = deque([n])
    visited = {n}
    steps = 0
    while queue:
        steps += 1
        for _ in range(len(queue)):
            remaining = queue.popleft()
            for square in squares:
                if square > remaining:
                    break
                if square == remaining:
                    return steps
                next_remaining = remaining - square
                if next_remaining not in visited:
                    visited.add(next_remaining)
                    queue.append(next_remaining)
    return 0
`,
      java: `import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;
import java.util.Queue;

class Solution {
    public int leastSquareNumbersSumToK(int n) {
        if (n <= 0) {
            return 0;
        }
        List<Integer> squares = new ArrayList<>();
        for (int value = 1; value * value <= n; value++) {
            squares.add(value * value);
        }
        boolean[] visited = new boolean[n + 1];
        visited[n] = true;
        Queue<Integer> queue = new ArrayDeque<>();
        queue.add(n);
        int steps = 0;
        while (!queue.isEmpty()) {
            int levelSize = queue.size();
            steps++;
            for (int count = 0; count < levelSize; count++) {
                int remaining = queue.remove();
                for (int square : squares) {
                    if (square > remaining) {
                        break;
                    }
                    if (square == remaining) {
                        return steps;
                    }
                    int next = remaining - square;
                    if (!visited[next]) {
                        visited[next] = true;
                        queue.add(next);
                    }
                }
            }
        }
        return 0;
    }
}
`,
    },
  ],
  'imp-68-longest-string-chain': [
    {
      id: 'pairwise-predecessor-dynamic-programming',
      label: 'Pairwise predecessor dynamic programming',
      goFile: 'pairwise-predecessors.go',
      go: `import "sort"

func longestStrChain(words []string) int {
	ordered := append([]string(nil), words...)
	sort.Slice(ordered, func(left, right int) bool {
		return len(ordered[left]) < len(ordered[right])
	})
	dp := make([]int, len(ordered))
	best := 1
	for current := range ordered {
		dp[current] = 1
		for previous := 0; previous < current; previous++ {
			if len(ordered[previous])+1 == len(ordered[current]) && chainPredecessor(ordered[previous], ordered[current]) {
				if dp[previous]+1 > dp[current] {
					dp[current] = dp[previous] + 1
				}
			}
		}
		if dp[current] > best {
			best = dp[current]
		}
	}
	return best
}

func chainPredecessor(shorter, longer string) bool {
	left, right := 0, 0
	skipped := false
	for left < len(shorter) && right < len(longer) {
		if shorter[left] == longer[right] {
			left++
			right++
			continue
		}
		if skipped {
			return false
		}
		skipped = true
		right++
	}
	return true
}
`,
      python: `from typing import List

def longest_str_chain(words: List[str]) -> int:
    ordered = sorted(words, key=len)
    dp = [1] * len(ordered)
    best = 1
    for current in range(len(ordered)):
        for previous in range(current):
            if len(ordered[previous]) + 1 != len(ordered[current]):
                continue
            if is_predecessor(ordered[previous], ordered[current]):
                dp[current] = max(dp[current], dp[previous] + 1)
        best = max(best, dp[current])
    return best

def is_predecessor(shorter: str, longer: str) -> bool:
    left = 0
    right = 0
    skipped = False
    while left < len(shorter) and right < len(longer):
        if shorter[left] == longer[right]:
            left += 1
            right += 1
            continue
        if skipped:
            return False
        skipped = True
        right += 1
    return True
`,
      java: `import java.util.Arrays;

class Solution {
    public int longestStrChain(String[] words) {
        String[] ordered = words.clone();
        Arrays.sort(ordered, (left, right) -> Integer.compare(left.length(), right.length()));
        int[] dp = new int[ordered.length];
        int best = 1;
        for (int current = 0; current < ordered.length; current++) {
            dp[current] = 1;
            for (int previous = 0; previous < current; previous++) {
                if (ordered[previous].length() + 1 != ordered[current].length()) {
                    continue;
                }
                if (isPredecessor(ordered[previous], ordered[current])) {
                    dp[current] = Math.max(dp[current], dp[previous] + 1);
                }
            }
            best = Math.max(best, dp[current]);
        }
        return best;
    }

    private boolean isPredecessor(String shorter, String longer) {
        int left = 0;
        int right = 0;
        boolean skipped = false;
        while (left < shorter.length() && right < longer.length()) {
            if (shorter.charAt(left) == longer.charAt(right)) {
                left++;
                right++;
                continue;
            }
            if (skipped) {
                return false;
            }
            skipped = true;
            right++;
        }
        return true;
    }
}
`,
    },
  ],
  'imp-69-longest-valid-parentheses': [
    {
      id: 'bidirectional-counter-scan',
      label: 'Bidirectional counter scan',
      goFile: 'bidirectional-counters.go',
      go: `func longestValidParentheses(s string) int {
	best, openings, closings := 0, 0, 0
	for index := 0; index < len(s); index++ {
		if s[index] == '(' {
			openings++
		} else {
			closings++
		}
		if openings == closings && 2*closings > best {
			best = 2 * closings
		} else if closings > openings {
			openings, closings = 0, 0
		}
	}
	openings, closings = 0, 0
	for index := len(s) - 1; index >= 0; index-- {
		if s[index] == '(' {
			openings++
		} else {
			closings++
		}
		if openings == closings && 2*openings > best {
			best = 2 * openings
		} else if openings > closings {
			openings, closings = 0, 0
		}
	}
	return best
}
`,
      python: `def longest_valid_parentheses(s: str) -> int:
    best = 0
    openings = 0
    closings = 0
    for character in s:
        if character == "(":
            openings += 1
        else:
            closings += 1
        if openings == closings:
            best = max(best, 2 * closings)
        elif closings > openings:
            openings = 0
            closings = 0
    openings = 0
    closings = 0
    for character in reversed(s):
        if character == "(":
            openings += 1
        else:
            closings += 1
        if openings == closings:
            best = max(best, 2 * openings)
        elif openings > closings:
            openings = 0
            closings = 0
    return best
`,
      java: `class Solution {
    public int longestValidParentheses(String s) {
        int best = 0;
        int openings = 0;
        int closings = 0;
        for (int index = 0; index < s.length(); index++) {
            if (s.charAt(index) == '(') {
                openings++;
            } else {
                closings++;
            }
            if (openings == closings) {
                best = Math.max(best, 2 * closings);
            } else if (closings > openings) {
                openings = 0;
                closings = 0;
            }
        }
        openings = 0;
        closings = 0;
        for (int index = s.length() - 1; index >= 0; index--) {
            if (s.charAt(index) == '(') {
                openings++;
            } else {
                closings++;
            }
            if (openings == closings) {
                best = Math.max(best, 2 * openings);
            } else if (openings > closings) {
                openings = 0;
                closings = 0;
            }
        }
        return best;
    }
}
`,
    },
  ],
  'imp-70-maximal-rectangle': [
    {
      id: 'row-boundary-dynamic-programming',
      label: 'Row-boundary dynamic programming',
      goFile: 'row-boundaries.go',
      go: `func maxRectangleSumInMatrix(matrix [][]byte) int {
	if len(matrix) == 0 {
		return 0
	}
	columns := len(matrix[0])
	height := make([]int, columns)
	left := make([]int, columns)
	right := make([]int, columns)
	for column := range right {
		right[column] = columns
	}
	best := 0
	for row := range matrix {
		currentLeft := 0
		for column := 0; column < columns; column++ {
			if matrix[row][column] == '1' {
				height[column]++
				if left[column] < currentLeft {
					left[column] = currentLeft
				}
			} else {
				height[column] = 0
				left[column] = 0
				currentLeft = column + 1
			}
		}
		currentRight := columns
		for column := columns - 1; column >= 0; column-- {
			if matrix[row][column] == '1' {
				if right[column] > currentRight {
					right[column] = currentRight
				}
			} else {
				right[column] = columns
				currentRight = column
			}
		}
		for column := 0; column < columns; column++ {
			area := (right[column] - left[column]) * height[column]
			if area > best {
				best = area
			}
		}
	}
	return best
}
`,
      python: `from typing import List

def max_rectangle_sum_in_matrix(matrix: List[List[str]]) -> int:
    if not matrix:
        return 0
    columns = len(matrix[0])
    height = [0] * columns
    left = [0] * columns
    right = [columns] * columns
    best = 0
    for row in matrix:
        current_left = 0
        for column in range(columns):
            if row[column] == "1":
                height[column] += 1
                left[column] = max(left[column], current_left)
            else:
                height[column] = 0
                left[column] = 0
                current_left = column + 1
        current_right = columns
        for column in range(columns - 1, -1, -1):
            if row[column] == "1":
                right[column] = min(right[column], current_right)
            else:
                right[column] = columns
                current_right = column
        for column in range(columns):
            best = max(best, (right[column] - left[column]) * height[column])
    return best
`,
      java: `class Solution {
    int maxRectangleSumInMatrix(byte[][] matrix) {
        if (matrix.length == 0) {
            return 0;
        }
        int columns = matrix[0].length;
        int[] height = new int[columns];
        int[] left = new int[columns];
        int[] right = new int[columns];
        java.util.Arrays.fill(right, columns);
        int best = 0;
        for (int row = 0; row < matrix.length; row++) {
            int currentLeft = 0;
            for (int column = 0; column < columns; column++) {
                if (matrix[row][column] == '1') {
                    height[column]++;
                    left[column] = Math.max(left[column], currentLeft);
                } else {
                    height[column] = 0;
                    left[column] = 0;
                    currentLeft = column + 1;
                }
            }
            int currentRight = columns;
            for (int column = columns - 1; column >= 0; column--) {
                if (matrix[row][column] == '1') {
                    right[column] = Math.min(right[column], currentRight);
                } else {
                    right[column] = columns;
                    currentRight = column;
                }
            }
            for (int column = 0; column < columns; column++) {
                best = Math.max(best, (right[column] - left[column]) * height[column]);
            }
        }
        return best;
    }
}
`,
    },
  ],
  'imp-71-maximal-square': [
    {
      id: 'rolling-row-dynamic-programming',
      label: 'Rolling-row dynamic programming',
      goFile: 'rolling-row.go',
      go: `func maxSquareArea(matrix [][]byte) int {
	if len(matrix) == 0 {
		return 0
	}
	columns := len(matrix[0])
	dp := make([]int, columns+1)
	best := 0
	for row := range matrix {
		diagonal := 0
		for column := 1; column <= columns; column++ {
			above := dp[column]
			if matrix[row][column-1] == '1' {
				smallest := dp[column]
				if dp[column-1] < smallest {
					smallest = dp[column-1]
				}
				if diagonal < smallest {
					smallest = diagonal
				}
				dp[column] = smallest + 1
				if dp[column] > best {
					best = dp[column]
				}
			} else {
				dp[column] = 0
			}
			diagonal = above
		}
	}
	return best * best
}
`,
      python: `from typing import List

def max_square_area(matrix: List[List[str]]) -> int:
    if not matrix:
        return 0
    columns = len(matrix[0])
    dp = [0] * (columns + 1)
    best = 0
    for row in matrix:
        diagonal = 0
        for column in range(1, columns + 1):
            above = dp[column]
            if row[column - 1] == "1":
                dp[column] = min(dp[column], dp[column - 1], diagonal) + 1
                best = max(best, dp[column])
            else:
                dp[column] = 0
            diagonal = above
    return best * best
`,
      java: `class Solution {
    int maxSquareArea(char[][] matrix) {
        if (matrix.length == 0) {
            return 0;
        }
        int columns = matrix[0].length;
        int[] dp = new int[columns + 1];
        int best = 0;
        for (char[] row : matrix) {
            int diagonal = 0;
            for (int column = 1; column <= columns; column++) {
                int above = dp[column];
                if (row[column - 1] == '1') {
                    dp[column] = Math.min(Math.min(dp[column], dp[column - 1]), diagonal) + 1;
                    best = Math.max(best, dp[column]);
                } else {
                    dp[column] = 0;
                }
                diagonal = above;
            }
        }
        return best * best;
    }
}
`,
    },
  ],
  'imp-72-maximum-and-sum-of-array': [
    {
      id: 'iterative-slot-mask-dynamic-programming',
      label: 'Iterative slot-mask dynamic programming',
      goFile: 'iterative-slot-mask.go',
      go: `func maximumANDSum(nums []int, numSlots int) int {
	current := map[int]int{0: 0}
	for _, value := range nums {
		next := make(map[int]int)
		for state, score := range current {
			for slot := 1; slot <= numSlots; slot++ {
				shift := 2 * (slot - 1)
				if (state>>shift)&3 == 2 {
					continue
				}
				nextState := state + (1 << shift)
				candidate := score + (value & slot)
				if existing, ok := next[nextState]; !ok || candidate > existing {
					next[nextState] = candidate
				}
			}
		}
		current = next
	}
	best := 0
	for _, score := range current {
		if score > best {
			best = score
		}
	}
	return best
}
`,
      python: `from typing import Dict, List

def maximumANDSum(nums: List[int], numSlots: int) -> int:
    current: Dict[int, int] = {0: 0}
    for value in nums:
        next_scores: Dict[int, int] = {}
        for state, score in current.items():
            for slot in range(1, numSlots + 1):
                shift = 2 * (slot - 1)
                if ((state >> shift) & 3) == 2:
                    continue
                next_state = state + (1 << shift)
                candidate = score + (value & slot)
                if next_state not in next_scores or candidate > next_scores[next_state]:
                    next_scores[next_state] = candidate
        current = next_scores
    return max(current.values(), default=0)
`,
      java: `import java.util.HashMap;
import java.util.Map;

class Solution {
    public int maximumANDSum(int[] nums, int numSlots) {
        Map<Integer, Integer> current = new HashMap<>();
        current.put(0, 0);
        for (int value : nums) {
            Map<Integer, Integer> next = new HashMap<>();
            for (Map.Entry<Integer, Integer> entry : current.entrySet()) {
                int state = entry.getKey();
                int score = entry.getValue();
                for (int slot = 1; slot <= numSlots; slot++) {
                    int shift = 2 * (slot - 1);
                    if (((state >> shift) & 3) == 2) {
                        continue;
                    }
                    int nextState = state + (1 << shift);
                    int candidate = score + (value & slot);
                    Integer existing = next.get(nextState);
                    if (existing == null || candidate > existing) {
                        next.put(nextState, candidate);
                    }
                }
            }
            current = next;
        }
        int best = 0;
        for (int score : current.values()) {
            best = Math.max(best, score);
        }
        return best;
    }
}
`,
    },
  ],
  'imp-73-maximum-number-of-points-with-cost': [
    {
      id: 'quadratic-transition-dynamic-programming',
      label: 'Quadratic transition dynamic programming',
      goFile: 'quadratic-transitions.go',
      go: `func maxPoints(points [][]int) int64 {
	if len(points) == 0 || len(points[0]) == 0 {
		return 0
	}
	columns := len(points[0])
	dp := make([]int64, columns)
	for column := 0; column < columns; column++ {
		dp[column] = int64(points[0][column])
	}
	for row := 1; row < len(points); row++ {
		next := make([]int64, columns)
		for column := 0; column < columns; column++ {
			best := dp[0] - int64(column)
			for previous := 1; previous < columns; previous++ {
				distance := previous - column
				if distance < 0 {
					distance = -distance
				}
				candidate := dp[previous] - int64(distance)
				if candidate > best {
					best = candidate
				}
			}
			next[column] = best + int64(points[row][column])
		}
		dp = next
	}
	best := dp[0]
	for _, score := range dp[1:] {
		if score > best {
			best = score
		}
	}
	return best
}
`,
      python: `from typing import List

def maxPoints(points: List[List[int]]) -> int:
    if not points or not points[0]:
        return 0
    dp = list(points[0])
    for row in points[1:]:
        next_scores = [0] * len(dp)
        for column in range(len(dp)):
            best = max(score - abs(previous - column) for previous, score in enumerate(dp))
            next_scores[column] = row[column] + best
        dp = next_scores
    return max(dp)
`,
      java: `class Solution {
    public long maxPoints(int[][] points) {
        if (points.length == 0 || points[0].length == 0) {
            return 0;
        }
        int columns = points[0].length;
        long[] dp = new long[columns];
        for (int column = 0; column < columns; column++) {
            dp[column] = points[0][column];
        }
        for (int row = 1; row < points.length; row++) {
            long[] next = new long[columns];
            for (int column = 0; column < columns; column++) {
                long best = dp[0] - column;
                for (int previous = 1; previous < columns; previous++) {
                    long candidate = dp[previous] - Math.abs(previous - column);
                    best = Math.max(best, candidate);
                }
                next[column] = points[row][column] + best;
            }
            dp = next;
        }
        long best = dp[0];
        for (long score : dp) {
            best = Math.max(best, score);
        }
        return best;
    }
}
`,
    },
  ],
  'imp-75-minimum-deletions-to-make-string-balanced': [
    {
      id: 'split-point-prefix-suffix-counts',
      label: 'Split-point prefix/suffix counts',
      goFile: 'split-point-counts.go',
      go: `func minimumDeletions(s string) int {
	remainingA := 0
	for index := 0; index < len(s); index++ {
		if s[index] != 'b' {
			remainingA++
		}
	}
	leftB := 0
	best := remainingA
	for index := 0; index < len(s); index++ {
		if s[index] == 'b' {
			leftB++
		} else {
			remainingA--
		}
		if leftB+remainingA < best {
			best = leftB + remainingA
		}
	}
	return best
}
`,
      python: `def minimum_deletions(s: str) -> int:
    remaining_a = sum(character != "b" for character in s)
    left_b = 0
    best = remaining_a
    for character in s:
        if character == "b":
            left_b += 1
        else:
            remaining_a -= 1
        best = min(best, left_b + remaining_a)
    return best
`,
      java: `class Solution {
    public int minimumDeletions(String s) {
        int remainingA = 0;
        for (int index = 0; index < s.length(); index++) {
            if (s.charAt(index) != 'b') {
                remainingA++;
            }
        }
        int leftB = 0;
        int best = remainingA;
        for (int index = 0; index < s.length(); index++) {
            if (s.charAt(index) == 'b') {
                leftB++;
            } else {
                remainingA--;
            }
            best = Math.min(best, leftB + remainingA);
        }
        return best;
    }
}
`,
    },
  ],
};
