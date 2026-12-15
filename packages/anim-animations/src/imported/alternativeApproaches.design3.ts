import type { AlternativeApproach } from './alternativeApproaches';

export const DESIGN_THIRD_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-design-detect-squares': [
    {
      id: 'row-indexed-square-counts',
      label: 'Row-indexed square counts',
      goFile: 'row-indexed-square-counts.go',
      go: `type DetectSquares struct {
	rows map[int]map[int]int
}

func Constructor() DetectSquares {
	return DetectSquares{rows: map[int]map[int]int{}}
}

func (d *DetectSquares) Add(point []int) {
	x, y := point[0], point[1]
	if d.rows[y] == nil {
		d.rows[y] = map[int]int{}
	}
	d.rows[y][x]++
}

func (d *DetectSquares) at(x, y int) int {
	return d.rows[y][x]
}

func (d *DetectSquares) Count(point []int) int {
	x, y := point[0], point[1]
	total := 0
	for otherX, horizontalCount := range d.rows[y] {
		if otherX == x {
			continue
		}
		side := otherX - x
		total += horizontalCount * d.at(x, y+side) * d.at(otherX, y+side)
		total += horizontalCount * d.at(x, y-side) * d.at(otherX, y-side)
	}
	return total
}
`,
      python: `class DetectSquares:
    def __init__(self):
        self.rows = {}

    def add(self, point):
        x, y = point
        row = self.rows.setdefault(y, {})
        row[x] = row.get(x, 0) + 1

    def _at(self, x, y):
        return self.rows.get(y, {}).get(x, 0)

    def count(self, point):
        x, y = point
        total = 0
        for other_x, horizontal_count in self.rows.get(y, {}).items():
            if other_x == x:
                continue
            side = other_x - x
            total += horizontal_count * self._at(x, y + side) * self._at(other_x, y + side)
            total += horizontal_count * self._at(x, y - side) * self._at(other_x, y - side)
        return total
`,
      java: `import java.util.HashMap;
import java.util.Map;

class DetectSquares {
    private final Map<Integer, Map<Integer, Integer>> rows = new HashMap<>();
    void add(int[] point) {
        rows.computeIfAbsent(point[1], ignored -> new HashMap<>()).merge(point[0], 1, Integer::sum);
    }

    int count(int[] point) {
        int x = point[0];
        int y = point[1];
        int total = 0;
        for (Map.Entry<Integer, Integer> entry : rows.getOrDefault(y, Map.of()).entrySet()) {
            int otherX = entry.getKey();
            if (otherX == x) {
                continue;
            }
            int side = otherX - x;
            total += entry.getValue() * at(x, y + side) * at(otherX, y + side);
            total += entry.getValue() * at(x, y - side) * at(otherX, y - side);
        }
        return total;
    }

    private int at(int x, int y) {
        return rows.getOrDefault(y, Map.of()).getOrDefault(x, 0);
    }
}
`,
    },
  ],
  'prep-design-find-median-from-data-stream': [
    {
      id: 'ordered-stream-insertion',
      label: 'Ordered stream insertion',
      goFile: 'ordered-stream-insertion.go',
      go: `import "sort"

type MedianFinder struct {
	values []int
}

func Constructor() MedianFinder {
	return MedianFinder{}
}

func (m *MedianFinder) AddNum(num int) {
	index := sort.SearchInts(m.values, num)
	m.values = append(m.values, 0)
	copy(m.values[index+1:], m.values[index:])
	m.values[index] = num
}

func (m *MedianFinder) FindMedian() float64 {
	middle := len(m.values) / 2
	if len(m.values)%2 == 1 {
		return float64(m.values[middle])
	}
	return float64(m.values[middle-1]+m.values[middle]) / 2
}
`,
      python: `import bisect

class MedianFinder:
    def __init__(self):
        self.values = []

    def add_num(self, value):
        bisect.insort(self.values, value)

    def find_median(self):
        middle = len(self.values) // 2
        if len(self.values) % 2:
            return float(self.values[middle])
        return (self.values[middle - 1] + self.values[middle]) / 2
`,
      java: `import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

class MedianFinder {
    private final List<Integer> values = new ArrayList<>();
    void addNum(int value) {
        int index = Collections.binarySearch(values, value);
        if (index < 0) {
            index = -index - 1;
        }
        values.add(index, value);
    }

    double findMedian() {
        int middle = values.size() / 2;
        if (values.size() % 2 == 1) {
            return values.get(middle);
        }
        return ((long) values.get(middle - 1) + values.get(middle)) / 2.0;
    }
}
`,
    },
  ],
  'prep-design-load-balancer': [
    {
      id: 'rotating-server-queue',
      label: 'Rotating server queue',
      goFile: 'rotating-server-queue.go',
      go: `type loadBalancer struct {
	// queue lists the servers in serving order, starting with the one due next.
	queue []string
	// served counts the servers at the back of the queue already handed out
	// this lap; they sit at the start of the server list.
	served int
}

func newLoadBalancer(servers []string) *loadBalancer {
	return &loadBalancer{queue: append([]string(nil), servers...)}
}

func (lb *loadBalancer) nextServer() (string, bool) {
	if len(lb.queue) == 0 {
		return "", false
	}
	server := lb.queue[0]
	lb.queue = append(lb.queue[1:], server)
	lb.served = (lb.served + 1) % len(lb.queue)
	return server, true
}

func (lb *loadBalancer) addServer(server string) {
	for _, existing := range lb.queue {
		if existing == server {
			return
		}
	}
	// A new server joins the end of the list: after the servers still due
	// this lap and before the ones already served.
	at := len(lb.queue) - lb.served
	lb.queue = append(lb.queue, "")
	copy(lb.queue[at+1:], lb.queue[at:])
	lb.queue[at] = server
}

func (lb *loadBalancer) removeServer(server string) {
	for index, existing := range lb.queue {
		if existing != server {
			continue
		}
		if index >= len(lb.queue)-lb.served {
			lb.served--
		}
		copy(lb.queue[index:], lb.queue[index+1:])
		lb.queue = lb.queue[:len(lb.queue)-1]
		if lb.served >= len(lb.queue) {
			lb.served = 0
		}
		return
	}
}
`,
      python: `from collections import deque

class LoadBalancer:
    def __init__(self, servers):
        # Serving order, starting with the server due next.
        self.queue = deque(servers)
        # Servers at the back already handed out this lap (the list's first ones).
        self.served = 0

    def next_server(self):
        if not self.queue:
            return None
        server = self.queue.popleft()
        self.queue.append(server)
        self.served = (self.served + 1) % len(self.queue)
        return server

    def add_server(self, server):
        if server not in self.queue:
            # Joins the end of the list: after this lap's remaining servers.
            self.queue.insert(len(self.queue) - self.served, server)

    def remove_server(self, server):
        if server not in self.queue:
            return
        if self.queue.index(server) >= len(self.queue) - self.served:
            self.served -= 1
        self.queue.remove(server)
        if self.served >= len(self.queue):
            self.served = 0
`,
      java: `import java.util.Collection;
import java.util.LinkedList;

class LoadBalancer {
    // Servers in serving order, starting with the one due next.
    private final LinkedList<String> queue;
    // Servers at the back already handed out this lap (the list's first ones).
    private int served;

    LoadBalancer(Collection<String> servers) {
        this.queue = new LinkedList<>(servers);
    }

    String nextServer() {
        if (queue.isEmpty()) {
            return null;
        }
        String server = queue.removeFirst();
        queue.addLast(server);
        served = (served + 1) % queue.size();
        return server;
    }

    void addServer(String server) {
        if (!queue.contains(server)) {
            // A new server joins the end of the list: after this lap's remaining servers.
            queue.add(queue.size() - served, server);
        }
    }

    void removeServer(String server) {
        int index = queue.indexOf(server);
        if (index < 0) {
            return;
        }
        if (index >= queue.size() - served) {
            served--;
        }
        queue.remove(index);
        if (served >= queue.size()) {
            served = 0;
        }
    }
}
`,
    },
  ],
  'prep-design-phone-directory': [
    {
      id: 'prefix-bucket-directory',
      label: 'Prefix bucket directory',
      goFile: 'prefix-bucket-directory.go',
      go: `type phoneDirectory struct {
	contacts map[string]string
	prefixes map[string][]string
}

func newPhoneDirectory() *phoneDirectory {
	return &phoneDirectory{
		contacts: map[string]string{},
		prefixes: map[string][]string{},
	}
}

func (pd *phoneDirectory) addContact(number string, name string) {
	_, known := pd.contacts[number]
	pd.contacts[number] = name
	if known {
		return
	}
	for length := 0; length <= len(number); length++ {
		prefix := number[:length]
		pd.prefixes[prefix] = append(pd.prefixes[prefix], number)
	}
}

func (pd *phoneDirectory) lookup(number string) (string, bool) {
	name, ok := pd.contacts[number]
	return name, ok
}

func (pd *phoneDirectory) suggest(prefix string) []string {
	numbers := pd.prefixes[prefix]
	names := make([]string, 0, len(numbers))
	for _, number := range numbers {
		names = append(names, pd.contacts[number])
	}
	return names
}
`,
      python: `class PhoneDirectory:
    def __init__(self):
        self.contacts = {}
        self.prefixes = {}

    def add_contact(self, number, name):
        if number not in self.contacts:
            for length in range(len(number) + 1):
                self.prefixes.setdefault(number[:length], []).append(number)
        self.contacts[number] = name

    def lookup(self, number):
        return self.contacts.get(number)

    def suggest(self, prefix):
        return [self.contacts[number] for number in self.prefixes.get(prefix, [])]
`,
      java: `import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

class PhoneDirectory {
    private final Map<String, String> contacts = new HashMap<>();
    private final Map<String, List<String>> prefixes = new HashMap<>();
    void addContact(String number, String name) {
        if (!contacts.containsKey(number)) {
            for (int length = 0; length <= number.length(); length++) {
                prefixes.computeIfAbsent(number.substring(0, length), ignored -> new ArrayList<>()).add(number);
            }
        }
        contacts.put(number, name);
    }

    String lookup(String number) {
        return contacts.get(number);
    }

    List<String> suggest(String prefix) {
        List<String> result = new ArrayList<>();
        for (String number : prefixes.getOrDefault(prefix, List.of())) {
            result.add(contacts.get(number));
        }
        return result;
    }
}
`,
    },
  ],
  'prep-design-random-pick-index': [
    {
      id: 'preindexed-target-positions',
      label: 'Preindexed target positions',
      goFile: 'preindexed-target-positions.go',
      go: `import "math/rand"

type Solution struct {
	positions map[int][]int
}

func Constructor(nums []int) Solution {
	positions := map[int][]int{}
	for index, value := range nums {
		positions[value] = append(positions[value], index)
	}
	return Solution{positions: positions}
}

func (s *Solution) Pick(target int) int {
	choices := s.positions[target]
	if len(choices) == 0 {
		return -1
	}
	return choices[rand.Intn(len(choices))]
}
`,
      python: `import random

class Solution:
    def __init__(self, nums):
        self.positions = {}
        for index, value in enumerate(nums):
            self.positions.setdefault(value, []).append(index)

    def pick(self, target):
        choices = self.positions.get(target)
        if not choices:
            return -1
        return random.choice(choices)
`,
      java: `import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;

class Solution {
    private final Map<Integer, List<Integer>> positions = new HashMap<>();
    private final Random random = new Random();
    Solution(int[] nums) {
        for (int index = 0; index < nums.length; index++) {
            positions.computeIfAbsent(nums[index], ignored -> new ArrayList<>()).add(index);
        }
    }

    int pick(int target) {
        List<Integer> choices = positions.get(target);
        if (choices == null || choices.isEmpty()) {
            return -1;
        }
        return choices.get(random.nextInt(choices.size()));
    }
}
`,
    },
  ],
  'prep-design-random-pick-with-weight': [
    {
      id: 'expanded-weight-tickets',
      label: 'Expanded weight tickets',
      goFile: 'expanded-weight-tickets.go',
      go: `import "math/rand"

type Solution struct {
	tickets []int
}

func Constructor(weights []int) Solution {
	tickets := []int{}
	for index, weight := range weights {
		for count := 0; count < weight; count++ {
			tickets = append(tickets, index)
		}
	}
	return Solution{tickets: tickets}
}

func (s *Solution) PickIndex() int {
	return s.tickets[rand.Intn(len(s.tickets))]
}
`,
      python: `import random

class Solution:
    def __init__(self, weights):
        self.tickets = []
        for index, weight in enumerate(weights):
            self.tickets.extend([index] * weight)

    def pick_index(self):
        return random.choice(self.tickets)
`,
      java: `import java.util.ArrayList;
import java.util.List;
import java.util.Random;

class Solution {
    private final int[] tickets;
    private final Random random = new Random();
    Solution(int[] weights) {
        List<Integer> values = new ArrayList<>();
        for (int index = 0; index < weights.length; index++) {
            for (int count = 0; count < weights[index]; count++) {
                values.add(index);
            }
        }
        tickets = new int[values.size()];
        for (int index = 0; index < values.size(); index++) {
            tickets[index] = values.get(index);
        }
    }

    int pickIndex() {
        return tickets[random.nextInt(tickets.length)];
    }
}
`,
    },
  ],
};
