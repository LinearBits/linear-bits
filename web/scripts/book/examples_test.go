package book

import (
	"encoding/json"
	"math/big"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"testing"
)

func enumerateValues(values []int, length int, visit func([]int)) {
	current := make([]int, length)
	var walk func(int)
	walk = func(index int) {
		if index == length {
			visit(current)
			return
		}
		for _, value := range values {
			current[index] = value
			walk(index + 1)
		}
	}
	walk(0)
}

func exactPairExists(values []int, target int) bool {
	for i, first := range values {
		for _, second := range values[i+1:] {
			sum := new(big.Int).Add(big.NewInt(int64(first)), big.NewInt(int64(second)))
			if sum.Cmp(big.NewInt(int64(target))) == 0 {
				return true
			}
		}
	}
	return false
}

func TestTwoSum(t *testing.T) {
	check := func(values []int, target int) {
		i, j, found := TwoSum(values, target)
		if found != exactPairExists(values, target) {
			t.Fatalf("TwoSum(%v, %d) = (%d, %d, %v)", values, target, i, j, found)
		}
		if found {
			if i < 0 || j <= i || j >= len(values) {
				t.Fatalf("invalid pair (%d, %d) for %v", i, j, values)
			}
			sum := new(big.Int).Add(big.NewInt(int64(values[i])), big.NewInt(int64(values[j])))
			if sum.Cmp(big.NewInt(int64(target))) != 0 {
				t.Fatalf("overflow masqueraded as a valid sum: %v -> %d", values, target)
			}
		}
	}
	for length := 0; length <= 5; length++ {
		enumerateValues([]int{-2, 0, 1}, length, func(values []int) {
			for target := -4; target <= 4; target++ {
				check(values, target)
			}
		})
	}
	maximum := int(^uint(0) >> 1)
	minimum := -maximum - 1
	for _, test := range []struct {
		values []int
		target int
	}{
		{[]int{maximum, 1}, minimum},
		{[]int{maximum, maximum}, -2},
		{[]int{minimum, minimum}, 0},
		{[]int{-1, minimum}, maximum},
		{[]int{minimum, maximum}, -1},
		{[]int{minimum, 0}, minimum},
		{[]int{maximum, 0}, maximum},
		{[]int{3, 3}, 6},
	} {
		check(test.values, test.target)
	}
}

func TestMaxProfit(t *testing.T) {
	for length := 0; length <= 5; length++ {
		enumerateValues([]int{0, 1, 3, 5}, length, func(prices []int) {
			want := 0
			for buy := range prices {
				for sell := buy + 1; sell < len(prices); sell++ {
					want = max(want, prices[sell]-prices[buy])
				}
			}
			if got := MaxProfit(prices); got != want {
				t.Fatalf("MaxProfit(%v)=%d, want %d", prices, got, want)
			}
		})
	}
	maximum := int(^uint(0) >> 1)
	if got := MaxProfit([]int{maximum, 0, maximum}); got != maximum {
		t.Fatalf("maximum valid nonnegative price: got %d", got)
	}
}

func TestProductExceptSelf(t *testing.T) {
	for length := 0; length <= 5; length++ {
		enumerateValues([]int{-2, -1, 0, 1, 2}, length, func(values []int) {
			want := make([]int, len(values))
			for i := range values {
				want[i] = 1
				for j, value := range values {
					if i != j {
						want[i] *= value
					}
				}
			}
			before := slices.Clone(values)
			if got := ProductExceptSelf(values); !slices.Equal(got, want) {
				t.Fatalf("ProductExceptSelf(%v)=%v, want %v", values, got, want)
			}
			if !slices.Equal(values, before) {
				t.Fatal("input was mutated")
			}
		})
	}
	maximum := int(^uint(0) >> 1)
	if got := ProductExceptSelf([]int{maximum, 2}); !slices.Equal(got, []int{2, maximum}) {
		t.Fatalf("unneeded full product must not be used: %v", got)
	}
}

func makeList(values []int) (*ListNode, []*ListNode) {
	nodes := make([]*ListNode, len(values))
	for i, value := range values {
		nodes[i] = &ListNode{Val: value}
		if i > 0 {
			nodes[i-1].Next = nodes[i]
		}
	}
	if len(nodes) == 0 {
		return nil, nodes
	}
	return nodes[0], nodes
}

