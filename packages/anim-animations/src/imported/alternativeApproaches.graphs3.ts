import type { AlternativeApproach } from './alternativeApproaches';

export const GRAPH_THIRD_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'imp-0-02-clone-graph': [
    {
      id: 'iterative-breadth-first-clone',
      label: 'Iterative breadth-first clone',
      goFile: 'breadth-first-clone.go',
      go: `type GraphNode struct {
	Label     int
	Neighbors []*GraphNode
}

func cloneGraph(src *GraphNode) *GraphNode {
	if src == nil {
		return nil
	}
	memo := map[*GraphNode]*GraphNode{
		src: {Label: src.Label},
	}
	queue := []*GraphNode{src}
	for len(queue) > 0 {
		current := queue[0]
		queue = queue[1:]
		copyNode := memo[current]
		for _, neighbor := range current.Neighbors {
			if _, exists := memo[neighbor]; !exists {
				memo[neighbor] = &GraphNode{Label: neighbor.Label}
				queue = append(queue, neighbor)
			}
			copyNode.Neighbors = append(copyNode.Neighbors, memo[neighbor])
		}
	}
	return memo[src]
}
`,
      python: `from collections import deque
from typing import Dict, List, Optional

class GraphNode:
    def __init__(self, label: int):
        self.label = label
        self.neighbors: List["GraphNode"] = []

def clone_graph(src: Optional[GraphNode]) -> Optional[GraphNode]:
    if src is None:
        return None
    memo: Dict[GraphNode, GraphNode] = {src: GraphNode(src.label)}
    queue = deque([src])
    while queue:
        current = queue.popleft()
        copy = memo[current]
        for neighbor in current.neighbors:
            if neighbor not in memo:
                memo[neighbor] = GraphNode(neighbor.label)
                queue.append(neighbor)
            copy.neighbors.append(memo[neighbor])
    return memo[src]
`,
      java: `import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;

class Solution {
    static class GraphNode {
        int label;
        List<GraphNode> neighbors = new ArrayList<>();
        GraphNode(int label) {
            this.label = label;
        }
    }

    public GraphNode cloneGraph(GraphNode src) {
        if (src == null) {
            return null;
        }
        Map<GraphNode, GraphNode> memo = new IdentityHashMap<>();
        memo.put(src, new GraphNode(src.label));
        ArrayDeque<GraphNode> queue = new ArrayDeque<>();
        queue.add(src);
        while (!queue.isEmpty()) {
            GraphNode current = queue.remove();
            GraphNode copy = memo.get(current);
            for (GraphNode neighbor : current.neighbors) {
                if (!memo.containsKey(neighbor)) {
                    memo.put(neighbor, new GraphNode(neighbor.label));
                    queue.add(neighbor);
                }
                copy.neighbors.add(memo.get(neighbor));
            }
        }
        return memo.get(src);
    }
}
`,
    },
  ],
  'imp-0-08-topological-sort-with-dfs': [
    {
      id: 'indegree-queue-topological-sort',
      label: 'Indegree-queue topological sort',
      goFile: 'indegree-queue.go',
      go: `func topologicalSortWithDfs(adj [][]int) []int {
	indegree := make([]int, len(adj))
	for _, neighbors := range adj {
		for _, neighbor := range neighbors {
			indegree[neighbor]++
		}
	}
	queue := make([]int, 0)
	for vertex, degree := range indegree {
		if degree == 0 {
			queue = append(queue, vertex)
		}
	}
	order := make([]int, 0, len(adj))
	for len(queue) > 0 {
		vertex := queue[0]
		queue = queue[1:]
		order = append(order, vertex)
		for _, neighbor := range adj[vertex] {
			indegree[neighbor]--
			if indegree[neighbor] == 0 {
				queue = append(queue, neighbor)
			}
		}
	}
	if len(order) != len(adj) {
		return nil
	}
	return order
}
`,
      python: `from collections import deque
from typing import List

def topological_sort_with_dfs(adj: List[List[int]]) -> List[int]:
    indegree = [0] * len(adj)
    for neighbors in adj:
        for neighbor in neighbors:
            indegree[neighbor] += 1
    queue = deque(vertex for vertex, degree in enumerate(indegree) if degree == 0)
    order: List[int] = []
    while queue:
        vertex = queue.popleft()
        order.append(vertex)
        for neighbor in adj[vertex]:
            indegree[neighbor] -= 1
            if indegree[neighbor] == 0:
                queue.append(neighbor)
    return order if len(order) == len(adj) else []
`,
      java: `import java.util.ArrayDeque;

class Solution {
    int[] topologicalSortWithDfs(int[][] adj) {
        int[] indegree = new int[adj.length];
        for (int[] neighbors : adj) {
            for (int neighbor : neighbors) {
                indegree[neighbor]++;
            }
        }
        ArrayDeque<Integer> queue = new ArrayDeque<>();
        for (int vertex = 0; vertex < indegree.length; vertex++) {
            if (indegree[vertex] == 0) {
                queue.add(vertex);
            }
        }
        int[] order = new int[adj.length];
        int size = 0;
        while (!queue.isEmpty()) {
            int vertex = queue.remove();
            order[size++] = vertex;
            for (int neighbor : adj[vertex]) {
                indegree[neighbor]--;
                if (indegree[neighbor] == 0) {
                    queue.add(neighbor);
                }
            }
        }
        if (size != adj.length) {
            return new int[0];
        }
        return order;
    }
}
`,
    },
  ],
  'imp-2-alien-dictionary': [
    {
      id: 'depth-first-character-order',
      label: 'Depth-first character order',
      goFile: 'depth-first-character-order.go',
      go: `func alienOrder(words []string) string {
	present := [256]bool{}
	adjacency := [256]map[byte]bool{}
	for _, word := range words {
		for index := 0; index < len(word); index++ {
			present[word[index]] = true
			if adjacency[word[index]] == nil {
				adjacency[word[index]] = make(map[byte]bool)
			}
		}
	}
	for index := 0; index+1 < len(words); index++ {
		first, second := words[index], words[index+1]
		if len(first) > len(second) && first[:len(second)] == second {
			return ""
		}
		for character := 0; character < len(first) && character < len(second); character++ {
			if first[character] != second[character] {
				adjacency[first[character]][second[character]] = true
				break
			}
		}
	}
	state := [256]int{}
	order := make([]byte, 0)
	var visit func(byte) bool
	visit = func(character byte) bool {
		if state[character] == 1 {
			return false
		}
		if state[character] == 2 {
			return true
		}
		state[character] = 1
		for next := 0; next < 256; next++ {
			if adjacency[character][byte(next)] && !visit(byte(next)) {
				return false
			}
		}
		state[character] = 2
		order = append(order, character)
		return true
	}
	for character := 0; character < 256; character++ {
		if present[character] && !visit(byte(character)) {
			return ""
		}
	}
	for left, right := 0, len(order)-1; left < right; left, right = left+1, right-1 {
		order[left], order[right] = order[right], order[left]
	}
	return string(order)
}
`,
      python: `from typing import Dict, List, Set

def alien_order(words: List[str]) -> str:
    adjacency: Dict[str, Set[str]] = {character: set() for word in words for character in word}
    for index in range(len(words) - 1):
        first = words[index]
        second = words[index + 1]
        if len(first) > len(second) and first.startswith(second):
            return ""
        for left, right in zip(first, second):
            if left != right:
                adjacency[left].add(right)
                break
    state: Dict[str, int] = {}
    order: List[str] = []

    def visit(character: str) -> bool:
        if state.get(character, 0) == 1:
            return False
        if state.get(character, 0) == 2:
            return True
        state[character] = 1
        for neighbor in sorted(adjacency[character]):
            if not visit(neighbor):
                return False
        state[character] = 2
        order.append(character)
        return True
    for character in sorted(adjacency):
        if not visit(character):
            return ""
    return "".join(reversed(order))
`,
      java: `import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;

class Solution {
    public String alienOrder(String[] words) {
        Map<Character, Set<Character>> adjacency = new TreeMap<>();
        for (String word : words) {
            for (int index = 0; index < word.length(); index++) {
                adjacency.putIfAbsent(word.charAt(index), new TreeSet<>());
            }
        }
        for (int index = 0; index + 1 < words.length; index++) {
            String first = words[index];
            String second = words[index + 1];
            if (first.length() > second.length() && first.startsWith(second)) {
                return "";
            }
            for (int character = 0; character < first.length() && character < second.length(); character++) {
                if (first.charAt(character) != second.charAt(character)) {
                    adjacency.get(first.charAt(character)).add(second.charAt(character));
                    break;
                }
            }
        }
        Map<Character, Integer> state = new TreeMap<>();
        StringBuilder order = new StringBuilder();
        for (char character : adjacency.keySet()) {
            if (!visit(character, adjacency, state, order)) {
                return "";
            }
        }
        return order.reverse().toString();
    }

    private boolean visit(
            char character,
            Map<Character, Set<Character>> adjacency,
            Map<Character, Integer> state,
            StringBuilder order) {
        int currentState = state.getOrDefault(character, 0);
        if (currentState == 1) {
            return false;
        }
        if (currentState == 2) {
            return true;
        }
        state.put(character, 1);
        for (char neighbor : adjacency.get(character)) {
            if (!visit(neighbor, adjacency, state, order)) {
                return false;
            }
        }
        state.put(character, 2);
        order.append(character);
        return true;
    }
}
`,
    },
  ],
  'imp-5-swim-in-rising-water': [
    {
      id: 'binary-search-reachability',
      label: 'Binary-search reachability',
      goFile: 'binary-search-reachability.go',
      go: `func swimInWater(grid [][]int) int {
	if len(grid) == 0 {
		return 0
	}
	n := len(grid)
	low, high := grid[0][0], grid[0][0]
	if grid[n-1][n-1] > low {
		low = grid[n-1][n-1]
	}
	for row := range grid {
		for _, elevation := range grid[row] {
			if elevation > high {
				high = elevation
			}
		}
	}
	for low < high {
		middle := low + (high-low)/2
		if canReachAtElevation(grid, middle) {
			high = middle
		} else {
			low = middle + 1
		}
	}
	return low
}

func canReachAtElevation(grid [][]int, elevation int) bool {
	n := len(grid)
	if grid[0][0] > elevation {
		return false
	}
	visited := make([][]bool, n)
	for row := range visited {
		visited[row] = make([]bool, n)
	}
	queue := [][2]int{{0, 0}}
	visited[0][0] = true
	directions := [4][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}}
	for len(queue) > 0 {
		current := queue[0]
		queue = queue[1:]
		if current[0] == n-1 && current[1] == n-1 {
			return true
		}
		for _, direction := range directions {
			nextRow := current[0] + direction[0]
			nextColumn := current[1] + direction[1]
			if nextRow >= 0 && nextRow < n && nextColumn >= 0 && nextColumn < n && !visited[nextRow][nextColumn] && grid[nextRow][nextColumn] <= elevation {
				visited[nextRow][nextColumn] = true
				queue = append(queue, [2]int{nextRow, nextColumn})
			}
		}
	}
	return false
}
`,
      python: `from collections import deque
from typing import List

def swim_in_water(grid: List[List[int]]) -> int:
    if not grid:
        return 0
    size = len(grid)
    low = max(grid[0][0], grid[-1][-1])
    high = max(elevation for row in grid for elevation in row)
    while low < high:
        middle = low + (high - low) // 2
        if can_reach_at_elevation(grid, middle):
            high = middle
        else:
            low = middle + 1
    return low

def can_reach_at_elevation(grid: List[List[int]], elevation: int) -> bool:
    size = len(grid)
    if grid[0][0] > elevation:
        return False
    visited = [[False] * size for _ in range(size)]
    queue = deque([(0, 0)])
    visited[0][0] = True
    while queue:
        row, column = queue.popleft()
        if row == size - 1 and column == size - 1:
            return True
        for delta_row, delta_column in ((0, 1), (1, 0), (0, -1), (-1, 0)):
            next_row = row + delta_row
            next_column = column + delta_column
            if (
                0 <= next_row < size
                and 0 <= next_column < size
                and not visited[next_row][next_column]
                and grid[next_row][next_column] <= elevation
            ):
                visited[next_row][next_column] = True
                queue.append((next_row, next_column))
    return False
`,
      java: `import java.util.ArrayDeque;

class Solution {
    public int swimInWater(int[][] grid) {
        if (grid.length == 0) {
            return 0;
        }
        int size = grid.length;
        int low = Math.max(grid[0][0], grid[size - 1][size - 1]);
        int high = low;
        for (int[] row : grid) {
            for (int elevation : row) {
                high = Math.max(high, elevation);
            }
        }
        while (low < high) {
            int middle = low + (high - low) / 2;
            if (canReachAtElevation(grid, middle)) {
                high = middle;
            } else {
                low = middle + 1;
            }
        }
        return low;
    }

    private boolean canReachAtElevation(int[][] grid, int elevation) {
        int size = grid.length;
        if (grid[0][0] > elevation) {
            return false;
        }
        boolean[][] visited = new boolean[size][size];
        ArrayDeque<int[]> queue = new ArrayDeque<>();
        queue.add(new int[]{0, 0});
        visited[0][0] = true;
        int[][] directions = {{0, 1}, {1, 0}, {0, -1}, {-1, 0}};
        while (!queue.isEmpty()) {
            int[] current = queue.remove();
            if (current[0] == size - 1 && current[1] == size - 1) {
                return true;
            }
            for (int[] direction : directions) {
                int nextRow = current[0] + direction[0];
                int nextColumn = current[1] + direction[1];
                if (nextRow >= 0 && nextRow < size && nextColumn >= 0 && nextColumn < size
                        && !visited[nextRow][nextColumn] && grid[nextRow][nextColumn] <= elevation) {
                    visited[nextRow][nextColumn] = true;
                    queue.add(new int[]{nextRow, nextColumn});
                }
            }
        }
        return false;
    }
}
`,
    },
  ],
  'imp-6-find-shortest-path-with-dijkstra-s': [
    {
      id: 'bellman-ford-edge-relaxation',
      label: 'Bellman-Ford edge relaxation',
      goFile: 'bellman-ford.go',
      go: `type WEdge struct {
	Next   int
	Weight int
}

func findShortestPathWithDijkstras(adj [][]WEdge, src int) []int {
	infinity := int(^uint(0) >> 1)
	distance := make([]int, len(adj))
	for index := range distance {
		distance[index] = infinity
	}
	distance[src] = 0
	for pass := 1; pass < len(adj); pass++ {
		changed := false
		for from, edges := range adj {
			if distance[from] == infinity {
				continue
			}
			for _, edge := range edges {
				candidate := distance[from] + edge.Weight
				if candidate < distance[edge.Next] {
					distance[edge.Next] = candidate
					changed = true
				}
			}
		}
		if !changed {
			break
		}
	}
	return distance
}
`,
      python: `from typing import List

class WEdge:
    def __init__(self, next: int, weight: int):
        self.next = next
        self.weight = weight

def find_shortest_path_with_dijkstras(adj: List[List[WEdge]], src: int) -> List[int]:
    infinity = (1 << 63) - 1
    distance = [infinity] * len(adj)
    distance[src] = 0
    for _ in range(1, len(adj)):
        changed = False
        for source, edges in enumerate(adj):
            if distance[source] == infinity:
                continue
            for edge in edges:
                candidate = distance[source] + edge.weight
                if candidate < distance[edge.next]:
                    distance[edge.next] = candidate
                    changed = True
        if not changed:
            break
    return distance
`,
      java: `import java.util.Arrays;
import java.util.List;

class Solution {
    static class WEdge {
        int next;
        int weight;
        WEdge(int next, int weight) {
            this.next = next;
            this.weight = weight;
        }
    }

    long[] findShortestPathWithDijkstras(List<List<WEdge>> adj, int src) {
        long[] distance = new long[adj.size()];
        Arrays.fill(distance, Long.MAX_VALUE);
        distance[src] = 0;
        for (int pass = 1; pass < adj.size(); pass++) {
            boolean changed = false;
            for (int source = 0; source < adj.size(); source++) {
                if (distance[source] == Long.MAX_VALUE) {
                    continue;
                }
                for (WEdge edge : adj.get(source)) {
                    long candidate = distance[source] + edge.weight;
                    if (candidate < distance[edge.next]) {
                        distance[edge.next] = candidate;
                        changed = true;
                    }
                }
            }
            if (!changed) {
                break;
            }
        }
        return distance;
    }
}
`,
    },
  ],
  'imp-9-similar-string-groups': [
    {
      id: 'similarity-graph-components',
      label: 'Similarity graph components',
      goFile: 'similarity-components.go',
      go: `func numSimilarGroups(strs []string) int {
	adjacency := make([][]int, len(strs))
	for left := 0; left < len(strs); left++ {
		for right := left + 1; right < len(strs); right++ {
			if similarGroupPair(strs[left], strs[right]) {
				adjacency[left] = append(adjacency[left], right)
				adjacency[right] = append(adjacency[right], left)
			}
		}
	}
	visited := make([]bool, len(strs))
	groups := 0
	for start := range strs {
		if visited[start] {
			continue
		}
		groups++
		visited[start] = true
		stack := []int{start}
		for len(stack) > 0 {
			current := stack[len(stack)-1]
			stack = stack[:len(stack)-1]
			for _, neighbor := range adjacency[current] {
				if !visited[neighbor] {
					visited[neighbor] = true
					stack = append(stack, neighbor)
				}
			}
		}
	}
	return groups
}

func similarGroupPair(first, second string) bool {
	differences := 0
	for index := 0; index < len(first); index++ {
		if first[index] != second[index] {
			differences++
			if differences > 2 {
				return false
			}
		}
	}
	return differences == 0 || differences == 2
}
`,
      python: `from typing import List

def num_similar_groups(strs: List[str]) -> int:
    adjacency: List[List[int]] = [[] for _ in strs]
    for left in range(len(strs)):
        for right in range(left + 1, len(strs)):
            if similar_group_pair(strs[left], strs[right]):
                adjacency[left].append(right)
                adjacency[right].append(left)
    visited = [False] * len(strs)
    groups = 0
    for start in range(len(strs)):
        if visited[start]:
            continue
        groups += 1
        visited[start] = True
        stack = [start]
        while stack:
            current = stack.pop()
            for neighbor in adjacency[current]:
                if not visited[neighbor]:
                    visited[neighbor] = True
                    stack.append(neighbor)
    return groups

def similar_group_pair(first: str, second: str) -> bool:
    differences = 0
    for left, right in zip(first, second):
        if left != right:
            differences += 1
            if differences > 2:
                return False
    return differences == 0 or differences == 2
`,
      java: `import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;

class Solution {
    public int numSimilarGroups(String[] strs) {
        List<List<Integer>> adjacency = new ArrayList<>();
        for (int index = 0; index < strs.length; index++) {
            adjacency.add(new ArrayList<>());
        }
        for (int left = 0; left < strs.length; left++) {
            for (int right = left + 1; right < strs.length; right++) {
                if (similarGroupPair(strs[left], strs[right])) {
                    adjacency.get(left).add(right);
                    adjacency.get(right).add(left);
                }
            }
        }
        boolean[] visited = new boolean[strs.length];
        int groups = 0;
        for (int start = 0; start < strs.length; start++) {
            if (visited[start]) {
                continue;
            }
            groups++;
            visited[start] = true;
            ArrayDeque<Integer> stack = new ArrayDeque<>();
            stack.push(start);
            while (!stack.isEmpty()) {
                int current = stack.pop();
                for (int neighbor : adjacency.get(current)) {
                    if (!visited[neighbor]) {
                        visited[neighbor] = true;
                        stack.push(neighbor);
                    }
                }
            }
        }
        return groups;
    }

    private boolean similarGroupPair(String first, String second) {
        int differences = 0;
        for (int index = 0; index < first.length(); index++) {
            if (first.charAt(index) != second.charAt(index)) {
                differences++;
                if (differences > 2) {
                    return false;
                }
            }
        }
        return differences == 0 || differences == 2;
    }
}
`,
    },
  ],
};
