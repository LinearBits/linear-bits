import { ARRAY_ALTERNATIVE_APPROACHES } from './alternativeApproaches.arrays';
import { ARRAY_EXTRA_ALTERNATIVE_APPROACHES } from './alternativeApproaches.arrays2';
import { ARRAY_THIRD_ALTERNATIVE_APPROACHES } from './alternativeApproaches.arrays3';
import { ARRAY_FOURTH_ALTERNATIVE_APPROACHES } from './alternativeApproaches.arrays4';
import { BACKTRACKING_ALTERNATIVE_APPROACHES } from './alternativeApproaches.backtracking';
import { BACKTRACKING_EXTRA_ALTERNATIVE_APPROACHES } from './alternativeApproaches.backtracking2';
import { BACKTRACKING_THIRD_ALTERNATIVE_APPROACHES } from './alternativeApproaches.backtracking3';
import { BACKTRACKING_FOURTH_ALTERNATIVE_APPROACHES } from './alternativeApproaches.backtracking4';
import { BACKTRACKING_FIFTH_ALTERNATIVE_APPROACHES } from './alternativeApproaches.backtracking5';
import { CORE_SIXTH_ALTERNATIVE_APPROACHES } from './alternativeApproaches.core6';
import { FINAL_CORE_ALTERNATIVE_APPROACHES } from './alternativeApproaches.finalCore';
import { FINAL_MISC_ALTERNATIVE_APPROACHES } from './alternativeApproaches.finalMisc';
import { DESIGN_ALTERNATIVE_APPROACHES } from './alternativeApproaches.design';
import { DESIGN_EXTRA_ALTERNATIVE_APPROACHES } from './alternativeApproaches.design2';
import { DESIGN_THIRD_ALTERNATIVE_APPROACHES } from './alternativeApproaches.design3';
import { DESIGN_FOURTH_ALTERNATIVE_APPROACHES } from './alternativeApproaches.design4';
import { DESIGN_FIFTH_ALTERNATIVE_APPROACHES } from './alternativeApproaches.design5';
import { DATABASE_ALTERNATIVE_APPROACHES } from './alternativeApproaches.database';
import { DP_ALTERNATIVE_APPROACHES } from './alternativeApproaches.dp';
import { DP_EXTRA_ALTERNATIVE_APPROACHES } from './alternativeApproaches.dp2';
import { DP_THIRD_ALTERNATIVE_APPROACHES } from './alternativeApproaches.dp3';
import { DP_FOURTH_ALTERNATIVE_APPROACHES } from './alternativeApproaches.dp4';
import { GRAPH_ALTERNATIVE_APPROACHES } from './alternativeApproaches.graphs';
import { GRAPH_EXTRA_ALTERNATIVE_APPROACHES } from './alternativeApproaches.graphs2';
import { GRAPH_THIRD_ALTERNATIVE_APPROACHES } from './alternativeApproaches.graphs3';
import { GRAPH_FOURTH_ALTERNATIVE_APPROACHES } from './alternativeApproaches.graphs4';
import { GRAPH_FIFTH_ALTERNATIVE_APPROACHES } from './alternativeApproaches.graphs5';
import { GRAPH_SIXTH_ALTERNATIVE_APPROACHES } from './alternativeApproaches.graphs6';
import { FINAL_SORT_ALTERNATIVE_APPROACHES } from './alternativeApproaches.finalSorts';
import { GREEDY_ALTERNATIVE_APPROACHES } from './alternativeApproaches.greedy';
import { HASHMAP_EXTRA_ALTERNATIVE_APPROACHES } from './alternativeApproaches.hashmaps2';
import { INTERVAL_EXTRA_ALTERNATIVE_APPROACHES } from './alternativeApproaches.intervals3';
import { LINKED_LIST_ALTERNATIVE_APPROACHES } from './alternativeApproaches.lists';
import { LINKED_LIST_EXTRA_ALTERNATIVE_APPROACHES } from './alternativeApproaches.lists2';
import { LINKED_LIST_THIRD_ALTERNATIVE_APPROACHES } from './alternativeApproaches.lists3';
import { MATRIX_ALTERNATIVE_APPROACHES } from './alternativeApproaches.matrices';
import { MATRIX_EXTRA_ALTERNATIVE_APPROACHES } from './alternativeApproaches.matrices2';
import { MATH_EXTRA_ALTERNATIVE_APPROACHES } from './alternativeApproaches.math2';
import { MATH_THIRD_ALTERNATIVE_APPROACHES } from './alternativeApproaches.math3';
import { MATH_FOURTH_ALTERNATIVE_APPROACHES } from './alternativeApproaches.math4';
import { MISC_THIRD_ALTERNATIVE_APPROACHES } from './alternativeApproaches.misc3';
import { SEARCH_ALTERNATIVE_APPROACHES } from './alternativeApproaches.search';
import { SEARCH_EXTRA_ALTERNATIVE_APPROACHES } from './alternativeApproaches.search2';
import { SEARCH_THIRD_ALTERNATIVE_APPROACHES } from './alternativeApproaches.search3';
import { SORTING_EXTRA_ALTERNATIVE_APPROACHES } from './alternativeApproaches.sorting2';
import { STACK_ALTERNATIVE_APPROACHES } from './alternativeApproaches.stacks';
import { STACK_EXTRA_ALTERNATIVE_APPROACHES } from './alternativeApproaches.stacks2';
import { STACK_THIRD_ALTERNATIVE_APPROACHES } from './alternativeApproaches.stacks3';
import { STREAMS_FOURTH_ALTERNATIVE_APPROACHES } from './alternativeApproaches.streams4';
import { STRING_ALTERNATIVE_APPROACHES } from './alternativeApproaches.strings';
import { STRING_EXTRA_ALTERNATIVE_APPROACHES } from './alternativeApproaches.strings2';
import { STRING_THIRD_ALTERNATIVE_APPROACHES } from './alternativeApproaches.strings3';
import { STRING_FOURTH_ALTERNATIVE_APPROACHES } from './alternativeApproaches.strings4';
import { STRING_FIFTH_ALTERNATIVE_APPROACHES } from './alternativeApproaches.strings5';
import { TREE_ALTERNATIVE_APPROACHES } from './alternativeApproaches.trees';
import { TREE_EXTRA_ALTERNATIVE_APPROACHES } from './alternativeApproaches.trees2';
import { TREE_THIRD_ALTERNATIVE_APPROACHES } from './alternativeApproaches.trees3';
import { TREE_FOURTH_ALTERNATIVE_APPROACHES } from './alternativeApproaches.trees4';
import { TRIE_FOURTH_ALTERNATIVE_APPROACHES } from './alternativeApproaches.tries4';

