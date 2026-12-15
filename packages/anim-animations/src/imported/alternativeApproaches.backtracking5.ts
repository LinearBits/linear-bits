import type { AlternativeApproach } from './alternativeApproaches';

export const BACKTRACKING_FIFTH_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'imp-39-different-ways-to-add-parentheses': [
    {
      id: 'bottom-up-interval-dp',
      label: 'Bottom-up interval DP',
      goFile: 'bottom-up-interval-dp.go',
      go: `func operatorCombinations(expr string) []int {
	nums := []int{}
	ops := []byte{}
	value := 0
	for i := 0; i < len(expr); i++ {
		c := expr[i]
		if c >= '0' && c <= '9' {
			value = value*10 + int(c-'0')
			continue
		}
		nums = append(nums, value)
		ops = append(ops, c)
		value = 0
	}
	nums = append(nums, value)
	count := len(nums)
	results := make([][][]int, count)
	for start := range results {
		results[start] = make([][]int, count+1)
		results[start][start+1] = []int{nums[start]}
	}
	for length := 2; length <= count; length++ {
		for start := 0; start+length <= count; start++ {
			end := start + length
			values := []int{}
			for split := start + 1; split < end; split++ {
				op := ops[split-1]
				for _, left := range results[start][split] {
					for _, right := range results[split][end] {
						switch op {
						case '+':
							values = append(values, left+right)
						case '-':
							values = append(values, left-right)
						default:
							values = append(values, left*right)
						}
					}
				}
			}
			results[start][end] = values
		}
	}
	return results[0][count]
}
`,
      python: `def operator_combinations(expr: str) -> list[int]:
    nums: list[int] = []
    ops: list[str] = []
    value = 0
    for ch in expr:
        if ch.isdigit():
            value = value * 10 + int(ch)
        else:
            nums.append(value)
            ops.append(ch)
            value = 0
    nums.append(value)
    count = len(nums)
    results = [[[] for _ in range(count + 1)] for _ in range(count)]
    for start, number in enumerate(nums):
        results[start][start + 1] = [number]
    for length in range(2, count + 1):
        for start in range(count - length + 1):
            end = start + length
            values = []
            for split in range(start + 1, end):
                op = ops[split - 1]
                for left in results[start][split]:
                    for right in results[split][end]:
                        if op == "+":
                            values.append(left + right)
                        elif op == "-":
                            values.append(left - right)
                        else:
                            values.append(left * right)
            results[start][end] = values
    return results[0][count]
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    List<Integer> operatorCombinations(String expr) {
        List<Integer> nums = new ArrayList<>();
        List<Character> ops = new ArrayList<>();
        int value = 0;
        for (int i = 0; i < expr.length(); i++) {
            char c = expr.charAt(i);
            if (Character.isDigit(c)) {
                value = value * 10 + (c - '0');
            } else {
                nums.add(value);
                ops.add(c);
                value = 0;
            }
        }
        nums.add(value);
        int count = nums.size();
        List<List<List<Integer>>> results = new ArrayList<>();
        for (int start = 0; start < count; start++) {
            List<List<Integer>> row = new ArrayList<>();
            for (int end = 0; end <= count; end++) {
                row.add(null);
            }
            List<Integer> single = new ArrayList<>();
            single.add(nums.get(start));
            row.set(start + 1, single);
            results.add(row);
        }
        for (int length = 2; length <= count; length++) {
            for (int start = 0; start + length <= count; start++) {
                int end = start + length;
                List<Integer> values = new ArrayList<>();
                for (int split = start + 1; split < end; split++) {
                    char op = ops.get(split - 1);
                    for (int left : results.get(start).get(split)) {
                        for (int right : results.get(split).get(end)) {
                            if (op == '+') {
                                values.add(left + right);
                            } else if (op == '-') {
                                values.add(left - right);
                            } else {
                                values.add(left * right);
                            }
                        }
                    }
                }
                results.get(start).set(end, values);
            }
        }
        return results.get(0).get(count);
    }
}
`,
    },
  ],
  'imp-40-restore-ip-addresses': [
    {
      id: 'three-cut-enumeration',
      label: 'Three-cut enumeration',
      goFile: 'three-cut-enumeration.go',
      go: `func partitionCombinations(digits string) []string {
	if len(digits) > 12 {
		return []string{}
	}
	addresses := make([]string, 0)
	if len(digits) < 4 {
		return addresses
	}
	for firstEnd := 1; firstEnd <= 3 && firstEnd <= len(digits); firstEnd++ {
		if !isIPPart(digits[:firstEnd]) {
			continue
		}
		for secondEnd := firstEnd + 1; secondEnd <= firstEnd+3 && secondEnd <= len(digits); secondEnd++ {
			if !isIPPart(digits[firstEnd:secondEnd]) {
				continue
			}
			for thirdEnd := secondEnd + 1; thirdEnd <= secondEnd+3 && thirdEnd <= len(digits); thirdEnd++ {
				if !isIPPart(digits[secondEnd:thirdEnd]) || !isIPPart(digits[thirdEnd:]) {
					continue
				}
				addresses = append(
					addresses,
					digits[:firstEnd]+"."+digits[firstEnd:secondEnd]+"."+digits[secondEnd:thirdEnd]+"."+digits[thirdEnd:],
				)
			}
		}
	}
	return addresses
}

func isIPPart(part string) bool {
	if len(part) == 0 || len(part) > 3 {
		return false
	}
	if len(part) > 1 && part[0] == '0' {
		return false
	}
	value := 0
	for index := 0; index < len(part); index++ {
		value = value*10 + int(part[index]-'0')
	}
	return value <= 255
}
`,
      python: `def partition_combinations(digits):
    if len(digits) > 12:
        return []
    if len(digits) < 4:
        return []
    addresses = []
    for first_end in range(1, min(3, len(digits)) + 1):
        if not _is_ip_part(digits[:first_end]):
            continue
        for second_end in range(first_end + 1, min(first_end + 3, len(digits)) + 1):
            if not _is_ip_part(digits[first_end:second_end]):
                continue
            for third_end in range(second_end + 1, min(second_end + 3, len(digits)) + 1):
                if not _is_ip_part(digits[second_end:third_end]):
                    continue
                if not _is_ip_part(digits[third_end:]):
                    continue
                addresses.append(
                    digits[:first_end]
                    + "."
                    + digits[first_end:second_end]
                    + "."
                    + digits[second_end:third_end]
                    + "."
                    + digits[third_end:]
                )
    return addresses

def _is_ip_part(part):
    if not part or len(part) > 3:
        return False
    if len(part) > 1 and part[0] == "0":
        return False
    return int(part) <= 255
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    public List<String> partitionCombinations(String digits) {
        List<String> addresses = new ArrayList<>();
        if (digits.length() > 12 || digits.length() < 4) {
            return addresses;
        }
        for (int firstEnd = 1; firstEnd <= 3 && firstEnd <= digits.length(); firstEnd++) {
            if (!isIPPart(digits.substring(0, firstEnd))) {
                continue;
            }
            for (int secondEnd = firstEnd + 1;
                    secondEnd <= firstEnd + 3 && secondEnd <= digits.length();
                    secondEnd++) {
                if (!isIPPart(digits.substring(firstEnd, secondEnd))) {
                    continue;
                }
                for (int thirdEnd = secondEnd + 1;
                        thirdEnd <= secondEnd + 3 && thirdEnd <= digits.length();
                        thirdEnd++) {
                    if (!isIPPart(digits.substring(secondEnd, thirdEnd))
                            || !isIPPart(digits.substring(thirdEnd))) {
                        continue;
                    }
                    addresses.add(
                            digits.substring(0, firstEnd)
                                    + "."
                                    + digits.substring(firstEnd, secondEnd)
                                    + "."
                                    + digits.substring(secondEnd, thirdEnd)
                                    + "."
                                    + digits.substring(thirdEnd));
                }
            }
        }
        return addresses;
    }

    private boolean isIPPart(String part) {
        if (part.isEmpty() || part.length() > 3) {
            return false;
        }
        if (part.length() > 1 && part.charAt(0) == '0') {
            return false;
        }
        return Integer.parseInt(part) <= 255;
    }
}
`,
    },
  ],
  'imp-41-permutations': [
    {
      id: 'iterative-insertion-build',
      label: 'Iterative insertion build',
      goFile: 'iterative-insertion-build.go',
      go: `func permArray(values []int) [][]int {
	permutations := [][]int{{}}
	for _, value := range values {
		next := make([][]int, 0, len(permutations)*(len(values)+1))
		for _, permutation := range permutations {
			for position := 0; position <= len(permutation); position++ {
				row := make([]int, len(permutation)+1)
				copy(row[:position], permutation[:position])
				row[position] = value
				copy(row[position+1:], permutation[position:])
				next = append(next, row)
			}
		}
		permutations = next
	}
	return permutations
}
`,
      python: `def perm_array(values):
    permutations = [[]]
    for value in values:
        next_permutations = []
        for permutation in permutations:
            for position in range(len(permutation) + 1):
                next_permutations.append(
                    permutation[:position] + [value] + permutation[position:]
                )
        permutations = next_permutations
    return permutations
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    static List<List<Integer>> permArray(int[] values) {
        List<List<Integer>> permutations = new ArrayList<>();
        permutations.add(new ArrayList<>());
        for (int value : values) {
            List<List<Integer>> next = new ArrayList<>();
            for (List<Integer> permutation : permutations) {
                for (int position = 0; position <= permutation.size(); position++) {
                    List<Integer> row = new ArrayList<>();
                    row.addAll(permutation.subList(0, position));
                    row.add(value);
                    row.addAll(permutation.subList(position, permutation.size()));
                    next.add(row);
                }
            }
            permutations = next;
        }
        return permutations;
    }
}
`,
    },
  ],
  'imp-42-cartesian-product-of-multiple-arrays': [
    {
      id: 'iterative-product-expansion',
      label: 'Iterative product expansion',
      goFile: 'iterative-product-expansion.go',
      go: `import "strconv"

func permMultipleArrays(lists [][]string) [][]string {
	products := [][]string{{}}
	for _, choices := range lists {
		next := make([][]string, 0)
		for _, product := range products {
			for _, choice := range choices {
				row := make([]string, len(product)+1)
				copy(row, product)
				row[len(product)] = choice
				next = append(next, row)
			}
		}
		products = next
	}
	unique := make([][]string, 0, len(products))
	seen := make(map[string]bool)
	for _, product := range products {
		key := productRowKey(product)
		if seen[key] {
			continue
		}
		seen[key] = true
		unique = append(unique, product)
	}
	return unique
}

func productRowKey(row []string) string {
	key := ""
	for _, value := range row {
		key += strconv.Itoa(len(value)) + ":" + value + ";"
	}
	return key
}
`,
      python: `def perm_multiple_arrays(lists):
    products = [[]]
    for choices in lists:
        next_products = []
        for product in products:
            for choice in choices:
                next_products.append(product + [choice])
        products = next_products
    unique = []
    seen = set()
    for product in products:
        key = tuple(product)
        if key in seen:
            continue
        seen.add(key)
        unique.append(product)
    return unique
`,
      java: `import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

class Solution {
    public List<List<String>> permMultipleArrays(List<List<String>> lists) {
        List<List<String>> products = new ArrayList<>();
        products.add(new ArrayList<>());
        for (List<String> choices : lists) {
            List<List<String>> next = new ArrayList<>();
            for (List<String> product : products) {
                for (String choice : choices) {
                    List<String> row = new ArrayList<>(product);
                    row.add(choice);
                    next.add(row);
                }
            }
            products = next;
        }
        List<List<String>> unique = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (List<String> product : products) {
            if (seen.add(productRowKey(product))) {
                unique.add(product);
            }
        }
        return unique;
    }

    private String productRowKey(List<String> row) {
        StringBuilder key = new StringBuilder();
        for (String value : row) {
            key.append(value.length()).append(':').append(value).append(';');
        }
        return key.toString();
    }
}
`,
    },
  ],
  'imp-43-permutations': [
    {
      id: 'iterative-string-insertion',
      label: 'Iterative string insertion',
      goFile: 'iterative-string-insertion.go',
      go: `func permString(text string) []string {
	if len(text) == 0 {
		return []string{}
	}
	permutations := [][]byte{{}}
	for _, value := range []byte(text) {
		next := make([][]byte, 0, len(permutations)*(len(text)+1))
		for _, permutation := range permutations {
			for position := 0; position <= len(permutation); position++ {
				row := make([]byte, len(permutation)+1)
				copy(row[:position], permutation[:position])
				row[position] = value
				copy(row[position+1:], permutation[position:])
				next = append(next, row)
			}
		}
		permutations = next
	}
	result := make([]string, 0, len(permutations))
	for _, permutation := range permutations {
		result = append(result, string(permutation))
	}
	return result
}
`,
      python: `def perm_string(text):
    if not text:
        return []
    permutations = [[]]
    for value in text:
        next_permutations = []
        for permutation in permutations:
            for position in range(len(permutation) + 1):
                next_permutations.append(
                    permutation[:position] + [value] + permutation[position:]
                )
        permutations = next_permutations
    return ["".join(permutation) for permutation in permutations]
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    List<String> permString(String text) {
        if (text.isEmpty()) {
            return new ArrayList<>();
        }
        List<List<Character>> permutations = new ArrayList<>();
        permutations.add(new ArrayList<>());
        for (int index = 0; index < text.length(); index++) {
            char value = text.charAt(index);
            List<List<Character>> next = new ArrayList<>();
            for (List<Character> permutation : permutations) {
                for (int position = 0; position <= permutation.size(); position++) {
                    List<Character> row = new ArrayList<>();
                    row.addAll(permutation.subList(0, position));
                    row.add(value);
                    row.addAll(permutation.subList(position, permutation.size()));
                    next.add(row);
                }
            }
            permutations = next;
        }
        List<String> result = new ArrayList<>();
        for (List<Character> permutation : permutations) {
            StringBuilder value = new StringBuilder();
            for (char character : permutation) {
                value.append(character);
            }
            result.add(value.toString());
        }
        return result;
    }
}
`,
    },
  ],
  'imp-44-word-search': [
    {
      id: 'explicit-dfs-stack',
      label: 'Explicit DFS stack',
      goFile: 'explicit-dfs-stack.go',
      go: `type wordSearchFrame struct {
	row           int
	column        int
	index         int
	nextDirection int
}

func exist(board [][]byte, word string) bool {
	if len(word) == 0 {
		return true
	}
	if len(board) == 0 || len(board[0]) == 0 {
		return false
	}
	rows, columns := len(board), len(board[0])
	directions := [][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}}
	for row := 0; row < rows; row++ {
		for column := 0; column < columns; column++ {
			if board[row][column] != word[0] {
				continue
			}
			visited := make([][]bool, rows)
			for index := range visited {
				visited[index] = make([]bool, columns)
			}
			visited[row][column] = true
			stack := []wordSearchFrame{{row: row, column: column}}
			for len(stack) > 0 {
				top := &stack[len(stack)-1]
				if top.index == len(word)-1 {
					return true
				}
				if top.nextDirection == len(directions) {
					visited[top.row][top.column] = false
					stack = stack[:len(stack)-1]
					continue
				}
				direction := directions[top.nextDirection]
				top.nextDirection++
				nextRow := top.row + direction[0]
				nextColumn := top.column + direction[1]
				if nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns {
					continue
				}
				if visited[nextRow][nextColumn] || board[nextRow][nextColumn] != word[top.index+1] {
					continue
				}
				visited[nextRow][nextColumn] = true
				stack = append(stack, wordSearchFrame{
					row: nextRow, column: nextColumn, index: top.index + 1,
				})
			}
		}
	}
	return false
}
`,
      python: `def exist(board, word):
    if not word:
        return True
    if not board or not board[0]:
        return False
    rows, columns = len(board), len(board[0])
    directions = ((1, 0), (-1, 0), (0, 1), (0, -1))
    for row in range(rows):
        for column in range(columns):
            if board[row][column] != word[0]:
                continue
            visited = [[False] * columns for _ in range(rows)]
            visited[row][column] = True
            stack = [[row, column, 0, 0]]
            while stack:
                current = stack[-1]
                if current[2] == len(word) - 1:
                    return True
                if current[3] == len(directions):
                    visited[current[0]][current[1]] = False
                    stack.pop()
                    continue
                delta_row, delta_column = directions[current[3]]
                current[3] += 1
                next_row = current[0] + delta_row
                next_column = current[1] + delta_column
                if not (0 <= next_row < rows and 0 <= next_column < columns):
                    continue
                if visited[next_row][next_column]:
                    continue
                if board[next_row][next_column] != word[current[2] + 1]:
                    continue
                visited[next_row][next_column] = True
                stack.append([next_row, next_column, current[2] + 1, 0])
    return False
`,
      java: `import java.util.ArrayDeque;
import java.util.Deque;

class Solution {
    private static final int[][] DIRECTIONS = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
    public boolean exist(char[][] board, String word) {
        if (word.isEmpty()) {
            return true;
        }
        if (board.length == 0 || board[0].length == 0) {
            return false;
        }
        int rows = board.length;
        int columns = board[0].length;
        for (int row = 0; row < rows; row++) {
            for (int column = 0; column < columns; column++) {
                if (board[row][column] != word.charAt(0)) {
                    continue;
                }
                boolean[][] visited = new boolean[rows][columns];
                visited[row][column] = true;
                Deque<Frame> stack = new ArrayDeque<>();
                stack.push(new Frame(row, column, 0));
                while (!stack.isEmpty()) {
                    Frame current = stack.peek();
                    if (current.index == word.length() - 1) {
                        return true;
                    }
                    if (current.nextDirection == DIRECTIONS.length) {
                        visited[current.row][current.column] = false;
                        stack.pop();
                        continue;
                    }
                    int[] direction = DIRECTIONS[current.nextDirection++];
                    int nextRow = current.row + direction[0];
                    int nextColumn = current.column + direction[1];
                    if (nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns) {
                        continue;
                    }
                    if (visited[nextRow][nextColumn]
                            || board[nextRow][nextColumn] != word.charAt(current.index + 1)) {
                        continue;
                    }
                    visited[nextRow][nextColumn] = true;
                    stack.push(new Frame(nextRow, nextColumn, current.index + 1));
                }
            }
        }
        return false;
    }

    private static final class Frame {
        final int row;
        final int column;
        final int index;
        int nextDirection;
        Frame(int row, int column, int index) {
            this.row = row;
            this.column = column;
            this.index = index;
        }
    }
}
`,
    },
  ],
};
