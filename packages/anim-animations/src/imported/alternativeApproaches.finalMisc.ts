import type { AlternativeApproach } from './alternativeApproaches';

export const FINAL_MISC_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'heap-sort': [
    {
      id: 'auxiliary-min-heap-extraction',
      label: 'Auxiliary min-heap extraction',
      goFile: 'auxiliary-min-heap-extraction.go',
      go: `func heapSort(nums []int) {
	heap := append([]int(nil), nums...)
	for parent := len(heap)/2 - 1; parent >= 0; parent-- {
		siftMinDown(heap, parent)
	}
	for index := range nums {
		nums[index] = heap[0]
		last := len(heap) - 1
		heap[0] = heap[last]
		heap = heap[:last]
		if len(heap) > 0 {
			siftMinDown(heap, 0)
		}
	}
}

func siftMinDown(heap []int, root int) {
	for {
		left := 2*root + 1
		right := left + 1
		smallest := root
		if left < len(heap) && heap[left] < heap[smallest] {
			smallest = left
		}
		if right < len(heap) && heap[right] < heap[smallest] {
			smallest = right
		}
		if smallest == root {
			return
		}
		heap[root], heap[smallest] = heap[smallest], heap[root]
		root = smallest
	}
}
`,
      python: `import heapq

def heap_sort(nums):
    heap = list(nums)
    heapq.heapify(heap)
    for index in range(len(nums)):
        nums[index] = heapq.heappop(heap)
`,
      java: `import java.util.PriorityQueue;

class Solution {
    void heapSort(int[] nums) {
        PriorityQueue<Integer> heap = new PriorityQueue<>();
        for (int value : nums) {
            heap.add(value);
        }
        for (int index = 0; index < nums.length; index++) {
            nums[index] = heap.remove();
        }
    }
}
`,
    },
  ],
  'heap-operations': [
    {
      id: 'sorted-array-priority-queue',
      label: 'Sorted-array priority queue',
      goFile: 'sorted-array-priority-queue.go',
      go: `import "sort"

type MinHeap struct {
	a []int
}

func (h *MinHeap) Insert(value int) {
	index := sort.SearchInts(h.a, value)
	h.a = append(h.a, 0)
	copy(h.a[index+1:], h.a[index:])
	h.a[index] = value
}

func (h *MinHeap) ExtractMin() int {
	if len(h.a) == 0 {
		return 0
	}
	value := h.a[0]
	h.a = h.a[1:]
	return value
}
`,
      python: `import bisect

class MinHeap:
    def __init__(self):
        self.values = []

    def insert(self, value):
        bisect.insort(self.values, value)

    def extract_min(self):
        if not self.values:
            return None
        return self.values.pop(0)
`,
      java: `import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

class MinHeap {
    private final List<Integer> values = new ArrayList<>();
    void insert(int value) {
        int index = Collections.binarySearch(values, value);
        if (index < 0) {
            index = -index - 1;
        }
        values.add(index, value);
    }

    Integer extractMin() {
        if (values.isEmpty()) {
            return null;
        }
        return values.remove(0);
    }
}
`,
    },
  ],
  'interval-scheduling': [
    {
      id: 'start-sweep-end-replacement',
      label: 'Start sweep with end replacement',
      goFile: 'start-sweep-end-replacement.go',
      go: `import "sort"

func maxNonOverlapping(intervals [][2]int) [][2]int {
	if len(intervals) == 0 {
		return [][2]int{}
	}
	sort.Slice(intervals, func(left int, right int) bool {
		if intervals[left][0] == intervals[right][0] {
			return intervals[left][1] < intervals[right][1]
		}
		return intervals[left][0] < intervals[right][0]
	})
	chosen := make([][2]int, 0, len(intervals))
	candidate := intervals[0]
	for _, interval := range intervals[1:] {
		if interval[0] >= candidate[1] {
			chosen = append(chosen, candidate)
			candidate = interval
		} else if interval[1] < candidate[1] {
			candidate = interval
		}
	}
	return append(chosen, candidate)
}
`,
      python: `def max_non_overlapping(intervals):
    if not intervals:
        return []
    ordered = sorted(intervals, key=lambda interval: (interval[0], interval[1]))
    chosen = []
    candidate = ordered[0]
    for interval in ordered[1:]:
        if interval[0] >= candidate[1]:
            chosen.append(candidate)
            candidate = interval
        elif interval[1] < candidate[1]:
            candidate = interval
    chosen.append(candidate)
    return chosen
`,
      java: `import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

class Solution {
    List<int[]> maxNonOverlapping(int[][] intervals) {
        if (intervals.length == 0) {
            return new ArrayList<>();
        }
        Arrays.sort(intervals, (left, right) -> {
            int start = Integer.compare(left[0], right[0]);
            return start != 0 ? start : Integer.compare(left[1], right[1]);
        });
        List<int[]> chosen = new ArrayList<>();
        int[] candidate = intervals[0];
        for (int index = 1; index < intervals.length; index++) {
            int[] interval = intervals[index];
            if (interval[0] >= candidate[1]) {
                chosen.add(candidate);
                candidate = interval;
            } else if (interval[1] < candidate[1]) {
                candidate = interval;
            }
        }
        chosen.add(candidate);
        return chosen;
    }
}
`,
    },
  ],
  'prep-sorting-3sum': [
    {
      id: 'pair-complement-hash-set',
      label: 'Pair complement hash set',
      goFile: 'pair-complement-hash-set.go',
      go: `import "sort"

func threeSum(nums []int) [][]int {
	sort.Ints(nums)
	result := make([][]int, 0)
	found := make(map[[3]int]bool)
	for first := 0; first < len(nums); first++ {
		if first > 0 && nums[first] == nums[first-1] {
			continue
		}
		previous := make(map[int]bool)
		for third := first + 1; third < len(nums); third++ {
			second := -nums[first] - nums[third]
			if previous[second] {
				triple := [3]int{nums[first], second, nums[third]}
				if !found[triple] {
					found[triple] = true
					result = append(result, []int{triple[0], triple[1], triple[2]})
				}
			}
			previous[nums[third]] = true
		}
	}
	sort.Slice(result, func(left int, right int) bool {
		for index := 0; index < 3; index++ {
			if result[left][index] != result[right][index] {
				return result[left][index] < result[right][index]
			}
		}
		return false
	})
	return result
}
`,
      python: `def three_sum(nums):
    nums.sort()
    result = []
    found = set()
    for first, value in enumerate(nums):
        if first and value == nums[first - 1]:
            continue
        previous = set()
        for third in range(first + 1, len(nums)):
            second = -value - nums[third]
            if second in previous:
                triple = (value, second, nums[third])
                if triple not in found:
                    found.add(triple)
                    result.append(list(triple))
            previous.add(nums[third])
    result.sort()
    return result
`,
      java: `import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

class Solution {
    List<List<Integer>> threeSum(int[] nums) {
        Arrays.sort(nums);
        List<List<Integer>> result = new ArrayList<>();
        Set<List<Integer>> found = new HashSet<>();
        for (int first = 0; first < nums.length; first++) {
            if (first > 0 && nums[first] == nums[first - 1]) {
                continue;
            }
            Set<Integer> previous = new HashSet<>();
            for (int third = first + 1; third < nums.length; third++) {
                int second = -nums[first] - nums[third];
                if (previous.contains(second)) {
                    List<Integer> triple = List.of(nums[first], second, nums[third]);
                    if (found.add(triple)) {
                        result.add(triple);
                    }
                }
                previous.add(nums[third]);
            }
        }
        result.sort((left, right) -> {
            for (int index = 0; index < 3; index++) {
                int comparison = Integer.compare(left.get(index), right.get(index));
                if (comparison != 0) {
                    return comparison;
                }
            }
            return 0;
        });
        return result;
    }
}
`,
    },
  ],
};
