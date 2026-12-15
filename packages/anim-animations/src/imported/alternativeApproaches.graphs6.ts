import type { AlternativeApproach } from './alternativeApproaches';

export const GRAPH_SIXTH_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'imp-18-number-of-good-paths': [
    {
      id: 'active-value-groups-union-find',
      label: 'Active value-group union-find',
      goFile: 'active-value-groups-union-find.go',
      go: `import "sort"

func numberOfGoodPaths(vals []int, edges [][]int) int {
	n := len(vals)
	adjacency := make([][]int, n)
	for _, edge := range edges {
		left, right := edge[0], edge[1]
		adjacency[left] = append(adjacency[left], right)
		adjacency[right] = append(adjacency[right], left)
	}
	order := make([]int, n)
	parent := make([]int, n)
	size := make([]int, n)
	active := make([]bool, n)
	for node := 0; node < n; node++ {
		order[node] = node
		parent[node] = node
		size[node] = 1
	}
	sort.Slice(order, func(i int, j int) bool {
		return vals[order[i]] < vals[order[j]]
	})
	var find func(int) int
	find = func(node int) int {
		if parent[node] != node {
			parent[node] = find(parent[node])
		}
		return parent[node]
	}
	union := func(left int, right int) {
		leftRoot, rightRoot := find(left), find(right)
		if leftRoot == rightRoot {
			return
		}
		if size[leftRoot] < size[rightRoot] {
			leftRoot, rightRoot = rightRoot, leftRoot
		}
		parent[rightRoot] = leftRoot
		size[leftRoot] += size[rightRoot]
	}
	result := n
	for start := 0; start < n; {
		end := start
		for end < n && vals[order[end]] == vals[order[start]] {
			active[order[end]] = true
			end++
		}
		for index := start; index < end; index++ {
			node := order[index]
			for _, neighbor := range adjacency[node] {
				if active[neighbor] {
					union(node, neighbor)
				}
			}
		}
		componentCounts := map[int]int{}
		for index := start; index < end; index++ {
			componentCounts[find(order[index])]++
		}
		for _, count := range componentCounts {
			result += count * (count - 1) / 2
		}
		start = end
	}
	return result
}
`,
      python: `from typing import List

def number_of_good_paths(vals: List[int], edges: List[List[int]]) -> int:
    adjacency: List[List[int]] = [[] for _ in vals]
    for left, right in edges:
        adjacency[left].append(right)
        adjacency[right].append(left)
    parent = list(range(len(vals)))
    size = [1] * len(vals)
    active = [False] * len(vals)

    def find(node: int) -> int:
        while parent[node] != node:
            parent[node] = parent[parent[node]]
            node = parent[node]
        return node

    def union(left: int, right: int) -> None:
        left_root = find(left)
        right_root = find(right)
        if left_root == right_root:
            return
        if size[left_root] < size[right_root]:
            left_root, right_root = right_root, left_root
        parent[right_root] = left_root
        size[left_root] += size[right_root]
    order = sorted(range(len(vals)), key=lambda node: vals[node])
    result = len(vals)
    start = 0
    while start < len(order):
        end = start
        while end < len(order) and vals[order[end]] == vals[order[start]]:
            active[order[end]] = True
            end += 1
        for index in range(start, end):
            node = order[index]
            for neighbor in adjacency[node]:
                if active[neighbor]:
                    union(node, neighbor)
        component_counts: dict[int, int] = {}
        for index in range(start, end):
            root = find(order[index])
            component_counts[root] = component_counts.get(root, 0) + 1
        result += sum(count * (count - 1) // 2 for count in component_counts.values())
        start = end
    return result
`,
      java: `import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

class Solution {
    public int numberOfGoodPaths(int[] vals, int[][] edges) {
        int n = vals.length;
        List<List<Integer>> adjacency = new ArrayList<>();
        for (int node = 0; node < n; node++) {
            adjacency.add(new ArrayList<>());
        }
        for (int[] edge : edges) {
            adjacency.get(edge[0]).add(edge[1]);
            adjacency.get(edge[1]).add(edge[0]);
        }
        Integer[] order = new Integer[n];
        int[] parent = new int[n];
        int[] size = new int[n];
        boolean[] active = new boolean[n];
        for (int node = 0; node < n; node++) {
            order[node] = node;
            parent[node] = node;
            size[node] = 1;
        }
        Arrays.sort(order, (left, right) -> Integer.compare(vals[left], vals[right]));
        int result = n;
        for (int start = 0; start < n; ) {
            int end = start;
            while (end < n && vals[order[end]] == vals[order[start]]) {
                active[order[end]] = true;
                end++;
            }
            for (int index = start; index < end; index++) {
                int node = order[index];
                for (int neighbor : adjacency.get(node)) {
                    if (active[neighbor]) {
                        union(parent, size, node, neighbor);
                    }
                }
            }
            Map<Integer, Integer> componentCounts = new HashMap<>();
            for (int index = start; index < end; index++) {
                int root = find(parent, order[index]);
                componentCounts.put(root, componentCounts.getOrDefault(root, 0) + 1);
            }
            for (int count : componentCounts.values()) {
                result += count * (count - 1) / 2;
            }
            start = end;
        }
        return result;
    }

    private int find(int[] parent, int node) {
        if (parent[node] != node) {
            parent[node] = find(parent, parent[node]);
        }
        return parent[node];
    }

    private void union(int[] parent, int[] size, int left, int right) {
        int leftRoot = find(parent, left);
        int rightRoot = find(parent, right);
        if (leftRoot == rightRoot) {
            return;
        }
        if (size[leftRoot] < size[rightRoot]) {
            int temporary = leftRoot;
            leftRoot = rightRoot;
            rightRoot = temporary;
        }
        parent[rightRoot] = leftRoot;
        size[leftRoot] += size[rightRoot];
    }
}
`,
    },
  ],
  'imp-19-maximum-score-of-a-node-sequence': [
    {
      id: 'full-neighbor-path-enumeration',
      label: 'Full neighbor-path enumeration',
      goFile: 'full-neighbor-path-enumeration.go',
      go: `func maximumScore(scores []int, edges [][]int) int {
	adjacency := make([][]int, len(scores))
	for _, edge := range edges {
		left, right := edge[0], edge[1]
		adjacency[left] = append(adjacency[left], right)
		adjacency[right] = append(adjacency[right], left)
	}
	best := -1
	for _, edge := range edges {
		middleLeft, middleRight := edge[0], edge[1]
		for _, first := range adjacency[middleLeft] {
			if first == middleRight {
				continue
			}
			for _, fourth := range adjacency[middleRight] {
				if fourth == middleLeft || fourth == first {
					continue
				}
				score := scores[first] + scores[middleLeft] + scores[middleRight] + scores[fourth]
				if score > best {
					best = score
				}
			}
		}
	}
	return best
}
`,
      python: `from typing import List

def maximum_score(scores: List[int], edges: List[List[int]]) -> int:
    adjacency: List[List[int]] = [[] for _ in scores]
    for left, right in edges:
        adjacency[left].append(right)
        adjacency[right].append(left)
    best = -1
    for middle_left, middle_right in edges:
        for first in adjacency[middle_left]:
            if first == middle_right:
                continue
            for fourth in adjacency[middle_right]:
                if fourth == middle_left or fourth == first:
                    continue
                best = max(best, scores[first] + scores[middle_left] + scores[middle_right] + scores[fourth])
    return best
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    public int maximumScore(int[] scores, int[][] edges) {
        List<List<Integer>> adjacency = new ArrayList<>();
        for (int node = 0; node < scores.length; node++) {
            adjacency.add(new ArrayList<>());
        }
        for (int[] edge : edges) {
            adjacency.get(edge[0]).add(edge[1]);
            adjacency.get(edge[1]).add(edge[0]);
        }
        int best = -1;
        for (int[] edge : edges) {
            int middleLeft = edge[0];
            int middleRight = edge[1];
            for (int first : adjacency.get(middleLeft)) {
                if (first == middleRight) {
                    continue;
                }
                for (int fourth : adjacency.get(middleRight)) {
                    if (fourth == middleLeft || fourth == first) {
                        continue;
                    }
                    best = Math.max(
                        best,
                        scores[first] + scores[middleLeft] + scores[middleRight] + scores[fourth]
                    );
                }
            }
        }
        return best;
    }
}
`,
    },
  ],
  'imp-22-find-degree-of-vertex': [
    {
      id: 'explicit-adjacency-counting',
      label: 'Explicit adjacency counting',
      goFile: 'explicit-adjacency-counting.go',
      go: `func findDegreeOfVertexUndirected(adj [][]int, vertex int) int {
	degree := 0
	for range adj[vertex] {
		degree++
	}
	return degree
}

func findDegreeOfVertexDirected(in [][]int, out [][]int, vertex int) int {
	degree := 0
	for range in[vertex] {
		degree++
	}
	for range out[vertex] {
		degree++
	}
	return degree
}
`,
      python: `from typing import List

def find_degree_of_vertex_undirected(adj: List[List[int]], vertex: int) -> int:
    degree = 0
    for _ in adj[vertex]:
        degree += 1
    return degree

def find_degree_of_vertex_directed(incoming: List[List[int]], outgoing: List[List[int]], vertex: int) -> int:
    degree = 0
    for _ in incoming[vertex]:
        degree += 1
    for _ in outgoing[vertex]:
        degree += 1
    return degree
`,
      java: `class Solution {
    public int findDegreeOfVertexUndirected(int[][] adjacency, int vertex) {
        int degree = 0;
        for (int ignored : adjacency[vertex]) {
            degree++;
        }
        return degree;
    }

    public int findDegreeOfVertexDirected(int[][] incoming, int[][] outgoing, int vertex) {
        int degree = 0;
        for (int ignored : incoming[vertex]) {
            degree++;
        }
        for (int ignored : outgoing[vertex]) {
            degree++;
        }
        return degree;
    }
}
`,
    },
  ],
  'imp-23-detect-cycle': [
    {
      id: 'union-find-and-kahn-elimination',
      label: 'Union-find and Kahn elimination',
      goFile: 'union-find-and-kahn-elimination.go',
      go: `func detectCycleUndirected(adj [][]int) bool {
	parent := make([]int, len(adj))
	size := make([]int, len(adj))
	for vertex := range adj {
		parent[vertex] = vertex
		size[vertex] = 1
	}

	var find func(int) int
	find = func(vertex int) int {
		if parent[vertex] != vertex {
			parent[vertex] = find(parent[vertex])
		}
		return parent[vertex]
	}
	for vertex, neighbors := range adj {
		for _, neighbor := range neighbors {
			if neighbor == vertex {
				return true
			}
			if neighbor < vertex {
				continue
			}
			left, right := find(vertex), find(neighbor)
			if left == right {
				return true
			}
			if size[left] < size[right] {
				left, right = right, left
			}
			parent[right] = left
			size[left] += size[right]
		}
	}
	return false
}

func detectCycleDirected(adj [][]int) bool {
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
	processed := 0
	for head := 0; head < len(queue); head++ {
		vertex := queue[head]
		processed++
		for _, neighbor := range adj[vertex] {
			indegree[neighbor]--
			if indegree[neighbor] == 0 {
				queue = append(queue, neighbor)
			}
		}
	}
	return processed != len(adj)
}
`,
      python: `from typing import List

def detect_cycle_undirected(adj: List[List[int]]) -> bool:
    parent = list(range(len(adj)))
    size = [1] * len(adj)

    def find(vertex: int) -> int:
        while parent[vertex] != vertex:
            parent[vertex] = parent[parent[vertex]]
            vertex = parent[vertex]
        return vertex
    for vertex, neighbors in enumerate(adj):
        for neighbor in neighbors:
            if neighbor == vertex:
                return True
            if neighbor < vertex:
                continue
            left = find(vertex)
            right = find(neighbor)
            if left == right:
                return True
            if size[left] < size[right]:
                left, right = right, left
            parent[right] = left
            size[left] += size[right]
    return False

def detect_cycle_directed(adj: List[List[int]]) -> bool:
    indegree = [0] * len(adj)
    for neighbors in adj:
        for neighbor in neighbors:
            indegree[neighbor] += 1
    queue = [vertex for vertex, degree in enumerate(indegree) if degree == 0]
    processed = 0
    for vertex in queue:
        processed += 1
        for neighbor in adj[vertex]:
            indegree[neighbor] -= 1
            if indegree[neighbor] == 0:
                queue.append(neighbor)
    return processed != len(adj)
`,
      java: `import java.util.ArrayDeque;

class Solution {
    public boolean detectCycleUndirected(int[][] adjacency) {
        int[] parent = new int[adjacency.length];
        int[] size = new int[adjacency.length];
        for (int vertex = 0; vertex < adjacency.length; vertex++) {
            parent[vertex] = vertex;
            size[vertex] = 1;
        }
        for (int vertex = 0; vertex < adjacency.length; vertex++) {
            for (int neighbor : adjacency[vertex]) {
                if (neighbor == vertex) {
                    return true;
                }
                if (neighbor < vertex) {
                    continue;
                }
                int left = find(parent, vertex);
                int right = find(parent, neighbor);
                if (left == right) {
                    return true;
                }
                if (size[left] < size[right]) {
                    int temporary = left;
                    left = right;
                    right = temporary;
                }
                parent[right] = left;
                size[left] += size[right];
            }
        }
        return false;
    }

    public boolean detectCycleDirected(int[][] adjacency) {
        int[] indegree = new int[adjacency.length];
        for (int[] neighbors : adjacency) {
            for (int neighbor : neighbors) {
                indegree[neighbor]++;
            }
        }
        ArrayDeque<Integer> queue = new ArrayDeque<>();
        for (int vertex = 0; vertex < indegree.length; vertex++) {
            if (indegree[vertex] == 0) {
                queue.addLast(vertex);
            }
        }
        int processed = 0;
        while (!queue.isEmpty()) {
            int vertex = queue.removeFirst();
            processed++;
            for (int neighbor : adjacency[vertex]) {
                indegree[neighbor]--;
                if (indegree[neighbor] == 0) {
                    queue.addLast(neighbor);
                }
            }
        }
        return processed != adjacency.length;
    }

    private int find(int[] parent, int vertex) {
        if (parent[vertex] != vertex) {
            parent[vertex] = find(parent, parent[vertex]);
        }
        return parent[vertex];
    }
}
`,
    },
  ],
  'imp-25-critical-connections-in-a-network': [
    {
      id: 'edge-removal-reachability-check',
      label: 'Edge-removal reachability check',
      goFile: 'edge-removal-reachability-check.go',
      go: `type indexedNeighbor struct {
	node int
	edge int
}

func criticalConnections(n int, connections [][]int) [][]int {
	adjacency := make([][]indexedNeighbor, n)
	for index, connection := range connections {
		left, right := connection[0], connection[1]
		adjacency[left] = append(adjacency[left], indexedNeighbor{node: right, edge: index})
		adjacency[right] = append(adjacency[right], indexedNeighbor{node: left, edge: index})
	}
	bridges := make([][]int, 0)
	for excluded, connection := range connections {
		visited := make([]bool, n)
		stack := []int{connection[0]}
		visited[connection[0]] = true
		for len(stack) > 0 {
			node := stack[len(stack)-1]
			stack = stack[:len(stack)-1]
			for _, neighbor := range adjacency[node] {
				if neighbor.edge == excluded || visited[neighbor.node] {
					continue
				}
				visited[neighbor.node] = true
				stack = append(stack, neighbor.node)
			}
		}
		if !visited[connection[1]] {
			bridges = append(bridges, []int{connection[0], connection[1]})
		}
	}
	return bridges
}
`,
      python: `from typing import List, Tuple

def critical_connections(n: int, connections: List[List[int]]) -> List[List[int]]:
    adjacency: List[List[Tuple[int, int]]] = [[] for _ in range(n)]
    for index, (left, right) in enumerate(connections):
        adjacency[left].append((right, index))
        adjacency[right].append((left, index))
    bridges: List[List[int]] = []
    for excluded, (start, target) in enumerate(connections):
        visited = [False] * n
        stack = [start]
        visited[start] = True
        while stack:
            node = stack.pop()
            for neighbor, edge_index in adjacency[node]:
                if edge_index == excluded or visited[neighbor]:
                    continue
                visited[neighbor] = True
                stack.append(neighbor)
        if not visited[target]:
            bridges.append([start, target])
    return bridges
`,
      java: `import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;

class Solution {
    private static final class Neighbor {
        final int node;
        final int edge;
        Neighbor(int node, int edge) {
            this.node = node;
            this.edge = edge;
        }
    }

    public List<List<Integer>> criticalConnections(int n, List<List<Integer>> connections) {
        List<List<Neighbor>> adjacency = new ArrayList<>();
        for (int node = 0; node < n; node++) {
            adjacency.add(new ArrayList<>());
        }
        for (int index = 0; index < connections.size(); index++) {
            int left = connections.get(index).get(0);
            int right = connections.get(index).get(1);
            adjacency.get(left).add(new Neighbor(right, index));
            adjacency.get(right).add(new Neighbor(left, index));
        }
        List<List<Integer>> bridges = new ArrayList<>();
        for (int excluded = 0; excluded < connections.size(); excluded++) {
            int start = connections.get(excluded).get(0);
            int target = connections.get(excluded).get(1);
            boolean[] visited = new boolean[n];
            ArrayDeque<Integer> stack = new ArrayDeque<>();
            stack.push(start);
            visited[start] = true;
            while (!stack.isEmpty()) {
                int node = stack.pop();
                for (Neighbor neighbor : adjacency.get(node)) {
                    if (neighbor.edge == excluded || visited[neighbor.node]) {
                        continue;
                    }
                    visited[neighbor.node] = true;
                    stack.push(neighbor.node);
                }
            }
            if (!visited[target]) {
                bridges.add(List.of(start, target));
            }
        }
        return bridges;
    }
}
`,
    },
  ],
  'imp-46-search-in-rotated-sorted-array': [
    {
      id: 'pivot-then-half-binary-search',
      label: 'Pivot then half binary search',
      goFile: 'pivot-then-half-binary-search.go',
      go: `func searchRotated(a []int, key int) int {
	if len(a) == 0 {
		return -1
	}
	low, high := 0, len(a)-1
	for low < high {
		middle := low + (high-low)/2
		if a[middle] > a[high] {
			low = middle + 1
		} else {
			high = middle
		}
	}
	pivot := low
	if key >= a[pivot] && key <= a[len(a)-1] {
		return binarySearchRange(a, pivot, len(a)-1, key)
	}
	return binarySearchRange(a, 0, pivot-1, key)
}

func binarySearchRange(values []int, low int, high int, key int) int {
	for low <= high {
		middle := low + (high-low)/2
		if values[middle] == key {
			return middle
		}
		if values[middle] < key {
			low = middle + 1
		} else {
			high = middle - 1
		}
	}
	return -1
}
`,
      python: `from typing import List

def search_rotated(a: List[int], key: int) -> int:
    if not a:
        return -1
    low = 0
    high = len(a) - 1
    while low < high:
        middle = low + (high - low) // 2
        if a[middle] > a[high]:
            low = middle + 1
        else:
            high = middle
    pivot = low
    if a[pivot] <= key <= a[-1]:
        return _binary_search_range(a, pivot, len(a) - 1, key)
    return _binary_search_range(a, 0, pivot - 1, key)

def _binary_search_range(values: List[int], low: int, high: int, key: int) -> int:
    while low <= high:
        middle = low + (high - low) // 2
        if values[middle] == key:
            return middle
        if values[middle] < key:
            low = middle + 1
        else:
            high = middle - 1
    return -1
`,
      java: `class Solution {
    public int searchRotated(int[] values, int key) {
        if (values.length == 0) {
            return -1;
        }
        int low = 0;
        int high = values.length - 1;
        while (low < high) {
            int middle = low + (high - low) / 2;
            if (values[middle] > values[high]) {
                low = middle + 1;
            } else {
                high = middle;
            }
        }
        int pivot = low;
        if (key >= values[pivot] && key <= values[values.length - 1]) {
            return binarySearchRange(values, pivot, values.length - 1, key);
        }
        return binarySearchRange(values, 0, pivot - 1, key);
    }

    private int binarySearchRange(int[] values, int low, int high, int key) {
        while (low <= high) {
            int middle = low + (high - low) / 2;
            if (values[middle] == key) {
                return middle;
            }
            if (values[middle] < key) {
                low = middle + 1;
            } else {
                high = middle - 1;
            }
        }
        return -1;
    }
}
`,
    },
  ],
};
