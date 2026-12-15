import type { AlternativeApproach } from './alternativeApproaches';

export const GRAPH_FOURTH_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'imp-0-03-find-shortest-path-with-bfs': [
    {
      id: 'two-distance-path-reconstruction',
      label: 'Two-distance path reconstruction',
      goFile: 'two-distance-path-reconstruction.go',
      go: `func findShortestPathWithBfs(adj [][]int, src, dest int) []int {
	fromSource := bfsDistances(adj, src)
	if fromSource[dest] == -1 {
		return nil
	}
	reverse := make([][]int, len(adj))
	for from, neighbors := range adj {
		for _, to := range neighbors {
			reverse[to] = append(reverse[to], from)
		}
	}
	toDest := bfsDistances(reverse, dest)
	path := make([]int, 0, fromSource[dest]+1)
	current := src
	path = append(path, current)
	for current != dest {
		for _, next := range adj[current] {
			if fromSource[next] == fromSource[current]+1 && toDest[next] == toDest[current]-1 {
				current = next
				path = append(path, current)
				break
			}
		}
	}
	return path
}

func bfsDistances(adj [][]int, start int) []int {
	distances := make([]int, len(adj))
	for index := range distances {
		distances[index] = -1
	}
	queue := []int{start}
	distances[start] = 0
	for head := 0; head < len(queue); head++ {
		vertex := queue[head]
		for _, neighbor := range adj[vertex] {
			if distances[neighbor] != -1 {
				continue
			}
			distances[neighbor] = distances[vertex] + 1
			queue = append(queue, neighbor)
		}
	}
	return distances
}
`,
      python: `from collections import deque

def find_shortest_path_with_bfs(adj, src, dest):
    from_source = bfs_distances(adj, src)
    if from_source[dest] == -1:
        return None
    reverse = [[] for _ in adj]
    for source, neighbors in enumerate(adj):
        for target in neighbors:
            reverse[target].append(source)
    to_dest = bfs_distances(reverse, dest)
    path = [src]
    current = src
    while current != dest:
        for neighbor in adj[current]:
            if from_source[neighbor] == from_source[current] + 1 and to_dest[neighbor] == to_dest[current] - 1:
                current = neighbor
                path.append(current)
                break
    return path

def bfs_distances(adj, start):
    distances = [-1] * len(adj)
    distances[start] = 0
    queue = deque([start])
    while queue:
        vertex = queue.popleft()
        for neighbor in adj[vertex]:
            if distances[neighbor] != -1:
                continue
            distances[neighbor] = distances[vertex] + 1
            queue.append(neighbor)
    return distances
`,
      java: `import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.Deque;

class Solution {
    int[] findShortestPathWithBfs(int[][] adj, int src, int dest) {
        int[] fromSource = bfsDistances(adj, src);
        if (fromSource[dest] == -1) {
            return null;
        }
        int[][] reverse = reverseGraph(adj);
        int[] toDest = bfsDistances(reverse, dest);
        int[] path = new int[fromSource[dest] + 1];
        int current = src;
        for (int index = 0; index < path.length; index++) {
            path[index] = current;
            if (current == dest) {
                break;
            }
            for (int neighbor : adj[current]) {
                if (fromSource[neighbor] == fromSource[current] + 1
                    && toDest[neighbor] == toDest[current] - 1) {
                    current = neighbor;
                    break;
                }
            }
        }
        return path;
    }

    private int[] bfsDistances(int[][] adj, int start) {
        int[] distances = new int[adj.length];
        Arrays.fill(distances, -1);
        distances[start] = 0;
        Deque<Integer> queue = new ArrayDeque<>();
        queue.add(start);
        while (!queue.isEmpty()) {
            int vertex = queue.remove();
            for (int neighbor : adj[vertex]) {
                if (distances[neighbor] != -1) {
                    continue;
                }
                distances[neighbor] = distances[vertex] + 1;
                queue.add(neighbor);
            }
        }
        return distances;
    }

    private int[][] reverseGraph(int[][] adj) {
        int[] counts = new int[adj.length];
        for (int[] neighbors : adj) {
            for (int neighbor : neighbors) {
                counts[neighbor]++;
            }
        }
        int[][] reverse = new int[adj.length][];
        for (int vertex = 0; vertex < reverse.length; vertex++) {
            reverse[vertex] = new int[counts[vertex]];
        }
        Arrays.fill(counts, 0);
        for (int vertex = 0; vertex < adj.length; vertex++) {
            for (int neighbor : adj[vertex]) {
                reverse[neighbor][counts[neighbor]++] = vertex;
            }
        }
        return reverse;
    }
}
`,
    },
  ],
  'imp-0-04-graph-traversal': [
    {
      id: 'iterative-frontier-traversals',
      label: 'Iterative frontier traversals',
      goFile: 'iterative-frontier-traversals.go',
      go: `type GraphNode struct {
	Label     int
	Neighbors []*GraphNode
}

func graphTraversalDFS(src *GraphNode) []int {
	if src == nil {
		return nil
	}
	visited := map[*GraphNode]bool{}
	stack := []*GraphNode{src}
	var order []int
	for len(stack) > 0 {
		index := len(stack) - 1
		node := stack[index]
		stack = stack[:index]
		if visited[node] {
			continue
		}
		visited[node] = true
		order = append(order, node.Label)
		for neighborIndex := len(node.Neighbors) - 1; neighborIndex >= 0; neighborIndex-- {
			neighbor := node.Neighbors[neighborIndex]
			if !visited[neighbor] {
				stack = append(stack, neighbor)
			}
		}
	}
	return order
}

func graphTraversalBFS(src *GraphNode) []int {
	if src == nil {
		return nil
	}
	visited := map[*GraphNode]bool{src: true}
	frontier := []*GraphNode{src}
	var order []int
	for len(frontier) > 0 {
		next := []*GraphNode{}
		for _, node := range frontier {
			order = append(order, node.Label)
			for _, neighbor := range node.Neighbors {
				if visited[neighbor] {
					continue
				}
				visited[neighbor] = true
				next = append(next, neighbor)
			}
		}
		frontier = next
	}
	return order
}
`,
      python: `class GraphNode:
    def __init__(self, label):
        self.label = label
        self.neighbors = []

def graph_traversal_dfs(src):
    if src is None:
        return []
    visited = set()
    stack = [src]
    order = []
    while stack:
        node = stack.pop()
        if id(node) in visited:
            continue
        visited.add(id(node))
        order.append(node.label)
        for neighbor in reversed(node.neighbors):
            if id(neighbor) not in visited:
                stack.append(neighbor)
    return order

def graph_traversal_bfs(src):
    if src is None:
        return []
    visited = {id(src)}
    frontier = [src]
    order = []
    while frontier:
        next_frontier = []
        for node in frontier:
            order.append(node.label)
            for neighbor in node.neighbors:
                if id(neighbor) in visited:
                    continue
                visited.add(id(neighbor))
                next_frontier.append(neighbor)
        frontier = next_frontier
    return order
`,
      java: `import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Set;

class Solution {
    static class GraphNode {
        int label;
        List<GraphNode> neighbors = new ArrayList<>();
        GraphNode(int label) {
            this.label = label;
        }
    }

    List<Integer> graphTraversalDFS(GraphNode src) {
        List<Integer> order = new ArrayList<>();
        if (src == null) {
            return order;
        }
        Set<GraphNode> visited = Collections.newSetFromMap(new IdentityHashMap<GraphNode, Boolean>());
        ArrayDeque<GraphNode> stack = new ArrayDeque<>();
        stack.push(src);
        while (!stack.isEmpty()) {
            GraphNode node = stack.pop();
            if (!visited.add(node)) {
                continue;
            }
            order.add(node.label);
            for (int index = node.neighbors.size() - 1; index >= 0; index--) {
                GraphNode neighbor = node.neighbors.get(index);
                if (!visited.contains(neighbor)) {
                    stack.push(neighbor);
                }
            }
        }
        return order;
    }

    List<Integer> graphTraversalBFS(GraphNode src) {
        List<Integer> order = new ArrayList<>();
        if (src == null) {
            return order;
        }
        Set<GraphNode> visited = Collections.newSetFromMap(new IdentityHashMap<GraphNode, Boolean>());
        visited.add(src);
        List<GraphNode> frontier = List.of(src);
        while (!frontier.isEmpty()) {
            List<GraphNode> next = new ArrayList<>();
            for (GraphNode node : frontier) {
                order.add(node.label);
                for (GraphNode neighbor : node.neighbors) {
                    if (visited.add(neighbor)) {
                        next.add(neighbor);
                    }
                }
            }
            frontier = next;
        }
        return order;
    }
}
`,
    },
  ],
  'imp-0-06-print-all-paths-from-source-to-destination': [
    {
      id: 'explicit-path-state-stack',
      label: 'Explicit path-state stack',
      goFile: 'explicit-path-state-stack.go',
      go: `func printAllPathsFromSourceToDestin(adj [][]int, src, dest int) [][]int {
	type state struct {
		vertex  int
		path    []int
		visited []bool
	}
	visited := make([]bool, len(adj))
	visited[src] = true
	stack := []state{{vertex: src, path: []int{src}, visited: visited}}
	paths := [][]int{}
	for len(stack) > 0 {
		index := len(stack) - 1
		current := stack[index]
		stack = stack[:index]
		if current.vertex == dest {
			paths = append(paths, current.path)
			continue
		}
		for neighborIndex := len(adj[current.vertex]) - 1; neighborIndex >= 0; neighborIndex-- {
			neighbor := adj[current.vertex][neighborIndex]
			if current.visited[neighbor] {
				continue
			}
			nextPath := append(append([]int(nil), current.path...), neighbor)
			nextVisited := append([]bool(nil), current.visited...)
			nextVisited[neighbor] = true
			stack = append(stack, state{vertex: neighbor, path: nextPath, visited: nextVisited})
		}
	}
	return paths
}
`,
      python: `def print_all_paths_from_source_to_destin(adj, src, dest):
    visited = [False] * len(adj)
    visited[src] = True
    stack = [(src, [src], visited)]
    paths = []
    while stack:
        vertex, path, seen = stack.pop()
        if vertex == dest:
            paths.append(path)
            continue
        for neighbor in reversed(adj[vertex]):
            if seen[neighbor]:
                continue
            next_seen = seen.copy()
            next_seen[neighbor] = True
            stack.append((neighbor, path + [neighbor], next_seen))
    return paths
`,
      java: `import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;

class Solution {
    private static class State {
        int vertex;
        List<Integer> path;
        boolean[] visited;
        State(int vertex, List<Integer> path, boolean[] visited) {
            this.vertex = vertex;
            this.path = path;
            this.visited = visited;
        }
    }

    List<List<Integer>> printAllPathsFromSourceToDestin(int[][] adj, int src, int dest) {
        boolean[] visited = new boolean[adj.length];
        visited[src] = true;
        Deque<State> stack = new ArrayDeque<>();
        stack.push(new State(src, List.of(src), visited));
        List<List<Integer>> paths = new ArrayList<>();
        while (!stack.isEmpty()) {
            State current = stack.pop();
            if (current.vertex == dest) {
                paths.add(current.path);
                continue;
            }
            for (int index = adj[current.vertex].length - 1; index >= 0; index--) {
                int neighbor = adj[current.vertex][index];
                if (current.visited[neighbor]) {
                    continue;
                }
                boolean[] nextVisited = current.visited.clone();
                nextVisited[neighbor] = true;
                List<Integer> nextPath = new ArrayList<>(current.path);
                nextPath.add(neighbor);
                stack.push(new State(neighbor, nextPath, nextVisited));
            }
        }
        return paths;
    }
}
`,
    },
  ],
  'imp-0-07-shortest-distance-from-all-buildings': [
    {
      id: 'progressive-grid-marking',
      label: 'Progressive grid marking',
      goFile: 'progressive-grid-marking.go',
      go: `func shortestDistance(grid [][]int) int {
	rows, columns := len(grid), len(grid[0])
	distances := make([][]int, rows)
	for row := range distances {
		distances[row] = make([]int, columns)
	}
	mark := 0
	directions := [4][2]int{{0, 1}, {0, -1}, {1, 0}, {-1, 0}}
	for row := 0; row < rows; row++ {
		for column := 0; column < columns; column++ {
			if grid[row][column] != 1 {
				continue
			}
			queue := [][2]int{{row, column}}
			distance := 0
			for head := 0; head < len(queue); {
				levelEnd := len(queue)
				distance++
				for head < levelEnd {
					cell := queue[head]
					head++
					for _, direction := range directions {
						nextRow := cell[0] + direction[0]
						nextColumn := cell[1] + direction[1]
						if nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns || grid[nextRow][nextColumn] != mark {
							continue
						}
						grid[nextRow][nextColumn] = mark - 1
						distances[nextRow][nextColumn] += distance
						queue = append(queue, [2]int{nextRow, nextColumn})
					}
				}
			}
			mark--
		}
	}
	best := 1 << 30
	for row := 0; row < rows; row++ {
		for column := 0; column < columns; column++ {
			if grid[row][column] == mark && distances[row][column] < best {
				best = distances[row][column]
			}
		}
	}
	if best == 1<<30 {
		return -1
	}
	return best
}
`,
      python: `from collections import deque

def shortestDistance(grid):
    rows = len(grid)
    columns = len(grid[0])
    distances = [[0] * columns for _ in range(rows)]
    mark = 0
    directions = ((0, 1), (0, -1), (1, 0), (-1, 0))
    for row in range(rows):
        for column in range(columns):
            if grid[row][column] != 1:
                continue
            queue = deque([(row, column)])
            distance = 0
            while queue:
                distance += 1
                for _ in range(len(queue)):
                    current_row, current_column = queue.popleft()
                    for row_delta, column_delta in directions:
                        next_row = current_row + row_delta
                        next_column = current_column + column_delta
                        if (
                            0 <= next_row < rows
                            and 0 <= next_column < columns
                            and grid[next_row][next_column] == mark
                        ):
                            grid[next_row][next_column] = mark - 1
                            distances[next_row][next_column] += distance
                            queue.append((next_row, next_column))
            mark -= 1
    best = 1 << 30
    for row in range(rows):
        for column in range(columns):
            if grid[row][column] == mark and distances[row][column] < best:
                best = distances[row][column]
    return -1 if best == 1 << 30 else best
`,
      java: `import java.util.ArrayDeque;

class Solution {
    public int shortestDistance(int[][] grid) {
        int rows = grid.length;
        int columns = grid[0].length;
        int[][] distances = new int[rows][columns];
        int mark = 0;
        int[][] directions = {{0, 1}, {0, -1}, {1, 0}, {-1, 0}};
        for (int row = 0; row < rows; row++) {
            for (int column = 0; column < columns; column++) {
                if (grid[row][column] != 1) {
                    continue;
                }
                ArrayDeque<int[]> queue = new ArrayDeque<>();
                queue.add(new int[]{row, column});
                int distance = 0;
                while (!queue.isEmpty()) {
                    int levelSize = queue.size();
                    distance++;
                    for (int index = 0; index < levelSize; index++) {
                        int[] cell = queue.remove();
                        for (int[] direction : directions) {
                            int nextRow = cell[0] + direction[0];
                            int nextColumn = cell[1] + direction[1];
                            if (
                                nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns
                                || grid[nextRow][nextColumn] != mark
                            ) {
                                continue;
                            }
                            grid[nextRow][nextColumn] = mark - 1;
                            distances[nextRow][nextColumn] += distance;
                            queue.add(new int[]{nextRow, nextColumn});
                        }
                    }
                }
                mark--;
            }
        }
        int best = 1 << 30;
        for (int row = 0; row < rows; row++) {
            for (int column = 0; column < columns; column++) {
                if (grid[row][column] == mark && distances[row][column] < best) {
                    best = distances[row][column];
                }
            }
        }
        return best == 1 << 30 ? -1 : best;
    }
}
`,
    },
  ],
  'imp-1-subset-component': [
    {
      id: 'iterative-subset-dsu',
      label: 'Iterative subset DSU',
      goFile: 'iterative-subset-dsu.go',
      go: `import "math/bits"

func findConnectedComponents(values []uint64) int64 {
	active := []uint64{}
	for _, value := range values {
		if bits.OnesCount64(value) >= 2 {
			active = append(active, value)
		}
	}
	inactive := len(values) - len(active)
	total := int64(0)
	subsets := 1 << len(active)
	for mask := 0; mask < subsets; mask++ {
		parent := [64]uint8{}
		for bit := 0; bit < 64; bit++ {
			parent[bit] = uint8(bit)
		}
		components := 64
		for index, value := range active {
			if mask&(1<<index) == 0 {
				continue
			}
			first := -1
			for bit := 0; bit < 64; bit++ {
				if value&(uint64(1)<<uint(bit)) == 0 {
					continue
				}
				if first == -1 {
					first = bit
					continue
				}
				left := rootOf(&parent, uint8(first))
				right := rootOf(&parent, uint8(bit))
				if left != right {
					parent[left] = right
					components--
				}
			}
		}
		total += int64(components)
	}
	return total << inactive
}

func rootOf(parent *[64]uint8, bit uint8) uint8 {
	for parent[bit] != bit {
		bit = parent[bit]
	}
	return bit
}
`,
      python: `def find_connected_components(values):
    active = [value for value in values if value.bit_count() >= 2]
    inactive = len(values) - len(active)
    total = 0
    for mask in range(1 << len(active)):
        parent = list(range(64))
        components = 64

        def find(bit):
            while parent[bit] != bit:
                bit = parent[bit]
            return bit
        for index, value in enumerate(active):
            if not (mask >> index & 1):
                continue
            first = -1
            for bit in range(64):
                if not (value >> bit & 1):
                    continue
                if first == -1:
                    first = bit
                    continue
                left = find(first)
                right = find(bit)
                if left != right:
                    parent[left] = right
                    components -= 1
        total += components
    return total << inactive
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    long findConnectedComponents(long[] values) {
        List<Long> active = new ArrayList<>();
        for (long value : values) {
            if (Long.bitCount(value) >= 2) {
                active.add(value);
            }
        }
        int inactive = values.length - active.size();
        long total = 0;
        long subsets = 1L << active.size();
        for (long mask = 0; mask < subsets; mask++) {
            int[] parent = new int[64];
            for (int bit = 0; bit < 64; bit++) {
                parent[bit] = bit;
            }
            int components = 64;
            for (int index = 0; index < active.size(); index++) {
                if ((mask & (1L << index)) == 0) {
                    continue;
                }
                long value = active.get(index);
                int first = -1;
                for (int bit = 0; bit < 64; bit++) {
                    if ((value & (1L << bit)) == 0) {
                        continue;
                    }
                    if (first == -1) {
                        first = bit;
                        continue;
                    }
                    int left = find(parent, first);
                    int right = find(parent, bit);
                    if (left != right) {
                        parent[left] = right;
                        components--;
                    }
                }
            }
            total += components;
        }
        return total << inactive;
    }

    private int find(int[] parent, int bit) {
        while (parent[bit] != bit) {
            bit = parent[bit];
        }
        return bit;
    }
}
`,
    },
  ],
  'imp-4-floyd-city-of-blinding-lights': [
    {
      id: 'all-sources-dijkstra',
      label: 'All-sources Dijkstra',
      goFile: 'all-sources-dijkstra.go',
      go: `const INF = 1 << 30

func floydWarshall(n int, edges [][]int, queries [][]int) []int {
	direct := make([][]int, n)
	for from := range direct {
		direct[from] = make([]int, n)
		for to := range direct[from] {
			direct[from][to] = INF
		}
		direct[from][from] = 0
	}
	for _, edge := range edges {
		if edge[2] < direct[edge[0]][edge[1]] {
			direct[edge[0]][edge[1]] = edge[2]
		}
	}
	allDistances := make([][]int, n)
	for source := 0; source < n; source++ {
		allDistances[source] = shortestDistances(direct, source)
	}
	results := make([]int, len(queries))
	for index, query := range queries {
		from, to := query[0], query[1]
		if from < 0 || from >= n || to < 0 || to >= n || allDistances[from][to] >= INF {
			results[index] = -1
		} else {
			results[index] = allDistances[from][to]
		}
	}
	return results
}

func shortestDistances(direct [][]int, source int) []int {
	distances := make([]int, len(direct))
	used := make([]bool, len(direct))
	for vertex := range distances {
		distances[vertex] = INF
	}
	distances[source] = 0
	for range direct {
		vertex := -1
		for candidate := 0; candidate < len(direct); candidate++ {
			if !used[candidate] && (vertex == -1 || distances[candidate] < distances[vertex]) {
				vertex = candidate
			}
		}
		if vertex == -1 || distances[vertex] == INF {
			break
		}
		used[vertex] = true
		for neighbor, weight := range direct[vertex] {
			if weight == INF || distances[vertex]+weight >= distances[neighbor] {
				continue
			}
			distances[neighbor] = distances[vertex] + weight
		}
	}
	return distances
}
`,
      python: `INF = 1 << 30

def floyd_warshall(n, edges, queries):
    direct = [[INF] * n for _ in range(n)]
    for vertex in range(n):
        direct[vertex][vertex] = 0
    for source, target, weight in edges:
        direct[source][target] = min(direct[source][target], weight)
    all_distances = [None] * n
    for source in range(n):
        all_distances[source] = shortest_distances(direct, source)
    results = []
    for source, target in queries:
        if source < 0 or source >= n or target < 0 or target >= n or all_distances[source][target] >= INF:
            results.append(-1)
        else:
            results.append(all_distances[source][target])
    return results

def shortest_distances(direct, source):
    distances = [INF] * len(direct)
    used = [False] * len(direct)
    distances[source] = 0
    for _ in direct:
        vertex = -1
        for candidate in range(len(direct)):
            if not used[candidate] and (vertex == -1 or distances[candidate] < distances[vertex]):
                vertex = candidate
        if vertex == -1 or distances[vertex] == INF:
            break
        used[vertex] = True
        for neighbor, weight in enumerate(direct[vertex]):
            if weight < INF and distances[vertex] + weight < distances[neighbor]:
                distances[neighbor] = distances[vertex] + weight
    return distances
`,
      java: `class Solution {
    private static final int INF = 1 << 30;
    public int[] floydWarshall(int n, int[][] edges, int[][] queries) {
        int[][] direct = new int[n][n];
        for (int source = 0; source < n; source++) {
            for (int target = 0; target < n; target++) {
                direct[source][target] = INF;
            }
            direct[source][source] = 0;
        }
        for (int[] edge : edges) {
            direct[edge[0]][edge[1]] = Math.min(direct[edge[0]][edge[1]], edge[2]);
        }
        int[][] allDistances = new int[n][];
        for (int source = 0; source < n; source++) {
            allDistances[source] = shortestDistances(direct, source);
        }
        int[] results = new int[queries.length];
        for (int index = 0; index < queries.length; index++) {
            int source = queries[index][0];
            int target = queries[index][1];
            if (
                source < 0 || source >= n || target < 0 || target >= n
                || allDistances[source][target] >= INF
            ) {
                results[index] = -1;
            } else {
                results[index] = allDistances[source][target];
            }
        }
        return results;
    }

    private int[] shortestDistances(int[][] direct, int source) {
        int[] distances = new int[direct.length];
        boolean[] used = new boolean[direct.length];
        for (int vertex = 0; vertex < distances.length; vertex++) {
            distances[vertex] = INF;
        }
        distances[source] = 0;
        for (int count = 0; count < direct.length; count++) {
            int vertex = -1;
            for (int candidate = 0; candidate < direct.length; candidate++) {
                if (!used[candidate] && (vertex == -1 || distances[candidate] < distances[vertex])) {
                    vertex = candidate;
                }
            }
            if (vertex == -1 || distances[vertex] == INF) {
                break;
            }
            used[vertex] = true;
            for (int neighbor = 0; neighbor < direct.length; neighbor++) {
                int weight = direct[vertex][neighbor];
                if (weight < INF && distances[vertex] + weight < distances[neighbor]) {
                    distances[neighbor] = distances[vertex] + weight;
                }
            }
        }
        return distances;
    }
}
`,
    },
  ],
};
