import type { AlternativeApproach } from './alternativeApproaches';

export const GRAPH_EXTRA_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-matrices-check-if-word-can-be-placed-in-crossword': [
    {
      id: 'start-and-direction',
      label: 'Start-and-direction placement',
      goFile: 'start-and-direction.go',
      go: `func placeWordInCrossword(board [][]byte, word string) bool {
	if len(board) == 0 || len(board[0]) == 0 || len(word) == 0 {
		return false
	}
	rows, columns := len(board), len(board[0])
	fits := func(row, column, rowStep, columnStep int, backwards bool) bool {
		endRow := row + (len(word)-1)*rowStep
		endColumn := column + (len(word)-1)*columnStep
		if endRow < 0 || endRow >= rows || endColumn < 0 || endColumn >= columns {
			return false
		}
		previousRow, previousColumn := row-rowStep, column-columnStep
		if previousRow >= 0 && previousRow < rows && previousColumn >= 0 && previousColumn < columns && board[previousRow][previousColumn] != '#' {
			return false
		}
		nextRow, nextColumn := endRow+rowStep, endColumn+columnStep
		if nextRow >= 0 && nextRow < rows && nextColumn >= 0 && nextColumn < columns && board[nextRow][nextColumn] != '#' {
			return false
		}
		for index := 0; index < len(word); index++ {
			wordIndex := index
			if backwards {
				wordIndex = len(word) - 1 - index
			}
			cell := board[row+index*rowStep][column+index*columnStep]
			if cell != ' ' && cell != word[wordIndex] {
				return false
			}
		}
		return true
	}
	for row := 0; row < rows; row++ {
		for column := 0; column < columns; column++ {
			if board[row][column] == '#' {
				continue
			}
			if fits(row, column, 0, 1, false) || fits(row, column, 0, 1, true) || fits(row, column, 1, 0, false) || fits(row, column, 1, 0, true) {
				return true
			}
		}
	}
	return false
}
`,
      python: `from typing import List

def placeWordInCrossword(board: List[str], word: str) -> bool:
    if not board or not board[0] or not word:
        return False
    rows, columns = len(board), len(board[0])

    def fits(
        row: int,
        column: int,
        row_step: int,
        column_step: int,
        backwards: bool,
    ) -> bool:
        end_row = row + (len(word) - 1) * row_step
        end_column = column + (len(word) - 1) * column_step
        if not (0 <= end_row < rows and 0 <= end_column < columns):
            return False
        previous_row, previous_column = row - row_step, column - column_step
        if (
            0 <= previous_row < rows
            and 0 <= previous_column < columns
            and board[previous_row][previous_column] != "#"
        ):
            return False
        next_row, next_column = end_row + row_step, end_column + column_step
        if (
            0 <= next_row < rows
            and 0 <= next_column < columns
            and board[next_row][next_column] != "#"
        ):
            return False
        for index in range(len(word)):
            word_index = len(word) - 1 - index if backwards else index
            cell = board[row + index * row_step][column + index * column_step]
            if cell != " " and cell != word[word_index]:
                return False
        return True
    for row in range(rows):
        for column in range(columns):
            if board[row][column] == "#":
                continue
            if (
                fits(row, column, 0, 1, False)
                or fits(row, column, 0, 1, True)
                or fits(row, column, 1, 0, False)
                or fits(row, column, 1, 0, True)
            ):
                return True
    return False
`,
      java: `class Solution {
    public boolean placeWordInCrossword(char[][] board, String word) {
        if (board.length == 0 || board[0].length == 0 || word.isEmpty()) {
            return false;
        }
        char[] letters = word.toCharArray();
        for (int row = 0; row < board.length; row++) {
            for (int column = 0; column < board[0].length; column++) {
                if (board[row][column] == '#') {
                    continue;
                }
                if (
                    fits(board, letters, row, column, 0, 1, false)
                        || fits(board, letters, row, column, 0, 1, true)
                        || fits(board, letters, row, column, 1, 0, false)
                        || fits(board, letters, row, column, 1, 0, true)
                ) {
                    return true;
                }
            }
        }
        return false;
    }

    private boolean fits(
        char[][] board,
        char[] letters,
        int row,
        int column,
        int rowStep,
        int columnStep,
        boolean backwards
    ) {
        int endRow = row + (letters.length - 1) * rowStep;
        int endColumn = column + (letters.length - 1) * columnStep;
        if (
            endRow < 0
                || endRow >= board.length
                || endColumn < 0
                || endColumn >= board[0].length
        ) {
            return false;
        }
        int previousRow = row - rowStep;
        int previousColumn = column - columnStep;
        if (
            previousRow >= 0
                && previousRow < board.length
                && previousColumn >= 0
                && previousColumn < board[0].length
                && board[previousRow][previousColumn] != '#'
        ) {
            return false;
        }
        int nextRow = endRow + rowStep;
        int nextColumn = endColumn + columnStep;
        if (
            nextRow >= 0
                && nextRow < board.length
                && nextColumn >= 0
                && nextColumn < board[0].length
                && board[nextRow][nextColumn] != '#'
        ) {
            return false;
        }
        for (int index = 0; index < letters.length; index++) {
            int letterIndex = backwards ? letters.length - 1 - index : index;
            char cell = board[row + index * rowStep][column + index * columnStep];
            if (cell != ' ' && cell != letters[letterIndex]) {
                return false;
            }
        }
        return true;
    }
}
`,
    },
  ],
  'prep-matrices-fill-rows-and-columns-with-1s': [
    {
      id: 'marker-arrays',
      label: 'Marker arrays',
      goFile: 'marker-arrays.go',
      go: `func fillRowsAndColumnsWith1s(mat [][]int) {
	if len(mat) == 0 || len(mat[0]) == 0 {
		return
	}
	rows, columns := len(mat), len(mat[0])
	markedRows := make([]bool, rows)
	markedColumns := make([]bool, columns)
	for row := 0; row < rows; row++ {
		for column := 0; column < columns; column++ {
			if mat[row][column] == 1 {
				markedRows[row] = true
				markedColumns[column] = true
			}
		}
	}
	for row := 0; row < rows; row++ {
		for column := 0; column < columns; column++ {
			if markedRows[row] || markedColumns[column] {
				mat[row][column] = 1
			}
		}
	}
}
`,
      python: `from typing import List

def fillRowsAndColumnsWith1s(mat: List[List[int]]) -> None:
    if not mat or not mat[0]:
        return
    rows, columns = len(mat), len(mat[0])
    marked_rows = [False] * rows
    marked_columns = [False] * columns
    for row in range(rows):
        for column in range(columns):
            if mat[row][column] == 1:
                marked_rows[row] = True
                marked_columns[column] = True
    for row in range(rows):
        for column in range(columns):
            if marked_rows[row] or marked_columns[column]:
                mat[row][column] = 1
`,
      java: `class Solution {
    void fillRowsAndColumnsWith1s(int[][] mat) {
        if (mat.length == 0 || mat[0].length == 0) {
            return;
        }
        int rows = mat.length;
        int columns = mat[0].length;
        boolean[] markedRows = new boolean[rows];
        boolean[] markedColumns = new boolean[columns];
        for (int row = 0; row < rows; row++) {
            for (int column = 0; column < columns; column++) {
                if (mat[row][column] == 1) {
                    markedRows[row] = true;
                    markedColumns[column] = true;
                }
            }
        }
        for (int row = 0; row < rows; row++) {
            for (int column = 0; column < columns; column++) {
                if (markedRows[row] || markedColumns[column]) {
                    mat[row][column] = 1;
                }
            }
        }
    }
}
`,
    },
  ],
  'prep-matrices-longest-increasing-path-in-a-matrix': [
    {
      id: 'topological-layers',
      label: 'Topological layers',
      goFile: 'topological-layers.go',
      go: `func longestIncreasingPath(matrix [][]int) int {
	if len(matrix) == 0 || len(matrix[0]) == 0 {
		return 0
	}
	rows, columns := len(matrix), len(matrix[0])
	directions := [][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}}
	outdegree := make([][]int, rows)
	for row := range outdegree {
		outdegree[row] = make([]int, columns)
	}
	queue := make([][2]int, 0, rows*columns)
	for row := 0; row < rows; row++ {
		for column := 0; column < columns; column++ {
			for _, direction := range directions {
				nextRow, nextColumn := row+direction[0], column+direction[1]
				if nextRow >= 0 && nextRow < rows && nextColumn >= 0 && nextColumn < columns && matrix[nextRow][nextColumn] > matrix[row][column] {
					outdegree[row][column]++
				}
			}
			if outdegree[row][column] == 0 {
				queue = append(queue, [2]int{row, column})
			}
		}
	}
	layers := 0
	for len(queue) > 0 {
		layerSize := len(queue)
		layers++
		for index := 0; index < layerSize; index++ {
			current := queue[0]
			queue = queue[1:]
			for _, direction := range directions {
				nextRow, nextColumn := current[0]+direction[0], current[1]+direction[1]
				if nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns || matrix[nextRow][nextColumn] >= matrix[current[0]][current[1]] {
					continue
				}
				outdegree[nextRow][nextColumn]--
				if outdegree[nextRow][nextColumn] == 0 {
					queue = append(queue, [2]int{nextRow, nextColumn})
				}
			}
		}
	}
	return layers
}
`,
      python: `from collections import deque
from typing import List

def longestIncreasingPath(matrix: List[List[int]]) -> int:
    if not matrix or not matrix[0]:
        return 0
    rows, columns = len(matrix), len(matrix[0])
    directions = ((1, 0), (-1, 0), (0, 1), (0, -1))
    outdegree = [[0] * columns for _ in range(rows)]
    queue = deque()
    for row in range(rows):
        for column in range(columns):
            for row_delta, column_delta in directions:
                next_row = row + row_delta
                next_column = column + column_delta
                if (
                    0 <= next_row < rows
                    and 0 <= next_column < columns
                    and matrix[next_row][next_column] > matrix[row][column]
                ):
                    outdegree[row][column] += 1
            if outdegree[row][column] == 0:
                queue.append((row, column))
    layers = 0
    while queue:
        layers += 1
        for _ in range(len(queue)):
            row, column = queue.popleft()
            for row_delta, column_delta in directions:
                next_row = row + row_delta
                next_column = column + column_delta
                if (
                    not (0 <= next_row < rows and 0 <= next_column < columns)
                    or matrix[next_row][next_column] >= matrix[row][column]
                ):
                    continue
                outdegree[next_row][next_column] -= 1
                if outdegree[next_row][next_column] == 0:
                    queue.append((next_row, next_column))
    return layers
`,
      java: `import java.util.ArrayDeque;
import java.util.Deque;

class Solution {
    public int longestIncreasingPath(int[][] matrix) {
        if (matrix.length == 0 || matrix[0].length == 0) {
            return 0;
        }
        int rows = matrix.length;
        int columns = matrix[0].length;
        int[][] directions = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
        int[][] outdegree = new int[rows][columns];
        Deque<int[]> queue = new ArrayDeque<>();
        for (int row = 0; row < rows; row++) {
            for (int column = 0; column < columns; column++) {
                for (int[] direction : directions) {
                    int nextRow = row + direction[0];
                    int nextColumn = column + direction[1];
                    if (
                        nextRow >= 0
                            && nextRow < rows
                            && nextColumn >= 0
                            && nextColumn < columns
                            && matrix[nextRow][nextColumn] > matrix[row][column]
                    ) {
                        outdegree[row][column]++;
                    }
                }
                if (outdegree[row][column] == 0) {
                    queue.add(new int[] {row, column});
                }
            }
        }
        int layers = 0;
        while (!queue.isEmpty()) {
            int layerSize = queue.size();
            layers++;
            for (int index = 0; index < layerSize; index++) {
                int[] current = queue.remove();
                for (int[] direction : directions) {
                    int nextRow = current[0] + direction[0];
                    int nextColumn = current[1] + direction[1];
                    if (
                        nextRow < 0
                            || nextRow >= rows
                            || nextColumn < 0
                            || nextColumn >= columns
                            || matrix[nextRow][nextColumn] >= matrix[current[0]][current[1]]
                    ) {
                        continue;
                    }
                    outdegree[nextRow][nextColumn]--;
                    if (outdegree[nextRow][nextColumn] == 0) {
                        queue.add(new int[] {nextRow, nextColumn});
                    }
                }
            }
        }
        return layers;
    }
}
`,
    },
  ],
  'prep-matrices-longest-line-of-consecutive-one-in-matrix': [
    {
      id: 'line-start-scans',
      label: 'Line-start scans',
      goFile: 'line-start-scans.go',
      go: `func longestLine(mat [][]int) int {
	if len(mat) == 0 || len(mat[0]) == 0 {
		return 0
	}
	rows, columns := len(mat), len(mat[0])
	directions := [][2]int{{0, 1}, {1, 0}, {1, 1}, {1, -1}}
	longest := 0
	for row := 0; row < rows; row++ {
		for column := 0; column < columns; column++ {
			if mat[row][column] != 1 {
				continue
			}
			for _, direction := range directions {
				previousRow, previousColumn := row-direction[0], column-direction[1]
				if previousRow >= 0 && previousRow < rows && previousColumn >= 0 && previousColumn < columns && mat[previousRow][previousColumn] == 1 {
					continue
				}
				length := 0
				currentRow, currentColumn := row, column
				for currentRow >= 0 && currentRow < rows && currentColumn >= 0 && currentColumn < columns && mat[currentRow][currentColumn] == 1 {
					length++
					currentRow += direction[0]
					currentColumn += direction[1]
				}
				if length > longest {
					longest = length
				}
			}
		}
	}
	return longest
}
`,
      python: `from typing import List

class Solution:
    def longestLine(self, mat: List[List[int]]) -> int:
        if not mat or not mat[0]:
            return 0
        rows, columns = len(mat), len(mat[0])
        directions = ((0, 1), (1, 0), (1, 1), (1, -1))
        longest = 0
        for row in range(rows):
            for column in range(columns):
                if mat[row][column] != 1:
                    continue
                for row_delta, column_delta in directions:
                    previous_row = row - row_delta
                    previous_column = column - column_delta
                    if (
                        0 <= previous_row < rows
                        and 0 <= previous_column < columns
                        and mat[previous_row][previous_column] == 1
                    ):
                        continue
                    length = 0
                    current_row, current_column = row, column
                    while (
                        0 <= current_row < rows
                        and 0 <= current_column < columns
                        and mat[current_row][current_column] == 1
                    ):
                        length += 1
                        current_row += row_delta
                        current_column += column_delta
                    longest = max(longest, length)
        return longest
`,
      java: `class Solution {
    public int longestLine(int[][] mat) {
        if (mat.length == 0 || mat[0].length == 0) {
            return 0;
        }
        int rows = mat.length;
        int columns = mat[0].length;
        int[][] directions = {{0, 1}, {1, 0}, {1, 1}, {1, -1}};
        int longest = 0;
        for (int row = 0; row < rows; row++) {
            for (int column = 0; column < columns; column++) {
                if (mat[row][column] != 1) {
                    continue;
                }
                for (int[] direction : directions) {
                    int previousRow = row - direction[0];
                    int previousColumn = column - direction[1];
                    if (
                        previousRow >= 0
                            && previousRow < rows
                            && previousColumn >= 0
                            && previousColumn < columns
                            && mat[previousRow][previousColumn] == 1
                    ) {
                        continue;
                    }
                    int length = 0;
                    int currentRow = row;
                    int currentColumn = column;
                    while (
                        currentRow >= 0
                            && currentRow < rows
                            && currentColumn >= 0
                            && currentColumn < columns
                            && mat[currentRow][currentColumn] == 1
                    ) {
                        length++;
                        currentRow += direction[0];
                        currentColumn += direction[1];
                    }
                    longest = Math.max(longest, length);
                }
            }
        }
        return longest;
    }
}
`,
    },
  ],
  'prep-matrices-min-distance-of-meeting-point': [
    {
      id: 'median-coordinates',
      label: 'Median coordinates',
      goFile: 'median-coordinates.go',
      go: `import "sort"

func minDistanceOfMeetingPoint(grid [][]int) int {
	rows := make([]int, 0)
	columns := make([]int, 0)
	for row := range grid {
		for column, value := range grid[row] {
			if value == 1 {
				rows = append(rows, row)
				columns = append(columns, column)
			}
		}
	}
	if len(rows) == 0 {
		return 0
	}
	sort.Ints(rows)
	sort.Ints(columns)
	medianRow := rows[len(rows)/2]
	medianColumn := columns[len(columns)/2]
	distance := 0
	for _, row := range rows {
		if row < medianRow {
			distance += medianRow - row
		} else {
			distance += row - medianRow
		}
	}
	for _, column := range columns {
		if column < medianColumn {
			distance += medianColumn - column
		} else {
			distance += column - medianColumn
		}
	}
	return distance
}
`,
      python: `from typing import List

def min_distance_of_meeting_point(grid: List[List[int]]) -> int:
    rows: List[int] = []
    columns: List[int] = []
    for row, values in enumerate(grid):
        for column, value in enumerate(values):
            if value == 1:
                rows.append(row)
                columns.append(column)
    if not rows:
        return 0
    rows.sort()
    columns.sort()
    median_row = rows[len(rows) // 2]
    median_column = columns[len(columns) // 2]
    return sum(abs(row - median_row) for row in rows) + sum(
        abs(column - median_column) for column in columns
    )
`,
      java: `import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

class Solution {
    static long minDistanceOfMeetingPoint(int[][] grid) {
        List<Integer> rows = new ArrayList<>();
        List<Integer> columns = new ArrayList<>();
        for (int row = 0; row < grid.length; row++) {
            for (int column = 0; column < grid[row].length; column++) {
                if (grid[row][column] == 1) {
                    rows.add(row);
                    columns.add(column);
                }
            }
        }
        if (rows.isEmpty()) {
            return 0;
        }
        Collections.sort(rows);
        Collections.sort(columns);
        int medianRow = rows.get(rows.size() / 2);
        int medianColumn = columns.get(columns.size() / 2);
        long distance = 0;
        for (int row : rows) {
            distance += Math.abs((long) row - medianRow);
        }
        for (int column : columns) {
            distance += Math.abs((long) column - medianColumn);
        }
        return distance;
    }
}
`,
    },
  ],
  'prep-matrices-nearest-bikes': [
    {
      id: 'multi-source-bfs',
      label: 'Multi-source breadth-first search',
      goFile: 'multi-source-bfs.go',
      go: `func nearestBikes(grid [][]byte) int {
	maxInt := int(^uint(0) >> 1)
	if len(grid) == 0 || len(grid[0]) == 0 {
		return maxInt
	}
	rows, columns := len(grid), len(grid[0])
	queue := make([][2]int, 0, rows*columns)
	visited := make([][]bool, rows)
	for row := range visited {
		visited[row] = make([]bool, columns)
	}
	for row := 0; row < rows; row++ {
		for column := 0; column < columns; column++ {
			if grid[row][column] == 'X' {
				queue = append(queue, [2]int{row, column})
				visited[row][column] = true
			}
		}
	}
	directions := [][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}}
	distance := 0
	for len(queue) > 0 {
		layerSize := len(queue)
		for index := 0; index < layerSize; index++ {
			current := queue[0]
			queue = queue[1:]
			if grid[current[0]][current[1]] == 'Y' {
				return distance
			}
			for _, direction := range directions {
				nextRow, nextColumn := current[0]+direction[0], current[1]+direction[1]
				if nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns || visited[nextRow][nextColumn] {
					continue
				}
				visited[nextRow][nextColumn] = true
				queue = append(queue, [2]int{nextRow, nextColumn})
			}
		}
		distance++
	}
	return maxInt
}
`,
      python: `from collections import deque
from typing import List, Tuple

def nearest_bikes(grid: List[str]) -> int:
    max_int = (1 << 63) - 1
    if not grid or not grid[0]:
        return max_int
    rows, columns = len(grid), len(grid[0])
    queue: deque[Tuple[int, int]] = deque()
    visited = [[False] * columns for _ in range(rows)]
    for row in range(rows):
        for column in range(columns):
            if grid[row][column] == "X":
                queue.append((row, column))
                visited[row][column] = True
    directions = ((1, 0), (-1, 0), (0, 1), (0, -1))
    distance = 0
    while queue:
        for _ in range(len(queue)):
            row, column = queue.popleft()
            if grid[row][column] == "Y":
                return distance
            for row_delta, column_delta in directions:
                next_row = row + row_delta
                next_column = column + column_delta
                if (
                    next_row < 0
                    or next_row >= rows
                    or next_column < 0
                    or next_column >= columns
                    or visited[next_row][next_column]
                ):
                    continue
                visited[next_row][next_column] = True
                queue.append((next_row, next_column))
        distance += 1
    return max_int
`,
      java: `import java.util.ArrayDeque;
import java.util.Deque;

class Solution {
    public long nearestBikes(byte[][] grid) {
        if (grid.length == 0 || grid[0].length == 0) {
            return Long.MAX_VALUE;
        }
        int rows = grid.length;
        int columns = grid[0].length;
        Deque<int[]> queue = new ArrayDeque<>();
        boolean[][] visited = new boolean[rows][columns];
        for (int row = 0; row < rows; row++) {
            for (int column = 0; column < columns; column++) {
                if (grid[row][column] == 'X') {
                    queue.add(new int[] {row, column});
                    visited[row][column] = true;
                }
            }
        }
        int[][] directions = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
        long distance = 0;
        while (!queue.isEmpty()) {
            int layerSize = queue.size();
            for (int index = 0; index < layerSize; index++) {
                int[] current = queue.remove();
                if (grid[current[0]][current[1]] == 'Y') {
                    return distance;
                }
                for (int[] direction : directions) {
                    int nextRow = current[0] + direction[0];
                    int nextColumn = current[1] + direction[1];
                    if (
                        nextRow < 0
                            || nextRow >= rows
                            || nextColumn < 0
                            || nextColumn >= columns
                            || visited[nextRow][nextColumn]
                    ) {
                        continue;
                    }
                    visited[nextRow][nextColumn] = true;
                    queue.add(new int[] {nextRow, nextColumn});
                }
            }
            distance++;
        }
        return Long.MAX_VALUE;
    }
}
`,
    },
  ],
  'prep-matrices-print-matrix-in-spiral-order': [
    {
      id: 'directional-walk',
      label: 'Directional walk with visited cells',
      goFile: 'directional-walk.go',
      go: `func printMatrixInSpiralOrder(mat [][]int) []int {
	if len(mat) == 0 {
		return nil
	}
	if len(mat[0]) == 0 {
		return []int{}
	}
	rows, columns := len(mat), len(mat[0])
	visited := make([][]bool, rows)
	for row := range visited {
		visited[row] = make([]bool, columns)
	}
	order := make([]int, 0, rows*columns)
	directions := [][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}}
	row, column, direction := 0, 0, 0
	for step := 0; step < rows*columns; step++ {
		order = append(order, mat[row][column])
		visited[row][column] = true
		nextRow := row + directions[direction][0]
		nextColumn := column + directions[direction][1]
		if nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns || visited[nextRow][nextColumn] {
			direction = (direction + 1) % len(directions)
			nextRow = row + directions[direction][0]
			nextColumn = column + directions[direction][1]
		}
		row, column = nextRow, nextColumn
	}
	return order
}
`,
      python: `from typing import List, Optional

def printMatrixInSpiralOrder(mat: List[List[int]]) -> Optional[List[int]]:
    if not mat:
        return None
    if not mat[0]:
        return []
    rows, columns = len(mat), len(mat[0])
    visited = [[False] * columns for _ in range(rows)]
    order: List[int] = []
    directions = ((0, 1), (1, 0), (0, -1), (-1, 0))
    row = column = direction = 0
    for _ in range(rows * columns):
        order.append(mat[row][column])
        visited[row][column] = True
        next_row = row + directions[direction][0]
        next_column = column + directions[direction][1]
        if (
            next_row < 0
            or next_row >= rows
            or next_column < 0
            or next_column >= columns
            or visited[next_row][next_column]
        ):
            direction = (direction + 1) % len(directions)
            next_row = row + directions[direction][0]
            next_column = column + directions[direction][1]
        row, column = next_row, next_column
    return order
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    static List<Long> printMatrixInSpiralOrder(long[][] mat) {
        if (mat.length == 0) {
            return null;
        }
        if (mat[0].length == 0) {
            return new ArrayList<>();
        }
        int rows = mat.length;
        int columns = mat[0].length;
        boolean[][] visited = new boolean[rows][columns];
        List<Long> order = new ArrayList<>(rows * columns);
        int[][] directions = {{0, 1}, {1, 0}, {0, -1}, {-1, 0}};
        int row = 0;
        int column = 0;
        int direction = 0;
        for (int step = 0; step < rows * columns; step++) {
            order.add(mat[row][column]);
            visited[row][column] = true;
            int nextRow = row + directions[direction][0];
            int nextColumn = column + directions[direction][1];
            if (
                nextRow < 0
                    || nextRow >= rows
                    || nextColumn < 0
                    || nextColumn >= columns
                    || visited[nextRow][nextColumn]
            ) {
                direction = (direction + 1) % directions.length;
                nextRow = row + directions[direction][0];
                nextColumn = column + directions[direction][1];
            }
            row = nextRow;
            column = nextColumn;
        }
        return order;
    }
}
`,
    },
  ],
  'prep-matrices-remove-all-ones-with-row-and-column-flips': [
    {
      id: 'xor-parity-invariant',
      label: 'XOR parity invariant',
      goFile: 'xor-parity-invariant.go',
      go: `func removeOnes(grid [][]int) bool {
	if len(grid) == 0 || len(grid[0]) == 0 {
		return true
	}
	first := grid[0][0]
	for row := 0; row < len(grid); row++ {
		for column := 0; column < len(grid[0]); column++ {
			if grid[row][column]^grid[row][0]^grid[0][column]^first != 0 {
				return false
			}
		}
	}
	return true
}
`,
      python: `from typing import List

class Solution:
    def removeOnes(self, grid: List[List[int]]) -> bool:
        if not grid or not grid[0]:
            return True
        first = grid[0][0]
        for row in range(len(grid)):
            for column in range(len(grid[0])):
                if grid[row][column] ^ grid[row][0] ^ grid[0][column] ^ first:
                    return False
        return True
`,
      java: `class Solution {
    public boolean removeOnes(int[][] grid) {
        if (grid.length == 0 || grid[0].length == 0) {
            return true;
        }
        int first = grid[0][0];
        for (int row = 0; row < grid.length; row++) {
            for (int column = 0; column < grid[0].length; column++) {
                if ((grid[row][column] ^ grid[row][0] ^ grid[0][column] ^ first) != 0) {
                    return false;
                }
            }
        }
        return true;
    }
}
`,
    },
  ],
  'prep-matrices-rotate-matrix-by-90-degrees': [
    {
      id: 'transpose-then-reverse',
      label: 'Transpose then reverse rows',
      goFile: 'transpose-then-reverse.go',
      go: `func rotateMatrixBy90Degrees(mat [][]int) {
	for row := 0; row < len(mat); row++ {
		for column := row + 1; column < len(mat); column++ {
			mat[row][column], mat[column][row] = mat[column][row], mat[row][column]
		}
	}
	for row := range mat {
		for left, right := 0, len(mat[row])-1; left < right; left, right = left+1, right-1 {
			mat[row][left], mat[row][right] = mat[row][right], mat[row][left]
		}
	}
}
`,
      python: `from typing import List

def rotate_matrix_by_90_degrees(mat: List[List[int]]) -> None:
    for row in range(len(mat)):
        for column in range(row + 1, len(mat)):
            mat[row][column], mat[column][row] = mat[column][row], mat[row][column]
    for row in mat:
        row.reverse()
`,
      java: `class Solution {
    void rotateMatrixBy90Degrees(long[][] mat) {
        for (int row = 0; row < mat.length; row++) {
            for (int column = row + 1; column < mat.length; column++) {
                long temporary = mat[row][column];
                mat[row][column] = mat[column][row];
                mat[column][row] = temporary;
            }
        }
        for (long[] row : mat) {
            for (int left = 0, right = row.length - 1; left < right; left++, right--) {
                long temporary = row[left];
                row[left] = row[right];
                row[right] = temporary;
            }
        }
    }
}
`,
    },
  ],
  'prep-matrices-spiral-matrix': [
    {
      id: 'rotate-and-peel',
      label: 'Rotate and peel rows',
      goFile: 'rotate-and-peel.go',
      go: `func spiralOrder(matrix [][]int) []int {
	if len(matrix) == 0 || len(matrix[0]) == 0 {
		return []int{}
	}
	remaining := make([][]int, len(matrix))
	for row := range matrix {
		remaining[row] = append([]int(nil), matrix[row]...)
	}
	rotateCounterclockwise := func(grid [][]int) [][]int {
		rows, columns := len(grid), len(grid[0])
		rotated := make([][]int, columns)
		for row := range rotated {
			rotated[row] = make([]int, rows)
		}
		for row := 0; row < rows; row++ {
			for column := 0; column < columns; column++ {
				rotated[columns-1-column][row] = grid[row][column]
			}
		}
		return rotated
	}
	order := make([]int, 0, len(matrix)*len(matrix[0]))
	for len(remaining) > 0 && len(remaining[0]) > 0 {
		order = append(order, remaining[0]...)
		remaining = remaining[1:]
		if len(remaining) > 0 {
			remaining = rotateCounterclockwise(remaining)
		}
	}
	return order
}
`,
      python: `from typing import List

def spiralOrder(matrix: List[List[int]]) -> List[int]:
    if not matrix or not matrix[0]:
        return []
    remaining = [row[:] for row in matrix]
    order: List[int] = []
    while remaining and remaining[0]:
        order.extend(remaining[0])
        remaining = remaining[1:]
        if remaining:
            rows, columns = len(remaining), len(remaining[0])
            rotated = [[0] * rows for _ in range(columns)]
            for row in range(rows):
                for column in range(columns):
                    rotated[columns - 1 - column][row] = remaining[row][column]
            remaining = rotated
    return order
`,
      java: `import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

class Solution {
    public List<Integer> spiralOrder(int[][] matrix) {
        List<Integer> order = new ArrayList<>();
        if (matrix.length == 0 || matrix[0].length == 0) {
            return order;
        }
        int[][] remaining = new int[matrix.length][];
        for (int row = 0; row < matrix.length; row++) {
            remaining[row] = Arrays.copyOf(matrix[row], matrix[row].length);
        }
        while (remaining.length > 0 && remaining[0].length > 0) {
            for (int value : remaining[0]) {
                order.add(value);
            }
            remaining = Arrays.copyOfRange(remaining, 1, remaining.length);
            if (remaining.length > 0) {
                remaining = rotateCounterclockwise(remaining);
            }
        }
        return order;
    }

    private int[][] rotateCounterclockwise(int[][] grid) {
        int rows = grid.length;
        int columns = grid[0].length;
        int[][] rotated = new int[columns][rows];
        for (int row = 0; row < rows; row++) {
            for (int column = 0; column < columns; column++) {
                rotated[columns - 1 - column][row] = grid[row][column];
            }
        }
        return rotated;
    }
}
`,
    },
  ],
};