export interface AlternativeApproach {
  id: string;
  label: string;
  /** Filename used under the Go `variants/` directory. */
  goFile: string;
  /** Imported Go variant superseded by this authored implementation. */
  replacesGoFile?: string;
  /** Go source when the alternative is authored outside the generated manifest. */
  go?: string;
  /** Same method in the remaining learner-facing languages. */
  python: string;
  java: string;
}

/**
 * Explicit metadata for real alternate algorithms. Language ports are added
 * here rather than inferred from a filename so the method picker never
 * invents an algorithmic distinction.
 */
const BASE_ALTERNATIVE_APPROACHES: Readonly<Record<string, readonly AlternativeApproach[]>> = {
  'imp-3-remove-invalid-parentheses': [
    {
      id: 'stack-index-filter',
      label: 'Counted-removal backtracking',
      goFile: 'alternate.go',
      go: `import "sort"

func removeInvalidParentheses(s string) []string {
	removeLeft, removeRight := 0, 0
	for index := 0; index < len(s); index++ {
		if s[index] == '(' {
			removeLeft++
		} else if s[index] == ')' {
			if removeLeft > 0 {
				removeLeft--
			} else {
				removeRight++
			}
		}
	}
	results := make(map[string]struct{})
	path := make([]byte, 0, len(s))
	var search func(int, int, int, int)
	search = func(index, balance, left, right int) {
		if left+right > len(s)-index {
			return
		}
		if index == len(s) {
			if balance == 0 && left == 0 && right == 0 {
				results[string(path)] = struct{}{}
			}
			return
		}
		character := s[index]
		if character == '(' {
			if left > 0 {
				search(index+1, balance, left-1, right)
			}
			path = append(path, character)
			search(index+1, balance+1, left, right)
			path = path[:len(path)-1]
			return
		}
		if character == ')' {
			if right > 0 {
				search(index+1, balance, left, right-1)
			}
			if balance > 0 {
				path = append(path, character)
				search(index+1, balance-1, left, right)
				path = path[:len(path)-1]
			}
			return
		}
		path = append(path, character)
		search(index+1, balance, left, right)
		path = path[:len(path)-1]
	}
	search(0, 0, removeLeft, removeRight)
	answer := make([]string, 0, len(results))
	for candidate := range results {
		answer = append(answer, candidate)
	}
	sort.Strings(answer)
	return answer
}
`,
      python: `from typing import List, Set

def remove_invalid_parentheses(s: str) -> List[str]:
    remove_left = 0
    remove_right = 0
    for character in s:
        if character == '(':
            remove_left += 1
        elif character == ')':
            if remove_left:
                remove_left -= 1
            else:
                remove_right += 1
    results: Set[str] = set()
    path: List[str] = []

    def search(index: int, balance: int, left: int, right: int) -> None:
        if left + right > len(s) - index:
            return
        if index == len(s):
            if balance == 0 and left == 0 and right == 0:
                results.add(''.join(path))
            return
        character = s[index]
        if character == '(':
            if left:
                search(index + 1, balance, left - 1, right)
            path.append(character)
            search(index + 1, balance + 1, left, right)
            path.pop()
            return
        if character == ')':
            if right:
                search(index + 1, balance, left, right - 1)
            if balance:
                path.append(character)
                search(index + 1, balance - 1, left, right)
                path.pop()
            return
        path.append(character)
        search(index + 1, balance, left, right)
        path.pop()
    search(0, 0, remove_left, remove_right)
    return sorted(results)`,
      java: `import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

class Solution {
    public List<String> removeInvalidParentheses(String s) {
        int removeLeft = 0;
        int removeRight = 0;
        for (int index = 0; index < s.length(); index++) {
            char character = s.charAt(index);
            if (character == '(') {
                removeLeft++;
            } else if (character == ')') {
                if (removeLeft > 0) {
                    removeLeft--;
                } else {
                    removeRight++;
                }
            }
        }
        Set<String> results = new HashSet<>();
        search(s, 0, 0, removeLeft, removeRight, new StringBuilder(), results);
        List<String> answer = new ArrayList<>(results);
        Collections.sort(answer);
        return answer;
    }

    private void search(
        String s,
        int index,
        int balance,
        int removeLeft,
        int removeRight,
        StringBuilder path,
        Set<String> results
    ) {
        if (removeLeft + removeRight > s.length() - index) {
            return;
        }
        if (index == s.length()) {
            if (balance == 0 && removeLeft == 0 && removeRight == 0) {
                results.add(path.toString());
            }
            return;
        }
        char character = s.charAt(index);
        if (character == '(') {
            if (removeLeft > 0) {
                search(s, index + 1, balance, removeLeft - 1, removeRight, path, results);
            }
            path.append(character);
            search(s, index + 1, balance + 1, removeLeft, removeRight, path, results);
            path.setLength(path.length() - 1);
            return;
        }
        if (character == ')') {
            if (removeRight > 0) {
                search(s, index + 1, balance, removeLeft, removeRight - 1, path, results);
            }
            if (balance > 0) {
                path.append(character);
                search(s, index + 1, balance - 1, removeLeft, removeRight, path, results);
                path.setLength(path.length() - 1);
            }
            return;
        }
        path.append(character);
        search(s, index + 1, balance, removeLeft, removeRight, path, results);
        path.setLength(path.length() - 1);
    }
}
`,
    },
  ],
  'imp-20-course-schedule': [
    {
      id: 'dfs-topological-sort',
      label: 'DFS topological sort',
      goFile: 'topo-dfs.go',
      python: `from typing import List, Optional

def courses_order(num_courses: int, prerequisites: List[List[int]]) -> Optional[List[int]]:
    adjacency: List[List[int]] = [[] for _ in range(num_courses)]
    for course, prerequisite in prerequisites:
        adjacency[prerequisite].append(course)
    state = [0] * num_courses
    order: List[int] = []

    def visit(course: int) -> bool:
        if state[course] == 1:
            return False
        if state[course] == 2:
            return True
        state[course] = 1
        for next_course in adjacency[course]:
            if not visit(next_course):
                return False
        state[course] = 2
        order.append(course)
        return True
    for course in range(num_courses):
        if state[course] == 0 and not visit(course):
            return None
    if not order:
        return None
    order.reverse()
    return order
`,
      java: `import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

class Solution {
    int[] coursesOrder(int numCourses, int[][] prerequisites) {
        List<List<Integer>> adjacency = new ArrayList<>();
        for (int course = 0; course < numCourses; course++) {
            adjacency.add(new ArrayList<>());
        }
        for (int[] prerequisite : prerequisites) {
            adjacency.get(prerequisite[1]).add(prerequisite[0]);
        }
        int[] state = new int[numCourses];
        List<Integer> order = new ArrayList<>();
        for (int course = 0; course < numCourses; course++) {
            if (state[course] == 0 && !visit(course, adjacency, state, order)) {
                return null;
            }
        }
        if (order.isEmpty()) {
            return null;
        }
        Collections.reverse(order);
        int[] result = new int[numCourses];
        for (int index = 0; index < numCourses; index++) {
            result[index] = order.get(index);
        }
        return result;
    }

    private boolean visit(int course, List<List<Integer>> adjacency, int[] state, List<Integer> order) {
        if (state[course] == 1) {
            return false;
        }
        if (state[course] == 2) {
            return true;
        }
        state[course] = 1;
        for (int nextCourse : adjacency.get(course)) {
            if (!visit(nextCourse, adjacency, state, order)) {
                return false;
            }
        }
        state[course] = 2;
        order.add(course);
        return true;
    }
}
`,
    },
  ],
  'imp-24-number-of-islands': [
    {
      id: 'breadth-first-flood-fill',
      label: 'Breadth-first flood fill',
      goFile: 'bfs.go',
      python: `from collections import deque
from typing import List

def num_islands(grid: List[List[str]]) -> int:
    rows, columns = len(grid), len(grid[0])
    count = 0
    directions = ((1, 0), (-1, 0), (0, 1), (0, -1))
    for row in range(rows):
        for column in range(columns):
            if grid[row][column] != '1':
                continue
            count += 1
            grid[row][column] = '0'
            queue = deque([(row, column)])
            while queue:
                current_row, current_column = queue.popleft()
                for row_delta, column_delta in directions:
                    next_row = current_row + row_delta
                    next_column = current_column + column_delta
                    if (
                        next_row < 0
                        or next_row >= rows
                        or next_column < 0
                        or next_column >= columns
                        or grid[next_row][next_column] != '1'
                    ):
                        continue
                    grid[next_row][next_column] = '0'
                    queue.append((next_row, next_column))
    return count
`,
      java: `import java.util.ArrayDeque;
import java.util.Deque;

class Solution {
    int numIslands(char[][] grid) {
        int rows = grid.length, columns = grid[0].length;
        int count = 0;
        int[][] directions = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
        for (int row = 0; row < rows; row++) {
            for (int column = 0; column < columns; column++) {
                if (grid[row][column] != '1') {
                    continue;
                }
                count++;
                grid[row][column] = '0';
                Deque<int[]> queue = new ArrayDeque<>();
                queue.add(new int[] {row, column});
                while (!queue.isEmpty()) {
                    int[] current = queue.remove();
                    for (int[] direction : directions) {
                        int nextRow = current[0] + direction[0];
                        int nextColumn = current[1] + direction[1];
                        if (
                            nextRow < 0
                                || nextRow >= rows
                                || nextColumn < 0
                                || nextColumn >= columns
                                || grid[nextRow][nextColumn] != '1'
                        ) {
                            continue;
                        }
                        grid[nextRow][nextColumn] = '0';
                        queue.add(new int[] {nextRow, nextColumn});
                    }
                }
            }
        }
        return count;
    }
}
`,
    },
  ],
  'imp-58-climbing-stairs': [
    {
      id: 'top-down-memoization',
      label: 'Top-down memoization',
      goFile: 'top-down-dp.go',
      python: `def _i64(x):
    x &= (1 << 64) - 1
    return x - (1 << 64) if x >= (1 << 63) else x

class Solution:
    def climbStairs(self, n: int) -> int:
        memo = {}

        def ways(steps: int) -> int:
            if steps <= 2:
                return steps
            if steps not in memo:
                memo[steps] = _i64(ways(steps - 1) + ways(steps - 2))
            return memo[steps]
        return ways(n)
`,
      java: `import java.util.HashMap;
import java.util.Map;

class Solution {
    public long climbStairs(int n) {
        return ways(n, new HashMap<>());
    }

    private long ways(int steps, Map<Integer, Long> memo) {
        if (steps <= 2) {
            return steps;
        }
        Long cached = memo.get(steps);
        if (cached != null) {
            return cached;
        }
        long result = ways(steps - 1, memo) + ways(steps - 2, memo);
        memo.put(steps, result);
        return result;
    }
}
`,
    },
  ],
  'imp-59-coin-change': [
    {
      id: 'top-down-memoization',
      label: 'Top-down memoization',
      goFile: 'top-down-dp.go',
      python: `from typing import List

def coin_change(coins: List[int], amount: int) -> int:
    inf = 1 << 30
    memo = {}

    def min_coins(remaining: int) -> int:
        if remaining == 0:
            return 0
        if remaining < 0:
            return inf
        if remaining not in memo:
            best = inf
            for coin in coins:
                previous = min_coins(remaining - coin)
                if previous + 1 < best:
                    best = previous + 1
            memo[remaining] = best
        return memo[remaining]
    answer = min_coins(amount)
    return -1 if answer == inf else answer
`,
      java: `import java.util.HashMap;
import java.util.Map;

class Solution {
    public int coinChange(int[] coins, int amount) {
        final int inf = 1 << 30;
        int answer = minCoins(coins, amount, inf, new HashMap<>());
        return answer == inf ? -1 : answer;
    }

    private int minCoins(int[] coins, int remaining, int inf, Map<Integer, Integer> memo) {
        if (remaining == 0) {
            return 0;
        }
        if (remaining < 0) {
            return inf;
        }
        Integer cached = memo.get(remaining);
        if (cached != null) {
            return cached;
        }
        int best = inf;
        for (int coin : coins) {
            int previous = minCoins(coins, remaining - coin, inf, memo);
            if (previous + 1 < best) {
                best = previous + 1;
            }
        }
        memo.put(remaining, best);
        return best;
    }
}
`,
    },
  ],
  'imp-61-edit-distance': [
    {
      id: 'top-down-memoization',
      label: 'Top-down memoization',
      goFile: 'top-down-dp.go',
      python: `def editDistance(word1: str, word2: str) -> int:
    a = word1.encode('utf-8')
    b = word2.encode('utf-8')
    memo = {}

    def distance(i: int, j: int) -> int:
        if i == len(a):
            return len(b) - j
        if j == len(b):
            return len(a) - i
        key = (i, j)
        if key not in memo:
            if a[i] == b[j]:
                memo[key] = distance(i + 1, j + 1)
            else:
                memo[key] = 1 + min(
                    distance(i + 1, j),
                    distance(i, j + 1),
                    distance(i + 1, j + 1),
                )
        return memo[key]
    return distance(0, 0)
`,
      java: `import java.nio.charset.StandardCharsets;

class Solution {
    long editDistance(String word1, String word2) {
        byte[] a = word1.getBytes(StandardCharsets.UTF_8);
        byte[] b = word2.getBytes(StandardCharsets.UTF_8);
        return distance(a, b, 0, 0, new Long[a.length][b.length]);
    }

    private long distance(byte[] a, byte[] b, int i, int j, Long[][] memo) {
        if (i == a.length) {
            return b.length - j;
        }
        if (j == b.length) {
            return a.length - i;
        }
        if (memo[i][j] != null) {
            return memo[i][j];
        }
        long result;
        if (a[i] == b[j]) {
            result = distance(a, b, i + 1, j + 1, memo);
        } else {
            result = 1 + Math.min(
                distance(a, b, i + 1, j, memo),
                Math.min(
                    distance(a, b, i, j + 1, memo),
                    distance(a, b, i + 1, j + 1, memo)
                )
            );
        }
        memo[i][j] = result;
        return result;
    }
}
`,
    },
  ],
  'imp-63-0-1-knapsack': [
    {
      id: 'top-down-memoization',
      label: 'Top-down memoization',
      goFile: 'top-down-dp.go',
      python: `from typing import List

def knapsack(weights: List[int], values: List[int], capacity: int) -> int:
    memo = {}

    def best(index: int, remaining: int) -> int:
        if index == len(weights):
            return 0
        key = (index, remaining)
        if key not in memo:
            result = best(index + 1, remaining)
            if weights[index] <= remaining:
                result = max(result, values[index] + best(index + 1, remaining - weights[index]))
            memo[key] = result
        return memo[key]
    return best(0, capacity)
`,
      java: `import java.util.HashMap;
import java.util.Map;

class Solution {
    public int knapsack(int[] weights, int[] values, int capacity) {
        return best(weights, values, 0, capacity, new HashMap<>());
    }

    private int best(
        int[] weights,
        int[] values,
        int index,
        int remaining,
        Map<Long, Integer> memo
    ) {
        if (index == weights.length) {
            return 0;
        }
        long key = ((long) index << 32) | (remaining & 0xffffffffL);
        Integer cached = memo.get(key);
        if (cached != null) {
            return cached;
        }
        int result = best(weights, values, index + 1, remaining, memo);
        if (weights[index] <= remaining) {
            result = Math.max(
                result,
                values[index] + best(weights, values, index + 1, remaining - weights[index], memo)
            );
        }
        memo.put(key, result);
        return result;
    }
}
`,
    },
  ],
  'imp-65-longest-common-subsequence': [
    {
      id: 'top-down-memoization',
      label: 'Top-down memoization',
      goFile: 'top-down-dp.go',
      python: `def longest_common_sequence(text1, text2):
    a = text1.encode('utf-8')
    b = text2.encode('utf-8')
    memo = {}

    def longest(i, j):
        if i == len(a) or j == len(b):
            return 0
        key = (i, j)
        if key not in memo:
            if a[i] == b[j]:
                memo[key] = 1 + longest(i + 1, j + 1)
            else:
                memo[key] = max(longest(i + 1, j), longest(i, j + 1))
        return memo[key]
    return longest(0, 0)
`,
      java: `import java.nio.charset.StandardCharsets;

class Solution {
    int longestCommonSequence(String text1, String text2) {
        byte[] a = text1.getBytes(StandardCharsets.UTF_8);
        byte[] b = text2.getBytes(StandardCharsets.UTF_8);
        return longest(a, b, 0, 0, new Integer[a.length][b.length]);
    }

    private int longest(byte[] a, byte[] b, int i, int j, Integer[][] memo) {
        if (i == a.length || j == b.length) {
            return 0;
        }
        if (memo[i][j] != null) {
            return memo[i][j];
        }
        int result;
        if (a[i] == b[j]) {
            result = 1 + longest(a, b, i + 1, j + 1, memo);
        } else {
            result = Math.max(longest(a, b, i + 1, j, memo), longest(a, b, i, j + 1, memo));
        }
        memo[i][j] = result;
        return result;
    }
}
`,
    },
  ],
  'imp-66-longest-increasing-subsequence': [
    {
      id: 'quadratic-dynamic-programming',
      label: 'Quadratic dynamic programming',
      goFile: 'quadratic-dp.go',
      python: `def longest_increasing_subsequence(nums):
    if not nums:
        return 0
    dp = [1] * len(nums)
    best = 1
    for i in range(len(nums)):
        for j in range(i):
            if nums[j] < nums[i]:
                dp[i] = max(dp[i], dp[j] + 1)
        best = max(best, dp[i])
    return best
`,
      java: `class Solution {
    int longestIncreasingSubsequence(long[] nums) {
        if (nums.length == 0) {
            return 0;
        }
        int[] dp = new int[nums.length];
        int best = 1;
        for (int i = 0; i < nums.length; i++) {
            dp[i] = 1;
            for (int j = 0; j < i; j++) {
                if (nums[j] < nums[i]) {
                    dp[i] = Math.max(dp[i], dp[j] + 1);
                }
            }
            best = Math.max(best, dp[i]);
        }
        return best;
    }
}
`,
    },
  ],
  'imp-67-longest-palindromic-subsequence': [
    {
      id: 'top-down-memoization',
      label: 'Top-down memoization',
      goFile: 'top-down-dp.go',
      python: `from functools import lru_cache

def longest_palindromic_subsequence(s):
    b = s.encode('utf-8')
    @lru_cache(maxsize=None)
    def longest(i, j):
        if i > j:
            return 0
        if i == j:
            return 1
        if b[i] == b[j]:
            return 2 + longest(i + 1, j - 1)
        return max(longest(i + 1, j), longest(i, j - 1))
    return longest(0, len(b) - 1)
`,
      java: `import java.nio.charset.StandardCharsets;

class Solution {
    long longestPalindromicSubsequence(String s) {
        byte[] b = s.getBytes(StandardCharsets.UTF_8);
        return longest(b, 0, b.length - 1, new Long[b.length][b.length]);
    }

    private long longest(byte[] b, int i, int j, Long[][] memo) {
        if (i > j) {
            return 0;
        }
        if (i == j) {
            return 1;
        }
        if (memo[i][j] != null) {
            return memo[i][j];
        }
        long result;
        if (b[i] == b[j]) {
            result = 2 + longest(b, i + 1, j - 1, memo);
        } else {
            result = Math.max(longest(b, i + 1, j, memo), longest(b, i, j - 1, memo));
        }
        memo[i][j] = result;
        return result;
    }
}
`,
    },
  ],
  'imp-74-minimum-path-sum': [
    {
      id: 'top-down-memoization',
      label: 'Top-down memoization',
      goFile: 'top-down-dp.go',
      python: `from functools import lru_cache
from typing import List

def min_path_sum_in_matrix(grid: List[List[int]]) -> int:
    @lru_cache(maxsize=None)
    def minimum(r: int, c: int) -> int:
        if r == 0 and c == 0:
            return grid[0][0]
        if r < 0 or c < 0:
            return float('inf')
        return grid[r][c] + min(minimum(r - 1, c), minimum(r, c - 1))
    return minimum(len(grid) - 1, len(grid[0]) - 1)
`,
      java: `import java.util.HashMap;
import java.util.Map;

class Solution {
    public int minPathSumInMatrix(int[][] grid) {
        return minimum(grid, grid.length - 1, grid[0].length - 1, new HashMap<>());
    }

    private int minimum(int[][] grid, int row, int column, Map<Long, Integer> memo) {
        if (row == 0 && column == 0) {
            return grid[0][0];
        }
        if (row < 0 || column < 0) {
            return Integer.MAX_VALUE;
        }
        long key = ((long) row << 32) | (column & 0xffffffffL);
        Integer cached = memo.get(key);
        if (cached != null) {
            return cached;
        }
        int top = minimum(grid, row - 1, column, memo);
        int left = minimum(grid, row, column - 1, memo);
        int result = grid[row][column] + Math.min(top, left);
        memo.put(key, result);
        return result;
    }
}
`,
    },
  ],
  'imp-76-distinct-subsequences': [
    {
      id: 'top-down-memoization',
      label: 'Top-down memoization',
      goFile: 'top-down-dp.go',
      python: `def number_of_distinct_subsequence(s: str, t: str) -> int:
    memo = {}

    def count(source_index: int, target_index: int) -> int:
        if target_index == len(t):
            return 1
        if source_index == len(s):
            return 0
        key = (source_index, target_index)
        if key not in memo:
            result = count(source_index + 1, target_index)
            if s[source_index] == t[target_index]:
                result += count(source_index + 1, target_index + 1)
            memo[key] = result
        return memo[key]
    return count(0, 0)
`,
      java: `class Solution {
    public int numberOfDistinctSubsequence(String s, String t) {
        return count(s, t, 0, 0, new Integer[s.length()][t.length()]);
    }

    private int count(String s, String t, int sourceIndex, int targetIndex, Integer[][] memo) {
        if (targetIndex == t.length()) {
            return 1;
        }
        if (sourceIndex == s.length()) {
            return 0;
        }
        if (memo[sourceIndex][targetIndex] != null) {
            return memo[sourceIndex][targetIndex];
        }
        int result = count(s, t, sourceIndex + 1, targetIndex, memo);
        if (s.charAt(sourceIndex) == t.charAt(targetIndex)) {
            result += count(s, t, sourceIndex + 1, targetIndex + 1, memo);
        }
        memo[sourceIndex][targetIndex] = result;
        return result;
    }
}
`,
    },
  ],
  'imp-77-unique-paths': [
    {
      id: 'top-down-memoization',
      label: 'Top-down memoization',
      goFile: 'top-down-dp.go',
      python: `def numberOfUniquePathsIn(m, n):
    memo = {}

    def paths(row, column):
        if row == 1 or column == 1:
            return 1
        key = (row, column)
        if key not in memo:
            memo[key] = paths(row - 1, column) + paths(row, column - 1)
        return memo[key]
    return paths(m, n)
`,
      java: `import java.util.HashMap;
import java.util.Map;

class Solution {
    long numberOfUniquePathsIn(int m, int n) {
        return paths(m, n, new HashMap<>());
    }

    private long paths(int row, int column, Map<Long, Long> memo) {
        if (row == 1 || column == 1) {
            return 1;
        }
        long key = ((long) row << 32) | (column & 0xffffffffL);
        Long cached = memo.get(key);
        if (cached != null) {
            return cached;
        }
        long result = paths(row - 1, column, memo) + paths(row, column - 1, memo);
        memo.put(key, result);
        return result;
    }
}
`,
    },
  ],
  'prep-linked-lists-merge-two-sorted-lists': [
    {
      id: 'recursive-merge',
      label: 'Recursive merge',
      goFile: 'recursive.go',
      python: `from typing import Optional

class ListNode:
    def __init__(self, val: int = 0, next: "Optional[ListNode]" = None):
        self.val = val
        self.next = next

def mergeTwoSortedLists(l1: Optional[ListNode], l2: Optional[ListNode]) -> Optional[ListNode]:
    if l1 is None:
        return l2
    if l2 is None:
        return l1
    if l1.val < l2.val:
        l1.next = mergeTwoSortedLists(l1.next, l2)
        return l1
    l2.next = mergeTwoSortedLists(l1, l2.next)
    return l2
`,
      java: `import java.util.*;

class Solution {
    static class ListNode {
        long val;
        ListNode next;
        ListNode() {}
        ListNode(long val) { this.val = val; }
    }

    public ListNode mergeTwoSortedLists(ListNode l1, ListNode l2) {
        if (l1 == null) {
            return l2;
        }
        if (l2 == null) {
            return l1;
        }
        if (l1.val < l2.val) {
            l1.next = mergeTwoSortedLists(l1.next, l2);
            return l1;
        }
        l2.next = mergeTwoSortedLists(l1, l2.next);
        return l2;
    }
}
`,
    },
  ],
  'prep-linked-lists-reverse-linked-list': [
    {
      id: 'recursive-reversal',
      label: 'Recursive reversal',
      goFile: 'recursive.go',
      python: `from typing import Optional

class ListNode:
    def __init__(self, val: int = 0, next: "Optional[ListNode]" = None):
        self.val = val
        self.next = next

def reverseLinkedList(head: Optional[ListNode]) -> Optional[ListNode]:
    if head is None or head.next is None:
        return head
    new_head = reverseLinkedList(head.next)
    head.next.next = head
    head.next = None
    return new_head
`,
      java: `import java.util.*;

class Solution {
    static class ListNode {
        long val;
        ListNode next;
        ListNode() {}
        ListNode(long val) { this.val = val; }
        ListNode(long val, ListNode next) { this.val = val; this.next = next; }
    }

    public ListNode reverseLinkedList(ListNode head) {
        if (head == null || head.next == null) {
            return head;
        }
        ListNode newHead = reverseLinkedList(head.next);
        head.next.next = head;
        head.next = null;
        return newHead;
    }
}
`,
    },
  ],
  'prep-math-fibonacci-number': [
    {
      id: 'top-down-memoization',
      label: 'Top-down memoization',
      goFile: 'top-down-dp.go',
      python: `def fibonacci_number(n: int) -> int:
    memo = {}

    def fibonacci(index: int) -> int:
        if index <= 1:
            return index
        if index not in memo:
            memo[index] = fibonacci(index - 1) + fibonacci(index - 2)
        return memo[index]
    return fibonacci(n)
`,
      java: `import java.util.HashMap;
import java.util.Map;

class Solution {
    long fibonacciNumber(int n) {
        return fibonacci(n, new HashMap<>());
    }

    private long fibonacci(int index, Map<Integer, Long> memo) {
        if (index <= 1) {
            return index;
        }
        Long cached = memo.get(index);
        if (cached != null) {
            return cached;
        }
        long result = fibonacci(index - 1, memo) + fibonacci(index - 2, memo);
        memo.put(index, result);
        return result;
    }
}
`,
    },
  ],
  'prep-trees-binary-tree-traversal-iteratively': [
    {
      id: 'morris-inorder',
      label: 'Morris inorder traversal',
      goFile: 'morris-inorder.go',
      replacesGoFile: 'recursive.go',
      go: `type TreeNode struct {
    Val         int
    Left, Right *TreeNode
}

func binaryTreeTraversalIteratively(root *TreeNode) []int {
    result := []int{}
    current := root
    for current != nil {
        if current.Left == nil {
            result = append(result, current.Val)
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
        } else {
            predecessor.Right = nil
            result = append(result, current.Val)
            current = current.Right
        }
    }
    return result
}`,
      python: `class TreeNode:
    def __init__(self, value: int, left=None, right=None):
        self.value, self.left, self.right = value, left, right

def binary_tree_traversal_iteratively(root: TreeNode | None) -> list[int]:
    result = []
    current = root
    while current is not None:
        if current.left is None:
            result.append(current.value)
            current = current.right
            continue
        predecessor = current.left
        while predecessor.right is not None and predecessor.right is not current:
            predecessor = predecessor.right
        if predecessor.right is None:
            predecessor.right = current
            current = current.left
        else:
            predecessor.right = None
            result.append(current.value)
            current = current.right
    return result
`,
      java: `import java.util.*;

class Solution {
    static class TreeNode {
        int value;
        TreeNode left, right;
    }

    List<Integer> binaryTreeTraversalIteratively(TreeNode root) {
        List<Integer> result = new ArrayList<>();
        TreeNode current = root;
        while (current != null) {
            if (current.left == null) {
                result.add(current.value);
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
            } else {
                predecessor.right = null;
                result.add(current.value);
                current = current.right;
            }
        }
        return result;
    }
}
`,
    },
  ],
  'prep-trees-lowest-common-ancestor-of-a-binary-tree': [
    {
      id: 'iterative-parent-map',
      label: 'Iterative parent map',
      goFile: 'iterative.go',
      python: `class TreeNode:
    def __init__(self, val: int = 0, left=None, right=None):
        self.val, self.left, self.right = val, left, right

def lowest_common_ancestor(root, p, q):
    if root is None:
        return None
    parent = {root: None}
    stack = [root]
    while stack and (p not in parent or q not in parent):
        node = stack.pop()
        if node.left is not None:
            parent[node.left] = node
            stack.append(node.left)
        if node.right is not None:
            parent[node.right] = node
            stack.append(node.right)
    if p not in parent or q not in parent:
        return None
    ancestors = set()
    while p is not None:
        ancestors.add(p)
        p = parent[p]
    while q not in ancestors:
        q = parent[q]
    return q`,
      java: `import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

class Solution {
    static class TreeNode {
        int val;
        TreeNode left, right;
    }

    TreeNode lowestCommonAncestor(TreeNode root, TreeNode first, TreeNode second) {
        if (root == null) {
            return null;
        }
        Map<TreeNode, TreeNode> parent = new HashMap<>();
        parent.put(root, null);
        ArrayDeque<TreeNode> stack = new ArrayDeque<>();
        stack.push(root);
        while (!stack.isEmpty() && (!parent.containsKey(first) || !parent.containsKey(second))) {
            TreeNode node = stack.pop();
            if (node.left != null) {
                parent.put(node.left, node);
                stack.push(node.left);
            }
            if (node.right != null) {
                parent.put(node.right, node);
                stack.push(node.right);
            }
        }
        if (!parent.containsKey(first) || !parent.containsKey(second)) {
            return null;
        }
        Set<TreeNode> ancestors = new HashSet<>();
        while (first != null) {
            ancestors.add(first);
            first = parent.get(first);
        }
        while (!ancestors.contains(second)) {
            second = parent.get(second);
        }
        return second;
    }
}
`,
    },
  ],
  'prep-arrays-find-duplicate-and-missing': [
    {
      id: 'frequency-counting',
      label: 'Frequency counting',
      goFile: 'frequency-counting.go',
      go: `func findDuplicateAndMissing(nums []int) (int, int) {
	counts := make([]int, len(nums)+1)
	for _, value := range nums {
		counts[value]++
	}
	duplicate, missing := 0, 0
	for value := 1; value <= len(nums); value++ {
		if counts[value] == 2 {
			duplicate = value
		} else if counts[value] == 0 {
			missing = value
		}
	}
	return duplicate, missing
}
`,
      python: `from typing import List, Tuple

def findDuplicateAndMissing(nums: List[int]) -> Tuple[int, int]:
    counts = [0] * (len(nums) + 1)
    for value in nums:
        counts[value] += 1
    duplicate, missing = 0, 0
    for value in range(1, len(nums) + 1):
        if counts[value] == 2:
            duplicate = value
        elif counts[value] == 0:
            missing = value
    return duplicate, missing
`,
      java: `class Solution {
    public long[] findDuplicateAndMissing(long[] nums) {
        long[] counts = new long[nums.length + 1];
        for (long value : nums) {
            counts[(int) value]++;
        }
        long duplicate = 0, missing = 0;
        for (int value = 1; value <= nums.length; value++) {
            if (counts[value] == 2) {
                duplicate = value;
            } else if (counts[value] == 0) {
                missing = value;
            }
        }
        return new long[] {duplicate, missing};
    }
}
`,
    },
  ],
  'prep-arrays-find-duplicate-number': [
    {
      id: 'hash-set-lookup',
      label: 'Hash set lookup',
      goFile: 'hash-set.go',
      go: `func findDuplicateNumber(nums []int) int {
	seen := make(map[int]struct{}, len(nums))
	for _, value := range nums {
		if _, exists := seen[value]; exists {
			return value
		}
		seen[value] = struct{}{}
	}
	return 0
}
`,
      python: `from typing import List

def findDuplicateNumber(nums: List[int]) -> int:
    seen = set()
    for value in nums:
        if value in seen:
            return value
        seen.add(value)
    return 0
`,
      java: `import java.util.HashSet;
import java.util.Set;

class Solution {
    public int findDuplicateNumber(int[] nums) {
        Set<Integer> seen = new HashSet<>();
        for (int value : nums) {
            if (!seen.add(value)) {
                return value;
            }
        }
        return 0;
    }
}
`,
    },
  ],
  'prep-arrays-find-majority-element': [
    {
      id: 'frequency-map',
      label: 'Frequency map',
      goFile: 'frequency-map.go',
      go: `func findMajorityElement(nums []int) int {
	counts := make(map[int]int, len(nums))
	threshold := len(nums) / 2
	for _, value := range nums {
		counts[value]++
		if counts[value] > threshold {
			return value
		}
	}
	return 0
}
`,
      python: `def find_majority_element(nums):
    counts = {}
    threshold = len(nums) // 2
    for value in nums:
        counts[value] = counts.get(value, 0) + 1
        if counts[value] > threshold:
            return value
    return 0
`,
      java: `import java.util.HashMap;
import java.util.Map;

class Solution {
    long findMajorityElement(long[] nums) {
        Map<Long, Integer> counts = new HashMap<>();
        int threshold = nums.length / 2;
        for (long value : nums) {
            int count = counts.getOrDefault(value, 0) + 1;
            counts.put(value, count);
            if (count > threshold) {
                return value;
            }
        }
        return 0;
    }
}
`,
    },
  ],
  'prep-arrays-jump-game': [
    {
      id: 'bottom-up-reachability',
      label: 'Bottom-up reachability DP',
      goFile: 'bottom-up-dp.go',
      go: `func jumpGame(nums []int) bool {
	if len(nums) == 0 {
		return true
	}
	reachable := make([]bool, len(nums))
	reachable[len(nums)-1] = true
	for index := len(nums) - 2; index >= 0; index-- {
		furthest := index + nums[index]
		if furthest >= len(nums)-1 {
			reachable[index] = true
			continue
		}
		for next := index + 1; next <= furthest; next++ {
			if reachable[next] {
				reachable[index] = true
				break
			}
		}
	}
	return reachable[0]
}
`,
      python: `from typing import List

def jump_game(nums: List[int]) -> bool:
    if not nums:
        return True
    reachable = [False] * len(nums)
    reachable[-1] = True
    for index in range(len(nums) - 2, -1, -1):
        furthest = min(len(nums) - 1, index + nums[index])
        for next_index in range(index + 1, furthest + 1):
            if reachable[next_index]:
                reachable[index] = True
                break
    return reachable[0]
`,
      java: `class Solution {
    public boolean jumpGame(long[] nums) {
        if (nums.length == 0) {
            return true;
        }
        boolean[] reachable = new boolean[nums.length];
        reachable[nums.length - 1] = true;
        for (int index = nums.length - 2; index >= 0; index--) {
            int furthest = (int) Math.min((long) nums.length - 1, (long) index + nums[index]);
            for (int next = index + 1; next <= furthest; next++) {
                if (reachable[next]) {
                    reachable[index] = true;
                    break;
                }
            }
        }
        return reachable[0];
    }
}
`,
    },
  ],
  'prep-arrays-max-profit-selling-stocks': [
    {
      id: 'brute-force-pairs',
      label: 'Brute-force buy/sell pairs',
      goFile: 'brute-force.go',
      go: `func maxProfitSellingStocks(prices []int) int {
	best := 0
	for buy := 0; buy < len(prices); buy++ {
		for sell := buy + 1; sell < len(prices); sell++ {
			if prices[sell]-prices[buy] > best {
				best = prices[sell] - prices[buy]
			}
		}
	}
	return best
}
`,
      python: `def maxProfitSellingStocks(prices):
    best = 0
    for buy in range(len(prices)):
        for sell in range(buy + 1, len(prices)):
            best = max(best, prices[sell] - prices[buy])
    return best
`,
      java: `class Solution {
    long maxProfitSellingStocks(long[] prices) {
        long best = 0;
        for (int buy = 0; buy < prices.length; buy++) {
            for (int sell = buy + 1; sell < prices.length; sell++) {
                best = Math.max(best, prices[sell] - prices[buy]);
            }
        }
        return best;
    }
}
`,
    },
  ],
  'prep-arrays-rotate-array': [
    {
      id: 'extra-buffer-copy',
      label: 'Extra-buffer rotation',
      goFile: 'extra-buffer.go',
      go: `func rotateArray(nums []int, k int) {
	n := len(nums)
	if n == 0 {
		return
	}
	k %= n
	rotated := make([]int, n)
	for index, value := range nums {
		rotated[(index+k)%n] = value
	}
	copy(nums, rotated)
}
`,
      python: `from typing import List

def rotateArray(nums: List[int], k: int) -> None:
    n = len(nums)
    if n == 0:
        return
    k %= n
    rotated = [0] * n
    for index, value in enumerate(nums):
        rotated[(index + k) % n] = value
    nums[:] = rotated
`,
      java: `class Solution {
    public void rotateArray(long[] nums, int k) {
        int n = nums.length;
        if (n == 0) {
            return;
        }
        k %= n;
        long[] rotated = new long[n];
        for (int index = 0; index < n; index++) {
            rotated[(index + k) % n] = nums[index];
        }
        System.arraycopy(rotated, 0, nums, 0, n);
    }
}
`,
    },
  ],
};

