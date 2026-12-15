import type { AlternativeApproach } from './alternativeApproaches';

export const DESIGN_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-design-design-parking-system': [
    {
      id: 'type-keyed-capacity-map',
      label: 'Type-keyed capacity map',
      goFile: 'type-keyed-capacity-map.go',
      go: `type ParkingSystem struct {
	remaining map[int]int
}

func Constructor(big int, medium int, small int) ParkingSystem {
	return ParkingSystem{
		remaining: map[int]int{1: big, 2: medium, 3: small},
	}
}

func (p *ParkingSystem) AddCar(carType int) bool {
	if p.remaining[carType] <= 0 {
		return false
	}
	p.remaining[carType]--
	return true
}
`,
      python: `class ParkingSystem:
    def __init__(self, big: int, medium: int, small: int):
        self.remaining = {1: big, 2: medium, 3: small}

    def add_car(self, car_type: int) -> bool:
        if self.remaining.get(car_type, 0) <= 0:
            return False
        self.remaining[car_type] -= 1
        return True
`,
      java: `import java.util.HashMap;
import java.util.Map;

class ParkingSystem {
    private final Map<Integer, Integer> remaining = new HashMap<>();
    ParkingSystem(int big, int medium, int small) {
        remaining.put(1, big);
        remaining.put(2, medium);
        remaining.put(3, small);
    }

    boolean addCar(int carType) {
        int available = remaining.getOrDefault(carType, 0);
        if (available <= 0) {
            return false;
        }
        remaining.put(carType, available - 1);
        return true;
    }
}
`,
    },
  ],
  'prep-design-logger-rate-limiter': [
    {
      id: 'expiring-message-queue',
      label: 'Expiring message queue',
      goFile: 'expiring-message-queue.go',
      go: `type loggerEvent struct {
	timestamp int
	message   string
}

type Logger struct {
	events  []loggerEvent
	head    int
	blocked map[string]struct{}
}

func Constructor() Logger {
	return Logger{blocked: map[string]struct{}{}}
}

func (l *Logger) ShouldPrintMessage(timestamp int, message string) bool {
	for l.head < len(l.events) && l.events[l.head].timestamp <= timestamp-10 {
		delete(l.blocked, l.events[l.head].message)
		l.head++
	}
	if _, found := l.blocked[message]; found {
		return false
	}
	l.events = append(l.events, loggerEvent{timestamp: timestamp, message: message})
	l.blocked[message] = struct{}{}
	if l.head > 0 && l.head*2 >= len(l.events) {
		copy(l.events, l.events[l.head:])
		l.events = l.events[:len(l.events)-l.head]
		l.head = 0
	}
	return true
}
`,
      python: `from collections import deque

class Logger:
    def __init__(self):
        self.events: deque[tuple[int, str]] = deque()
        self.blocked: set[str] = set()

    def should_print_message(self, timestamp: int, message: str) -> bool:
        while self.events and self.events[0][0] <= timestamp - 10:
            _, expired_message = self.events.popleft()
            self.blocked.remove(expired_message)
        if message in self.blocked:
            return False
        self.events.append((timestamp, message))
        self.blocked.add(message)
        return True
`,
      java: `import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashSet;
import java.util.Set;

class Logger {
    private static final class Event {
        final int timestamp;
        final String message;
        Event(int timestamp, String message) {
            this.timestamp = timestamp;
            this.message = message;
        }
    }

    private final Deque<Event> events = new ArrayDeque<>();
    private final Set<String> blocked = new HashSet<>();
    boolean shouldPrintMessage(int timestamp, String message) {
        while (!events.isEmpty() && events.peekFirst().timestamp <= timestamp - 10) {
            blocked.remove(events.removeFirst().message);
        }
        if (blocked.contains(message)) {
            return false;
        }
        events.addLast(new Event(timestamp, message));
        blocked.add(message);
        return true;
    }
}
`,
    },
  ],
  'prep-streams-io-find-kth-largest-in-stream': [
    {
      id: 'descending-sorted-buffer',
      label: 'Descending sorted buffer',
      goFile: 'descending-sorted-buffer.go',
      go: `import "sort"

func findKthLargestInStream(k int, nums []int) func(int) int {
	values := append([]int(nil), nums...)
	sort.Slice(values, func(left int, right int) bool {
		return values[left] > values[right]
	})
	if len(values) > k {
		values = values[:k]
	}
	return func(value int) int {
		index := sort.Search(len(values), func(index int) bool {
			return values[index] <= value
		})
		values = append(values, 0)
		copy(values[index+1:], values[index:])
		values[index] = value
		if len(values) > k {
			values = values[:k]
		}
		return values[len(values)-1]
	}
}
`,
      python: `class KthLargest:
    def __init__(self, k: int, nums: list[int]):
        self.k = k
        self.values = sorted(nums, reverse=True)[:k]

    def add(self, value: int) -> int:
        left, right = 0, len(self.values)
        while left < right:
            middle = (left + right) // 2
            if self.values[middle] >= value:
                left = middle + 1
            else:
                right = middle
        self.values.insert(left, value)
        if len(self.values) > self.k:
            self.values.pop()
        return self.values[-1]
`,
      java: `import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

class KthLargest {
    private final int k;
    private final List<Integer> values = new ArrayList<>();
    KthLargest(int k, int[] nums) {
        this.k = k;
        for (int value : nums) {
            insert(value);
        }
    }

    int add(int value) {
        insert(value);
        return values.get(values.size() - 1);
    }

    private void insert(int value) {
        int index = Collections.binarySearch(values, value, Comparator.reverseOrder());
        if (index < 0) {
            index = -index - 1;
        }
        values.add(index, value);
        if (values.size() > k) {
            values.remove(values.size() - 1);
        }
    }
}
`,
    },
  ],
  'prep-streams-io-find-median-in-stream': [
    {
      id: 'sorted-insertion-list',
      label: 'Sorted insertion list',
      goFile: 'sorted-insertion-list.go',
      go: `import "sort"

func findMedianInStream() func(int) float64 {
	values := []int{}
	return func(value int) float64 {
		index := sort.SearchInts(values, value)
		values = append(values, 0)
		copy(values[index+1:], values[index:])
		values[index] = value
		middle := len(values) / 2
		if len(values)%2 == 1 {
			return float64(values[middle])
		}
		return (float64(values[middle-1]) + float64(values[middle])) / 2
	}
}
`,
      python: `from bisect import insort

class MedianStream:
    def __init__(self):
        self.values: list[int] = []

    def add(self, value: int) -> float:
        insort(self.values, value)
        middle = len(self.values) // 2
        if len(self.values) % 2 == 1:
            return float(self.values[middle])
        return (self.values[middle - 1] + self.values[middle]) / 2
`,
      java: `import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

class MedianStream {
    private final List<Integer> values = new ArrayList<>();
    double add(int value) {
        int index = Collections.binarySearch(values, value);
        if (index < 0) {
            index = -index - 1;
        }
        values.add(index, value);
        int middle = values.size() / 2;
        if (values.size() % 2 == 1) {
            return values.get(middle);
        }
        return ((double) values.get(middle - 1) + values.get(middle)) / 2;
    }
}
`,
    },
  ],
  'prep-intervals-is-square': [
    {
      id: 'sorted-distance-signature',
      label: 'Sorted distance signature',
      goFile: 'sorted-distance-signature.go',
      go: `import "sort"

type Point struct {
	X int
	Y int
}

func distPoint(first Point, second Point) int {
	deltaX := first.X - second.X
	deltaY := first.Y - second.Y
	return deltaX*deltaX + deltaY*deltaY
}

func isSquare(points []Point) bool {
	if len(points) != 4 {
		return false
	}
	distances := []int{
		distPoint(points[0], points[1]),
		distPoint(points[0], points[2]),
		distPoint(points[0], points[3]),
		distPoint(points[1], points[2]),
		distPoint(points[1], points[3]),
		distPoint(points[2], points[3]),
	}
	sort.Ints(distances)
	return distances[0] > 0 &&
		distances[0] == distances[1] &&
		distances[1] == distances[2] &&
		distances[2] == distances[3] &&
		distances[4] == distances[5] &&
		distances[4] == 2*distances[0]
}
`,
      python: `from typing import Tuple

Point = Tuple[int, int]

def dist_point(first: Point, second: Point) -> int:
    delta_x = first[0] - second[0]
    delta_y = first[1] - second[1]
    return delta_x * delta_x + delta_y * delta_y

def is_square(points) -> bool:
    if not isinstance(points, (list, tuple)) or len(points) != 4:
        return False
    normalized = []
    for point in points:
        if isinstance(point, dict) and "x" in point and "y" in point:
            normalized.append((point["x"], point["y"]))
        elif isinstance(point, (list, tuple)) and len(point) == 2:
            normalized.append((point[0], point[1]))
        else:
            return False
    distances = sorted(
        (
            dist_point(normalized[0], normalized[1]),
            dist_point(normalized[0], normalized[2]),
            dist_point(normalized[0], normalized[3]),
            dist_point(normalized[1], normalized[2]),
            dist_point(normalized[1], normalized[3]),
            dist_point(normalized[2], normalized[3]),
        )
    )
    return (
        distances[0] > 0
        and distances[0] == distances[1] == distances[2] == distances[3]
        and distances[4] == distances[5]
        and distances[4] == 2 * distances[0]
    )
`,
      java: `import java.util.Arrays;

class Solution {
    public static final class Point {
        public final long x;
        public final long y;
        public Point(long x, long y) {
            this.x = x;
            this.y = y;
        }
    }

    public static long distPoint(Point first, Point second) {
        long deltaX = first.x - second.x;
        long deltaY = first.y - second.y;
        return deltaX * deltaX + deltaY * deltaY;
    }

    public static boolean isSquare(Point p1, Point p2, Point p3, Point p4) {
        long[] distances = {
            distPoint(p1, p2),
            distPoint(p1, p3),
            distPoint(p1, p4),
            distPoint(p2, p3),
            distPoint(p2, p4),
            distPoint(p3, p4),
        };
        Arrays.sort(distances);
        return distances[0] > 0
            && distances[0] == distances[1]
            && distances[1] == distances[2]
            && distances[2] == distances[3]
            && distances[4] == distances[5]
            && distances[4] == 2 * distances[0];
    }
}
`,
    },
  ],
  'prep-intervals-merge-intervals': [
    {
      id: 'endpoint-event-sweep',
      label: 'Endpoint event sweep',
      goFile: 'endpoint-event-sweep.go',
      go: `import "sort"

type intervalEvent struct {
	point int
	delta int
}

func merge(intervals [][]int) [][]int {
	if len(intervals) == 0 {
		return nil
	}
	events := make([]intervalEvent, 0, len(intervals)*2)
	for _, interval := range intervals {
		events = append(events,
			intervalEvent{point: interval[0], delta: 1},
			intervalEvent{point: interval[1], delta: -1},
		)
	}
	sort.Slice(events, func(left int, right int) bool {
		if events[left].point != events[right].point {
			return events[left].point < events[right].point
		}
		return events[left].delta > events[right].delta
	})
	merged := make([][]int, 0)
	active := 0
	start := 0
	for _, event := range events {
		if active == 0 {
			start = event.point
		}
		active += event.delta
		if active == 0 {
			merged = append(merged, []int{start, event.point})
		}
	}
	return merged
}
`,
      python: `from typing import List

def merge(intervals: List[List[int]]) -> List[List[int]]:
    events: list[tuple[int, int]] = []
    for start, end in intervals:
        events.append((start, 1))
        events.append((end, -1))
    events.sort(key=lambda event: (event[0], -event[1]))
    merged: List[List[int]] = []
    active = 0
    start = 0
    for point, delta in events:
        if active == 0:
            start = point
        active += delta
        if active == 0:
            merged.append([start, point])
    return merged
`,
      java: `import java.util.ArrayList;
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

    long[][] merge(long[][] intervals) {
        List<Event> events = new ArrayList<>(intervals.length * 2);
        for (long[] interval : intervals) {
            events.add(new Event(interval[0], 1));
            events.add(new Event(interval[1], -1));
        }
        events.sort((left, right) -> {
            int byPoint = Long.compare(left.point, right.point);
            if (byPoint != 0) {
                return byPoint;
            }
            return Integer.compare(right.delta, left.delta);
        });
        List<long[]> merged = new ArrayList<>();
        int active = 0;
        long start = 0;
        for (Event event : events) {
            if (active == 0) {
                start = event.point;
            }
            active += event.delta;
            if (active == 0) {
                merged.add(new long[]{start, event.point});
            }
        }
        return merged.toArray(new long[0][]);
    }
}
`,
    },
  ],
};