func TestReverseList(t *testing.T) {
	for _, values := range [][]int{nil, {}, {1}, {1, 2, 3}, {2, 2, -1, 4}} {
		head, nodes := makeList(values)
		reversed := ReverseList(head)
		cursor := reversed
		for i := len(nodes) - 1; i >= 0; i-- {
			if cursor != nodes[i] {
				t.Fatalf("reversal lost identity at index %d", i)
			}
			cursor = cursor.Next
		}
		if cursor != nil {
			t.Fatal("reversal created a cycle or extra node")
		}
		if restored := ReverseList(reversed); restored != head {
			t.Fatal("double reversal did not restore the original head")
		}
		for i, node := range nodes {
			var want *ListNode
			if i+1 < len(nodes) {
				want = nodes[i+1]
			}
			if node.Next != want || node.Val != values[i] {
				t.Fatal("double reversal changed links or values")
			}
		}
	}
}

func TestMergeSortedLists(t *testing.T) {
	inputs := [][]int{{}, {1}, {-2, 0, 4}, {1, 1, 3}, {-5, -5}}
	for _, first := range inputs {
		for _, second := range inputs {
			a, an := makeList(first)
			b, bn := makeList(second)
			available := make(map[*ListNode]bool)
			for _, node := range append(an, bn...) {
				available[node] = true
			}
			want := append(slices.Clone(first), second...)
			slices.Sort(want)
			cursor := MergeSortedLists(a, b)
			for _, value := range want {
				if cursor == nil || cursor.Val != value || !available[cursor] {
					t.Fatalf("bad merge of %v and %v", first, second)
				}
				delete(available, cursor)
				cursor = cursor.Next
			}
			if cursor != nil || len(available) != 0 {
				t.Fatal("merge lost nodes or introduced a cycle")
			}
		}
	}
	a, an := makeList([]int{1, 1})
	b, _ := makeList([]int{1})
	if merged := MergeSortedLists(a, b); merged != an[0] || merged.Next != an[1] {
		t.Fatal("equal values must select the first list first")
	}
}

func TestHasCycleUsesIdentityAndPreservesLinks(t *testing.T) {
	for length := 0; length <= 8; length++ {
		for entry := -1; entry < length; entry++ {
			head, nodes := makeList(make([]int, length))
			if entry >= 0 {
				nodes[length-1].Next = nodes[entry]
			}
			next := make([]*ListNode, length)
			for i, node := range nodes {
				next[i] = node.Next
			}
			if got := HasCycle(head); got != (entry >= 0) {
				t.Fatalf("length=%d entry=%d got=%v", length, entry, got)
			}
			for i, node := range nodes {
				if node.Next != next[i] {
					t.Fatal("cycle detection mutated a link")
				}
			}
		}
	}
}

func TestShortestPathAgainstAllSmallGraphs(t *testing.T) {
	for size := 1; size <= 3; size++ {
		for bits := 0; bits < 1<<(size*size); bits++ {
			graph := make([][]int, size)
			distance := make([][]int, size)
			for from := range graph {
				distance[from] = make([]int, size)
				for to := range graph {
					distance[from][to] = size + 1
					if bits&(1<<(from*size+to)) != 0 {
						graph[from] = append(graph[from], to)
						distance[from][to] = 1
					}
				}
				distance[from][from] = 0
			}
			for via := 0; via < size; via++ {
				for from := 0; from < size; from++ {
					for to := 0; to < size; to++ {
						distance[from][to] = min(distance[from][to], distance[from][via]+distance[via][to])
					}
				}
			}
			for start := 0; start < size; start++ {
				for goal := 0; goal < size; goal++ {
					path := ShortestPath(graph, start, goal)
					if distance[start][goal] > size {
						if path != nil {
							t.Fatalf("unexpected path %v", path)
						}
						continue
					}
					if len(path) != distance[start][goal]+1 || path[0] != start || path[len(path)-1] != goal {
						t.Fatalf("graph=%v start=%d goal=%d path=%v", graph, start, goal, path)
					}
					for i := 1; i < len(path); i++ {
						if !slices.Contains(graph[path[i-1]], path[i]) {
							t.Fatal("path contains a nonexistent edge")
						}
					}
				}
			}
		}
	}
	if ShortestPath(nil, 0, 0) != nil || ShortestPath([][]int{{}}, -1, 0) != nil {
		t.Fatal("invalid endpoint must have no path")
	}
	if got := ShortestPath([][]int{{1, 1, 2}, {3}, {3}, {}}, 0, 3); !slices.Equal(got, []int{0, 1, 3}) {
		t.Fatalf("diamond and duplicate edge: %v", got)
	}
}

