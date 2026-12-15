import type { AlternativeApproach } from './alternativeApproaches';

export const MATRIX_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-matrices-battleships-in-a-board': [
    {
      id: 'iterative-flood-fill',
      label: 'Iterative flood fill',
      goFile: 'iterative-flood-fill.go',
      go: `func countBattleships(board [][]byte) int {
	if len(board) == 0 || len(board[0]) == 0 {
		return 0
	}
	rows, columns := len(board), len(board[0])
	ships := 0
	directions := [][2]int{{1, 0}, {-1, 0}, {0, 1}, {0, -1}}
	for row := 0; row < rows; row++ {
		for column := 0; column < columns; column++ {
			if board[row][column] != 'X' {
				continue
			}
			ships++
			board[row][column] = '.'
			queue := [][2]int{{row, column}}
			for head := 0; head < len(queue); head++ {
				current := queue[head]
				for _, direction := range directions {
					nextRow, nextColumn := current[0]+direction[0], current[1]+direction[1]
					if nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns || board[nextRow][nextColumn] != 'X' {
						continue
					}
					board[nextRow][nextColumn] = '.'
					queue = append(queue, [2]int{nextRow, nextColumn})
				}
			}
		}
	}
	return ships
}
`,
      python: `from collections import deque
from typing import List

def countBattleships(board: List[List[str]]) -> int:
    if not board or not board[0]:
        return 0
    rows, columns = len(board), len(board[0])
    ships = 0
    directions = ((1, 0), (-1, 0), (0, 1), (0, -1))
    for row in range(rows):
        for column in range(columns):
            if board[row][column] != "X":
                continue
            ships += 1
            board[row][column] = "."
            queue = deque([(row, column)])
            while queue:
                current_row, current_column = queue.popleft()
                for row_delta, column_delta in directions:
                    next_row = current_row + row_delta
                    next_column = current_column + column_delta
                    if (
                        next_row < 0
                        or next_row >= rows
                        or next_column < 0
                        or next_column >= columns
                        or board[next_row][next_column] != "X"
                    ):
                        continue
                    board[next_row][next_column] = "."
                    queue.append((next_row, next_column))
    return ships
`,
      java: `import java.util.ArrayDeque;
import java.util.Deque;

class Solution {
    public int countBattleships(char[][] board) {
        if (board.length == 0 || board[0].length == 0) {
            return 0;
        }
        int rows = board.length;
        int columns = board[0].length;
        int ships = 0;
        int[][] directions = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
        for (int row = 0; row < rows; row++) {
            for (int column = 0; column < columns; column++) {
                if (board[row][column] != 'X') {
                    continue;
                }
                ships++;
                board[row][column] = '.';
                Deque<int[]> queue = new ArrayDeque<>();
                queue.add(new int[] {row, column});
                while (!queue.isEmpty()) {
                    int[] current = queue.remove();
                    for (int[] direction : directions) {
                        int nextRow = current[0] + direction[0];
                        int nextColumn = current[1] + direction[1];
                        if (
                            nextRow < 0
                                || nextRow >= rows
                                || nextColumn < 0
                                || nextColumn >= columns
                                || board[nextRow][nextColumn] != 'X'
                        ) {
                            continue;
                        }
                        board[nextRow][nextColumn] = '.';
                        queue.add(new int[] {nextRow, nextColumn});
                    }
                }
            }
        }
        return ships;
    }
}
`,
    },
  ],
  'prep-matrices-diagonal-traverse': [
    {
      id: 'diagonal-buckets',
      label: 'Diagonal buckets',
      goFile: 'diagonal-buckets.go',
      go: `func findDiagonalOrder(mat [][]int) []int {
	if len(mat) == 0 || len(mat[0]) == 0 {
		return []int{}
	}
	rows, columns := len(mat), len(mat[0])
	diagonals := make([][]int, rows+columns-1)
	for row := 0; row < rows; row++ {
		for column := 0; column < columns; column++ {
			diagonal := row + column
			diagonals[diagonal] = append(diagonals[diagonal], mat[row][column])
		}
	}
	order := make([]int, 0, rows*columns)
	for diagonal, values := range diagonals {
		if diagonal%2 == 0 {
			for index := len(values) - 1; index >= 0; index-- {
				order = append(order, values[index])
			}
			continue
		}
		order = append(order, values...)
	}
	return order
}
`,
      python: `from typing import List

def findDiagonalOrder(mat: List[List[int]]) -> List[int]:
    if not mat or not mat[0]:
        return []
    rows, columns = len(mat), len(mat[0])
    diagonals: List[List[int]] = [[] for _ in range(rows + columns - 1)]
    for row in range(rows):
        for column in range(columns):
            diagonals[row + column].append(mat[row][column])
    order: List[int] = []
    for diagonal, values in enumerate(diagonals):
        if diagonal % 2 == 0:
            order.extend(reversed(values))
        else:
            order.extend(values)
    return order
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    long[] findDiagonalOrder(long[][] mat) {
        if (mat.length == 0 || mat[0].length == 0) {
            return new long[0];
        }
        int rows = mat.length;
        int columns = mat[0].length;
        List<List<Long>> diagonals = new ArrayList<>();
        for (int diagonal = 0; diagonal < rows + columns - 1; diagonal++) {
            diagonals.add(new ArrayList<>());
        }
        for (int row = 0; row < rows; row++) {
            for (int column = 0; column < columns; column++) {
                diagonals.get(row + column).add(mat[row][column]);
            }
        }
        long[] order = new long[rows * columns];
        int index = 0;
        for (int diagonal = 0; diagonal < diagonals.size(); diagonal++) {
            List<Long> values = diagonals.get(diagonal);
            if (diagonal % 2 == 0) {
                for (int valueIndex = values.size() - 1; valueIndex >= 0; valueIndex--) {
                    order[index++] = values.get(valueIndex);
                }
            } else {
                for (long value : values) {
                    order[index++] = value;
                }
            }
        }
        return order;
    }
}
`,
    },
  ],
  'prep-matrices-max-region': [
    {
      id: 'iterative-breadth-first',
      label: 'Iterative breadth-first search',
      goFile: 'iterative-breadth-first.go',
      go: `func maxRegion(mat [][]int) int {
	if len(mat) == 0 || len(mat[0]) == 0 {
		return 0
	}
	rows, columns := len(mat), len(mat[0])
	visited := make([][]bool, rows)
	for row := range visited {
		visited[row] = make([]bool, columns)
	}
	directions := [][2]int{
		{0, 1}, {1, 0}, {0, -1}, {-1, 0},
		{1, 1}, {1, -1}, {-1, 1}, {-1, -1},
	}
	best := 0
	for row := 0; row < rows; row++ {
		for column := 0; column < columns; column++ {
			if mat[row][column] != 1 || visited[row][column] {
				continue
			}
			visited[row][column] = true
			queue := [][2]int{{row, column}}
			area := 0
			for head := 0; head < len(queue); head++ {
				current := queue[head]
				area++
				for _, direction := range directions {
					nextRow, nextColumn := current[0]+direction[0], current[1]+direction[1]
					if nextRow < 0 || nextRow >= rows || nextColumn < 0 || nextColumn >= columns || mat[nextRow][nextColumn] != 1 || visited[nextRow][nextColumn] {
						continue
					}
					visited[nextRow][nextColumn] = true
					queue = append(queue, [2]int{nextRow, nextColumn})
				}
			}
			if area > best {
				best = area
			}
		}
	}
	return best
}
`,
      python: `from collections import deque
from typing import List

def maxRegion(mat: List[List[int]]) -> int:
    if not mat or not mat[0]:
        return 0
    rows, columns = len(mat), len(mat[0])
    visited = [[False] * columns for _ in range(rows)]
    directions = (
        (0, 1),
        (1, 0),
        (0, -1),
        (-1, 0),
        (1, 1),
        (1, -1),
        (-1, 1),
        (-1, -1),
    )
    best = 0
    for row in range(rows):
        for column in range(columns):
            if mat[row][column] != 1 or visited[row][column]:
                continue
            visited[row][column] = True
            queue = deque([(row, column)])
            area = 0
            while queue:
                current_row, current_column = queue.popleft()
                area += 1
                for row_delta, column_delta in directions:
                    next_row = current_row + row_delta
                    next_column = current_column + column_delta
                    if (
                        next_row < 0
                        or next_row >= rows
                        or next_column < 0
                        or next_column >= columns
                        or mat[next_row][next_column] != 1
                        or visited[next_row][next_column]
                    ):
                        continue
                    visited[next_row][next_column] = True
                    queue.append((next_row, next_column))
            best = max(best, area)
    return best
`,
      java: `import java.util.ArrayDeque;
import java.util.Deque;

class Solution {
    public long maxRegion(int[][] mat) {
        if (mat.length == 0 || mat[0].length == 0) {
            return 0;
        }
        int rows = mat.length;
        int columns = mat[0].length;
        boolean[][] visited = new boolean[rows][columns];
        int[][] directions = {
            {0, 1}, {1, 0}, {0, -1}, {-1, 0},
            {1, 1}, {1, -1}, {-1, 1}, {-1, -1}
        };
        long best = 0;
        for (int row = 0; row < rows; row++) {
            for (int column = 0; column < columns; column++) {
                if (mat[row][column] != 1 || visited[row][column]) {
                    continue;
                }
                visited[row][column] = true;
                Deque<int[]> queue = new ArrayDeque<>();
                queue.add(new int[] {row, column});
                long area = 0;
                while (!queue.isEmpty()) {
                    int[] current = queue.remove();
                    area++;
                    for (int[] direction : directions) {
                        int nextRow = current[0] + direction[0];
                        int nextColumn = current[1] + direction[1];
                        if (
                            nextRow < 0
                                || nextRow >= rows
                                || nextColumn < 0
                                || nextColumn >= columns
                                || mat[nextRow][nextColumn] != 1
                                || visited[nextRow][nextColumn]
                        ) {
                            continue;
                        }
                        visited[nextRow][nextColumn] = true;
                        queue.add(new int[] {nextRow, nextColumn});
                    }
                }
                best = Math.max(best, area);
            }
        }
        return best;
    }
}
`,
    },
  ],
  'prep-arrays-task-scheduler': [
    {
      id: 'priority-queue-cooldown-simulation',
      label: 'Priority-queue cooldown simulation',
      goFile: 'priority-queue-cooldown-simulation.go',
      go: `import "container/heap"

type taskCountHeap []int

func (counts taskCountHeap) Len() int {
	return len(counts)
}

func (counts taskCountHeap) Less(left, right int) bool {
	return counts[left] > counts[right]
}

func (counts taskCountHeap) Swap(left, right int) {
	counts[left], counts[right] = counts[right], counts[left]
}

func (counts *taskCountHeap) Push(value interface{}) {
	*counts = append(*counts, value.(int))
}

func (counts *taskCountHeap) Pop() interface{} {
	old := *counts
	last := len(old) - 1
	value := old[last]
	*counts = old[:last]
	return value
}

type coolingTask struct {
	remaining int
	readyAt   int
}

func taskScheduler(tasks []byte, n int) int {
	frequencies := map[byte]int{}
	for _, task := range tasks {
		frequencies[task]++
	}
	available := taskCountHeap{}
	for _, count := range frequencies {
		available = append(available, count)
	}
	heap.Init(&available)
	cooling := []coolingTask{}
	time := 0
	for available.Len() > 0 || len(cooling) > 0 {
		time++
		if available.Len() > 0 {
			remaining := heap.Pop(&available).(int) - 1
			if remaining > 0 {
				cooling = append(cooling, coolingTask{remaining: remaining, readyAt: time + n})
			}
		}
		for len(cooling) > 0 && cooling[0].readyAt <= time {
			heap.Push(&available, cooling[0].remaining)
			cooling = cooling[1:]
		}
	}
	return time
}
`,
      python: `from collections import Counter, deque
import heapq

def task_scheduler(tasks: bytes, n: int) -> int:
    available = [-count for count in Counter(tasks).values()]
    heapq.heapify(available)
    cooling = deque()
    time = 0
    while available or cooling:
        time += 1
        if available:
            remaining = heapq.heappop(available) + 1
            if remaining < 0:
                cooling.append((time + n, remaining))
        while cooling and cooling[0][0] <= time:
            _, remaining = cooling.popleft()
            heapq.heappush(available, remaining)
    return time
`,
      java: `import java.util.ArrayDeque;
import java.util.Collections;
import java.util.Deque;
import java.util.HashMap;
import java.util.Map;
import java.util.PriorityQueue;

class Solution {
    long taskScheduler(byte[] tasks, long n) {
        Map<Byte, Long> frequencies = new HashMap<>();
        for (byte task : tasks) {
            frequencies.put(task, frequencies.getOrDefault(task, 0L) + 1);
        }
        PriorityQueue<Long> available = new PriorityQueue<>(Collections.reverseOrder());
        available.addAll(frequencies.values());
        Deque<long[]> cooling = new ArrayDeque<>();
        long time = 0;
        while (!available.isEmpty() || !cooling.isEmpty()) {
            time++;
            if (!available.isEmpty()) {
                long remaining = available.remove() - 1;
                if (remaining > 0) {
                    cooling.addLast(new long[] {time + n, remaining});
                }
            }
            while (!cooling.isEmpty() && cooling.peekFirst()[0] <= time) {
                available.add(cooling.removeFirst()[1]);
            }
        }
        return time;
    }
}
`,
    },
  ],
  'prep-intervals-meeting-rooms-ii': [
    {
      id: 'end-time-min-heap',
      label: 'End-time min-heap',
      goFile: 'end-time-min-heap.go',
      go: `import (
	"container/heap"
	"sort"
)

type endTimeHeap []int

func (times endTimeHeap) Len() int {
	return len(times)
}

func (times endTimeHeap) Less(left, right int) bool {
	return times[left] < times[right]
}

func (times endTimeHeap) Swap(left, right int) {
	times[left], times[right] = times[right], times[left]
}

func (times *endTimeHeap) Push(value interface{}) {
	*times = append(*times, value.(int))
}

func (times *endTimeHeap) Pop() interface{} {
	old := *times
	last := len(old) - 1
	value := old[last]
	*times = old[:last]
	return value
}

func minMeetingRooms(intervals [][]int) int {
	if len(intervals) == 0 {
		return 0
	}
	ordered := make([][]int, len(intervals))
	for index, interval := range intervals {
		ordered[index] = append([]int(nil), interval...)
	}
	sort.Slice(ordered, func(left, right int) bool {
		return ordered[left][0] < ordered[right][0]
	})
	rooms := endTimeHeap{}
	heap.Init(&rooms)
	for _, interval := range ordered {
		if rooms.Len() > 0 && rooms[0] <= interval[0] {
			heap.Pop(&rooms)
		}
		heap.Push(&rooms, interval[1])
	}
	return rooms.Len()
}
`,
      python: `import heapq

def minMeetingRooms(intervals):
    end_times = []
    for start, end in sorted(intervals):
        if end_times and end_times[0] <= start:
            heapq.heappop(end_times)
        heapq.heappush(end_times, end)
    return len(end_times)
`,
      java: `import java.util.Arrays;
import java.util.Comparator;
import java.util.PriorityQueue;

class Solution {
    long minMeetingRooms(long[][] intervals) {
        long[][] ordered = Arrays.copyOf(intervals, intervals.length);
        Arrays.sort(ordered, Comparator.comparingLong(interval -> interval[0]));
        PriorityQueue<Long> endTimes = new PriorityQueue<>();
        for (long[] interval : ordered) {
            if (!endTimes.isEmpty() && endTimes.peek() <= interval[0]) {
                endTimes.remove();
            }
            endTimes.add(interval[1]);
        }
        return endTimes.size();
    }
}
`,
    },
  ],
  'prep-intervals-weighted-job-scheduler': [
    {
      id: 'start-time-profit-sweep',
      label: 'Start-time profit sweep',
      goFile: 'start-time-profit-sweep.go',
      go: `import (
	"container/heap"
	"sort"
)

type Job struct {
	Start  int
	End    int
	Profit int
}

type completedJob struct {
	end    int
	profit int
}

type completedJobHeap []completedJob

func (jobs completedJobHeap) Len() int {
	return len(jobs)
}

func (jobs completedJobHeap) Less(left, right int) bool {
	return jobs[left].end < jobs[right].end
}

func (jobs completedJobHeap) Swap(left, right int) {
	jobs[left], jobs[right] = jobs[right], jobs[left]
}

func (jobs *completedJobHeap) Push(value interface{}) {
	*jobs = append(*jobs, value.(completedJob))
}

func (jobs *completedJobHeap) Pop() interface{} {
	old := *jobs
	last := len(old) - 1
	value := old[last]
	*jobs = old[:last]
	return value
}

func maxProfit(jobs []Job) int {
	ordered := append([]Job(nil), jobs...)
	sort.Slice(ordered, func(left, right int) bool {
		return ordered[left].Start < ordered[right].Start
	})
	pending := completedJobHeap{}
	heap.Init(&pending)
	best := 0
	for _, job := range ordered {
		for pending.Len() > 0 && pending[0].end <= job.Start {
			completed := heap.Pop(&pending).(completedJob)
			if completed.profit > best {
				best = completed.profit
			}
		}
		heap.Push(&pending, completedJob{end: job.End, profit: best + job.Profit})
	}
	for pending.Len() > 0 {
		completed := heap.Pop(&pending).(completedJob)
		if completed.profit > best {
			best = completed.profit
		}
	}
	return best
}
`,
      python: `import heapq
from typing import List, Tuple

def max_profit(jobs: List[Tuple[int, int, int]]) -> int:
    pending: List[Tuple[int, int]] = []
    best = 0
    for start, end, profit in sorted(jobs, key=lambda job: job[0]):
        while pending and pending[0][0] <= start:
            _, completed_profit = heapq.heappop(pending)
            best = max(best, completed_profit)
        heapq.heappush(pending, (end, best + profit))
    while pending:
        _, completed_profit = heapq.heappop(pending)
        best = max(best, completed_profit)
    return best
`,
      java: `import java.util.Arrays;
import java.util.Comparator;
import java.util.PriorityQueue;

class Solution {
    public static class Job {
        int start;
        int end;
        long profit;
        public Job(int start, int end, long profit) {
            this.start = start;
            this.end = end;
            this.profit = profit;
        }
    }

    private static class CompletedJob {
        int end;
        long profit;
        CompletedJob(int end, long profit) {
            this.end = end;
            this.profit = profit;
        }
    }

    public static long maxProfit(Job[] jobs) {
        Job[] ordered = Arrays.copyOf(jobs, jobs.length);
        Arrays.sort(ordered, Comparator.comparingInt(job -> job.start));
        PriorityQueue<CompletedJob> pending =
            new PriorityQueue<>(Comparator.comparingInt(job -> job.end));
        long best = 0;
        for (Job job : ordered) {
            while (!pending.isEmpty() && pending.peek().end <= job.start) {
                best = Math.max(best, pending.remove().profit);
            }
            pending.add(new CompletedJob(job.end, best + job.profit));
        }
        while (!pending.isEmpty()) {
            best = Math.max(best, pending.remove().profit);
        }
        return best;
    }
}
`,
    },
  ],
};
