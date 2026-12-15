import type { AlternativeApproach } from './alternativeApproaches';

export const GRAPH_FIFTH_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'imp-8-merging-communities': [
    {
      id: 'iterative-rank-union-find',
      label: 'Iterative rank union-find',
      goFile: 'iterative-rank-union-find.go',
      go: `import (
	"bufio"
	"fmt"
	"io"
)

type DSU struct {
	parent []int
	rank   []int
	size   []int
}

func NewDSU(n int) *DSU {
	parent := make([]int, n+1)
	rank := make([]int, n+1)
	size := make([]int, n+1)
	for index := range parent {
		parent[index] = index
		size[index] = 1
	}
	return &DSU{parent: parent, rank: rank, size: size}
}

func (d *DSU) Find(x int) int {
	root := x
	for d.parent[root] != root {
		root = d.parent[root]
	}
	for x != root {
		parent := d.parent[x]
		d.parent[x] = root
		x = parent
	}
	return root
}

func (d *DSU) Union(x, y int) {
	left, right := d.Find(x), d.Find(y)
	if left == right {
		return
	}
	if d.rank[left] < d.rank[right] {
		left, right = right, left
	}
	d.parent[right] = left
	d.size[left] += d.size[right]
	if d.rank[left] == d.rank[right] {
		d.rank[left]++
	}
}

func (d *DSU) Size(x int) int {
	return d.size[d.Find(x)]
}

func SolveMergingCommunities(r io.Reader, w io.Writer) {
	reader := bufio.NewReader(r)
	writer := bufio.NewWriter(w)
	defer writer.Flush()
	var n, queries int
	if _, err := fmt.Fscan(reader, &n, &queries); err != nil {
		return
	}
	dsu := NewDSU(n)
	for query := 0; query < queries; query++ {
		var operation string
		if _, err := fmt.Fscan(reader, &operation); err != nil {
			return
		}
		switch operation {
		case "M":
			var left, right int
			fmt.Fscan(reader, &left, &right)
			dsu.Union(left, right)
		case "Q":
			var member int
			fmt.Fscan(reader, &member)
			fmt.Fprintln(writer, dsu.Size(member))
		}
	}
}`,
      python: `class DisjointSet:
    def __init__(self, size: int):
        self.parent = list(range(size + 1))
        self.rank = [0] * (size + 1)
        self.size = [1] * (size + 1)

    def find(self, member: int) -> int:
        root = member
        while self.parent[root] != root:
            root = self.parent[root]
        while member != root:
            parent = self.parent[member]
            self.parent[member] = root
            member = parent
        return root

    def union(self, left: int, right: int) -> None:
        left, right = self.find(left), self.find(right)
        if left == right:
            return
        if self.rank[left] < self.rank[right]:
            left, right = right, left
        self.parent[right] = left
        self.size[left] += self.size[right]
        if self.rank[left] == self.rank[right]:
            self.rank[left] += 1

    def component_size(self, member: int) -> int:
        return self.size[self.find(member)]

def solve_merging_communities(r, w):
    tokens = r.read().split()
    if len(tokens) < 2:
        return
    members, queries = int(tokens[0]), int(tokens[1])
    groups = DisjointSet(members)
    index = 2
    for _ in range(queries):
        operation = tokens[index]
        if operation == "M":
            groups.union(int(tokens[index + 1]), int(tokens[index + 2]))
            index += 3
        elif operation == "Q":
            w.write(str(groups.component_size(int(tokens[index + 1]))) + "\\n")
            index += 2`,
      java: `import java.io.*;
import java.util.*;

class Solution {
    void solveMergingCommunities(Reader input, Writer output) throws IOException {
        Scanner scanner = new Scanner(input);
        if (!scanner.hasNextInt()) {
            return;
        }
        int members = scanner.nextInt();
        int queries = scanner.nextInt();
        DisjointSet groups = new DisjointSet(members);
        for (int query = 0; query < queries; query++) {
            String operation = scanner.next();
            if (operation.equals("M")) {
                groups.union(scanner.nextInt(), scanner.nextInt());
            } else if (operation.equals("Q")) {
                output.append(Integer.toString(groups.componentSize(scanner.nextInt()))).append('\\n');
            }
        }
        output.flush();
    }

    private static class DisjointSet {
        private final int[] parent;
        private final int[] rank;
        private final int[] size;
        DisjointSet(int members) {
            parent = new int[members + 1];
            rank = new int[members + 1];
            size = new int[members + 1];
            for (int member = 0; member <= members; member++) {
                parent[member] = member;
                size[member] = 1;
            }
        }

        int find(int member) {
            int root = member;
            while (parent[root] != root) {
                root = parent[root];
            }
            while (member != root) {
                int previous = parent[member];
                parent[member] = root;
                member = previous;
            }
            return root;
        }

        void union(int left, int right) {
            left = find(left);
            right = find(right);
            if (left == right) {
                return;
            }
            if (rank[left] < rank[right]) {
                int temporary = left;
                left = right;
                right = temporary;
            }
            parent[right] = left;
            size[left] += size[right];
            if (rank[left] == rank[right]) {
                rank[left]++;
            }
        }

        int componentSize(int member) {
            return size[find(member)];
        }
    }
}`,
    },
  ],
  'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati': [
    {
      id: 'remaining-budget-dominance',
      label: 'Remaining-budget dominance',
      goFile: 'remaining-budget-dominance.go',
      go: `func shortestPath(grid [][]int, k int) int {
	rows, columns := len(grid), len(grid[0])
	if rows == 1 && columns == 1 {
		return 0
	}
	best := make([][]int, rows)
	for row := range best {
		best[row] = make([]int, columns)
		for column := range best[row] {
			best[row][column] = -1
		}
	}
	type state struct {
		row, column, remaining int
	}
	queue := []state{{row: 0, column: 0, remaining: k}}
	best[0][0] = k
	directions := [][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}}
	for steps, head := 0, 0; head < len(queue); steps++ {
		levelEnd := len(queue)
		for ; head < levelEnd; head++ {
			current := queue[head]
			for _, direction := range directions {
				nextRow := current.row + direction[0]
				nextColumn := current.column + direction[1]
				if nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns {
					continue
				}
				remaining := current.remaining - grid[nextRow][nextColumn]
				if remaining < 0 || remaining <= best[nextRow][nextColumn] {
					continue
				}
				if nextRow == rows-1 && nextColumn == columns-1 {
					return steps + 1
				}
				best[nextRow][nextColumn] = remaining
				queue = append(queue, state{row: nextRow, column: nextColumn, remaining: remaining})
			}
		}
	}
	return -1
}`,
      python: `from collections import deque

def shortest_path(grid: list[list[int]], k: int) -> int:
    rows, columns = len(grid), len(grid[0])
    if rows == 1 and columns == 1:
        return 0
    best = [[-1] * columns for _ in range(rows)]
    best[0][0] = k
    queue = deque([(0, 0, k, 0)])
    directions = ((0, 1), (1, 0), (0, -1), (-1, 0))
    while queue:
        row, column, remaining, steps = queue.popleft()
        for row_delta, column_delta in directions:
            next_row, next_column = row + row_delta, column + column_delta
            if not (0 <= next_row < rows and 0 <= next_column < columns):
                continue
            next_remaining = remaining - grid[next_row][next_column]
            if next_remaining < 0 or next_remaining <= best[next_row][next_column]:
                continue
            if next_row == rows - 1 and next_column == columns - 1:
                return steps + 1
            best[next_row][next_column] = next_remaining
            queue.append((next_row, next_column, next_remaining, steps + 1))
    return -1`,
      java: `import java.util.*;

class Solution {
    int shortestPath(int[][] grid, int k) {
        int rows = grid.length;
        int columns = grid[0].length;
        if (rows == 1 && columns == 1) {
            return 0;
        }
        int[][] best = new int[rows][columns];
        for (int[] row : best) {
            Arrays.fill(row, -1);
        }
        best[0][0] = k;
        ArrayDeque<int[]> queue = new ArrayDeque<>();
        queue.add(new int[] {0, 0, k, 0});
        int[][] directions = {{0, 1}, {1, 0}, {0, -1}, {-1, 0}};
        while (!queue.isEmpty()) {
            int[] current = queue.remove();
            for (int[] direction : directions) {
                int nextRow = current[0] + direction[0];
                int nextColumn = current[1] + direction[1];
                if (nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns) {
                    continue;
                }
                int remaining = current[2] - grid[nextRow][nextColumn];
                if (remaining < 0 || remaining <= best[nextRow][nextColumn]) {
                    continue;
                }
                if (nextRow == rows - 1 && nextColumn == columns - 1) {
                    return current[3] + 1;
                }
                best[nextRow][nextColumn] = remaining;
                queue.add(new int[] {nextRow, nextColumn, remaining, current[3] + 1});
            }
        }
        return -1;
    }
}`,
    },
  ],
  'imp-13-robot-room-cleaner': [
    {
      id: 'iterative-backtracking-stack',
      label: 'Iterative backtracking stack',
      goFile: 'iterative-backtracking-stack.go',
      go: `type Robot interface {
	Move() bool
	TurnLeft()
	TurnRight()
	Clean()
}

type cleaningFrame struct {
	row, column int
	direction   int
	nextBranch  int
}

func cleanRoom(robot Robot) {
	directions := [][2]int{{-1, 0}, {0, 1}, {1, 0}, {0, -1}}
	visited := map[[2]int]bool{{0, 0}: true}
	stack := []cleaningFrame{{row: 0, column: 0, direction: 0}}
	robot.Clean()
	for len(stack) > 0 {
		current := &stack[len(stack)-1]
		if current.nextBranch == 4 {
			stack = stack[:len(stack)-1]
			if len(stack) > 0 {
				robot.TurnRight()
				robot.TurnRight()
				robot.Move()
				robot.TurnRight()
				robot.TurnRight()
				robot.TurnRight()
			}
			continue
		}
		branch := current.nextBranch
		current.nextBranch++
		direction := (current.direction + branch) % 4
		nextRow := current.row + directions[direction][0]
		nextColumn := current.column + directions[direction][1]
		position := [2]int{nextRow, nextColumn}
		if visited[position] {
			robot.TurnRight()
			continue
		}
		if !robot.Move() {
			robot.TurnRight()
			continue
		}
		visited[position] = true
		robot.Clean()
		stack = append(stack, cleaningFrame{row: nextRow, column: nextColumn, direction: direction})
	}
}`,
      python: `from typing import Protocol

class Robot(Protocol):
    def move(self) -> bool: ...
    def turnLeft(self) -> None: ...
    def turnRight(self) -> None: ...
    def clean(self) -> None: ...

def cleanRoom(robot: "Robot") -> None:
    directions = ((-1, 0), (0, 1), (1, 0), (0, -1))
    visited = {(0, 0)}
    # Each frame is [row, column, heading on entry, next branch to try].
    stack = [[0, 0, 0, 0]]
    robot.clean()
    while stack:
        row, column, direction, next_branch = stack[-1]
        if next_branch == 4:
            stack.pop()
            if stack:
                robot.turnRight()
                robot.turnRight()
                robot.move()
                robot.turnRight()
                robot.turnRight()
                robot.turnRight()
            continue
        stack[-1][3] += 1
        next_direction = (direction + next_branch) % 4
        row_delta, column_delta = directions[next_direction]
        next_position = (row + row_delta, column + column_delta)
        if next_position in visited:
            robot.turnRight()
            continue
        if not robot.move():
            robot.turnRight()
            continue
        visited.add(next_position)
        robot.clean()
        stack.append([next_position[0], next_position[1], next_direction, 0])`,
      java: `import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashSet;
import java.util.Set;

class Solution {
    interface Robot {
        boolean move();
        void turnLeft();
        void turnRight();
        void clean();
    }

    private static final int[][] DIRECTIONS = {{-1, 0}, {0, 1}, {1, 0}, {0, -1}};

    public void cleanRoom(Robot robot) {
        Set<String> visited = new HashSet<>();
        visited.add("0,0");
        // Each frame is {row, column, heading on entry, next branch to try}.
        Deque<int[]> stack = new ArrayDeque<>();
        stack.push(new int[] {0, 0, 0, 0});
        robot.clean();
        while (!stack.isEmpty()) {
            int[] current = stack.peek();
            if (current[3] == 4) {
                stack.pop();
                if (!stack.isEmpty()) {
                    robot.turnRight();
                    robot.turnRight();
                    robot.move();
                    robot.turnRight();
                    robot.turnRight();
                    robot.turnRight();
                }
                continue;
            }
            int direction = (current[2] + current[3]++) % 4;
            int nextRow = current[0] + DIRECTIONS[direction][0];
            int nextColumn = current[1] + DIRECTIONS[direction][1];
            String position = nextRow + "," + nextColumn;
            if (visited.contains(position)) {
                robot.turnRight();
                continue;
            }
            if (!robot.move()) {
                robot.turnRight();
                continue;
            }
            visited.add(position);
            robot.clean();
            stack.push(new int[] {nextRow, nextColumn, direction, 0});
        }
    }
}`,
    },
  ],
  'imp-14-the-earliest-moment-when-everyone-become-friends': [
    {
      id: 'binary-search-connectivity-time',
      label: 'Binary-search connectivity time',
      goFile: 'binary-search-connectivity-time.go',
      go: `import "sort"

func earliestAcq(logs [][]int, n int) int {
	ordered := append([][]int(nil), logs...)
	sort.Slice(ordered, func(left, right int) bool {
		return ordered[left][0] < ordered[right][0]
	})
	if len(ordered) == 0 {
		return -1
	}
	connectedBy := func(last int) bool {
		parent := make([]int, n)
		size := make([]int, n)
		for index := range parent {
			parent[index] = index
			size[index] = 1
		}
		groups := n
		var find func(int) int
		find = func(member int) int {
			if parent[member] != member {
				parent[member] = find(parent[member])
			}
			return parent[member]
		}
		for index := 0; index <= last; index++ {
			left, right := find(ordered[index][1]), find(ordered[index][2])
			if left == right {
				continue
			}
			if size[left] < size[right] {
				left, right = right, left
			}
			parent[right] = left
			size[left] += size[right]
			groups--
		}
		return groups == 1
	}
	if !connectedBy(len(ordered) - 1) {
		return -1
	}
	left, right := 0, len(ordered)-1
	for left < right {
		middle := left + (right-left)/2
		if connectedBy(middle) {
			right = middle
		} else {
			left = middle + 1
		}
	}
	return ordered[left][0]
}`,
      python: `def earliest_acq(logs: list[list[int]], n: int) -> int:
    ordered = sorted(logs)
    if not ordered:
        return -1

    def connected_by(last: int) -> bool:
        parent = list(range(n))
        size = [1] * n
        groups = n

        def find(member: int) -> int:
            while parent[member] != member:
                parent[member] = parent[parent[member]]
                member = parent[member]
            return member
        for _, left, right in ordered[: last + 1]:
            left, right = find(left), find(right)
            if left == right:
                continue
            if size[left] < size[right]:
                left, right = right, left
            parent[right] = left
            size[left] += size[right]
            groups -= 1
        return groups == 1
    if not connected_by(len(ordered) - 1):
        return -1
    left, right = 0, len(ordered) - 1
    while left < right:
        middle = left + (right - left) // 2
        if connected_by(middle):
            right = middle
        else:
            left = middle + 1
    return ordered[left][0]`,
      java: `import java.util.*;

class Solution {
    int earliestAcq(int[][] logs, int n) {
        int[][] ordered = logs.clone();
        Arrays.sort(ordered, Comparator.comparingInt(log -> log[0]));
        if (ordered.length == 0 || !connectedBy(ordered, ordered.length - 1, n)) {
            return -1;
        }
        int left = 0;
        int right = ordered.length - 1;
        while (left < right) {
            int middle = left + (right - left) / 2;
            if (connectedBy(ordered, middle, n)) {
                right = middle;
            } else {
                left = middle + 1;
            }
        }
        return ordered[left][0];
    }

    private boolean connectedBy(int[][] logs, int last, int n) {
        int[] parent = new int[n];
        int[] size = new int[n];
        for (int member = 0; member < n; member++) {
            parent[member] = member;
            size[member] = 1;
        }
        int groups = n;
        for (int index = 0; index <= last; index++) {
            int left = find(parent, logs[index][1]);
            int right = find(parent, logs[index][2]);
            if (left == right) {
                continue;
            }
            if (size[left] < size[right]) {
                int temporary = left;
                left = right;
                right = temporary;
            }
            parent[right] = left;
            size[left] += size[right];
            groups--;
        }
        return groups == 1;
    }

    private int find(int[] parent, int member) {
        while (parent[member] != member) {
            parent[member] = parent[parent[member]];
            member = parent[member];
        }
        return member;
    }
}`,
    },
  ],
  'imp-15-find-all-possible-recipes-from-given-supplies': [
    {
      id: 'fixed-point-availability-scan',
      label: 'Fixed-point availability scan',
      goFile: 'fixed-point-availability-scan.go',
      go: `func findAllRecipes(recipes []string, ingredients [][]string, supplies []string) []string {
	available := make(map[string]bool, len(supplies)+len(recipes))
	for _, supply := range supplies {
		available[supply] = true
	}
	prepared := make([]bool, len(recipes))
	result := make([]string, 0, len(recipes))
	for changed := true; changed; {
		changed = false
		for index, recipe := range recipes {
			if prepared[index] {
				continue
			}
			canPrepare := true
			for _, ingredient := range ingredients[index] {
				if !available[ingredient] {
					canPrepare = false
					break
				}
			}
			if !canPrepare {
				continue
			}
			prepared[index] = true
			available[recipe] = true
			result = append(result, recipe)
			changed = true
		}
	}
	return result
}`,
      python: `def find_all_recipes(
    recipes: list[str], ingredients: list[list[str]], supplies: list[str]
) -> list[str]:
    available = set(supplies)
    prepared = [False] * len(recipes)
    result = []
    changed = True
    while changed:
        changed = False
        for index, recipe in enumerate(recipes):
            if prepared[index] or not all(
                ingredient in available for ingredient in ingredients[index]
            ):
                continue
            prepared[index] = True
            available.add(recipe)
            result.append(recipe)
            changed = True
    return result`,
      java: `import java.util.*;

class Solution {
    List<String> findAllRecipes(String[] recipes, List<List<String>> ingredients, String[] supplies) {
        Set<String> available = new HashSet<>(Arrays.asList(supplies));
        boolean[] prepared = new boolean[recipes.length];
        List<String> result = new ArrayList<>();
        boolean changed = true;
        while (changed) {
            changed = false;
            for (int index = 0; index < recipes.length; index++) {
                if (prepared[index]) {
                    continue;
                }
                boolean canPrepare = true;
                for (String ingredient : ingredients.get(index)) {
                    if (!available.contains(ingredient)) {
                        canPrepare = false;
                        break;
                    }
                }
                if (!canPrepare) {
                    continue;
                }
                prepared[index] = true;
                available.add(recipes[index]);
                result.add(recipes[index]);
                changed = true;
            }
        }
        return result;
    }
}`,
    },
  ],
  'imp-17-maximal-network-rank': [
    {
      id: 'adjacency-matrix-rank',
      label: 'Adjacency-matrix rank',
      goFile: 'adjacency-matrix-rank.go',
      go: `func maximalNetworkRank(n int, roads [][]int) int {
	degree := make([]int, n)
	connected := make([][]bool, n)
	for city := range connected {
		connected[city] = make([]bool, n)
	}
	for _, road := range roads {
		left, right := road[0], road[1]
		degree[left]++
		degree[right]++
		connected[left][right] = true
		connected[right][left] = true
	}
	best := 0
	for left := 0; left < n; left++ {
		for right := left + 1; right < n; right++ {
			rank := degree[left] + degree[right]
			if connected[left][right] {
				rank--
			}
			if rank > best {
				best = rank
			}
		}
	}
	return best
}`,
      python: `def maximal_network_rank(n: int, roads: list[list[int]]) -> int:
    degree = [0] * n
    connected = [[False] * n for _ in range(n)]
    for left, right in roads:
        degree[left] += 1
        degree[right] += 1
        connected[left][right] = True
        connected[right][left] = True
    best = 0
    for left in range(n):
        for right in range(left + 1, n):
            rank = degree[left] + degree[right] - connected[left][right]
            best = max(best, rank)
    return best`,
      java: `class Solution {
    int maximalNetworkRank(int n, int[][] roads) {
        int[] degree = new int[n];
        boolean[][] connected = new boolean[n][n];
        for (int[] road : roads) {
            int left = road[0];
            int right = road[1];
            degree[left]++;
            degree[right]++;
            connected[left][right] = true;
            connected[right][left] = true;
        }
        int best = 0;
        for (int left = 0; left < n; left++) {
            for (int right = left + 1; right < n; right++) {
                int rank = degree[left] + degree[right] - (connected[left][right] ? 1 : 0);
                best = Math.max(best, rank);
            }
        }
        return best;
    }
}`,
    },
  ],
};
