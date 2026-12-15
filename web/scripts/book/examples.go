package book

//book:begin two-sum
func TwoSum(nums []int, target int) (int, int, bool) {
	seen := make(map[int]int)
	for i, value := range nums {
		want := target - value
		overflow := (value > 0 && want > target) ||
			(value < 0 && want < target)
		if !overflow {
			if j, found := seen[want]; found {
				return j, i, true
			}
		}
		seen[value] = i
	}
	return 0, 0, false
}

//book:end two-sum

//book:begin best-time-to-buy-sell-stock
func MaxProfit(prices []int) int {
	if len(prices) == 0 {
		return 0
	}
	lowest, best := prices[0], 0
	for _, price := range prices {
		lowest = min(lowest, price)
		best = max(best, price-lowest)
	}
	return best
}

//book:end best-time-to-buy-sell-stock

//book:begin product-except-self
func ProductExceptSelf(nums []int) []int {
	result := make([]int, len(nums))
	leftProduct := 1
	for i, value := range nums {
		result[i] = leftProduct
		if i+1 < len(nums) {
			leftProduct *= value
		}
	}
	rightProduct := 1
	for i := len(nums) - 1; i >= 0; i-- {
		result[i] *= rightProduct
		if i > 0 {
			rightProduct *= nums[i]
		}
	}
	return result
}

//book:end product-except-self

//book:begin list-node
type ListNode struct {
	Val  int
	Next *ListNode
}

//book:end list-node

//book:begin reverse-linked-list
func ReverseList(head *ListNode) *ListNode {
	var previous *ListNode
	for head != nil {
		next := head.Next
		head.Next = previous
		previous, head = head, next
	}
	return previous
}

//book:end reverse-linked-list

//book:begin merge-two-sorted-lists
func MergeSortedLists(a, b *ListNode) *ListNode {
	dummy := ListNode{}
	tail := &dummy
	for a != nil && b != nil {
		if a.Val <= b.Val {
			tail.Next = a
			a = a.Next
		} else {
			tail.Next = b
			b = b.Next
		}
		tail = tail.Next
	}
	if a != nil {
		tail.Next = a
	} else {
		tail.Next = b
	}
	return dummy.Next
}

//book:end merge-two-sorted-lists

//book:begin linked-list-cycle
func HasCycle(head *ListNode) bool {
	slow, fast := head, head
	for fast != nil && fast.Next != nil {
		slow = slow.Next
		fast = fast.Next.Next
		if slow == fast {
			return true
		}
	}
	return false
}

//book:end linked-list-cycle

//book:begin unweighted-shortest-path
func ShortestPath(graph [][]int, start, goal int) []int {
	n := len(graph)
	if start < 0 || start >= n || goal < 0 || goal >= n {
		return nil
	}
	parent := make([]int, n)
	for i := range parent {
		parent[i] = -1
	}
	parent[start] = start
	queue := []int{start}
	for head := 0; head < len(queue); head++ {
		node := queue[head]
		if node == goal {
			path := []int{node}
			for node != start {
				node = parent[node]
				path = append(path, node)
			}
			for l, r := 0, len(path)-1; l < r; l, r = l+1, r-1 {
				path[l], path[r] = path[r], path[l]
			}
			return path
		}
		for _, next := range graph[node] {
			if parent[next] == -1 {
				parent[next] = node
				queue = append(queue, next)
			}
		}
	}
	return nil
}

//book:end unweighted-shortest-path

//book:begin number-of-islands
func NumIslands(grid [][]byte) int {
	if len(grid) == 0 || len(grid[0]) == 0 {
		return 0
	}
	rows, cols, count := len(grid), len(grid[0]), 0
	directions := [][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}}
	for row := 0; row < rows; row++ {
		for col := 0; col < cols; col++ {
			if grid[row][col] != '1' {
				continue
			}
			count++
			grid[row][col] = '0'
			stack := [][2]int{{row, col}}
			for len(stack) > 0 {
				cell := stack[len(stack)-1]
				stack = stack[:len(stack)-1]
				for _, d := range directions {
					r, c := cell[0]+d[0], cell[1]+d[1]
					if r >= 0 && r < rows && c >= 0 && c < cols &&
						grid[r][c] == '1' {
						grid[r][c] = '0'
						stack = append(stack, [2]int{r, c})
					}
				}
			}
		}
	}
	return count
}

//book:end number-of-islands

//book:begin course-schedule
func CanFinishCourses(count int, prerequisites [][2]int) bool {
	if count < 0 {
		return false
	}
	next := make([][]int, count)
	indegree := make([]int, count)
	for _, pair := range prerequisites {
		course, before := pair[0], pair[1]
		if course < 0 || course >= count || before < 0 || before >= count {
			return false
		}
		next[before] = append(next[before], course)
		indegree[course]++
	}
	queue := []int{}
	for course, degree := range indegree {
		if degree == 0 {
			queue = append(queue, course)
		}
	}
	for head := 0; head < len(queue); head++ {
		for _, course := range next[queue[head]] {
			indegree[course]--
			if indegree[course] == 0 {
				queue = append(queue, course)
			}
		}
	}
	return len(queue) == count
}

//book:end course-schedule

//book:begin climbing-stairs
func ClimbStairs(n int) (uint64, bool) {
	if n < 0 {
		return 0, false
	}
	previous, current := uint64(1), uint64(1)
	for step := 1; step < n; step++ {
		if current > ^uint64(0)-previous {
			return 0, false
		}
		previous, current = current, previous+current
	}
	return current, true
}

//book:end climbing-stairs

//book:begin coin-change
func CoinChange(coins []int, amount int) int {
	if amount < 0 || amount == int(^uint(0)>>1) {
		return -1
	}
	for _, coin := range coins {
		if coin <= 0 {
			return -1
		}
	}
	missing := amount + 1
	dp := make([]int, amount+1)
	for value := 1; value <= amount; value++ {
		dp[value] = missing
		for _, coin := range coins {
			if coin <= value && dp[value-coin] != missing {
				dp[value] = min(dp[value], dp[value-coin]+1)
			}
		}
	}
	if dp[amount] == missing {
		return -1
	}
	return dp[amount]
}

//book:end coin-change

//book:begin house-robber
func HouseRobber(houses []int) (int, bool) {
	maximum := int(^uint(0) >> 1)
	twoBack, oneBack := 0, 0
	for _, money := range houses {
		if money < 0 || money > maximum-twoBack {
			return 0, false
		}
		next := max(oneBack, twoBack+money)
		twoBack, oneBack = oneBack, next
	}
	return oneBack, true
}

//book:end house-robber
