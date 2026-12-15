import type { AlternativeApproach } from './alternativeApproaches';

export const DP_FOURTH_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'imp-78-decode-ways': [
    {
      id: 'bottom-up-decoding-table',
      label: 'Bottom-up decoding table',
      goFile: 'bottom-up-decoding-table.go',
      go: `func numberOfWaysDecodingBase26(s string) int {
	if len(s) == 0 || s[0] == '0' {
		return 0
	}
	ways := make([]int, len(s)+1)
	ways[0], ways[1] = 1, 1
	for index := 2; index <= len(s); index++ {
		if s[index-1] != '0' {
			ways[index] += ways[index-1]
		}
		twoDigits := int(s[index-2]-'0')*10 + int(s[index-1]-'0')
		if twoDigits >= 10 && twoDigits <= 26 {
			ways[index] += ways[index-2]
		}
	}
	return ways[len(s)]
}`,
      python: `def number_of_ways_decoding_base26(s: str) -> int:
    if not s or s[0] == "0":
        return 0
    ways = [0] * (len(s) + 1)
    ways[0] = ways[1] = 1
    for index in range(2, len(s) + 1):
        if s[index - 1] != "0":
            ways[index] += ways[index - 1]
        two_digits = int(s[index - 2 : index])
        if 10 <= two_digits <= 26:
            ways[index] += ways[index - 2]
    return ways[-1]`,
      java: `class Solution {
    public long numberOfWaysDecodingBase26(String s) {
        if (s.isEmpty() || s.charAt(0) == '0') {
            return 0;
        }
        long[] ways = new long[s.length() + 1];
        ways[0] = ways[1] = 1;
        for (int index = 2; index <= s.length(); index++) {
            if (s.charAt(index - 1) != '0') {
                ways[index] += ways[index - 1];
            }
            int twoDigits = (s.charAt(index - 2) - '0') * 10 + (s.charAt(index - 1) - '0');
            if (twoDigits >= 10 && twoDigits <= 26) {
                ways[index] += ways[index - 2];
            }
        }
        return ways[s.length()];
    }
}`,
    },
  ],
  'imp-79-partition-array-into-two-arrays-to-minimize-sum-': [
    {
      id: 'two-pointer-meet-in-the-middle',
      label: 'Two-pointer meet in the middle',
      goFile: 'two-pointer-meet-in-the-middle.go',
      go: `import "sort"

func minimumDifference(nums []int) int {
	half := len(nums) / 2
	total := 0
	for _, value := range nums {
		total += value
	}
	leftSums := partitionSums(nums[:half])
	rightSums := partitionSums(nums[half:])
	best := int(^uint(0) >> 1)
	for leftCount := 0; leftCount <= half; leftCount++ {
		left := leftSums[leftCount]
		right := rightSums[half-leftCount]
		sort.Ints(left)
		sort.Ints(right)
		leftIndex, rightIndex := 0, len(right)-1
		for leftIndex < len(left) && rightIndex >= 0 {
			chosenSum := left[leftIndex] + right[rightIndex]
			difference := total - 2*chosenSum
			if difference < 0 {
				difference = -difference
			}
			if difference < best {
				best = difference
			}
			if 2*chosenSum > total {
				rightIndex--
			} else {
				leftIndex++
			}
		}
	}
	return best
}

func partitionSums(values []int) [][]int {
	buckets := make([][]int, len(values)+1)
	for mask := 0; mask < 1<<len(values); mask++ {
		sum, count := 0, 0
		for index, value := range values {
			if mask&(1<<index) != 0 {
				sum += value
				count++
			}
		}
		buckets[count] = append(buckets[count], sum)
	}
	return buckets
}`,
      python: `def minimum_difference(nums):
    half = len(nums) // 2
    total = sum(nums)
    left_sums = _partition_sums(nums[:half])
    right_sums = _partition_sums(nums[half:])
    best = 10**30
    for left_count in range(half + 1):
        left = sorted(left_sums[left_count])
        right = sorted(right_sums[half - left_count])
        left_index, right_index = 0, len(right) - 1
        while left_index < len(left) and right_index >= 0:
            chosen_sum = left[left_index] + right[right_index]
            best = min(best, abs(total - 2 * chosen_sum))
            if 2 * chosen_sum > total:
                right_index -= 1
            else:
                left_index += 1
    return best

def _partition_sums(values):
    buckets = [[] for _ in range(len(values) + 1)]
    for mask in range(1 << len(values)):
        subset_sum = 0
        count = 0
        for index, value in enumerate(values):
            if mask & (1 << index):
                subset_sum += value
                count += 1
        buckets[count].append(subset_sum)
    return buckets`,
      java: `import java.util.*;

class Solution {
    public long minimumDifference(long[] nums) {
        int half = nums.length / 2;
        long total = 0;
        for (long value : nums) {
            total += value;
        }
        List<List<Long>> leftSums = partitionSums(Arrays.copyOfRange(nums, 0, half));
        List<List<Long>> rightSums = partitionSums(Arrays.copyOfRange(nums, half, nums.length));
        long best = Long.MAX_VALUE;
        for (int leftCount = 0; leftCount <= half; leftCount++) {
            List<Long> left = leftSums.get(leftCount);
            List<Long> right = rightSums.get(half - leftCount);
            Collections.sort(left);
            Collections.sort(right);
            int leftIndex = 0;
            int rightIndex = right.size() - 1;
            while (leftIndex < left.size() && rightIndex >= 0) {
                long chosenSum = left.get(leftIndex) + right.get(rightIndex);
                best = Math.min(best, Math.abs(total - 2 * chosenSum));
                if (2 * chosenSum > total) {
                    rightIndex--;
                } else {
                    leftIndex++;
                }
            }
        }
        return best;
    }

    private List<List<Long>> partitionSums(long[] values) {
        List<List<Long>> buckets = new ArrayList<>();
        for (int count = 0; count <= values.length; count++) {
            buckets.add(new ArrayList<>());
        }
        for (int mask = 0; mask < (1 << values.length); mask++) {
            long sum = 0;
            int count = 0;
            for (int index = 0; index < values.length; index++) {
                if ((mask & (1 << index)) != 0) {
                    sum += values[index];
                    count++;
                }
            }
            buckets.get(count).add(sum);
        }
        return buckets;
    }
}`,
    },
  ],
  'imp-80-race-car': [
    {
      id: 'distance-decomposition-dp',
      label: 'Distance decomposition DP',
      goFile: 'distance-decomposition-dp.go',
      go: `func racecar(target int) int {
	if target == 0 {
		return 0
	}
	moves := make([]int, target+1)
	for distance := 1; distance <= target; distance++ {
		accelerations := 1
		for (1<<accelerations)-1 < distance {
			accelerations++
		}
		fullDistance := (1 << accelerations) - 1
		if fullDistance == distance {
			moves[distance] = accelerations
			continue
		}
		best := accelerations + 1 + moves[fullDistance-distance]
		forwardAccelerations := accelerations - 1
		forwardDistance := (1 << forwardAccelerations) - 1
		for reverseAccelerations := 0; reverseAccelerations < forwardAccelerations; reverseAccelerations++ {
			backwardDistance := (1 << reverseAccelerations) - 1
			remaining := distance - forwardDistance + backwardDistance
			candidate := forwardAccelerations + 1 + reverseAccelerations + 1 + moves[remaining]
			if candidate < best {
				best = candidate
			}
		}
		moves[distance] = best
	}
	return moves[target]
}`,
      python: `def racecar(target: int) -> int:
    if target == 0:
        return 0
    moves = [0] * (target + 1)
    for distance in range(1, target + 1):
        accelerations = 1
        while (1 << accelerations) - 1 < distance:
            accelerations += 1
        full_distance = (1 << accelerations) - 1
        if full_distance == distance:
            moves[distance] = accelerations
            continue
        best = accelerations + 1 + moves[full_distance - distance]
        forward_accelerations = accelerations - 1
        forward_distance = (1 << forward_accelerations) - 1
        for reverse_accelerations in range(forward_accelerations):
            backward_distance = (1 << reverse_accelerations) - 1
            remaining = distance - forward_distance + backward_distance
            best = min(
                best,
                forward_accelerations
                + 1
                + reverse_accelerations
                + 1
                + moves[remaining],
            )
        moves[distance] = best
    return moves[target]`,
      java: `class Solution {
    public int racecar(int target) {
        if (target == 0) {
            return 0;
        }
        int[] moves = new int[target + 1];
        for (int distance = 1; distance <= target; distance++) {
            int accelerations = 1;
            while ((1 << accelerations) - 1 < distance) {
                accelerations++;
            }
            int fullDistance = (1 << accelerations) - 1;
            if (fullDistance == distance) {
                moves[distance] = accelerations;
                continue;
            }
            int best = accelerations + 1 + moves[fullDistance - distance];
            int forwardAccelerations = accelerations - 1;
            int forwardDistance = (1 << forwardAccelerations) - 1;
            for (int reverseAccelerations = 0; reverseAccelerations < forwardAccelerations; reverseAccelerations++) {
                int backwardDistance = (1 << reverseAccelerations) - 1;
                int remaining = distance - forwardDistance + backwardDistance;
                best = Math.min(
                    best,
                    forwardAccelerations + 1 + reverseAccelerations + 1 + moves[remaining]
                );
            }
            moves[distance] = best;
        }
        return moves[target];
    }
}`,
    },
  ],
  'imp-81-range-sum-query-2d-immutable': [
    {
      id: 'row-prefix-sums',
      label: 'Row prefix sums',
      goFile: 'row-prefix-sums.go',
      go: `func newRangeSumMatrix(matrix [][]int) [][]int {
	prefix := make([][]int, len(matrix))
	for row, values := range matrix {
		prefix[row] = make([]int, len(values)+1)
		for column, value := range values {
			prefix[row][column+1] = prefix[row][column] + value
		}
	}
	return prefix
}

func rangeSumQueryInMatrix(prefix [][]int, row1, col1, row2, col2 int) int {
	sum := 0
	for row := row1; row <= row2; row++ {
		sum += prefix[row][col2+1] - prefix[row][col1]
	}
	return sum
}`,
      python: `def new_range_sum_matrix(matrix):
    prefix = []
    for values in matrix:
        row = [0]
        for value in values:
            row.append(row[-1] + value)
        prefix.append(row)
    return prefix

def range_sum_query_in_matrix(prefix, row1, col1, row2, col2):
    return sum(prefix[row][col2 + 1] - prefix[row][col1] for row in range(row1, row2 + 1))

def range_sum_query_2d(matrix, row1, col1, row2, col2):
    prefix = new_range_sum_matrix(matrix)
    return range_sum_query_in_matrix(prefix, row1, col1, row2, col2)`,
      java: `class Solution {
    int[][] newRangeSumMatrix(int[][] matrix) {
        int[][] prefix = new int[matrix.length][];
        for (int row = 0; row < matrix.length; row++) {
            prefix[row] = new int[matrix[row].length + 1];
            for (int column = 0; column < matrix[row].length; column++) {
                prefix[row][column + 1] = prefix[row][column] + matrix[row][column];
            }
        }
        return prefix;
    }

    int rangeSumQueryInMatrix(int[][] prefix, int row1, int col1, int row2, int col2) {
        int sum = 0;
        for (int row = row1; row <= row2; row++) {
            sum += prefix[row][col2 + 1] - prefix[row][col1];
        }
        return sum;
    }

    int rangeSumQuery2D(int[][] matrix, int row1, int col1, int row2, int col2) {
        int[][] prefix = newRangeSumMatrix(matrix);
        return rangeSumQueryInMatrix(prefix, row1, col1, row2, col2);
    }
}`,
    },
  ],
  'imp-82-regular-expression-matching': [
    {
      id: 'bottom-up-regex-table',
      label: 'Bottom-up regex table',
      goFile: 'bottom-up-regex-table.go',
      go: `func isMatch(s string, p string) bool {
	matches := make([][]bool, len(s)+1)
	for index := range matches {
		matches[index] = make([]bool, len(p)+1)
	}
	matches[0][0] = true
	for patternIndex := 2; patternIndex <= len(p); patternIndex++ {
		if p[patternIndex-1] == '*' {
			matches[0][patternIndex] = matches[0][patternIndex-2]
		}
	}
	for stringIndex := 1; stringIndex <= len(s); stringIndex++ {
		for patternIndex := 1; patternIndex <= len(p); patternIndex++ {
			patternCharacter := p[patternIndex-1]
			if patternCharacter == '*' && patternIndex >= 2 {
				matches[stringIndex][patternIndex] = matches[stringIndex][patternIndex-2]
				previousPatternCharacter := p[patternIndex-2]
				if previousPatternCharacter == '.' || previousPatternCharacter == s[stringIndex-1] {
					matches[stringIndex][patternIndex] = matches[stringIndex][patternIndex] ||
						matches[stringIndex-1][patternIndex]
				}
			} else if patternCharacter == '.' || patternCharacter == s[stringIndex-1] {
				matches[stringIndex][patternIndex] = matches[stringIndex-1][patternIndex-1]
			}
		}
	}
	return matches[len(s)][len(p)]
}`,
      python: `def is_match(s: str, p: str) -> bool:
    matches = [[False] * (len(p) + 1) for _ in range(len(s) + 1)]
    matches[0][0] = True
    for pattern_index in range(2, len(p) + 1):
        if p[pattern_index - 1] == "*":
            matches[0][pattern_index] = matches[0][pattern_index - 2]
    for string_index in range(1, len(s) + 1):
        for pattern_index in range(1, len(p) + 1):
            pattern_character = p[pattern_index - 1]
            if pattern_character == "*" and pattern_index >= 2:
                matches[string_index][pattern_index] = matches[string_index][pattern_index - 2]
                previous_pattern_character = p[pattern_index - 2]
                if previous_pattern_character == "." or previous_pattern_character == s[string_index - 1]:
                    matches[string_index][pattern_index] |= matches[string_index - 1][pattern_index]
            elif pattern_character == "." or pattern_character == s[string_index - 1]:
                matches[string_index][pattern_index] = matches[string_index - 1][pattern_index - 1]
    return matches[-1][-1]`,
      java: `class Solution {
    public boolean isMatch(String s, String p) {
        boolean[][] matches = new boolean[s.length() + 1][p.length() + 1];
        matches[0][0] = true;
        for (int patternIndex = 2; patternIndex <= p.length(); patternIndex++) {
            if (p.charAt(patternIndex - 1) == '*') {
                matches[0][patternIndex] = matches[0][patternIndex - 2];
            }
        }
        for (int stringIndex = 1; stringIndex <= s.length(); stringIndex++) {
            for (int patternIndex = 1; patternIndex <= p.length(); patternIndex++) {
                char patternCharacter = p.charAt(patternIndex - 1);
                if (patternCharacter == '*' && patternIndex >= 2) {
                    matches[stringIndex][patternIndex] = matches[stringIndex][patternIndex - 2];
                    char previousPatternCharacter = p.charAt(patternIndex - 2);
                    if (previousPatternCharacter == '.' || previousPatternCharacter == s.charAt(stringIndex - 1)) {
                        matches[stringIndex][patternIndex] |= matches[stringIndex - 1][patternIndex];
                    }
                } else if (patternCharacter == '.' || patternCharacter == s.charAt(stringIndex - 1)) {
                    matches[stringIndex][patternIndex] = matches[stringIndex - 1][patternIndex - 1];
                }
            }
        }
        return matches[s.length()][p.length()];
    }
}`,
    },
  ],
  'imp-83-sentence-screen-fitting': [
    {
      id: 'row-transition-cache',
      label: 'Row transition cache',
      goFile: 'row-transition-cache.go',
      go: `func wordsTyping(sentence []string, rows int, cols int) int {
	if len(sentence) == 0 || rows == 0 || cols == 0 {
		return 0
	}
	nextStart := make([]int, len(sentence))
	completed := make([]int, len(sentence))
	for start := range sentence {
		used, index, count := 0, start, 0
		for used+len(sentence[index]) <= cols {
			used += len(sentence[index]) + 1
			index++
			if index == len(sentence) {
				index = 0
				count++
			}
		}
		nextStart[start] = index
		completed[start] = count
	}
	total, start := 0, 0
	for row := 0; row < rows; row++ {
		total += completed[start]
		start = nextStart[start]
	}
	return total
}`,
      python: `def wordsTyping(sentence, rows: int, cols: int) -> int:
    if not sentence or rows == 0 or cols == 0:
        return 0
    next_start = [0] * len(sentence)
    completed = [0] * len(sentence)
    for start in range(len(sentence)):
        used = 0
        index = start
        count = 0
        while used + len(sentence[index]) <= cols:
            used += len(sentence[index]) + 1
            index += 1
            if index == len(sentence):
                index = 0
                count += 1
        next_start[start] = index
        completed[start] = count
    total = 0
    start = 0
    for _ in range(rows):
        total += completed[start]
        start = next_start[start]
    return total`,
      java: `class Solution {
    public int wordsTyping(String[] sentence, int rows, int cols) {
        if (sentence.length == 0 || rows == 0 || cols == 0) {
            return 0;
        }
        int[] nextStart = new int[sentence.length];
        int[] completed = new int[sentence.length];
        for (int start = 0; start < sentence.length; start++) {
            int used = 0;
            int index = start;
            int count = 0;
            while (used + sentence[index].length() <= cols) {
                used += sentence[index].length() + 1;
                index++;
                if (index == sentence.length) {
                    index = 0;
                    count++;
                }
            }
            nextStart[start] = index;
            completed[start] = count;
        }
        int total = 0;
        int start = 0;
        for (int row = 0; row < rows; row++) {
            total += completed[start];
            start = nextStart[start];
        }
        return total;
    }
}`,
    },
  ],
};