func TestNumIslandsAgainstUnionFind(t *testing.T) {
	for mask := 0; mask < 1<<9; mask++ {
		grid := make([][]byte, 3)
		parent := make([]int, 9)
		want := 0
		for i := range parent {
			parent[i] = i
			if mask&(1<<i) != 0 {
				want++
			}
		}
		root := func(i int) int {
			for parent[i] != i {
				i = parent[i]
			}
			return i
		}
		for row := range grid {
			grid[row] = []byte("000")
			for col := range grid[row] {
				index := row*3 + col
				if mask&(1<<index) == 0 {
					continue
				}
				grid[row][col] = '1'
				for _, d := range [][2]int{{1, 0}, {0, 1}} {
					r, c := row+d[0], col+d[1]
					if r < 3 && c < 3 && mask&(1<<(r*3+c)) != 0 {
						a, b := root(index), root(r*3+c)
						if a != b {
							parent[a] = b
							want--
						}
					}
				}
			}
		}
		if got := NumIslands(grid); got != want {
			t.Fatalf("mask=%d got=%d want=%d", mask, got, want)
		}
		for _, row := range grid {
			if strings.ContainsRune(string(row), '1') {
				t.Fatal("visited land remained unmarked")
			}
		}
	}
	if NumIslands(nil) != 0 || NumIslands([][]byte{{}}) != 0 {
		t.Fatal("empty grid must have zero islands")
	}
}

func TestCanFinishCoursesAgainstTransitiveClosure(t *testing.T) {
	for size := 0; size <= 3; size++ {
		for bits := 0; bits < 1<<(size*size); bits++ {
			reach := make([][]bool, size)
			var pairs [][2]int
			for from := range reach {
				reach[from] = make([]bool, size)
				for to := range reach {
					if bits&(1<<(from*size+to)) != 0 {
						reach[from][to] = true
						pairs = append(pairs, [2]int{to, from})
					}
				}
			}
			for via := range reach {
				for from := range reach {
					for to := range reach {
						reach[from][to] = reach[from][to] || (reach[from][via] && reach[via][to])
					}
				}
			}
			want := true
			for node := range reach {
				want = want && !reach[node][node]
			}
			if got := CanFinishCourses(size, pairs); got != want {
				t.Fatalf("count=%d pairs=%v got=%v want=%v", size, pairs, got, want)
			}
		}
	}
	if CanFinishCourses(-1, nil) || CanFinishCourses(2, [][2]int{{2, 0}}) {
		t.Fatal("invalid courses must be rejected")
	}
	if !CanFinishCourses(2, [][2]int{{1, 0}, {1, 0}}) {
		t.Fatal("duplicate acyclic edges must not invent a cycle")
	}
}

func TestClimbStairsOverflowBoundary(t *testing.T) {
	previous, current := big.NewInt(0), big.NewInt(1)
	for steps := 0; steps <= 120; steps++ {
		got, ok := ClimbStairs(steps)
		if current.BitLen() <= 64 {
			if !ok || got != current.Uint64() {
				t.Fatalf("n=%d got=(%d,%v) want=%s", steps, got, ok, current)
			}
		} else if ok || got != 0 {
			t.Fatalf("n=%d overflow was not rejected", steps)
		}
		previous, current = current, new(big.Int).Add(previous, current)
	}
	if _, ok := ClimbStairs(-1); ok {
		t.Fatal("negative stair count must be rejected")
	}
	if _, ok := ClimbStairs(int(^uint(0) >> 1)); ok {
		t.Fatal("large n must return at the first overflow")
	}
}

func TestCoinChangeAgainstShortestAmountWalk(t *testing.T) {
	for _, coins := range [][]int{{}, {1}, {2}, {2, 5, 7}, {3, 3}, {1, 2, 5}} {
		for amount := 0; amount <= 30; amount++ {
			distance := make([]int, amount+1)
			for i := 1; i <= amount; i++ {
				distance[i] = -1
			}
			queue := []int{0}
			for head := 0; head < len(queue); head++ {
				for _, coin := range coins {
					next := queue[head] + coin
					if next <= amount && distance[next] == -1 {
						distance[next] = distance[queue[head]] + 1
						queue = append(queue, next)
					}
				}
			}
			if got := CoinChange(coins, amount); got != distance[amount] {
				t.Fatalf("coins=%v amount=%d got=%d want=%d", coins, amount, got, distance[amount])
			}
		}
	}
	for _, test := range []struct {
		coins  []int
		amount int
	}{{[]int{0, 1}, 3}, {[]int{-1}, 0}, {[]int{1}, -1}, {[]int{1}, int(^uint(0) >> 1)}} {
		if got := CoinChange(test.coins, test.amount); got != -1 {
			t.Fatalf("invalid coin input accepted: %+v", test)
		}
	}
}