const ALTERNATIVE_APPROACH_TABLES: readonly Readonly<
  Record<string, readonly AlternativeApproach[]>
>[] = [
  BASE_ALTERNATIVE_APPROACHES,
  ARRAY_ALTERNATIVE_APPROACHES,
  ARRAY_EXTRA_ALTERNATIVE_APPROACHES,
  ARRAY_THIRD_ALTERNATIVE_APPROACHES,
  ARRAY_FOURTH_ALTERNATIVE_APPROACHES,
  BACKTRACKING_ALTERNATIVE_APPROACHES,
  BACKTRACKING_EXTRA_ALTERNATIVE_APPROACHES,
  BACKTRACKING_THIRD_ALTERNATIVE_APPROACHES,
  BACKTRACKING_FOURTH_ALTERNATIVE_APPROACHES,
  BACKTRACKING_FIFTH_ALTERNATIVE_APPROACHES,
  CORE_SIXTH_ALTERNATIVE_APPROACHES,
  FINAL_CORE_ALTERNATIVE_APPROACHES,
  FINAL_MISC_ALTERNATIVE_APPROACHES,
  FINAL_SORT_ALTERNATIVE_APPROACHES,
  DESIGN_ALTERNATIVE_APPROACHES,
  DESIGN_EXTRA_ALTERNATIVE_APPROACHES,
  DESIGN_THIRD_ALTERNATIVE_APPROACHES,
  DESIGN_FOURTH_ALTERNATIVE_APPROACHES,
  DESIGN_FIFTH_ALTERNATIVE_APPROACHES,
  DATABASE_ALTERNATIVE_APPROACHES,
  DP_ALTERNATIVE_APPROACHES,
  DP_EXTRA_ALTERNATIVE_APPROACHES,
  DP_THIRD_ALTERNATIVE_APPROACHES,
  DP_FOURTH_ALTERNATIVE_APPROACHES,
  GRAPH_ALTERNATIVE_APPROACHES,
  GRAPH_EXTRA_ALTERNATIVE_APPROACHES,
  GRAPH_THIRD_ALTERNATIVE_APPROACHES,
  GRAPH_FOURTH_ALTERNATIVE_APPROACHES,
  GRAPH_FIFTH_ALTERNATIVE_APPROACHES,
  GRAPH_SIXTH_ALTERNATIVE_APPROACHES,
  GREEDY_ALTERNATIVE_APPROACHES,
  HASHMAP_EXTRA_ALTERNATIVE_APPROACHES,
  INTERVAL_EXTRA_ALTERNATIVE_APPROACHES,
  LINKED_LIST_ALTERNATIVE_APPROACHES,
  LINKED_LIST_EXTRA_ALTERNATIVE_APPROACHES,
  LINKED_LIST_THIRD_ALTERNATIVE_APPROACHES,
  MATRIX_ALTERNATIVE_APPROACHES,
  MATRIX_EXTRA_ALTERNATIVE_APPROACHES,
  MATH_EXTRA_ALTERNATIVE_APPROACHES,
  MATH_THIRD_ALTERNATIVE_APPROACHES,
  MATH_FOURTH_ALTERNATIVE_APPROACHES,
  MISC_THIRD_ALTERNATIVE_APPROACHES,
  SEARCH_ALTERNATIVE_APPROACHES,
  SEARCH_EXTRA_ALTERNATIVE_APPROACHES,
  SEARCH_THIRD_ALTERNATIVE_APPROACHES,
  SORTING_EXTRA_ALTERNATIVE_APPROACHES,
  STACK_ALTERNATIVE_APPROACHES,
  STACK_EXTRA_ALTERNATIVE_APPROACHES,
  STACK_THIRD_ALTERNATIVE_APPROACHES,
  STREAMS_FOURTH_ALTERNATIVE_APPROACHES,
  STRING_ALTERNATIVE_APPROACHES,
  STRING_EXTRA_ALTERNATIVE_APPROACHES,
  STRING_THIRD_ALTERNATIVE_APPROACHES,
  STRING_FOURTH_ALTERNATIVE_APPROACHES,
  STRING_FIFTH_ALTERNATIVE_APPROACHES,
  TREE_ALTERNATIVE_APPROACHES,
  TREE_EXTRA_ALTERNATIVE_APPROACHES,
  TREE_THIRD_ALTERNATIVE_APPROACHES,
  TREE_FOURTH_ALTERNATIVE_APPROACHES,
  TRIE_FOURTH_ALTERNATIVE_APPROACHES,
];

function mergeApproachTables(
  tables: readonly Readonly<Record<string, readonly AlternativeApproach[]>>[],
): Readonly<Record<string, readonly AlternativeApproach[]>> {
  const merged: Record<string, readonly AlternativeApproach[]> = {};
  for (const table of tables) {
    for (const [problemId, approaches] of Object.entries(table)) {
      const existing = merged[problemId] ?? [];
      const existingIds = new Set(existing.map((approach) => approach.id));
      const duplicate = approaches.find((approach) => existingIds.has(approach.id));
      if (duplicate) {
        throw new Error(`Duplicate alternate approach: ${problemId}:${duplicate.id}`);
      }
      merged[problemId] = [...existing, ...approaches];
    }
  }
  return merged;
}

export const ALTERNATIVE_APPROACHES = mergeApproachTables(ALTERNATIVE_APPROACH_TABLES);

export function alternativeForGoFile(
  problemId: string,
  file: string,
): AlternativeApproach | undefined {
  return ALTERNATIVE_APPROACHES[problemId]?.find((approach) => approach.goFile === file);
}
