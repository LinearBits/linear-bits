import type { AlternativeApproach } from './alternativeApproaches';

export const GRAPH_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'imp-0-01-bfs-shortest-reach': [
    {
      id: 'bellman-ford-relaxation',
      label: 'Bellman-Ford relaxation',
      goFile: 'bellman-ford.go',
      go: `func bfs(n int, edges [][]int, start int) []int {
	if start < 1 || start > n {
		result := make([]int, n-1)
		for index := range result {
			result[index] = -1
		}
		return result
	}
	maxDistance := int(^uint(0) >> 1)
	distance := make([]int, n+1)
	for index := range distance {
		distance[index] = maxDistance
	}
	distance[start] = 0
	for pass := 1; pass < n; pass++ {
		changed := false
		for _, edge := range edges {
			from, to := edge[0], edge[1]
			if distance[from] != maxDistance && distance[from]+6 < distance[to] {
				distance[to] = distance[from] + 6
				changed = true
			}
			if distance[to] != maxDistance && distance[to]+6 < distance[from] {
				distance[from] = distance[to] + 6
				changed = true
			}
		}
		if !changed {
			break
		}
	}
	result := make([]int, 0, n-1)
	for vertex := 1; vertex <= n; vertex++ {
		if vertex == start {
			continue
		}
		if distance[vertex] == maxDistance {
			result = append(result, -1)
		} else {
			result = append(result, distance[vertex])
		}
	}
	return result
}
`,
      python: `from typing import List

def bfs(n: int, edges: List[List[int]], start: int) -> List[int]:
    if start < 1 or start > n:
        return [-1] * (n - 1)
    infinity = 10**18
    distance = [infinity] * (n + 1)
    distance[start] = 0
    for _ in range(1, n):
        changed = False
        for left, right in edges:
            if distance[left] != infinity and distance[left] + 6 < distance[right]:
                distance[right] = distance[left] + 6
                changed = True
            if distance[right] != infinity and distance[right] + 6 < distance[left]:
                distance[left] = distance[right] + 6
                changed = True
        if not changed:
            break
    return [
        -1 if distance[vertex] == infinity else distance[vertex]
        for vertex in range(1, n + 1)
        if vertex != start
    ]
`,
      java: `import java.util.Arrays;

class Solution {
    int[] bfs(int n, int[][] edges, int start) {
        if (start < 1 || start > n) {
            int[] result = new int[n - 1];
            Arrays.fill(result, -1);
            return result;
        }
        int infinity = Integer.MAX_VALUE / 4;
        int[] distance = new int[n + 1];
        Arrays.fill(distance, infinity);
        distance[start] = 0;
        for (int pass = 1; pass < n; pass++) {
            boolean changed = false;
            for (int[] edge : edges) {
                int from = edge[0], to = edge[1];
                if (distance[from] != infinity && distance[from] + 6 < distance[to]) {
                    distance[to] = distance[from] + 6;
                    changed = true;
                }
                if (distance[to] != infinity && distance[to] + 6 < distance[from]) {
                    distance[from] = distance[to] + 6;
                    changed = true;
                }
            }
            if (!changed) {
                break;
            }
        }
        int[] result = new int[n - 1];
        int index = 0;
        for (int vertex = 1; vertex <= n; vertex++) {
            if (vertex == start) {
                continue;
            }
            result[index++] = distance[vertex] == infinity ? -1 : distance[vertex];
        }
        return result;
    }
}
`,
    },
  ],
  'imp-0-05-has-path-from-source-to-destination': [
    {
      id: 'recursive-dfs-reachability',
      label: 'Recursive DFS reachability',
      goFile: 'recursive-dfs.go',
      go: `func hasPathFromSourceToDestina(adj [][]int, src, dest int) bool {
	if src == dest {
		return true
	}
	visited := make([]bool, len(adj))
	var visit func(int) bool
	visit = func(vertex int) bool {
		visited[vertex] = true
		for _, neighbor := range adj[vertex] {
			if neighbor == dest {
				return true
			}
			if !visited[neighbor] && visit(neighbor) {
				return true
			}
		}
		return false
	}
	return visit(src)
}
`,
      python: `from typing import List

def has_path(adj: List[List[int]], src: int, dest: int) -> bool:
    if src == dest:
        return True
    visited = [False] * len(adj)

    def visit(vertex: int) -> bool:
        visited[vertex] = True
        for neighbor in adj[vertex]:
            if neighbor == dest:
                return True
            if not visited[neighbor] and visit(neighbor):
                return True
        return False
    return visit(src)
`,
      java: `class Solution {
    boolean hasPath(int[][] adj, int src, int dest) {
        if (src == dest) {
            return true;
        }
        return visit(adj, src, dest, new boolean[adj.length]);
    }

    private boolean visit(int[][] adj, int vertex, int dest, boolean[] visited) {
        visited[vertex] = true;
        for (int neighbor : adj[vertex]) {
            if (neighbor == dest) {
                return true;
            }
            if (!visited[neighbor] && visit(adj, neighbor, dest, visited)) {
                return true;
            }
        }
        return false;
    }
}
`,
    },
  ],
  'imp-7-is-graph-bipartite': [
    {
      id: 'dfs-two-coloring',
      label: 'DFS two-coloring',
      goFile: 'dfs-two-coloring.go',
      go: `func isBipartite(adj [][]int) bool {
	colors := make([]int, len(adj))
	var colorComponent func(int, int) bool
	colorComponent = func(vertex, color int) bool {
		colors[vertex] = color
		for _, neighbor := range adj[vertex] {
			if colors[neighbor] == 0 {
				if !colorComponent(neighbor, 3-color) {
					return false
				}
			} else if colors[neighbor] == color {
				return false
			}
		}
		return true
	}
	for vertex := range adj {
		if colors[vertex] == 0 && !colorComponent(vertex, 1) {
			return false
		}
	}
	return true
}
`,
      python: `from typing import List

def is_bipartite(adj: List[List[int]]) -> bool:
    colors = [0] * len(adj)

    def color_component(vertex: int, color: int) -> bool:
        colors[vertex] = color
        for neighbor in adj[vertex]:
            if colors[neighbor] == 0:
                if not color_component(neighbor, 3 - color):
                    return False
            elif colors[neighbor] == color:
                return False
        return True
    for vertex in range(len(adj)):
        if colors[vertex] == 0 and not color_component(vertex, 1):
            return False
    return True
`,
      java: `class Solution {
    public boolean isBipartite(int[][] adj) {
        int[] colors = new int[adj.length];
        for (int vertex = 0; vertex < adj.length; vertex++) {
            if (colors[vertex] == 0 && !colorComponent(adj, vertex, 1, colors)) {
                return false;
            }
        }
        return true;
    }

    private boolean colorComponent(int[][] adj, int vertex, int color, int[] colors) {
        colors[vertex] = color;
        for (int neighbor : adj[vertex]) {
            if (colors[neighbor] == 0) {
                if (!colorComponent(adj, neighbor, 3 - color, colors)) {
                    return false;
                }
            } else if (colors[neighbor] == color) {
                return false;
            }
        }
        return true;
    }
}
`,
    },
  ],
  'imp-10-word-ladder': [
    {
      id: 'bidirectional-bfs',
      label: 'Bidirectional BFS',
      goFile: 'bidirectional-bfs.go',
      go: `func ladderLength(beginWord string, endWord string, wordList []string) int {
	words := make(map[string]bool, len(wordList))
	for _, word := range wordList {
		words[word] = true
	}
	if !words[endWord] {
		return 0
	}
	if beginWord == endWord {
		return 1
	}
	front := map[string]bool{beginWord: true}
	back := map[string]bool{endWord: true}
	delete(words, beginWord)
	delete(words, endWord)
	steps := 1
	for len(front) > 0 && len(back) > 0 {
		if len(front) > len(back) {
			front, back = back, front
		}
		next := make(map[string]bool)
		for word := range front {
			letters := []byte(word)
			for index, original := range letters {
				for letter := byte('a'); letter <= 'z'; letter++ {
					if letter == original {
						continue
					}
					letters[index] = letter
					candidate := string(letters)
					if back[candidate] {
						return steps + 1
					}
					if words[candidate] {
						delete(words, candidate)
						next[candidate] = true
					}
				}
				letters[index] = original
			}
		}
		front = next
		steps++
	}
	return 0
}
`,
      python: `from typing import List

def ladder_length(begin_word: str, end_word: str, word_list: List[str]) -> int:
    words = set(word_list)
    if end_word not in words:
        return 0
    if begin_word == end_word:
        return 1
    front = {begin_word}
    back = {end_word}
    words.discard(begin_word)
    words.discard(end_word)
    steps = 1
    while front and back:
        if len(front) > len(back):
            front, back = back, front
        next_front = set()
        for word in front:
            letters = list(word)
            for index, original in enumerate(letters):
                for letter in "abcdefghijklmnopqrstuvwxyz":
                    if letter == original:
                        continue
                    letters[index] = letter
                    candidate = "".join(letters)
                    if candidate in back:
                        return steps + 1
                    if candidate in words:
                        words.remove(candidate)
                        next_front.add(candidate)
                letters[index] = original
        front = next_front
        steps += 1
    return 0
`,
      java: `import java.util.HashSet;
import java.util.List;
import java.util.Set;

class Solution {
    public int ladderLength(String beginWord, String endWord, List<String> wordList) {
        Set<String> words = new HashSet<>(wordList);
        if (!words.contains(endWord)) {
            return 0;
        }
        if (beginWord.equals(endWord)) {
            return 1;
        }
        Set<String> front = new HashSet<>();
        Set<String> back = new HashSet<>();
        front.add(beginWord);
        back.add(endWord);
        words.remove(beginWord);
        words.remove(endWord);
        int steps = 1;
        while (!front.isEmpty() && !back.isEmpty()) {
            if (front.size() > back.size()) {
                Set<String> swap = front;
                front = back;
                back = swap;
            }
            Set<String> nextFront = new HashSet<>();
            for (String word : front) {
                char[] letters = word.toCharArray();
                for (int index = 0; index < letters.length; index++) {
                    char original = letters[index];
                    for (char letter = 'a'; letter <= 'z'; letter++) {
                        if (letter == original) {
                            continue;
                        }
                        letters[index] = letter;
                        String candidate = new String(letters);
                        if (back.contains(candidate)) {
                            return steps + 1;
                        }
                        if (words.remove(candidate)) {
                            nextFront.add(candidate);
                        }
                    }
                    letters[index] = original;
                }
            }
            front = nextFront;
            steps++;
        }
        return 0;
    }
}
`,
    },
  ],
  'imp-12-shortest-path-in-binary-matrix': [
    {
      id: 'a-star-grid-search',
      label: 'A* grid search',
      goFile: 'a-star.go',
      go: `import "container/heap"

type binaryMatrixAStarNode struct {
	row int
	col int
	g   int
	f   int
}

type binaryMatrixPriorityQueue []binaryMatrixAStarNode

func (queue binaryMatrixPriorityQueue) Len() int {
	return len(queue)
}

func (queue binaryMatrixPriorityQueue) Less(left, right int) bool {
	if queue[left].f == queue[right].f {
		return queue[left].g < queue[right].g
	}
	return queue[left].f < queue[right].f
}

func (queue binaryMatrixPriorityQueue) Swap(left, right int) {
	queue[left], queue[right] = queue[right], queue[left]
}

func (queue *binaryMatrixPriorityQueue) Push(value any) {
	*queue = append(*queue, value.(binaryMatrixAStarNode))
}

func (queue *binaryMatrixPriorityQueue) Pop() any {
	old := *queue
	last := len(old) - 1
	value := old[last]
	*queue = old[:last]
	return value
}

func shortestPathBinaryMatrix(grid [][]int) int {
	n := len(grid)
	if n == 0 || grid[0][0] != 0 || grid[n-1][n-1] != 0 {
		return -1
	}
	maxDistance := int(^uint(0) >> 1)
	distance := make([][]int, n)
	for row := range distance {
		distance[row] = make([]int, n)
		for col := range distance[row] {
			distance[row][col] = maxDistance
		}
	}
	distance[0][0] = 0
	queue := &binaryMatrixPriorityQueue{{
		row: 0,
		col: 0,
		g:   0,
		f:   binaryMatrixHeuristic(0, 0, n),
	}}
	heap.Init(queue)
	directions := [8][2]int{{-1, -1}, {-1, 0}, {-1, 1}, {0, -1}, {0, 1}, {1, -1}, {1, 0}, {1, 1}}
	for queue.Len() > 0 {
		current := heap.Pop(queue).(binaryMatrixAStarNode)
		if current.g != distance[current.row][current.col] {
			continue
		}
		if current.row == n-1 && current.col == n-1 {
			return current.g + 1
		}
		for _, direction := range directions {
			nextRow, nextCol := current.row+direction[0], current.col+direction[1]
			if nextRow < 0 || nextRow >= n || nextCol < 0 || nextCol >= n || grid[nextRow][nextCol] != 0 {
				continue
			}
			nextDistance := current.g + 1
			if nextDistance >= distance[nextRow][nextCol] {
				continue
			}
			distance[nextRow][nextCol] = nextDistance
			heap.Push(queue, binaryMatrixAStarNode{
				row: nextRow,
				col: nextCol,
				g:   nextDistance,
				f:   nextDistance + binaryMatrixHeuristic(nextRow, nextCol, n),
			})
		}
	}
	return -1
}

func binaryMatrixHeuristic(row, col, size int) int {
	rowDistance := size - 1 - row
	if rowDistance < 0 {
		rowDistance = -rowDistance
	}
	colDistance := size - 1 - col
	if colDistance < 0 {
		colDistance = -colDistance
	}
	if rowDistance > colDistance {
		return rowDistance
	}
	return colDistance
}
`,
      python: `import heapq
from typing import List

def shortestPathBinaryMatrix(grid: List[List[int]]) -> int:
    n = len(grid)
    if n == 0 or grid[0][0] != 0 or grid[n - 1][n - 1] != 0:
        return -1

    def heuristic(row: int, col: int) -> int:
        return max(n - 1 - row, n - 1 - col)
    infinity = float("inf")
    distance = [[infinity] * n for _ in range(n)]
    distance[0][0] = 0
    queue = [(heuristic(0, 0), 0, 0, 0)]
    directions = (
        (-1, -1), (-1, 0), (-1, 1),
        (0, -1), (0, 1),
        (1, -1), (1, 0), (1, 1),
    )
    while queue:
        _, cost, row, col = heapq.heappop(queue)
        if cost != distance[row][col]:
            continue
        if row == n - 1 and col == n - 1:
            return cost + 1
        for row_delta, col_delta in directions:
            next_row, next_col = row + row_delta, col + col_delta
            if (
                next_row < 0
                or next_row >= n
                or next_col < 0
                or next_col >= n
                or grid[next_row][next_col] != 0
            ):
                continue
            next_cost = cost + 1
            if next_cost >= distance[next_row][next_col]:
                continue
            distance[next_row][next_col] = next_cost
            heapq.heappush(
                queue,
                (next_cost + heuristic(next_row, next_col), next_cost, next_row, next_col),
            )
    return -1
`,
      java: `import java.util.Arrays;
import java.util.PriorityQueue;

class Solution {
    public int shortestPathBinaryMatrix(int[][] grid) {
        int n = grid.length;
        if (n == 0 || grid[0][0] != 0 || grid[n - 1][n - 1] != 0) {
            return -1;
        }
        int[][] distance = new int[n][n];
        for (int[] row : distance) {
            Arrays.fill(row, Integer.MAX_VALUE);
        }
        distance[0][0] = 0;
        PriorityQueue<int[]> queue = new PriorityQueue<>((left, right) -> {
            int byEstimate = Integer.compare(left[0], right[0]);
            return byEstimate != 0 ? byEstimate : Integer.compare(left[1], right[1]);
        });
        queue.offer(new int[]{heuristic(0, 0, n), 0, 0, 0});
        int[][] directions = {
            {-1, -1}, {-1, 0}, {-1, 1}, {0, -1},
            {0, 1}, {1, -1}, {1, 0}, {1, 1}
        };
        while (!queue.isEmpty()) {
            int[] current = queue.poll();
            int cost = current[1], row = current[2], col = current[3];
            if (cost != distance[row][col]) {
                continue;
            }
            if (row == n - 1 && col == n - 1) {
                return cost + 1;
            }
            for (int[] direction : directions) {
                int nextRow = row + direction[0];
                int nextCol = col + direction[1];
                if (
                    nextRow < 0 || nextRow >= n || nextCol < 0 || nextCol >= n
                    || grid[nextRow][nextCol] != 0
                ) {
                    continue;
                }
                int nextCost = cost + 1;
                if (nextCost >= distance[nextRow][nextCol]) {
                    continue;
                }
                distance[nextRow][nextCol] = nextCost;
                queue.offer(new int[]{
                    nextCost + heuristic(nextRow, nextCol, n), nextCost, nextRow, nextCol
                });
            }
        }
        return -1;
    }

    private int heuristic(int row, int col, int size) {
        return Math.max(size - 1 - row, size - 1 - col);
    }
}
`,
    },
  ],
  'imp-16-detonate-the-maximum-bombs': [
    {
      id: 'bfs-detonation-spread',
      label: 'BFS detonation spread',
      goFile: 'bfs-spread.go',
      go: `func maximumDetonation(bombs [][]int) int {
	n := len(bombs)
	adjacency := make([][]int, n)
	for from := 0; from < n; from++ {
		for to := 0; to < n; to++ {
			if from == to {
				continue
			}
			xDelta := int64(bombs[from][0] - bombs[to][0])
			yDelta := int64(bombs[from][1] - bombs[to][1])
			radius := int64(bombs[from][2])
			if xDelta*xDelta+yDelta*yDelta <= radius*radius {
				adjacency[from] = append(adjacency[from], to)
			}
		}
	}
	maximum := 0
	for start := 0; start < n; start++ {
		visited := make([]bool, n)
		visited[start] = true
		queue := []int{start}
		reached := 0
		for len(queue) > 0 {
			current := queue[0]
			queue = queue[1:]
			reached++
			for _, neighbor := range adjacency[current] {
				if !visited[neighbor] {
					visited[neighbor] = true
					queue = append(queue, neighbor)
				}
			}
		}
		if reached > maximum {
			maximum = reached
		}
	}
	return maximum
}
`,
      python: `from collections import deque
from typing import List

def maximum_detonation(bombs: List[List[int]]) -> int:
    count = len(bombs)
    adjacency: List[List[int]] = [[] for _ in range(count)]
    for source in range(count):
        for target in range(count):
            if source == target:
                continue
            x_delta = bombs[source][0] - bombs[target][0]
            y_delta = bombs[source][1] - bombs[target][1]
            radius = bombs[source][2]
            if x_delta * x_delta + y_delta * y_delta <= radius * radius:
                adjacency[source].append(target)
    maximum = 0
    for start in range(count):
        visited = [False] * count
        visited[start] = True
        queue = deque([start])
        reached = 0
        while queue:
            current = queue.popleft()
            reached += 1
            for neighbor in adjacency[current]:
                if not visited[neighbor]:
                    visited[neighbor] = True
                    queue.append(neighbor)
        maximum = max(maximum, reached)
    return maximum
`,
      java: `import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;

class Solution {
    public int maximumDetonation(int[][] bombs) {
        int count = bombs.length;
        List<List<Integer>> adjacency = new ArrayList<>();
        for (int index = 0; index < count; index++) {
            adjacency.add(new ArrayList<>());
        }
        for (int source = 0; source < count; source++) {
            for (int target = 0; target < count; target++) {
                if (source == target) {
                    continue;
                }
                long xDelta = (long) bombs[source][0] - bombs[target][0];
                long yDelta = (long) bombs[source][1] - bombs[target][1];
                long radius = bombs[source][2];
                if (xDelta * xDelta + yDelta * yDelta <= radius * radius) {
                    adjacency.get(source).add(target);
                }
            }
        }
        int maximum = 0;
        for (int start = 0; start < count; start++) {
            boolean[] visited = new boolean[count];
            visited[start] = true;
            ArrayDeque<Integer> queue = new ArrayDeque<>();
            queue.add(start);
            int reached = 0;
            while (!queue.isEmpty()) {
                int current = queue.poll();
                reached++;
                for (int neighbor : adjacency.get(current)) {
                    if (!visited[neighbor]) {
                        visited[neighbor] = true;
                        queue.add(neighbor);
                    }
                }
            }
            maximum = Math.max(maximum, reached);
        }
        return maximum;
    }
}
`,
    },
  ],
};