func TestHouseRobberAgainstSubsets(t *testing.T) {
	for length := 0; length <= 7; length++ {
		enumerateValues([]int{0, 1, 4}, length, func(houses []int) {
			want := 0
			for mask := 0; mask < 1<<len(houses); mask++ {
				if mask&(mask<<1) != 0 {
					continue
				}
				total := 0
				for i, money := range houses {
					if mask&(1<<i) != 0 {
						total += money
					}
				}
				want = max(want, total)
			}
			if got, ok := HouseRobber(houses); !ok || got != want {
				t.Fatalf("houses=%v got=(%d,%v) want=%d", houses, got, ok, want)
			}
		})
	}
	maximum := int(^uint(0) >> 1)
	if got, ok := HouseRobber([]int{maximum, maximum}); !ok || got != maximum {
		t.Fatal("adjacent maximum houses must remain representable")
	}
	if _, ok := HouseRobber([]int{maximum, 0, maximum}); ok {
		t.Fatal("overflowing nonadjacent total must be rejected")
	}
	if _, ok := HouseRobber([]int{1, -1, 3}); ok {
		t.Fatal("negative amounts must be rejected")
	}
}

func TestBookExamplesMetadataAndSource(t *testing.T) {
	_, file, _, _ := runtime.Caller(0)
	root := filepath.Dir(file)
	source, err := os.ReadFile(filepath.Join(root, "examples.go"))
	if err != nil {
		t.Fatal(err)
	}
	docs := os.Getenv("MEMORY_LANGUAGE_DIR")
	if docs == "" {
		docs = filepath.Join(root, "../../../../linear-memory-language-oss")
	}
	raw, err := os.ReadFile(filepath.Join(docs, "docs/memory-language-book-examples.json"))
	if os.IsNotExist(err) {
		t.Skip("../linear-memory-language-oss is not checked out")
	}
	if err != nil {
		t.Fatal(err)
	}
	var catalog struct {
		SchemaVersion int `json:"schemaVersion"`
		Language      string
		Examples      []struct {
			ID            string
			Topic         string
			Title         string
			Task          string
			Steps         []string
			Remember      string
			Guard         string
			Time          string
			Space         string
			SceneKey      string   `json:"sceneKey"`
			CodeMarker    string   `json:"codeMarker"`
			SharedMarkers []string `json:"sharedMarkers"`
			Example       struct{ Input, Output string }
			Diagram       struct {
				Kind   string
				Labels []string
				Trace  []string
			}
		}
	}
	if err := json.Unmarshal(raw, &catalog); err != nil {
		t.Fatal(err)
	}
	if catalog.SchemaVersion != 1 || catalog.Language != "go" || len(catalog.Examples) != 12 {
		t.Fatal("expected version 1 with twelve Go examples")
	}
	topics := map[string]int{}
	seen := map[string]bool{}
	for _, example := range catalog.Examples {
		if seen[example.ID] || example.ID != example.CodeMarker {
			t.Fatalf("duplicate or mismatched example marker: %s", example.ID)
		}
		seen[example.ID] = true
		topics[example.Topic]++
		if len(example.Steps) != 3 || len(example.Diagram.Labels) == 0 || len(example.Diagram.Trace) == 0 {
			t.Fatalf("missing visual walkthrough: %s", example.ID)
		}
		for _, value := range []string{example.Title, example.Task, example.Remember, example.Guard, example.Time,
			example.Space, example.SceneKey, example.Example.Input, example.Example.Output, example.Diagram.Kind} {
			if strings.TrimSpace(value) == "" {
				t.Fatalf("empty required field in %s", example.ID)
			}
		}
		for _, marker := range append([]string{example.CodeMarker}, example.SharedMarkers...) {
			start := "//book:begin " + marker + "\n"
			end := "//book:end " + marker
			if strings.Count(string(source), start) != 1 || strings.Count(string(source), end) != 1 {
				t.Fatalf("missing or duplicate source markers: %s", marker)
			}
			_, code, _ := strings.Cut(string(source), start)
			code, _, _ = strings.Cut(code, end)
			lines := strings.Split(strings.TrimSpace(code), "\n")
			if len(lines) > 40 {
				t.Fatalf("example %s exceeds 40 lines", marker)
			}
			for _, line := range lines {
				if len(strings.ReplaceAll(line, "\t", "    ")) > 80 {
					t.Fatalf("example %s exceeds 80 columns", marker)
				}
			}
		}
	}
	for _, topic := range []string{"arrays", "linked-lists", "graphs", "dp"} {
		if topics[topic] != 3 {
			t.Fatalf("topic %s has %d examples, want 3", topic, topics[topic])
		}
	}
}
