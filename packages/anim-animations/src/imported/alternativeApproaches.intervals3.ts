import type { AlternativeApproach } from './alternativeApproaches';

export const INTERVAL_EXTRA_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-design-amount-of-new-area-painted-each-day': [
    {
      id: 'sorted-interval-union',
      label: 'Sorted interval union',
      goFile: 'sorted-interval-union.go',
      go: `func amountPainted(paint [][]int) []int {
	covered := make([][2]int, 0)
	result := make([]int, len(paint))
	for day, segment := range paint {
		start, end := segment[0], segment[1]
		newArea := end - start
		mergedStart, mergedEnd := start, end
		merged := make([][2]int, 0, len(covered)+1)
		inserted := false
		for _, interval := range covered {
			if interval[1] < mergedStart {
				merged = append(merged, interval)
				continue
			}
			if mergedEnd < interval[0] {
				if !inserted {
					merged = append(merged, [2]int{mergedStart, mergedEnd})
					inserted = true
				}
				merged = append(merged, interval)
				continue
			}
			overlapStart := start
			if interval[0] > overlapStart {
				overlapStart = interval[0]
			}
			overlapEnd := end
			if interval[1] < overlapEnd {
				overlapEnd = interval[1]
			}
			if overlapStart < overlapEnd {
				newArea -= overlapEnd - overlapStart
			}
			if interval[0] < mergedStart {
				mergedStart = interval[0]
			}
			if interval[1] > mergedEnd {
				mergedEnd = interval[1]
			}
		}
		if !inserted {
			merged = append(merged, [2]int{mergedStart, mergedEnd})
		}
		covered = merged
		result[day] = newArea
	}
	return result
}
`,
      python: `from typing import List, Tuple

def amount_painted(paint: List[List[int]]) -> List[int]:
    covered: List[Tuple[int, int]] = []
    result: List[int] = []
    for start, end in paint:
        new_area = end - start
        merged_start, merged_end = start, end
        merged: List[Tuple[int, int]] = []
        inserted = False
        for interval_start, interval_end in covered:
            if interval_end < merged_start:
                merged.append((interval_start, interval_end))
                continue
            if merged_end < interval_start:
                if not inserted:
                    merged.append((merged_start, merged_end))
                    inserted = True
                merged.append((interval_start, interval_end))
                continue
            overlap_start = max(start, interval_start)
            overlap_end = min(end, interval_end)
            if overlap_start < overlap_end:
                new_area -= overlap_end - overlap_start
            merged_start = min(merged_start, interval_start)
            merged_end = max(merged_end, interval_end)
        if not inserted:
            merged.append((merged_start, merged_end))
        covered = merged
        result.append(new_area)
    return result
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    public int[] amountPainted(int[][] paint) {
        List<int[]> covered = new ArrayList<>();
        int[] result = new int[paint.length];
        for (int day = 0; day < paint.length; day++) {
            int start = paint[day][0];
            int end = paint[day][1];
            int newArea = end - start;
            int mergedStart = start;
            int mergedEnd = end;
            List<int[]> merged = new ArrayList<>(covered.size() + 1);
            boolean inserted = false;
            for (int[] interval : covered) {
                if (interval[1] < mergedStart) {
                    merged.add(interval);
                    continue;
                }
                if (mergedEnd < interval[0]) {
                    if (!inserted) {
                        merged.add(new int[]{mergedStart, mergedEnd});
                        inserted = true;
                    }
                    merged.add(interval);
                    continue;
                }
                int overlapStart = Math.max(start, interval[0]);
                int overlapEnd = Math.min(end, interval[1]);
                if (overlapStart < overlapEnd) {
                    newArea -= overlapEnd - overlapStart;
                }
                mergedStart = Math.min(mergedStart, interval[0]);
                mergedEnd = Math.max(mergedEnd, interval[1]);
            }
            if (!inserted) {
                merged.add(new int[]{mergedStart, mergedEnd});
            }
            covered = merged;
            result[day] = newArea;
        }
        return result;
    }
}
`,
    },
  ],
  'prep-design-exclusive-time-of-functions': [
    {
      id: 'nested-duration-frames',
      label: 'Nested duration frames',
      goFile: 'nested-duration-frames.go',
      go: `import (
	"strconv"
	"strings"
)

type callFrame struct {
	id            int
	start         int
	childDuration int
}

func exclusiveTime(n int, logs []string) []int {
	result := make([]int, n)
	stack := make([]callFrame, 0)
	for _, entry := range logs {
		parts := strings.Split(entry, ":")
		id, _ := strconv.Atoi(parts[0])
		timestamp, _ := strconv.Atoi(parts[2])
		if parts[1] == "start" {
			stack = append(stack, callFrame{id: id, start: timestamp})
			continue
		}
		frame := stack[len(stack)-1]
		stack = stack[:len(stack)-1]
		totalDuration := timestamp - frame.start + 1
		result[frame.id] += totalDuration - frame.childDuration
		if len(stack) > 0 {
			stack[len(stack)-1].childDuration += totalDuration
		}
	}
	return result
}
`,
      python: `from typing import List

def exclusive_time(n: int, logs: List[str]) -> List[int]:
    result = [0] * n
    frames: List[List[int]] = []
    for entry in logs:
        function_id, action, timestamp_text = entry.split(":")
        function = int(function_id)
        timestamp = int(timestamp_text)
        if action == "start":
            frames.append([function, timestamp, 0])
            continue
        completed_function, start, child_duration = frames.pop()
        total_duration = timestamp - start + 1
        result[completed_function] += total_duration - child_duration
        if frames:
            frames[-1][2] += total_duration
    return result
`,
      java: `import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;

class Solution {
    private static final class Frame {
        final int id;
        final int start;
        int childDuration;
        Frame(int id, int start) {
            this.id = id;
            this.start = start;
        }
    }

    public int[] exclusiveTime(int n, List<String> logs) {
        int[] result = new int[n];
        Deque<Frame> frames = new ArrayDeque<>();
        for (String entry : logs) {
            String[] parts = entry.split(":");
            int id = Integer.parseInt(parts[0]);
            int timestamp = Integer.parseInt(parts[2]);
            if (parts[1].equals("start")) {
                frames.push(new Frame(id, timestamp));
                continue;
            }
            Frame completed = frames.pop();
            int totalDuration = timestamp - completed.start + 1;
            result[completed.id] += totalDuration - completed.childDuration;
            if (!frames.isEmpty()) {
                frames.peek().childDuration += totalDuration;
            }
        }
        return result;
    }
}
`,
    },
  ],
  'prep-design-find-servers-that-handled-most-number-of-requests': [
    {
      id: 'circular-availability-scan',
      label: 'Circular availability scan',
      goFile: 'circular-availability-scan.go',
      go: `func busiestServers(k int, arrival []int, load []int) []int {
	availableAt := make([]int, k)
	handled := make([]int, k)
	for request, start := range arrival {
		server := -1
		for offset := 0; offset < k; offset++ {
			candidate := (request + offset) % k
			if availableAt[candidate] <= start {
				server = candidate
				break
			}
		}
		if server == -1 {
			continue
		}
		availableAt[server] = start + load[request]
		handled[server]++
	}
	highest := 0
	for _, count := range handled {
		if count > highest {
			highest = count
		}
	}
	result := make([]int, 0)
	for server, count := range handled {
		if count == highest {
			result = append(result, server)
		}
	}
	return result
}
`,
      python: `from typing import List

def busiest_servers(k: int, arrival: List[int], load: List[int]) -> List[int]:
    available_at = [0] * k
    handled = [0] * k
    for request, start in enumerate(arrival):
        server = -1
        for offset in range(k):
            candidate = (request + offset) % k
            if available_at[candidate] <= start:
                server = candidate
                break
        if server == -1:
            continue
        available_at[server] = start + load[request]
        handled[server] += 1
    highest = max(handled)
    return [server for server, count in enumerate(handled) if count == highest]
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    public List<Integer> busiestServers(int k, int[] arrival, int[] load) {
        int[] availableAt = new int[k];
        int[] handled = new int[k];
        for (int request = 0; request < arrival.length; request++) {
            int server = -1;
            for (int offset = 0; offset < k; offset++) {
                int candidate = (request + offset) % k;
                if (availableAt[candidate] <= arrival[request]) {
                    server = candidate;
                    break;
                }
            }
            if (server == -1) {
                continue;
            }
            availableAt[server] = arrival[request] + load[request];
            handled[server]++;
        }
        int highest = 0;
        for (int count : handled) {
            highest = Math.max(highest, count);
        }
        List<Integer> result = new ArrayList<>();
        for (int server = 0; server < k; server++) {
            if (handled[server] == highest) {
                result.add(server);
            }
        }
        return result;
    }
}
`,
    },
  ],
  'prep-design-meeting-rooms-iii': [
    {
      id: 'direct-room-availability-scan',
      label: 'Direct room availability scan',
      goFile: 'direct-room-availability-scan.go',
      go: `import "sort"

func mostBooked(n int, meetings [][]int) int {
	sort.Slice(meetings, func(i, j int) bool {
		if meetings[i][0] == meetings[j][0] {
			return meetings[i][1] < meetings[j][1]
		}
		return meetings[i][0] < meetings[j][0]
	})
	availableAt := make([]int, n)
	bookings := make([]int, n)
	for _, meeting := range meetings {
		start, end := meeting[0], meeting[1]
		room := -1
		for candidate := 0; candidate < n; candidate++ {
			if availableAt[candidate] <= start {
				room = candidate
				break
			}
		}
		actualStart := start
		if room == -1 {
			room = 0
			for candidate := 1; candidate < n; candidate++ {
				if availableAt[candidate] < availableAt[room] {
					room = candidate
				}
			}
			actualStart = availableAt[room]
		}
		availableAt[room] = actualStart + (end - start)
		bookings[room]++
	}
	mostUsed := 0
	for room := 1; room < n; room++ {
		if bookings[room] > bookings[mostUsed] {
			mostUsed = room
		}
	}
	return mostUsed
}
`,
      python: `from typing import List

def most_booked(n: int, meetings: List[List[int]]) -> int:
    meetings.sort(key=lambda meeting: (meeting[0], meeting[1]))
    available_at = [0] * n
    bookings = [0] * n
    for start, end in meetings:
        room = next((candidate for candidate in range(n) if available_at[candidate] <= start), -1)
        actual_start = start
        if room == -1:
            room = min(range(n), key=lambda candidate: (available_at[candidate], candidate))
            actual_start = available_at[room]
        available_at[room] = actual_start + end - start
        bookings[room] += 1
    return min(range(n), key=lambda room: (-bookings[room], room))
`,
      java: `import java.util.Arrays;

class Solution {
    public int mostBooked(int n, int[][] meetings) {
        Arrays.sort(meetings, (first, second) -> {
            if (first[0] != second[0]) {
                return Integer.compare(first[0], second[0]);
            }
            return Integer.compare(first[1], second[1]);
        });
        long[] availableAt = new long[n];
        int[] bookings = new int[n];
        for (int[] meeting : meetings) {
            int start = meeting[0];
            int end = meeting[1];
            int room = -1;
            for (int candidate = 0; candidate < n; candidate++) {
                if (availableAt[candidate] <= start) {
                    room = candidate;
                    break;
                }
            }
            long actualStart = start;
            if (room == -1) {
                room = 0;
                for (int candidate = 1; candidate < n; candidate++) {
                    if (availableAt[candidate] < availableAt[room]) {
                        room = candidate;
                    }
                }
                actualStart = availableAt[room];
            }
            availableAt[room] = actualStart + end - start;
            bookings[room]++;
        }
        int mostUsed = 0;
        for (int room = 1; room < n; room++) {
            if (bookings[room] > bookings[mostUsed]) {
                mostUsed = room;
            }
        }
        return mostUsed;
    }
}
`,
    },
  ],
  'prep-design-my-calendar-i': [
    {
      id: 'binary-search-calendar-insertion',
      label: 'Binary-search calendar insertion',
      goFile: 'binary-search-calendar-insertion.go',
      go: `import "sort"

type MyCalendar struct {
	events [][2]int
}

func Constructor() MyCalendar {
	return MyCalendar{}
}

func (c *MyCalendar) Book(start int, end int) bool {
	index := sort.Search(len(c.events), func(i int) bool {
		return c.events[i][0] >= start
	})
	if index < len(c.events) && c.events[index][0] < end {
		return false
	}
	if index > 0 && c.events[index-1][1] > start {
		return false
	}
	c.events = append(c.events, [2]int{})
	copy(c.events[index+1:], c.events[index:len(c.events)-1])
	c.events[index] = [2]int{start, end}
	return true
}
`,
      python: `from bisect import bisect_left

class MyCalendar:
    def __init__(self):
        self.events: list[tuple[int, int]] = []

    def book(self, start: int, end: int) -> bool:
        index = bisect_left(self.events, (start, end))
        if index < len(self.events) and self.events[index][0] < end:
            return False
        if index > 0 and self.events[index - 1][1] > start:
            return False
        self.events.insert(index, (start, end))
        return True
`,
      java: `import java.util.ArrayList;
import java.util.List;

class MyCalendar {
    private final List<int[]> events = new ArrayList<>();
    public boolean book(int start, int end) {
        int index = lowerBound(start);
        if (index < events.size() && events.get(index)[0] < end) {
            return false;
        }
        if (index > 0 && events.get(index - 1)[1] > start) {
            return false;
        }
        events.add(index, new int[]{start, end});
        return true;
    }

    private int lowerBound(int start) {
        int low = 0;
        int high = events.size();
        while (low < high) {
            int middle = low + (high - low) / 2;
            if (events.get(middle)[0] < start) {
                low = middle + 1;
            } else {
                high = middle;
            }
        }
        return low;
    }
}
`,
    },
  ],
  'prep-design-range-module': [
    {
      id: 'dynamic-coverage-segment-tree',
      label: 'Dynamic coverage segment tree',
      goFile: 'dynamic-coverage-segment-tree.go',
      go: `const rangeLimit = 1_000_000_000

type rangeNode struct {
	left, right *rangeNode
	covered     bool
	uniform     bool
}

type RangeModule struct {
	root *rangeNode
}

func Constructor() RangeModule {
	return RangeModule{}
}

func makeRangeNode(covered bool) *rangeNode {
	return &rangeNode{covered: covered, uniform: true}
}

func splitRangeNode(node *rangeNode) {
	if !node.uniform {
		return
	}
	node.left = makeRangeNode(node.covered)
	node.right = makeRangeNode(node.covered)
	node.uniform = false
}

func assignRange(node **rangeNode, low int, high int, left int, right int, covered bool) {
	if right <= low || high <= left {
		return
	}
	if *node == nil {
		*node = makeRangeNode(false)
	}
	current := *node
	if left <= low && high <= right {
		current.left = nil
		current.right = nil
		current.covered = covered
		current.uniform = true
		return
	}
	if high-low == 1 {
		current.covered = covered
		current.uniform = true
		return
	}
	splitRangeNode(current)
	middle := low + (high-low)/2
	assignRange(&current.left, low, middle, left, right, covered)
	assignRange(&current.right, middle, high, left, right, covered)
	if current.left.uniform && current.right.uniform && current.left.covered == current.right.covered {
		current.covered = current.left.covered
		current.uniform = true
		current.left = nil
		current.right = nil
	}
}

func rangeCovered(node *rangeNode, low int, high int, left int, right int) bool {
	if right <= low || high <= left {
		return true
	}
	if node == nil {
		return false
	}
	if node.uniform {
		return node.covered
	}
	middle := low + (high-low)/2
	return rangeCovered(node.left, low, middle, left, right) &&
		rangeCovered(node.right, middle, high, left, right)
}

func (rm *RangeModule) AddRange(left int, right int) {
	assignRange(&rm.root, 0, rangeLimit, left, right, true)
}

func (rm *RangeModule) QueryRange(left int, right int) bool {
	return rangeCovered(rm.root, 0, rangeLimit, left, right)
}

func (rm *RangeModule) RemoveRange(left int, right int) {
	assignRange(&rm.root, 0, rangeLimit, left, right, false)
}
`,
      python: `class _RangeNode:
    def __init__(self, covered: bool):
        self.left: _RangeNode | None = None
        self.right: _RangeNode | None = None
        self.covered = covered
        self.uniform = True

class RangeModule:
    _LIMIT = 1_000_000_000

    def __init__(self):
        self.root: _RangeNode | None = None
    @staticmethod
    def _split(node: _RangeNode) -> None:
        if not node.uniform:
            return
        node.left = _RangeNode(node.covered)
        node.right = _RangeNode(node.covered)
        node.uniform = False

    def _assign(
        self,
        node: _RangeNode | None,
        low: int,
        high: int,
        left: int,
        right: int,
        covered: bool,
    ) -> _RangeNode | None:
        if right <= low or high <= left:
            return node
        if node is None:
            node = _RangeNode(False)
        if left <= low and high <= right:
            node.left = None
            node.right = None
            node.covered = covered
            node.uniform = True
            return node
        if high - low == 1:
            node.covered = covered
            node.uniform = True
            return node
        self._split(node)
        middle = low + (high - low) // 2
        node.left = self._assign(node.left, low, middle, left, right, covered)
        node.right = self._assign(node.right, middle, high, left, right, covered)
        if node.left.uniform and node.right.uniform and node.left.covered == node.right.covered:
            node.covered = node.left.covered
            node.uniform = True
            node.left = None
            node.right = None
        return node

    def _covered(
        self,
        node: _RangeNode | None,
        low: int,
        high: int,
        left: int,
        right: int,
    ) -> bool:
        if right <= low or high <= left:
            return True
        if node is None:
            return False
        if node.uniform:
            return node.covered
        middle = low + (high - low) // 2
        return self._covered(node.left, low, middle, left, right) and self._covered(
            node.right, middle, high, left, right
        )

    def add_range(self, left: int, right: int) -> None:
        self.root = self._assign(self.root, 0, self._LIMIT, left, right, True)

    def query_range(self, left: int, right: int) -> bool:
        return self._covered(self.root, 0, self._LIMIT, left, right)

    def remove_range(self, left: int, right: int) -> None:
        self.root = self._assign(self.root, 0, self._LIMIT, left, right, False)
`,
      java: `class RangeModule {
    private static final int LIMIT = 1_000_000_000;
    private static final class Node {
        Node left;
        Node right;
        boolean covered;
        boolean uniform = true;
        Node(boolean covered) {
            this.covered = covered;
        }
    }

    private Node root;
    public void addRange(int left, int right) {
        root = assign(root, 0, LIMIT, left, right, true);
    }

    public boolean queryRange(int left, int right) {
        return isCovered(root, 0, LIMIT, left, right);
    }

    public void removeRange(int left, int right) {
        root = assign(root, 0, LIMIT, left, right, false);
    }

    private Node assign(Node node, int low, int high, int left, int right, boolean covered) {
        if (right <= low || high <= left) {
            return node;
        }
        if (node == null) {
            node = new Node(false);
        }
        if (left <= low && high <= right) {
            node.left = null;
            node.right = null;
            node.covered = covered;
            node.uniform = true;
            return node;
        }
        if (high - low == 1) {
            node.covered = covered;
            node.uniform = true;
            return node;
        }
        split(node);
        int middle = low + (high - low) / 2;
        node.left = assign(node.left, low, middle, left, right, covered);
        node.right = assign(node.right, middle, high, left, right, covered);
        if (node.left.uniform && node.right.uniform && node.left.covered == node.right.covered) {
            node.covered = node.left.covered;
            node.uniform = true;
            node.left = null;
            node.right = null;
        }
        return node;
    }

    private void split(Node node) {
        if (!node.uniform) {
            return;
        }
        node.left = new Node(node.covered);
        node.right = new Node(node.covered);
        node.uniform = false;
    }

    private boolean isCovered(Node node, int low, int high, int left, int right) {
        if (right <= low || high <= left) {
            return true;
        }
        if (node == null) {
            return false;
        }
        if (node.uniform) {
            return node.covered;
        }
        int middle = low + (high - low) / 2;
        return isCovered(node.left, low, middle, left, right)
            && isCovered(node.right, middle, high, left, right);
    }
}
`,
    },
  ],
};
