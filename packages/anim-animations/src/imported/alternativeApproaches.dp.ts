import type { AlternativeApproach } from './alternativeApproaches';

export const DP_ALTERNATIVE_APPROACHES: Readonly<Record<string, readonly AlternativeApproach[]>> = {
  'prep-strings-word-break': [
    {
      id: 'memoized-dfs',
      label: 'Memoized depth-first search',
      goFile: 'memoized-dfs.go',
      go: `func wordBreak(s string, wordDict []string) bool {
\twords := make(map[string]bool, len(wordDict))
\tfor _, word := range wordDict {
\t\twords[word] = true
\t}
\tmemo := make(map[int]bool)
\tseen := make(map[int]bool)
\tvar canBreak func(int) bool
\tcanBreak = func(start int) bool {
\t\tif start == len(s) {
\t\t\treturn true
\t\t}
\t\tif seen[start] {
\t\t\treturn memo[start]
\t\t}
\t\tseen[start] = true
\t\tfor end := start + 1; end <= len(s); end++ {
\t\t\tif words[s[start:end]] && canBreak(end) {
\t\t\t\tmemo[start] = true
\t\t\t\treturn true
\t\t\t}
\t\t}
\t\tmemo[start] = false
\t\treturn false
\t}
\treturn canBreak(0)
}`,
      python: `def word_break(s, word_dict):
    b = s.encode('utf-8')
    words = {word.encode('utf-8') for word in word_dict}
    memo = {}

    def can_break(start):
        if start == len(b):
            return True
        if start in memo:
            return memo[start]
        for end in range(start + 1, len(b) + 1):
            if b[start:end] in words and can_break(end):
                memo[start] = True
                return True
        memo[start] = False
        return False
    return can_break(0)`,
      java: `import java.nio.charset.StandardCharsets;
import java.util.*;

class Solution {
    public boolean wordBreak(String s, List<String> wordDict) {
        byte[] b = s.getBytes(StandardCharsets.UTF_8);
        Set<String> words = new HashSet<>();
        for (String word : wordDict) {
            words.add(new String(word.getBytes(StandardCharsets.UTF_8), StandardCharsets.ISO_8859_1));
        }
        return canBreak(b, 0, words, new HashMap<>());
    }

    private boolean canBreak(byte[] b, int start, Set<String> words, Map<Integer, Boolean> memo) {
        if (start == b.length) {
            return true;
        }
        Boolean cached = memo.get(start);
        if (cached != null) {
            return cached;
        }
        for (int end = start + 1; end <= b.length; end++) {
            String word = new String(b, start, end - start, StandardCharsets.ISO_8859_1);
            if (words.contains(word) && canBreak(b, end, words, memo)) {
                memo.put(start, true);
                return true;
            }
        }
        memo.put(start, false);
        return false;
    }
}`,
    },
  ],
  'prep-strings-word-wrap': [
    {
      id: 'top-down-layout',
      label: 'Top-down layout DP',
      goFile: 'top-down-dp.go',
      go: `import "strings"

func wordWrap(words []string, maxWidth int) []string {
\tn := len(words)
\tif n == 0 {
\t\treturn []string{}
\t}
\tfor _, word := range words {
\t\tif len(word) > maxWidth {
\t\t\treturn nil
\t\t}
\t}
\tmemo := make([]int, n)
\tnext := make([]int, n)
\tcalculated := make([]bool, n)
\tmaxInt := int(^uint(0) >> 1)
\tvar minCost func(int) int
\tminCost = func(start int) int {
\t\tif start == n {
\t\t\treturn 0
\t\t}
\t\tif calculated[start] {
\t\t\treturn memo[start]
\t\t}
\t\tcalculated[start] = true
\t\tbest, bestNext := maxInt, 0
\t\tlength := 0
\t\tfor end := start; end < n; end++ {
\t\t\tif end > start {
\t\t\t\tlength++
\t\t\t}
\t\t\tlength += len(words[end])
\t\t\tif length > maxWidth {
\t\t\t\tbreak
\t\t\t}
\t\t\tcost := 0
\t\t\tif end < n-1 {
\t\t\t\tremaining := maxWidth - length
\t\t\t\tcost = remaining*remaining + minCost(end+1)
\t\t\t}
\t\t\tif cost < best {
\t\t\t\tbest = cost
\t\t\t\tbestNext = end + 1
\t\t\t}
\t\t}
\t\tmemo[start] = best
\t\tnext[start] = bestNext
\t\treturn best
\t}
\tminCost(0)
\tresult := []string{}
\tfor start := 0; start < n; {
\t\tend := next[start] - 1
\t\tresult = append(result, strings.Join(words[start:end+1], " "))
\t\tstart = next[start]
\t}
\treturn result
}`,
      python: `def word_wrap(words, max_width):
    n = len(words)
    if n == 0:
        return []
    byte_lengths = [len(word.encode('utf-8')) for word in words]
    if any(length > max_width for length in byte_lengths):
        return None
    memo = {}
    nxt = [0] * n

    def min_cost(start):
        if start == n:
            return 0
        if start in memo:
            return memo[start]
        best = (1 << 63) - 1
        best_next = 0
        length = 0
        for end in range(start, n):
            if end > start:
                length += 1
            length += byte_lengths[end]
            if length > max_width:
                break
            cost = 0
            if end < n - 1:
                remaining = max_width - length
                cost = remaining * remaining + min_cost(end + 1)
            if cost < best:
                best = cost
                best_next = end + 1
        memo[start] = best
        nxt[start] = best_next
        return best
    min_cost(0)
    result = []
    start = 0
    while start < n:
        end = nxt[start]
        result.append(' '.join(words[start:end]))
        start = end
    return result`,
      java: `import java.nio.charset.StandardCharsets;
import java.util.*;

class Solution {
    static List<String> wordWrap(String[] words, int maxWidth) {
        int n = words.length;
        if (n == 0) {
            return new ArrayList<>();
        }
        int[] byteLengths = new int[n];
        for (int index = 0; index < n; index++) {
            byteLengths[index] = words[index].getBytes(StandardCharsets.UTF_8).length;
            if (byteLengths[index] > maxWidth) {
                return null;
            }
        }
        long[] memo = new long[n];
        int[] next = new int[n];
        boolean[] calculated = new boolean[n];
        minCost(words, byteLengths, maxWidth, 0, memo, next, calculated);
        List<String> result = new ArrayList<>();
        for (int start = 0; start < n; start = next[start]) {
            result.add(joinWords(words, start, next[start]));
        }
        return result;
    }

    private static long minCost(
        String[] words,
        int[] byteLengths,
        int maxWidth,
        int start,
        long[] memo,
        int[] next,
        boolean[] calculated
    ) {
        if (start == words.length) {
            return 0;
        }
        if (calculated[start]) {
            return memo[start];
        }
        calculated[start] = true;
        long best = Long.MAX_VALUE;
        int bestNext = 0;
        long length = 0;
        for (int end = start; end < words.length; end++) {
            if (end > start) {
                length++;
            }
            length += byteLengths[end];
            if (length > maxWidth) {
                break;
            }
            long cost = 0;
            if (end < words.length - 1) {
                long remaining = maxWidth - length;
                cost = remaining * remaining + minCost(
                    words, byteLengths, maxWidth, end + 1, memo, next, calculated
                );
            }
            if (cost < best) {
                best = cost;
                bestNext = end + 1;
            }
        }
        memo[start] = best;
        next[start] = bestNext;
        return best;
    }

    private static String joinWords(String[] words, int start, int end) {
        StringBuilder result = new StringBuilder();
        for (int index = start; index < end; index++) {
            if (index > start) {
                result.append(' ');
            }
            result.append(words[index]);
        }
        return result.toString();
    }
}`,
    },
  ],
  'prep-matrices-longest-increasing-path': [
    {
      id: 'topological-layers',
      label: 'Topological layers',
      goFile: 'topological-layers.go',
      go: `func longestIncreasingPath(mat [][]int) int {
\tm, n := len(mat), len(mat[0])
\tdirs := [][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}}
\toutdegree := make([][]int, m)
\tqueue := make([][2]int, 0, m*n)
\tfor row := 0; row < m; row++ {
\t\toutdegree[row] = make([]int, n)
\t\tfor col := 0; col < n; col++ {
\t\t\tfor _, direction := range dirs {
\t\t\t\tnextRow, nextCol := row+direction[0], col+direction[1]
\t\t\t\tif nextRow >= 0 && nextCol >= 0 && nextRow < m && nextCol < n && mat[nextRow][nextCol] > mat[row][col] {
\t\t\t\t\toutdegree[row][col]++
\t\t\t\t}
\t\t\t}
\t\t\tif outdegree[row][col] == 0 {
\t\t\t\tqueue = append(queue, [2]int{row, col})
\t\t\t}
\t\t}
\t}
\tlayers := 0
\tfor len(queue) > 0 {
\t\tlevelSize := len(queue)
\t\tlayers++
\t\tfor count := 0; count < levelSize; count++ {
\t\t\tcell := queue[0]
\t\t\tqueue = queue[1:]
\t\t\tfor _, direction := range dirs {
\t\t\t\tnextRow, nextCol := cell[0]+direction[0], cell[1]+direction[1]
\t\t\t\tif nextRow >= 0 && nextCol >= 0 && nextRow < m && nextCol < n && mat[nextRow][nextCol] < mat[cell[0]][cell[1]] {
\t\t\t\t\toutdegree[nextRow][nextCol]--
\t\t\t\t\tif outdegree[nextRow][nextCol] == 0 {
\t\t\t\t\t\tqueue = append(queue, [2]int{nextRow, nextCol})
\t\t\t\t\t}
\t\t\t\t}
\t\t\t}
\t\t}
\t}
\treturn layers
}`,
      python: `from typing import List

def longestIncreasingPath(mat: List[List[int]]) -> int:
    m, n = len(mat), len(mat[0])
    directions = ((0, 1), (1, 0), (0, -1), (-1, 0))
    outdegree = [[0] * n for _ in range(m)]
    queue = []
    for row in range(m):
        for col in range(n):
            for delta_row, delta_col in directions:
                next_row, next_col = row + delta_row, col + delta_col
                if (
                    0 <= next_row < m
                    and 0 <= next_col < n
                    and mat[next_row][next_col] > mat[row][col]
                ):
                    outdegree[row][col] += 1
            if outdegree[row][col] == 0:
                queue.append((row, col))
    layers = 0
    head = 0
    while head < len(queue):
        level_end = len(queue)
        layers += 1
        while head < level_end:
            row, col = queue[head]
            head += 1
            for delta_row, delta_col in directions:
                next_row, next_col = row + delta_row, col + delta_col
                if (
                    0 <= next_row < m
                    and 0 <= next_col < n
                    and mat[next_row][next_col] < mat[row][col]
                ):
                    outdegree[next_row][next_col] -= 1
                    if outdegree[next_row][next_col] == 0:
                        queue.append((next_row, next_col))
    return layers`,
      java: `import java.util.*;

class Solution {
    public int longestIncreasingPath(int[][] mat) {
        int m = mat.length, n = mat[0].length;
        int[][] directions = {{0, 1}, {1, 0}, {0, -1}, {-1, 0}};
        int[][] outdegree = new int[m][n];
        Queue<int[]> queue = new ArrayDeque<>();
        for (int row = 0; row < m; row++) {
            for (int col = 0; col < n; col++) {
                for (int[] direction : directions) {
                    int nextRow = row + direction[0], nextCol = col + direction[1];
                    if (
                        nextRow >= 0 && nextCol >= 0 && nextRow < m && nextCol < n
                        && mat[nextRow][nextCol] > mat[row][col]
                    ) {
                        outdegree[row][col]++;
                    }
                }
                if (outdegree[row][col] == 0) {
                    queue.offer(new int[]{row, col});
                }
            }
        }
        int layers = 0;
        while (!queue.isEmpty()) {
            int levelSize = queue.size();
            layers++;
            for (int count = 0; count < levelSize; count++) {
                int[] cell = queue.poll();
                for (int[] direction : directions) {
                    int nextRow = cell[0] + direction[0], nextCol = cell[1] + direction[1];
                    if (
                        nextRow >= 0 && nextCol >= 0 && nextRow < m && nextCol < n
                        && mat[nextRow][nextCol] < mat[cell[0]][cell[1]]
                    ) {
                        outdegree[nextRow][nextCol]--;
                        if (outdegree[nextRow][nextCol] == 0) {
                            queue.offer(new int[]{nextRow, nextCol});
                        }
                    }
                }
            }
        }
        return layers;
    }
}`,
    },
  ],
  'prep-matrices-find-path-between-cells': [
    {
      id: 'iterative-dfs',
      label: 'Iterative depth-first search',
      goFile: 'iterative-dfs.go',
      go: `func findPathBetweenCells(mat [][]int, sx, sy, dx, dy int) [][2]int {
\tm, n := len(mat), len(mat[0])
\tdirs := [][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}}
\tvisited := make([][]bool, m)
\tfor row := range visited {
\t\tvisited[row] = make([]bool, n)
\t}
\tisOpen := func(row, col int) bool {
\t\treturn row >= 0 && col >= 0 && row < m && col < n && mat[row][col] != 1 && !visited[row][col]
\t}
\tif !isOpen(sx, sy) {
\t\treturn nil
\t}
\ttype frame struct {
\t\trow, col, nextDirection int
\t}
\tstack := []frame{{row: sx, col: sy}}
\tpath := [][2]int{{sx, sy}}
\tvisited[sx][sy] = true
\tfor len(stack) > 0 {
\t\ttop := &stack[len(stack)-1]
\t\tif top.row == dx && top.col == dy {
\t\t\treturn path
\t\t}
\t\tif top.nextDirection == len(dirs) {
\t\t\tstack = stack[:len(stack)-1]
\t\t\tpath = path[:len(path)-1]
\t\t\tcontinue
\t\t}
\t\tdirection := dirs[top.nextDirection]
\t\ttop.nextDirection++
\t\tnextRow, nextCol := top.row+direction[0], top.col+direction[1]
\t\tif isOpen(nextRow, nextCol) {
\t\t\tvisited[nextRow][nextCol] = true
\t\t\tstack = append(stack, frame{row: nextRow, col: nextCol})
\t\t\tpath = append(path, [2]int{nextRow, nextCol})
\t\t}
\t}
\treturn nil
}`,
      python: `from typing import List, Optional, Tuple

def find_path_between_cells(
    mat: List[List[int]], sx: int, sy: int, dx: int, dy: int
) -> Optional[List[Tuple[int, int]]]:
    m, n = len(mat), len(mat[0])
    directions = ((0, 1), (1, 0), (0, -1), (-1, 0))
    visited = [[False] * n for _ in range(m)]

    def is_open(row: int, col: int) -> bool:
        return (
            0 <= row < m
            and 0 <= col < n
            and mat[row][col] != 1
            and not visited[row][col]
        )
    if not is_open(sx, sy):
        return None
    stack = [[sx, sy, 0]]
    path = [(sx, sy)]
    visited[sx][sy] = True
    while stack:
        row, col, next_direction = stack[-1]
        if row == dx and col == dy:
            return path
        if next_direction == len(directions):
            stack.pop()
            path.pop()
            continue
        stack[-1][2] += 1
        delta_row, delta_col = directions[next_direction]
        next_row, next_col = row + delta_row, col + delta_col
        if is_open(next_row, next_col):
            visited[next_row][next_col] = True
            stack.append([next_row, next_col, 0])
            path.append((next_row, next_col))
    return None`,
      java: `import java.util.*;

class Solution {
    private static final int[][] DIRECTIONS = {{0, 1}, {1, 0}, {0, -1}, {-1, 0}};
    private static class Frame {
        int row;
        int col;
        int nextDirection;
        Frame(int row, int col) {
            this.row = row;
            this.col = col;
        }
    }

    public List<int[]> findPathBetweenCells(int[][] mat, int sx, int sy, int dx, int dy) {
        int m = mat.length, n = mat[0].length;
        boolean[][] visited = new boolean[m][n];
        if (!isOpen(mat, visited, sx, sy, m, n)) {
            return null;
        }
        Deque<Frame> stack = new ArrayDeque<>();
        List<int[]> path = new ArrayList<>();
        stack.push(new Frame(sx, sy));
        path.add(new int[]{sx, sy});
        visited[sx][sy] = true;
        while (!stack.isEmpty()) {
            Frame current = stack.peek();
            if (current.row == dx && current.col == dy) {
                return path;
            }
            if (current.nextDirection == DIRECTIONS.length) {
                stack.pop();
                path.remove(path.size() - 1);
                continue;
            }
            int[] direction = DIRECTIONS[current.nextDirection++];
            int nextRow = current.row + direction[0], nextCol = current.col + direction[1];
            if (isOpen(mat, visited, nextRow, nextCol, m, n)) {
                visited[nextRow][nextCol] = true;
                stack.push(new Frame(nextRow, nextCol));
                path.add(new int[]{nextRow, nextCol});
            }
        }
        return null;
    }

    private boolean isOpen(int[][] mat, boolean[][] visited, int row, int col, int m, int n) {
        return row >= 0 && col >= 0 && row < m && col < n && mat[row][col] != 1 && !visited[row][col];
    }
}`,
    },
  ],
  'prep-math-factorial-number': [
    {
      id: 'recursive-product',
      label: 'Recursive product',
      goFile: 'recursive-product.go',
      go: `func factorialNumber(n int) int {
\tif n < 0 {
\t\treturn 0
\t}
\tif n <= 1 {
\t\treturn 1
\t}
\treturn n * factorialNumber(n-1)
}`,
      python: `MASK = (1 << 64) - 1

def factorial_number(n):
    if n < 0:
        return 0
    if n <= 1:
        return 1
    result = n * factorial_number(n - 1)
    result &= MASK
    if result >= 1 << 63:
        result -= 1 << 64
    return result`,
      java: `class Solution {
    long factorialNumber(int n) {
        if (n < 0) {
            return 0;
        }
        if (n <= 1) {
            return 1;
        }
        return n * factorialNumber(n - 1);
    }
}`,
    },
  ],
  'prep-math-powx-n': [
    {
      id: 'recursive-exponentiation',
      label: 'Recursive exponentiation',
      goFile: 'recursive-exponentiation.go',
      go: `func myPow(x float64, n int) float64 {
\texponent := int64(n)
\tif exponent < 0 {
\t\treturn 1 / power(x, -exponent)
\t}
\treturn power(x, exponent)
}

func power(x float64, exponent int64) float64 {
\tif exponent == 0 {
\t\treturn 1
\t}
\thalf := power(x, exponent/2)
\tresult := half * half
\tif exponent%2 == 1 {
\t\tresult *= x
\t}
\treturn result
}`,
      python: `def my_pow(x: float, n: int) -> float:
    if n < 0:
        return 1 / power(x, -n)
    return power(x, n)

def power(x: float, exponent: int) -> float:
    if exponent == 0:
        return 1.0
    half = power(x, exponent // 2)
    result = half * half
    if exponent % 2 == 1:
        result *= x
    return result`,
      java: `class Solution {
    public double myPow(double x, int n) {
        long exponent = n;
        if (exponent < 0) {
            return 1 / power(x, -exponent);
        }
        return power(x, exponent);
    }

    private double power(double x, long exponent) {
        if (exponent == 0) {
            return 1.0;
        }
        double half = power(x, exponent / 2);
        double result = half * half;
        if (exponent % 2 == 1) {
            result *= x;
        }
        return result;
    }
}`,
    },
  ],
};
