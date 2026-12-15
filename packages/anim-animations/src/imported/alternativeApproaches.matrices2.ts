import type { AlternativeApproach } from './alternativeApproaches';

export const MATRIX_EXTRA_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-intervals-count-intervals-range': [
    {
      id: 'inclusive-endpoint-event-sweep',
      label: 'Inclusive endpoint event sweep',
      goFile: 'endpoint-event-sweep.go',
      go: `import "sort"

type Interval struct {
	Start int
	End   int
}

type coverageEvent struct {
	point int
	delta int
}

func countRange(ins []Interval) int {
	if len(ins) == 0 {
		return 0
	}
	maxInt := int(^uint(0) >> 1)
	events := make([]coverageEvent, 0, len(ins)*2)
	for _, interval := range ins {
		events = append(events, coverageEvent{point: interval.Start, delta: 1})
		if interval.End < maxInt {
			events = append(events, coverageEvent{point: interval.End + 1, delta: -1})
		}
	}
	sort.Slice(events, func(left, right int) bool {
		return events[left].point < events[right].point
	})
	covered, active := 0, 0
	previous := events[0].point
	for index := 0; index < len(events); {
		point := events[index].point
		if active > 0 {
			covered += point - previous
		}
		for index < len(events) && events[index].point == point {
			active += events[index].delta
			index++
		}
		previous = point
	}
	if active > 0 {
		covered += maxInt - previous + 1
	}
	return covered
}
`,
      python: `from typing import List, Tuple

def count_range(ins: List[Tuple[int, int]]) -> int:
    if not ins:
        return 0
    events: List[Tuple[int, int]] = []
    for start, end in ins:
        events.append((start, 1))
        events.append((end + 1, -1))
    events.sort()
    covered = 0
    active = 0
    previous = events[0][0]
    index = 0
    while index < len(events):
        point = events[index][0]
        if active > 0:
            covered += point - previous
        while index < len(events) and events[index][0] == point:
            active += events[index][1]
            index += 1
        previous = point
    return covered
`,
      java: `import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

class Solution {
    private static final class Event {
        final long point;
        final int delta;
        Event(long point, int delta) {
            this.point = point;
            this.delta = delta;
        }
    }

    static long countRange(long[][] ins) {
        if (ins.length == 0) {
            return 0;
        }
        List<Event> events = new ArrayList<>(ins.length * 2);
        for (long[] interval : ins) {
            events.add(new Event(interval[0], 1));
            if (interval[1] < Long.MAX_VALUE) {
                events.add(new Event(interval[1] + 1, -1));
            }
        }
        events.sort(Comparator.comparingLong(event -> event.point));
        long covered = 0;
        int active = 0;
        long previous = events.get(0).point;
        int index = 0;
        while (index < events.size()) {
            long point = events.get(index).point;
            if (active > 0) {
                covered += point - previous;
            }
            while (index < events.size() && events.get(index).point == point) {
                active += events.get(index).delta;
                index++;
            }
            previous = point;
        }
        if (active > 0) {
            covered += Long.MAX_VALUE - previous + 1;
        }
        return covered;
    }
}
`,
    },
  ],
  'prep-intervals-distance-of-nearest-stores': [
    {
      id: 'balanced-kd-tree-nearest-search',
      label: 'Balanced KD-tree nearest search',
      goFile: 'kd-tree-nearest.go',
      go: `import "sort"

type GeoPoint struct {
	X    float64
	Y    float64
	Dist float64
}

type storeNode struct {
	point       GeoPoint
	axis        int
	left, right *storeNode
}

func distED(p1, p2 GeoPoint) float64 {
	deltaX := p1.X - p2.X
	deltaY := p1.Y - p2.Y
	return deltaX*deltaX + deltaY*deltaY
}

func distanceOfNearestStores(stores, customers []GeoPoint) []float64 {
	root := buildStoreTree(stores, 0)
	result := make([]float64, len(customers))
	for index, customer := range customers {
		result[index] = nearestStoreDistance(root, customer)
	}
	return result
}

func buildStoreTree(points []GeoPoint, depth int) *storeNode {
	if len(points) == 0 {
		return nil
	}
	ordered := append([]GeoPoint(nil), points...)
	axis := depth % 2
	sort.Slice(ordered, func(left, right int) bool {
		if axis == 0 {
			return ordered[left].X < ordered[right].X
		}
		return ordered[left].Y < ordered[right].Y
	})
	middle := len(ordered) / 2
	return &storeNode{
		point: ordered[middle],
		axis:  axis,
		left:  buildStoreTree(ordered[:middle], depth+1),
		right: buildStoreTree(ordered[middle+1:], depth+1),
	}
}

func nearestStoreDistance(root *storeNode, customer GeoPoint) float64 {
	best := -1.0
	var search func(*storeNode)
	search = func(node *storeNode) {
		if node == nil {
			return
		}
		distance := distED(customer, node.point)
		if best < 0 || distance < best {
			best = distance
		}
		delta := customer.X - node.point.X
		if node.axis == 1 {
			delta = customer.Y - node.point.Y
		}
		first, second := node.left, node.right
		if delta > 0 {
			first, second = second, first
		}
		search(first)
		if best < 0 || delta*delta <= best {
			search(second)
		}
	}
	search(root)
	return best
}
`,
      python: `from typing import List, Optional

class GeoPoint:
    def __init__(self, x: float, y: float, dist: float = 0.0):
        self.x = x
        self.y = y
        self.dist = dist

class StoreNode:
    def __init__(
        self,
        point: GeoPoint,
        axis: int,
        left: Optional["StoreNode"],
        right: Optional["StoreNode"],
    ):
        self.point = point
        self.axis = axis
        self.left = left
        self.right = right

def dist_ed(p1: GeoPoint, p2: GeoPoint) -> float:
    delta_x = p1.x - p2.x
    delta_y = p1.y - p2.y
    return delta_x * delta_x + delta_y * delta_y

def distance_of_nearest_stores(stores: List[GeoPoint], customers: List[GeoPoint]) -> List[float]:
    root = build_store_tree(stores, 0)
    return [nearest_store_distance(root, customer) for customer in customers]

def build_store_tree(points: List[GeoPoint], depth: int) -> Optional[StoreNode]:
    if not points:
        return None
    axis = depth % 2
    ordered = sorted(points, key=lambda point: point.x if axis == 0 else point.y)
    middle = len(ordered) // 2
    return StoreNode(
        ordered[middle],
        axis,
        build_store_tree(ordered[:middle], depth + 1),
        build_store_tree(ordered[middle + 1:], depth + 1),
    )

def nearest_store_distance(root: Optional[StoreNode], customer: GeoPoint) -> float:
    best = -1.0

    def search(node: Optional[StoreNode]) -> None:
        nonlocal best
        if node is None:
            return
        distance = dist_ed(customer, node.point)
        if best < 0 or distance < best:
            best = distance
        delta = customer.x - node.point.x if node.axis == 0 else customer.y - node.point.y
        first, second = (node.left, node.right) if delta <= 0 else (node.right, node.left)
        search(first)
        if best < 0 or delta * delta <= best:
            search(second)
    search(root)
    return best
`,
      java: `import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;

class Solution {
    static class GeoPoint {
        double x;
        double y;
        double dist;
        GeoPoint(double x, double y) {
            this.x = x;
            this.y = y;
        }
        GeoPoint(double x, double y, double dist) {
            this(x, y);
            this.dist = dist;
        }
    }

    private static final class StoreNode {
        final GeoPoint point;
        final int axis;
        final StoreNode left;
        final StoreNode right;
        StoreNode(GeoPoint point, int axis, StoreNode left, StoreNode right) {
            this.point = point;
            this.axis = axis;
            this.left = left;
            this.right = right;
        }
    }

    static double distED(GeoPoint first, GeoPoint second) {
        double deltaX = first.x - second.x;
        double deltaY = first.y - second.y;
        return deltaX * deltaX + deltaY * deltaY;
    }

    static double[] distanceOfNearestStores(GeoPoint[] stores, GeoPoint[] customers) {
        StoreNode root = buildStoreTree(new ArrayList<>(Arrays.asList(stores)), 0);
        double[] result = new double[customers.length];
        for (int index = 0; index < customers.length; index++) {
            result[index] = nearestStoreDistance(root, customers[index]);
        }
        return result;
    }

    private static StoreNode buildStoreTree(List<GeoPoint> points, int depth) {
        if (points.isEmpty()) {
            return null;
        }
        int axis = depth % 2;
        points.sort(axis == 0
                ? Comparator.comparingDouble(point -> point.x)
                : Comparator.comparingDouble(point -> point.y));
        int middle = points.size() / 2;
        return new StoreNode(
                points.get(middle),
                axis,
                buildStoreTree(new ArrayList<>(points.subList(0, middle)), depth + 1),
                buildStoreTree(new ArrayList<>(points.subList(middle + 1, points.size())), depth + 1));
    }

    private static double nearestStoreDistance(StoreNode root, GeoPoint customer) {
        double[] best = {-1.0};
        searchNearest(root, customer, best);
        return best[0];
    }

    private static void searchNearest(StoreNode node, GeoPoint customer, double[] best) {
        if (node == null) {
            return;
        }
        double distance = distED(customer, node.point);
        if (best[0] < 0 || distance < best[0]) {
            best[0] = distance;
        }
        double delta = node.axis == 0 ? customer.x - node.point.x : customer.y - node.point.y;
        StoreNode first = delta <= 0 ? node.left : node.right;
        StoreNode second = delta <= 0 ? node.right : node.left;
        searchNearest(first, customer, best);
        if (best[0] < 0 || delta * delta <= best[0]) {
            searchNearest(second, customer, best);
        }
    }
}
`,
    },
  ],
  'prep-intervals-draw-skyline': [
    {
      id: 'active-building-max-heap',
      label: 'Active-building max heap',
      goFile: 'active-building-heap.go',
      go: `import (
	"container/heap"
	"sort"
)

type activeBuildings [][2]int

func (buildings activeBuildings) Len() int {
	return len(buildings)
}

func (buildings activeBuildings) Less(left, right int) bool {
	return buildings[left][0] > buildings[right][0]
}

func (buildings activeBuildings) Swap(left, right int) {
	buildings[left], buildings[right] = buildings[right], buildings[left]
}

func (buildings *activeBuildings) Push(value interface{}) {
	*buildings = append(*buildings, value.([2]int))
}

func (buildings *activeBuildings) Pop() interface{} {
	old := *buildings
	last := len(old) - 1
	value := old[last]
	*buildings = old[:last]
	return value
}

func drawSkyline(buildings [][]int) [][]int {
	ordered := append([][]int(nil), buildings...)
	sort.Slice(ordered, func(left, right int) bool {
		return ordered[left][0] < ordered[right][0]
	})
	active := activeBuildings{}
	heap.Init(&active)
	result := make([][]int, 0)
	index := 0
	previousHeight := 0
	for index < len(ordered) || active.Len() > 0 {
		x := 0
		if active.Len() == 0 || (index < len(ordered) && ordered[index][0] <= active[0][1]) {
			x = ordered[index][0]
		} else {
			x = active[0][1]
		}
		for active.Len() > 0 && active[0][1] <= x {
			heap.Pop(&active)
		}
		for index < len(ordered) && ordered[index][0] == x {
			heap.Push(&active, [2]int{ordered[index][2], ordered[index][1]})
			index++
		}
		currentHeight := 0
		if active.Len() > 0 {
			currentHeight = active[0][0]
		}
		if currentHeight != previousHeight {
			result = append(result, []int{x, currentHeight})
			previousHeight = currentHeight
		}
	}
	return result
}
`,
      python: `import heapq
from typing import List

def draw_skyline(buildings: List[List[int]]) -> List[List[int]]:
    ordered = sorted(buildings, key=lambda building: building[0])
    active: List[tuple[int, int]] = []
    result: List[List[int]] = []
    index = 0
    previous_height = 0
    while index < len(ordered) or active:
        if not active or (index < len(ordered) and ordered[index][0] <= active[0][1]):
            x = ordered[index][0]
        else:
            x = active[0][1]
        while active and active[0][1] <= x:
            heapq.heappop(active)
        while index < len(ordered) and ordered[index][0] == x:
            heapq.heappush(active, (-ordered[index][2], ordered[index][1]))
            index += 1
        current_height = -active[0][0] if active else 0
        if current_height != previous_height:
            result.append([x, current_height])
            previous_height = current_height
    return result
`,
      java: `import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.PriorityQueue;

class Solution {
    List<long[]> drawSkyline(long[][] buildings) {
        long[][] ordered = Arrays.copyOf(buildings, buildings.length);
        Arrays.sort(ordered, Comparator.comparingLong(building -> building[0]));
        PriorityQueue<long[]> active = new PriorityQueue<>(
                (left, right) -> Long.compare(right[0], left[0]));
        List<long[]> result = new ArrayList<>();
        int index = 0;
        long previousHeight = 0;
        while (index < ordered.length || !active.isEmpty()) {
            long x;
            if (active.isEmpty() || (index < ordered.length && ordered[index][0] <= active.peek()[1])) {
                x = ordered[index][0];
            } else {
                x = active.peek()[1];
            }
            while (!active.isEmpty() && active.peek()[1] <= x) {
                active.remove();
            }
            while (index < ordered.length && ordered[index][0] == x) {
                active.add(new long[]{ordered[index][2], ordered[index][1]});
                index++;
            }
            long currentHeight = active.isEmpty() ? 0 : active.peek()[0];
            if (currentHeight != previousHeight) {
                result.add(new long[]{x, currentHeight});
                previousHeight = currentHeight;
            }
        }
        return result;
    }
}
`,
    },
  ],
  'prep-intervals-insert-interval': [
    {
      id: 'sort-and-merge-all-intervals',
      label: 'Sort and merge all intervals',
      goFile: 'sort-and-merge.go',
      go: `import "sort"

func insertInterval(ins [][]int, x []int) [][]int {
	ordered := make([][]int, 0, len(ins)+1)
	for _, interval := range ins {
		ordered = append(ordered, append([]int(nil), interval...))
	}
	ordered = append(ordered, append([]int(nil), x...))
	sort.Slice(ordered, func(left, right int) bool {
		if ordered[left][0] == ordered[right][0] {
			return ordered[left][1] < ordered[right][1]
		}
		return ordered[left][0] < ordered[right][0]
	})
	merged := make([][]int, 0, len(ordered))
	for _, current := range ordered {
		if len(merged) == 0 || current[0] > merged[len(merged)-1][1] {
			merged = append(merged, current)
			continue
		}
		if current[1] > merged[len(merged)-1][1] {
			merged[len(merged)-1][1] = current[1]
		}
	}
	return merged
}
`,
      python: `def insert_interval(intervals: list[list[int]], new_interval: list[int]) -> list[list[int]]:
    ordered = [interval[:] for interval in intervals] + [new_interval[:]]
    ordered.sort(key=lambda interval: (interval[0], interval[1]))
    merged: list[list[int]] = []
    for current in ordered:
        if not merged or current[0] > merged[-1][1]:
            merged.append(current)
        else:
            merged[-1][1] = max(merged[-1][1], current[1])
    return merged
`,
      java: `import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;

class Solution {
    int[][] insertInterval(int[][] intervals, int[] next) {
        int[][] ordered = new int[intervals.length + 1][];
        for (int index = 0; index < intervals.length; index++) {
            ordered[index] = intervals[index].clone();
        }
        ordered[intervals.length] = next.clone();
        Arrays.sort(ordered, Comparator.<int[]>comparingInt(interval -> interval[0])
                .thenComparingInt(interval -> interval[1]));
        List<int[]> merged = new ArrayList<>();
        for (int[] current : ordered) {
            if (merged.isEmpty() || current[0] > merged.get(merged.size() - 1)[1]) {
                merged.add(current);
            } else {
                merged.get(merged.size() - 1)[1] = Math.max(merged.get(merged.size() - 1)[1], current[1]);
            }
        }
        return merged.toArray(new int[0][]);
    }
}
`,
    },
  ],
  'prep-intervals-is-overlapped': [
    {
      id: 'separating-axis-rejection',
      label: 'Separating-axis rejection',
      goFile: 'separating-axis.go',
      go: `type Point struct {
	X int
	Y int
}

func isOverlapped(p1, p2, q1, q2 Point) bool {
	separatedHorizontally := p2.X <= q1.X || q2.X <= p1.X
	separatedVertically := p2.Y <= q1.Y || q2.Y <= p1.Y
	return !separatedHorizontally && !separatedVertically
}
`,
      python: `from dataclasses import dataclass

@dataclass
class Point:
    x: int
    y: int

def is_overlapped(p1: Point, p2: Point, q1: Point, q2: Point) -> bool:
    separated_horizontally = p2.x <= q1.x or q2.x <= p1.x
    separated_vertically = p2.y <= q1.y or q2.y <= p1.y
    return not separated_horizontally and not separated_vertically
`,
      java: `class Solution {
    static final class Point {
        final long x;
        final long y;
        Point(long x, long y) {
            this.x = x;
            this.y = y;
        }
    }

    static boolean isOverlapped(Point p1, Point p2, Point q1, Point q2) {
        boolean separatedHorizontally = p2.x <= q1.x || q2.x <= p1.x;
        boolean separatedVertically = p2.y <= q1.y || q2.y <= p1.y;
        return !separatedHorizontally && !separatedVertically;
    }
}
`,
    },
  ],
  'prep-intervals-schedule-meetings': [
    {
      id: 'separate-start-end-sweep',
      label: 'Separate start/end sweep',
      goFile: 'start-end-sweep.go',
      go: `import "sort"

type Interval struct {
	Start int
	End   int
}

func canAttendAll(ins []Interval) bool {
	if len(ins) <= 1 {
		return true
	}
	starts := make([]int, len(ins))
	ends := make([]int, len(ins))
	for index, interval := range ins {
		starts[index] = interval.Start
		ends[index] = interval.End
	}
	sort.Ints(starts)
	sort.Ints(ends)
	for index := 1; index < len(starts); index++ {
		if starts[index] < ends[index-1] {
			return false
		}
	}
	return true
}
`,
      python: `def can_attend_all(intervals: list[tuple[int, int]]) -> bool:
    starts = sorted(start for start, _ in intervals)
    ends = sorted(end for _, end in intervals)
    return all(starts[index] >= ends[index - 1] for index in range(1, len(starts)))
`,
      java: `import java.util.Arrays;

class Solution {
    boolean canAttendAll(int[][] intervals) {
        int[] starts = new int[intervals.length];
        int[] ends = new int[intervals.length];
        for (int index = 0; index < intervals.length; index++) {
            starts[index] = intervals[index][0];
            ends[index] = intervals[index][1];
        }
        Arrays.sort(starts);
        Arrays.sort(ends);
        for (int index = 1; index < starts.length; index++) {
            if (starts[index] < ends[index - 1]) {
                return false;
            }
        }
        return true;
    }
}
`,
    },
  ],
};
