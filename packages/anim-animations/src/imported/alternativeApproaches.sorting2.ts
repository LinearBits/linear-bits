import type { AlternativeApproach } from './alternativeApproaches';

export const SORTING_EXTRA_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-sorting-sort-integers-by-the-power-value': [
    {
      id: 'iterative-path-cache',
      label: 'Iterative Collatz path cache',
      goFile: 'iterative-path-cache.go',
      go: `import "sort"

func getKth(lo int, hi int, k int) int {
	memo := map[int]int{1: 0}
	power := func(start int) int {
		path := make([]int, 0)
		current := start
		for {
			if _, known := memo[current]; known {
				break
			}
			path = append(path, current)
			if current%2 == 0 {
				current /= 2
			} else {
				current = 3*current + 1
			}
		}
		steps := memo[current]
		for index := len(path) - 1; index >= 0; index-- {
			steps++
			memo[path[index]] = steps
		}
		return memo[start]
	}
	type entry struct {
		value int
		power int
	}
	entries := make([]entry, 0, hi-lo+1)
	for value := lo; value <= hi; value++ {
		entries = append(entries, entry{value: value, power: power(value)})
	}
	sort.Slice(entries, func(left, right int) bool {
		if entries[left].power == entries[right].power {
			return entries[left].value < entries[right].value
		}
		return entries[left].power < entries[right].power
	})
	return entries[k-1].value
}
`,
      python: `from typing import Dict, List, Tuple

class Solution:
    def getKth(self, lo: int, hi: int, k: int) -> int:
        memo: Dict[int, int] = {1: 0}

        def power(start: int) -> int:
            path: List[int] = []
            current = start
            while current not in memo:
                path.append(current)
                current = current // 2 if current % 2 == 0 else 3 * current + 1
            steps = memo[current]
            for value in reversed(path):
                steps += 1
                memo[value] = steps
            return memo[start]
        entries: List[Tuple[int, int]] = [
            (power(value), value) for value in range(lo, hi + 1)
        ]
        entries.sort()
        return entries[k - 1][1]
`,
      java: `import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

class Solution {
    private Map<Long, Integer> memo;
    private int power(long start) {
        List<Long> path = new ArrayList<>();
        long current = start;
        while (!memo.containsKey(current)) {
            path.add(current);
            current = current % 2 == 0 ? current / 2 : 3 * current + 1;
        }
        int steps = memo.get(current);
        for (int index = path.size() - 1; index >= 0; index--) {
            steps++;
            memo.put(path.get(index), steps);
        }
        return memo.get(start);
    }

    public int getKth(int lo, int hi, int k) {
        memo = new HashMap<>();
        memo.put(1L, 0);
        Integer[] values = new Integer[hi - lo + 1];
        for (int value = lo; value <= hi; value++) {
            values[value - lo] = value;
        }
        Arrays.sort(
            values,
            (left, right) -> {
                int leftPower = power(left);
                int rightPower = power(right);
                if (leftPower == rightPower) {
                    return Integer.compare(left, right);
                }
                return Integer.compare(leftPower, rightPower);
            }
        );
        return values[k - 1];
    }
}
`,
    },
  ],
  'prep-hash-maps-find-k-closest-to-center': [
    {
      id: 'bounded-max-heap',
      label: 'Bounded max heap',
      goFile: 'bounded-max-heap.go',
      go: `import (
	"container/heap"
	"sort"
)

type centerMaxHeap [][2]int

func centerDistance(point [2]int) int {
	return point[0]*point[0] + point[1]*point[1]
}

func (h centerMaxHeap) Len() int {
	return len(h)
}

func (h centerMaxHeap) Less(left, right int) bool {
	return centerDistance(h[left]) > centerDistance(h[right])
}

func (h centerMaxHeap) Swap(left, right int) {
	h[left], h[right] = h[right], h[left]
}

func (h *centerMaxHeap) Push(value interface{}) {
	*h = append(*h, value.([2]int))
}

func (h *centerMaxHeap) Pop() interface{} {
	old := *h
	value := old[len(old)-1]
	*h = old[:len(old)-1]
	return value
}

func findKClosestToCenter(pairs [][2]int, k int) [][2]int {
	if k <= 0 {
		return [][2]int{}
	}
	if k > len(pairs) {
		k = len(pairs)
	}
	selected := &centerMaxHeap{}
	heap.Init(selected)
	for _, point := range pairs {
		if selected.Len() < k {
			heap.Push(selected, point)
			continue
		}
		if centerDistance(point) < centerDistance((*selected)[0]) {
			heap.Pop(selected)
			heap.Push(selected, point)
		}
	}
	result := append([][2]int(nil), (*selected)...)
	sort.Slice(result, func(left, right int) bool {
		return centerDistance(result[left]) < centerDistance(result[right])
	})
	return result
}
`,
      python: `import heapq
from typing import List, Tuple

def find_k_closest_to_center(
    pairs: List[Tuple[int, int]], k: int
) -> List[Tuple[int, int]]:
    if k <= 0:
        return []
    limit = min(k, len(pairs))
    selected: List[Tuple[int, int, Tuple[int, int]]] = []
    for index, point in enumerate(pairs):
        distance = point[0] * point[0] + point[1] * point[1]
        entry = (-distance, index, point)
        if len(selected) < limit:
            heapq.heappush(selected, entry)
        elif distance < -selected[0][0]:
            heapq.heapreplace(selected, entry)
    result = [point for _, _, point in selected]
    result.sort(key=lambda point: point[0] * point[0] + point[1] * point[1])
    return result
`,
      java: `import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.PriorityQueue;

class Solution {
    static long distSq(int[] point) {
        return (long) point[0] * point[0] + (long) point[1] * point[1];
    }

    int[][] findKClosestToCenter(int[][] pairs, int k) {
        if (k <= 0) {
            return new int[0][];
        }
        int limit = Math.min(k, pairs.length);
        PriorityQueue<int[]> selected = new PriorityQueue<>(
            (left, right) -> Long.compare(distSq(right), distSq(left))
        );
        for (int[] point : pairs) {
            if (selected.size() < limit) {
                selected.add(point);
            } else if (distSq(point) < distSq(selected.peek())) {
                selected.remove();
                selected.add(point);
            }
        }
        List<int[]> result = new ArrayList<>(selected);
        result.sort(Comparator.comparingLong(Solution::distSq));
        return result.toArray(new int[result.size()][]);
    }
}
`,
    },
  ],
  'prep-hash-maps-find-most-popular-cost-books': [
    {
      id: 'sorted-cost-groups',
      label: 'Sorted cost groups',
      goFile: 'sorted-cost-groups.go',
      go: `import "sort"

type Book struct {
	ID   string
	Cost int
}

func findMostPopularCostBooks(bookList []Book) []string {
	ordered := append([]Book(nil), bookList...)
	sort.SliceStable(ordered, func(left, right int) bool {
		return ordered[left].Cost < ordered[right].Cost
	})
	bestStart, bestEnd := 0, 0
	for start := 0; start < len(ordered); {
		end := start + 1
		for end < len(ordered) && ordered[end].Cost == ordered[start].Cost {
			end++
		}
		if end-start > bestEnd-bestStart {
			bestStart, bestEnd = start, end
		}
		start = end
	}
	ids := make([]string, 0, bestEnd-bestStart)
	for _, book := range ordered[bestStart:bestEnd] {
		ids = append(ids, book.ID)
	}
	return ids
}
`,
      python: `from typing import List

class Book:
    def __init__(self, id: str, cost: int):
        self.ID = id
        self.Cost = cost

def findMostPopularCostBooks(bookList: List[Book]) -> List[str]:
    ordered = sorted(bookList, key=lambda book: book.Cost)
    best_start, best_end = 0, 0
    start = 0
    while start < len(ordered):
        end = start + 1
        while end < len(ordered) and ordered[end].Cost == ordered[start].Cost:
            end += 1
        if end - start > best_end - best_start:
            best_start, best_end = start, end
        start = end
    return [book.ID for book in ordered[best_start:best_end]]
`,
      java: `import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

class Solution {
    static class Book {
        String ID;
        long Cost;
        Book(String id, long cost) {
            this.ID = id;
            this.Cost = cost;
        }
    }

    static List<String> findMostPopularCostBooks(List<Book> bookList) {
        List<Book> ordered = new ArrayList<>(bookList);
        ordered.sort(Comparator.comparingLong(book -> book.Cost));
        int bestStart = 0;
        int bestEnd = 0;
        for (int start = 0; start < ordered.size();) {
            int end = start + 1;
            while (end < ordered.size() && ordered.get(end).Cost == ordered.get(start).Cost) {
                end++;
            }
            if (end - start > bestEnd - bestStart) {
                bestStart = start;
                bestEnd = end;
            }
            start = end;
        }
        List<String> ids = new ArrayList<>(bestEnd - bestStart);
        for (Book book : ordered.subList(bestStart, bestEnd)) {
            ids.add(book.ID);
        }
        return ids;
    }
}
`,
    },
  ],
  'prep-math-k-closest-points-to-origin': [
    {
      id: 'quickselect-frontier',
      label: 'Quickselect frontier',
      goFile: 'quickselect-frontier.go',
      go: `import "sort"

func pointDistance(point []int) int {
	return point[0]*point[0] + point[1]*point[1]
}

func partitionClosest(points [][]int, left, right int) int {
	pivotDistance := pointDistance(points[right])
	store := left
	for index := left; index < right; index++ {
		if pointDistance(points[index]) <= pivotDistance {
			points[index], points[store] = points[store], points[index]
			store++
		}
	}
	points[store], points[right] = points[right], points[store]
	return store
}

func kClosest(points [][]int, k int) [][]int {
	if k <= 0 || len(points) == 0 {
		return [][]int{}
	}
	target := k - 1
	left, right := 0, len(points)-1
	for left <= right {
		pivot := partitionClosest(points, left, right)
		if pivot == target {
			break
		}
		if pivot < target {
			left = pivot + 1
		} else {
			right = pivot - 1
		}
	}
	sort.Slice(points[:k], func(left, right int) bool {
		return pointDistance(points[left]) < pointDistance(points[right])
	})
	return points[:k]
}
`,
      python: `from typing import List

def k_closest(points: List[List[int]], k: int) -> List[List[int]]:
    if k <= 0 or not points:
        return []

    def distance(point: List[int]) -> int:
        return point[0] * point[0] + point[1] * point[1]

    def partition(left: int, right: int) -> int:
        pivot_distance = distance(points[right])
        store = left
        for index in range(left, right):
            if distance(points[index]) <= pivot_distance:
                points[index], points[store] = points[store], points[index]
                store += 1
        points[store], points[right] = points[right], points[store]
        return store
    target = k - 1
    left, right = 0, len(points) - 1
    while left <= right:
        pivot = partition(left, right)
        if pivot == target:
            break
        if pivot < target:
            left = pivot + 1
        else:
            right = pivot - 1
    result = points[:k]
    result.sort(key=distance)
    return result
`,
      java: `import java.util.Arrays;

class Solution {
    public int[][] kClosest(int[][] points, int k) {
        if (k <= 0 || points.length == 0) {
            return new int[0][];
        }
        int target = k - 1;
        int left = 0;
        int right = points.length - 1;
        while (left <= right) {
            int pivot = partition(points, left, right);
            if (pivot == target) {
                break;
            }
            if (pivot < target) {
                left = pivot + 1;
            } else {
                right = pivot - 1;
            }
        }
        Arrays.sort(
            points,
            0,
            k,
            (first, second) -> Long.compare(distance(first), distance(second))
        );
        return Arrays.copyOfRange(points, 0, k);
    }

    private int partition(int[][] points, int left, int right) {
        long pivotDistance = distance(points[right]);
        int store = left;
        for (int index = left; index < right; index++) {
            if (distance(points[index]) <= pivotDistance) {
                int[] temporary = points[index];
                points[index] = points[store];
                points[store] = temporary;
                store++;
            }
        }
        int[] temporary = points[store];
        points[store] = points[right];
        points[right] = temporary;
        return store;
    }

    private static long distance(int[] point) {
        return (long) point[0] * point[0] + (long) point[1] * point[1];
    }
}
`,
    },
  ],
  'prep-math-maximum-number-of-visible-points': [
    {
      id: 'angle-interval-sweep',
      label: 'Angle interval sweep',
      goFile: 'angle-interval-sweep.go',
      go: `import (
	"math"
	"sort"
)

type viewEvent struct {
	position float64
	delta    int
}

func visiblePoints(points [][]int, angle int, location []int) int {
	if angle >= 360 {
		return len(points)
	}
	fullTurn := 2 * math.Pi
	width := float64(angle)*math.Pi/180 + 1e-12 // slack so rounding never drops a point on the edge
	same := 0
	events := make([]viewEvent, 0, len(points)*4)
	for _, point := range points {
		if point[0] == location[0] && point[1] == location[1] {
			same++
			continue
		}
		direction := math.Atan2(float64(point[1]-location[1]), float64(point[0]-location[0]))
		if direction < 0 {
			direction += fullTurn
		}
		start := direction - width
		if start < 0 {
			events = append(events,
				viewEvent{start + fullTurn, 1},
				viewEvent{fullTurn, -1},
				viewEvent{0, 1},
				viewEvent{direction, -1},
			)
		} else {
			events = append(events, viewEvent{start, 1}, viewEvent{direction, -1})
		}
	}
	sort.Slice(events, func(left, right int) bool {
		if events[left].position == events[right].position {
			return events[left].delta > events[right].delta
		}
		return events[left].position < events[right].position
	})
	active, best := 0, 0
	for _, event := range events {
		active += event.delta
		if active > best {
			best = active
		}
	}
	return best + same
}
`,
      python: `import math
from typing import List, Tuple

def visiblePoints(points: List[List[int]], angle: int, location: List[int]) -> int:
    if angle >= 360:
        return len(points)
    full_turn = 2 * math.pi
    width = angle * math.pi / 180 + 1e-12  # slack so rounding never drops a point on the edge
    same = 0
    events: List[Tuple[float, int]] = []
    for point in points:
        if point[0] == location[0] and point[1] == location[1]:
            same += 1
            continue
        direction = math.atan2(
            float(point[1] - location[1]), float(point[0] - location[0])
        )
        if direction < 0:
            direction += full_turn
        start = direction - width
        if start < 0:
            events.extend(
                [
                    (start + full_turn, 1),
                    (full_turn, -1),
                    (0.0, 1),
                    (direction, -1),
                ]
            )
        else:
            events.extend([(start, 1), (direction, -1)])
    events.sort(key=lambda event: (event[0], -event[1]))
    active = 0
    best = 0
    for _, delta in events:
        active += delta
        best = max(best, active)
    return best + same
`,
      java: `import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

class Solution {
    private static final class ViewEvent {
        double position;
        int delta;
        ViewEvent(double position, int delta) {
            this.position = position;
            this.delta = delta;
        }
    }

    public int visiblePoints(int[][] points, int angle, int[] location) {
        if (angle >= 360) {
            return points.length;
        }
        double fullTurn = 2 * Math.PI;
        double width = angle * Math.PI / 180 + 1e-12; // slack so rounding never drops a point on the edge
        int same = 0;
        List<ViewEvent> events = new ArrayList<>(points.length * 4);
        for (int[] point : points) {
            if (point[0] == location[0] && point[1] == location[1]) {
                same++;
                continue;
            }
            double direction = Math.atan2(
                (double) point[1] - location[1],
                (double) point[0] - location[0]
            );
            if (direction < 0) {
                direction += fullTurn;
            }
            double start = direction - width;
            if (start < 0) {
                events.add(new ViewEvent(start + fullTurn, 1));
                events.add(new ViewEvent(fullTurn, -1));
                events.add(new ViewEvent(0, 1));
                events.add(new ViewEvent(direction, -1));
            } else {
                events.add(new ViewEvent(start, 1));
                events.add(new ViewEvent(direction, -1));
            }
        }
        events.sort(
            (left, right) -> {
                int compared = Double.compare(left.position, right.position);
                if (compared != 0) {
                    return compared;
                }
                return Integer.compare(right.delta, left.delta);
            }
        );
        int active = 0;
        int best = 0;
        for (ViewEvent event : events) {
            active += event.delta;
            best = Math.max(best, active);
        }
        return best + same;
    }
}
`,
    },
  ],
  'prep-strings-minimum-time-difference': [
    {
      id: 'minute-occupancy',
      label: 'Minute occupancy scan',
      goFile: 'minute-occupancy.go',
      go: `func findMinDifference(timePoints []string) int {
	occupied := [1440]bool{}
	for _, timePoint := range timePoints {
		minute := int(timePoint[0]-'0')*600 + int(timePoint[1]-'0')*60 + int(timePoint[3]-'0')*10 + int(timePoint[4]-'0')
		if occupied[minute] {
			return 0
		}
		occupied[minute] = true
	}
	first, previous, best := -1, -1, 1440
	for minute, present := range occupied {
		if !present {
			continue
		}
		if first == -1 {
			first = minute
		} else if minute-previous < best {
			best = minute - previous
		}
		previous = minute
	}
	if first == -1 {
		return 0
	}
	if wrap := first + 1440 - previous; wrap < best {
		best = wrap
	}
	return best
}
`,
      python: `from typing import List

def findMinDifference(timePoints: List[str]) -> int:
    occupied = [False] * 1440
    for time_point in timePoints:
        data = time_point.encode("utf-8")
        minute = (
            (data[0] - ord("0")) * 600
            + (data[1] - ord("0")) * 60
            + (data[3] - ord("0")) * 10
            + data[4]
            - ord("0")
        )
        if occupied[minute]:
            return 0
        occupied[minute] = True
    first = -1
    previous = -1
    best = 1440
    for minute, present in enumerate(occupied):
        if not present:
            continue
        if first == -1:
            first = minute
        else:
            best = min(best, minute - previous)
        previous = minute
    if first == -1:
        return 0
    return min(best, first + 1440 - previous)
`,
      java: `import java.nio.charset.StandardCharsets;
import java.util.List;

class Solution {
    public int findMinDifference(List<String> timePoints) {
        boolean[] occupied = new boolean[1440];
        for (String timePoint : timePoints) {
            byte[] data = timePoint.getBytes(StandardCharsets.UTF_8);
            int minute =
                (data[0] - '0') * 600
                    + (data[1] - '0') * 60
                    + (data[3] - '0') * 10
                    + (data[4] - '0');
            if (occupied[minute]) {
                return 0;
            }
            occupied[minute] = true;
        }
        int first = -1;
        int previous = -1;
        int best = 1440;
        for (int minute = 0; minute < occupied.length; minute++) {
            if (!occupied[minute]) {
                continue;
            }
            if (first == -1) {
                first = minute;
            } else {
                best = Math.min(best, minute - previous);
            }
            previous = minute;
        }
        if (first == -1) {
            return 0;
        }
        return Math.min(best, first + 1440 - previous);
    }
}
`,
    },
  ],
};
