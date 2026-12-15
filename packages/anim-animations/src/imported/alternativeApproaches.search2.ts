import type { AlternativeApproach } from './alternativeApproaches';

export const SEARCH_EXTRA_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'imp-45-word-search-ii': [
    {
      id: 'per-word-depth-first-search',
      label: 'Per-word depth-first search',
      goFile: 'per-word-depth-first-search.go',
      go: `func findWords(board [][]byte, words []string) []string {
	result := make([]string, 0)
	found := map[string]bool{}
	for _, word := range words {
		if word == "" || found[word] || !wordExists(board, word) {
			continue
		}
		found[word] = true
		result = append(result, word)
	}
	return result
}

func wordExists(board [][]byte, word string) bool {
	rows, columns := len(board), len(board[0])
	visited := make([][]bool, rows)
	for row := range visited {
		visited[row] = make([]bool, columns)
	}
	directions := [][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}}
	var search func(int, int, int) bool
	search = func(row, column, index int) bool {
		if index == len(word) {
			return true
		}
		if row < 0 || row >= rows || column < 0 || column >= columns ||
			visited[row][column] || board[row][column] != word[index] {
			return false
		}
		visited[row][column] = true
		for _, direction := range directions {
			if search(row+direction[0], column+direction[1], index+1) {
				visited[row][column] = false
				return true
			}
		}
		visited[row][column] = false
		return false
	}
	for row := 0; row < rows; row++ {
		for column := 0; column < columns; column++ {
			if search(row, column, 0) {
				return true
			}
		}
	}
	return false
}`,
      python: `def findWords(board: list[list[str]], words: list[str]) -> list[str]:
    rows, columns = len(board), len(board[0])

    def exists(word: str) -> bool:
        visited = [[False] * columns for _ in range(rows)]

        def search(row: int, column: int, index: int) -> bool:
            if index == len(word):
                return True
            if (
                not (0 <= row < rows and 0 <= column < columns)
                or visited[row][column]
                or board[row][column] != word[index]
            ):
                return False
            visited[row][column] = True
            for row_delta, column_delta in ((0, 1), (1, 0), (0, -1), (-1, 0)):
                if search(row + row_delta, column + column_delta, index + 1):
                    visited[row][column] = False
                    return True
            visited[row][column] = False
            return False
        return any(search(row, column, 0) for row in range(rows) for column in range(columns))
    found = set()
    result = []
    for word in words:
        if word and word not in found and exists(word):
            found.add(word)
            result.append(word)
    return result`,
      java: `import java.util.*;

class Solution {
    public List<String> findWords(char[][] board, String[] words) {
        List<String> result = new ArrayList<>();
        Set<String> found = new HashSet<>();
        for (String word : words) {
            if (word.isEmpty() || found.contains(word) || !exists(board, word)) {
                continue;
            }
            found.add(word);
            result.add(word);
        }
        return result;
    }

    private boolean exists(char[][] board, String word) {
        boolean[][] visited = new boolean[board.length][board[0].length];
        for (int row = 0; row < board.length; row++) {
            for (int column = 0; column < board[0].length; column++) {
                if (search(board, word, visited, row, column, 0)) {
                    return true;
                }
            }
        }
        return false;
    }

    private boolean search(char[][] board, String word, boolean[][] visited, int row, int column, int index) {
        if (index == word.length()) {
            return true;
        }
        if (row < 0 || row >= board.length || column < 0 || column >= board[0].length
                || visited[row][column] || board[row][column] != word.charAt(index)) {
            return false;
        }
        visited[row][column] = true;
        int[][] directions = {{0, 1}, {1, 0}, {0, -1}, {-1, 0}};
        for (int[] direction : directions) {
            if (search(board, word, visited, row + direction[0], column + direction[1], index + 1)) {
                visited[row][column] = false;
                return true;
            }
        }
        visited[row][column] = false;
        return false;
    }
}`,
    },
  ],
  'imp-47-maximum-length-of-ribbon-cut': [
    {
      id: 'candidate-length-scan',
      label: 'Candidate length scan',
      goFile: 'candidate-length-scan.go',
      go: `func cutRibbons(ribbons []int, k int) int {
	maximum := 0
	for _, ribbon := range ribbons {
		if ribbon > maximum {
			maximum = ribbon
		}
	}
	best := 0
	for length := 1; length <= maximum; length++ {
		pieces := 0
		for _, ribbon := range ribbons {
			pieces += ribbon / length
		}
		if pieces >= k {
			best = length
		}
	}
	return best
}`,
      python: `def cut_ribbons(ribbons: list[int], k: int) -> int:
    best = 0
    for length in range(1, max(ribbons, default=0) + 1):
        if sum(ribbon // length for ribbon in ribbons) >= k:
            best = length
    return best`,
      java: `class Solution {
    public int cutRibbons(int[] ribbons, int k) {
        int maximum = 0;
        for (int ribbon : ribbons) {
            maximum = Math.max(maximum, ribbon);
        }
        int best = 0;
        for (int length = 1; length <= maximum; length++) {
            long pieces = 0;
            for (int ribbon : ribbons) {
                pieces += ribbon / length;
            }
            if (pieces >= k) {
                best = length;
            }
        }
        return best;
    }
}`,
    },
  ],
  'imp-48-find-smallest-letter-greater-than-target': [
    {
      id: 'linear-first-greater-scan',
      label: 'Linear first-greater scan',
      goFile: 'linear-first-greater-scan.go',
      go: `func findSmallestLetterGreaterThanTarget(letters []string, target string) string {
	for _, letter := range letters {
		if letter > target {
			return letter
		}
	}
	return letters[0]
}`,
      python: `def find_smallest_letter_greater_than_target(letters: list[str], target: str) -> str:
    for letter in letters:
        if letter > target:
            return letter
    return letters[0]`,
      java: `class Solution {
    String findSmallestLetterGreaterThanTarget(String[] letters, String target) {
        for (String letter : letters) {
            if (letter.compareTo(target) > 0) {
                return letter;
            }
        }
        return letters[0];
    }
}`,
    },
  ],
  'imp-49-kth-largest-element-in-an-array': [
    {
      id: 'sort-based-selection',
      label: 'Sort-based selection',
      goFile: 'sort-based-selection.go',
      go: `import "sort"

func kthLargest(a []int, k int) int {
	values := append([]int(nil), a...)
	sort.Ints(values)
	return values[len(values)-k]
}

func kthSmallest(a []int, k int) int {
	values := append([]int(nil), a...)
	sort.Ints(values)
	return values[k-1]
}`,
      python: `def kth_largest(a: list[int], k: int) -> int:
    return sorted(a)[-k]

def kth_smallest(a: list[int], k: int) -> int:
    return sorted(a)[k - 1]`,
      java: `import java.util.*;

class Solution {
    int kthLargest(int[] values, int k) {
        int[] sorted = values.clone();
        Arrays.sort(sorted);
        return sorted[sorted.length - k];
    }

    int kthSmallest(int[] values, int k) {
        int[] sorted = values.clone();
        Arrays.sort(sorted);
        return sorted[k - 1];
    }
}`,
    },
  ],
  'imp-50-find-right-interval': [
    {
      id: 'nearest-start-scan',
      label: 'Nearest-start scan',
      goFile: 'nearest-start-scan.go',
      go: `func findRightInterval(intervals [][]int) []int {
	res := make([]int, len(intervals))
	for i, interval := range intervals {
		best := -1
		for j, candidate := range intervals {
			if candidate[0] >= interval[1] && (best == -1 || candidate[0] < intervals[best][0]) {
				best = j
			}
		}
		res[i] = best
	}
	return res
}`,
      python: `def find_right_interval(intervals: list[list[int]]) -> list[int]:
    res = []
    for _, end in intervals:
        best = -1
        for j, (start, _) in enumerate(intervals):
            if start >= end and (best == -1 or start < intervals[best][0]):
                best = j
        res.append(best)
    return res`,
      java: `class Solution {
    int[] findRightInterval(int[][] intervals) {
        int[] res = new int[intervals.length];
        for (int i = 0; i < intervals.length; i++) {
            int best = -1;
            for (int j = 0; j < intervals.length; j++) {
                if (intervals[j][0] >= intervals[i][1]
                        && (best == -1 || intervals[j][0] < intervals[best][0])) {
                    best = j;
                }
            }
            res[i] = best;
        }
        return res;
    }
}`,
    },
  ],
  'imp-51-missing-number-in-arithmetic-progression': [
    {
      id: 'arithmetic-series-sum',
      label: 'Arithmetic-series sum',
      goFile: 'arithmetic-series-sum.go',
      go: `func findMissingInAp(a []int) int {
	n := len(a)
	difference := (a[n-1] - a[0]) / n
	expectedTotal := (n + 1) * (2*a[0] + n*difference) / 2
	actualTotal := 0
	for _, value := range a {
		actualTotal += value
	}
	return expectedTotal - actualTotal
}`,
      python: `def find_missing_in_ap(a: list[int]) -> int:
    count = len(a)
    numerator = a[-1] - a[0]
    difference = abs(numerator) // count
    if numerator < 0:
        difference = -difference
    expected_total = (count + 1) * (2 * a[0] + count * difference) // 2
    return expected_total - sum(a)`,
      java: `class Solution {
    public long findMissingInAp(long[] values) {
        int count = values.length;
        long difference = (values[count - 1] - values[0]) / count;
        long expectedTotal = (long) (count + 1) * (2 * values[0] + (long) count * difference) / 2;
        long actualTotal = 0;
        for (long value : values) {
            actualTotal += value;
        }
        return expectedTotal - actualTotal;
    }
}`,
    },
  ],
};
