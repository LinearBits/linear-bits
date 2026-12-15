import type { AlternativeApproach } from './alternativeApproaches';

export const HASHMAP_EXTRA_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-hash-maps-find-most-popular-cost-books': [
    {
      id: 'sorted-cost-run-scan',
      label: 'Sorted cost-run scan',
      goFile: 'sorted-cost-runs.go',
      go: `import "sort"

type Book struct {
	ID   string
	Cost int
}

func findMostPopularCostBooks(bookList []Book) []string {
	if len(bookList) == 0 {
		return nil
	}
	ordered := append([]Book(nil), bookList...)
	sort.Slice(ordered, func(left, right int) bool {
		return ordered[left].Cost < ordered[right].Cost
	})
	bestCost, bestCount := ordered[0].Cost, 0
	for start := 0; start < len(ordered); {
		end := start + 1
		for end < len(ordered) && ordered[end].Cost == ordered[start].Cost {
			end++
		}
		if end-start > bestCount {
			bestCost, bestCount = ordered[start].Cost, end-start
		}
		start = end
	}
	ids := make([]string, 0, bestCount)
	for _, book := range bookList {
		if book.Cost == bestCost {
			ids = append(ids, book.ID)
		}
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
    if not bookList:
        return []
    ordered = sorted(bookList, key=lambda book: book.Cost)
    best_cost = ordered[0].Cost
    best_count = 0
    start = 0
    while start < len(ordered):
        end = start + 1
        while end < len(ordered) and ordered[end].Cost == ordered[start].Cost:
            end += 1
        if end - start > best_count:
            best_cost = ordered[start].Cost
            best_count = end - start
        start = end
    return [book.ID for book in bookList if book.Cost == best_cost]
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
        if (bookList.isEmpty()) {
            return new ArrayList<>();
        }
        List<Book> ordered = new ArrayList<>(bookList);
        ordered.sort(Comparator.comparingLong(book -> book.Cost));
        long bestCost = ordered.get(0).Cost;
        int bestCount = 0;
        for (int start = 0; start < ordered.size();) {
            int end = start + 1;
            while (end < ordered.size() && ordered.get(end).Cost == ordered.get(start).Cost) {
                end++;
            }
            if (end - start > bestCount) {
                bestCost = ordered.get(start).Cost;
                bestCount = end - start;
            }
            start = end;
        }
        List<String> ids = new ArrayList<>(bestCount);
        for (Book book : bookList) {
            if (book.Cost == bestCost) {
                ids.add(book.ID);
            }
        }
        return ids;
    }
}
`,
    },
  ],
  'prep-hash-maps-find-top-k-frequent-elements': [
    {
      id: 'bounded-min-heap-by-frequency',
      label: 'Bounded min-heap by frequency',
      goFile: 'bounded-frequency-heap.go',
      go: `import (
	"container/heap"
	"sort"
)

type frequencyItem struct {
	value int
	count int
}

type frequencyMinHeap []frequencyItem

func (items frequencyMinHeap) Len() int {
	return len(items)
}

func (items frequencyMinHeap) Less(left, right int) bool {
	if items[left].count == items[right].count {
		return items[left].value > items[right].value
	}
	return items[left].count < items[right].count
}

func (items frequencyMinHeap) Swap(left, right int) {
	items[left], items[right] = items[right], items[left]
}

func (items *frequencyMinHeap) Push(value interface{}) {
	*items = append(*items, value.(frequencyItem))
}

func (items *frequencyMinHeap) Pop() interface{} {
	old := *items
	last := len(old) - 1
	value := old[last]
	*items = old[:last]
	return value
}

func findTopKFrequentElements(a []int, k int) []int {
	if k <= 0 {
		return nil
	}
	frequencies := make(map[int]int)
	for _, value := range a {
		frequencies[value]++
	}
	items := frequencyMinHeap{}
	heap.Init(&items)
	for value, count := range frequencies {
		heap.Push(&items, frequencyItem{value: value, count: count})
		if items.Len() > k {
			heap.Pop(&items)
		}
	}
	selected := make([]frequencyItem, len(items))
	copy(selected, items)
	sort.Slice(selected, func(left, right int) bool {
		if selected[left].count == selected[right].count {
			return selected[left].value < selected[right].value
		}
		return selected[left].count > selected[right].count
	})
	result := make([]int, len(selected))
	for index, item := range selected {
		result[index] = item.value
	}
	return result
}
`,
      python: `import heapq
from collections import Counter
from typing import List

def topKFrequent(nums: List[int], k: int) -> List[int]:
    if k <= 0:
        return []
    frequencies = Counter(nums)
    heap: List[tuple[int, int, int]] = []
    for value, count in frequencies.items():
        heapq.heappush(heap, (count, -value, value))
        if len(heap) > k:
            heapq.heappop(heap)
    result = [item[2] for item in heap]
    result.sort(key=lambda value: (-frequencies[value], value))
    return result
`,
      java: `import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.PriorityQueue;

class Solution {
    private static final class FrequencyItem {
        final long value;
        final long count;
        FrequencyItem(long value, long count) {
            this.value = value;
            this.count = count;
        }
    }

    public long[] topKFrequent(long[] nums, int k) {
        if (k <= 0) {
            return new long[0];
        }
        Map<Long, Long> frequencies = new HashMap<>();
        for (long value : nums) {
            frequencies.merge(value, 1L, Long::sum);
        }
        PriorityQueue<FrequencyItem> selected = new PriorityQueue<>((left, right) -> {
            int byCount = Long.compare(left.count, right.count);
            return byCount != 0 ? byCount : Long.compare(right.value, left.value);
        });
        for (Map.Entry<Long, Long> entry : frequencies.entrySet()) {
            selected.add(new FrequencyItem(entry.getKey(), entry.getValue()));
            if (selected.size() > k) {
                selected.remove();
            }
        }
        List<FrequencyItem> ordered = new ArrayList<>(selected);
        ordered.sort(Comparator.comparingLong((FrequencyItem item) -> item.count).reversed()
                .thenComparingLong(item -> item.value));
        long[] result = new long[ordered.size()];
        for (int index = 0; index < ordered.size(); index++) {
            result[index] = ordered.get(index).value;
        }
        return result;
    }
}
`,
    },
  ],
  'prep-hash-maps-find-x-to-make-array-sum-to-k': [
    {
      id: 'sorted-prefix-breakpoint-search',
      label: 'Sorted prefix breakpoint search',
      goFile: 'prefix-breakpoints.go',
      go: `import "sort"

func findXToMakeArraySumToK(a []int, target int) int {
	ordered := append([]int(nil), a...)
	sort.Ints(ordered)
	prefix := 0
	for index, value := range ordered {
		remaining := len(ordered) - index
		if prefix+value*remaining >= target {
			needed := target - prefix
			x := (needed + remaining - 1) / remaining
			if x < ordered[0] {
				return ordered[0]
			}
			return x
		}
		prefix += value
	}
	return ordered[len(ordered)-1]
}
`,
      python: `from typing import List

def find_x_to_make_array_sum_to_k(a: List[int], target: int) -> int:
    ordered = sorted(a)
    prefix = 0
    for index, value in enumerate(ordered):
        remaining = len(ordered) - index
        if prefix + value * remaining >= target:
            needed = target - prefix
            x = (needed + remaining - 1) // remaining
            return max(x, ordered[0])
        prefix += value
    return ordered[-1]
`,
      java: `import java.util.Arrays;

class Solution {
    static long findXToMakeArraySumToK(long[] a, long target) {
        long[] ordered = a.clone();
        Arrays.sort(ordered);
        long prefix = 0;
        for (int index = 0; index < ordered.length; index++) {
            long remaining = ordered.length - index;
            long value = ordered[index];
            if (prefix + value * remaining >= target) {
                long needed = target - prefix;
                long x = (needed + remaining - 1) / remaining;
                return Math.max(x, ordered[0]);
            }
            prefix += value;
        }
        return ordered[ordered.length - 1];
    }
}
`,
    },
  ],
  'prep-hash-maps-find-year-with-most-population': [
    {
      id: 'separate-birth-death-sweep',
      label: 'Separate birth/death sweep',
      goFile: 'birth-death-sweep.go',
      go: `import "sort"

func findYearWithMostPopulation(years [][]int) int {
	if len(years) == 0 {
		return 0
	}
	births := make([]int, len(years))
	deaths := make([]int, len(years))
	for index, yearsLived := range years {
		births[index] = yearsLived[0]
		deaths[index] = yearsLived[1]
	}
	sort.Ints(births)
	sort.Ints(deaths)
	population, bestPopulation, bestYear := 0, 0, 0
	deathIndex := 0
	for _, birth := range births {
		for deathIndex < len(deaths) && deaths[deathIndex] < birth {
			population--
			deathIndex++
		}
		population++
		if population > bestPopulation {
			bestPopulation = population
			bestYear = birth
		}
	}
	return bestYear
}
`,
      python: `from typing import List

def findYearWithMostPopulation(years: List[List[int]]) -> int:
    if not years:
        return 0
    births = sorted(years_lived[0] for years_lived in years)
    deaths = sorted(years_lived[1] for years_lived in years)
    population = 0
    best_population = 0
    best_year = 0
    death_index = 0
    for birth in births:
        while death_index < len(deaths) and deaths[death_index] < birth:
            population -= 1
            death_index += 1
        population += 1
        if population > best_population:
            best_population = population
            best_year = birth
    return best_year
`,
      java: `import java.util.Arrays;

class Solution {
    int findYearWithMostPopulation(int[][] years) {
        if (years.length == 0) {
            return 0;
        }
        int[] births = new int[years.length];
        int[] deaths = new int[years.length];
        for (int index = 0; index < years.length; index++) {
            births[index] = years[index][0];
            deaths[index] = years[index][1];
        }
        Arrays.sort(births);
        Arrays.sort(deaths);
        int population = 0;
        int bestPopulation = 0;
        int bestYear = 0;
        int deathIndex = 0;
        for (int birth : births) {
            while (deathIndex < deaths.length && deaths[deathIndex] < birth) {
                population--;
                deathIndex++;
            }
            population++;
            if (population > bestPopulation) {
                bestPopulation = population;
                bestYear = birth;
            }
        }
        return bestYear;
    }
}
`,
    },
  ],
  'prep-hash-maps-get-all-element-counts': [
    {
      id: 'sorted-run-length-counts',
      label: 'Sorted run-length counts',
      goFile: 'sorted-run-counts.go',
      go: `import "sort"

func getAllElementCounts(a []int) map[int]int {
	counts := make(map[int]int)
	if len(a) == 0 {
		return counts
	}
	ordered := append([]int(nil), a...)
	sort.Ints(ordered)
	for start := 0; start < len(ordered); {
		end := start + 1
		for end < len(ordered) && ordered[end] == ordered[start] {
			end++
		}
		counts[ordered[start]] = end - start
		start = end
	}
	return counts
}
`,
      python: `from typing import Dict, List

def get_all_element_counts(a: List[int]) -> Dict[int, int]:
    counts: Dict[int, int] = {}
    ordered = sorted(a)
    start = 0
    while start < len(ordered):
        end = start + 1
        while end < len(ordered) and ordered[end] == ordered[start]:
            end += 1
        counts[ordered[start]] = end - start
        start = end
    return counts
`,
      java: `import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

class Solution {
    public Map<Long, Long> getAllElementCounts(long[] a) {
        Map<Long, Long> counts = new HashMap<>();
        long[] ordered = a.clone();
        Arrays.sort(ordered);
        for (int start = 0; start < ordered.length;) {
            int end = start + 1;
            while (end < ordered.length && ordered[end] == ordered[start]) {
                end++;
            }
            counts.put(ordered[start], (long) (end - start));
            start = end;
        }
        return counts;
    }
}
`,
    },
  ],
  'prep-hash-maps-remove-duplicate-contacts': [
    {
      id: 'email-component-graph-traversal',
      label: 'Email-component graph traversal',
      goFile: 'email-component-graph.go',
      go: `type Contact struct {
	ID     int
	Emails []string
}

func removeDuplicateContacts(contacts []Contact) []Contact {
	byEmail := make(map[string][]int)
	for index, contact := range contacts {
		for _, email := range contact.Emails {
			byEmail[email] = append(byEmail[email], index)
		}
	}
	visited := make([]bool, len(contacts))
	result := make([]Contact, 0)
	for start := range contacts {
		if visited[start] {
			continue
		}
		visited[start] = true
		stack := []int{start}
		representative := start
		for len(stack) > 0 {
			current := stack[len(stack)-1]
			stack = stack[:len(stack)-1]
			if current > representative {
				representative = current
			}
			for _, email := range contacts[current].Emails {
				neighbors := byEmail[email]
				delete(byEmail, email)
				for _, neighbor := range neighbors {
					if !visited[neighbor] {
						visited[neighbor] = true
						stack = append(stack, neighbor)
					}
				}
			}
		}
		result = append(result, contacts[representative])
	}
	return result
}
`,
      python: `from typing import Dict, List

class Contact:
    def __init__(self, id: int, emails: List[str]):
        self.id = id
        self.emails = emails

def remove_duplicate_contacts(contacts: List[Dict]) -> List[Dict]:
    contacts = [
        Contact(
            row["id"] if "id" in row else row["ID"],
            list(row["emails"] if "emails" in row else row["Emails"]),
        )
        for row in contacts
    ]
    by_email: Dict[str, List[int]] = {}
    for index, contact in enumerate(contacts):
        for email in contact.emails:
            by_email.setdefault(email, []).append(index)
    visited = [False] * len(contacts)
    result: List[Contact] = []
    for start in range(len(contacts)):
        if visited[start]:
            continue
        visited[start] = True
        stack = [start]
        representative = start
        while stack:
            current = stack.pop()
            representative = max(representative, current)
            for email in contacts[current].emails:
                for neighbor in by_email.pop(email, []):
                    if not visited[neighbor]:
                        visited[neighbor] = True
                        stack.append(neighbor)
        result.append(contacts[representative])
    return [{"ID": contact.id, "Emails": list(contact.emails)} for contact in result]
`,
      java: `import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

class Solution {
    static class Contact {
        long id;
        List<String> emails;
        Contact(long id, List<String> emails) {
            this.id = id;
            this.emails = emails;
        }
    }

    public List<Contact> removeDuplicateContacts(List<Contact> contacts) {
        Map<String, List<Integer>> byEmail = new HashMap<>();
        for (int index = 0; index < contacts.size(); index++) {
            for (String email : contacts.get(index).emails) {
                byEmail.computeIfAbsent(email, ignored -> new ArrayList<>()).add(index);
            }
        }
        boolean[] visited = new boolean[contacts.size()];
        List<Contact> result = new ArrayList<>();
        for (int start = 0; start < contacts.size(); start++) {
            if (visited[start]) {
                continue;
            }
            visited[start] = true;
            Deque<Integer> stack = new ArrayDeque<>();
            stack.push(start);
            int representative = start;
            while (!stack.isEmpty()) {
                int current = stack.pop();
                representative = Math.max(representative, current);
                for (String email : contacts.get(current).emails) {
                    List<Integer> neighbors = byEmail.remove(email);
                    if (neighbors == null) {
                        continue;
                    }
                    for (int neighbor : neighbors) {
                        if (!visited[neighbor]) {
                            visited[neighbor] = true;
                            stack.push(neighbor);
                        }
                    }
                }
            }
            result.add(contacts.get(representative));
        }
        return result;
    }
}
`,
    },
  ],
};
