import type { AlternativeApproach } from './alternativeApproaches';

export const ARRAY_EXTRA_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-arrays-move-all-zeros-to-end': [
    {
      id: 'stable-buffer-rewrite',
      label: 'Stable buffer rewrite',
      goFile: 'stable-buffer-rewrite.go',
      go: `func moveAllZerosToEnd(nums []int) {
	nonZeros := make([]int, 0, len(nums))
	for _, value := range nums {
		if value != 0 {
			nonZeros = append(nonZeros, value)
		}
	}
	copy(nums, nonZeros)
	for index := len(nonZeros); index < len(nums); index++ {
		nums[index] = 0
	}
}
`,
      python: `from typing import List

def move_all_zeros_to_end(nums: List[int]) -> None:
    non_zeros = [value for value in nums if value != 0]
    nums[:] = non_zeros + [0] * (len(nums) - len(non_zeros))
`,
      java: `class Solution {
    public void moveAllZerosToEnd(long[] nums) {
        long[] reordered = new long[nums.length];
        int write = 0;
        for (long value : nums) {
            if (value != 0) {
                reordered[write++] = value;
            }
        }
        System.arraycopy(reordered, 0, nums, 0, nums.length);
    }
}
`,
    },
  ],
  'prep-arrays-next-permutation': [
    {
      id: 'sort-suffix-after-pivot',
      label: 'Sort suffix after pivot',
      goFile: 'sort-suffix-after-pivot.go',
      go: `import "sort"

func nextPermutation(nums []int) {
	pivot := len(nums) - 2
	for pivot >= 0 && nums[pivot] >= nums[pivot+1] {
		pivot--
	}
	if pivot >= 0 {
		successor := len(nums) - 1
		for nums[successor] <= nums[pivot] {
			successor--
		}
		nums[pivot], nums[successor] = nums[successor], nums[pivot]
	}
	sort.Ints(nums[pivot+1:])
}
`,
      python: `from typing import List

class Solution:
    def nextPermutation(self, nums: List[int]) -> None:
        pivot = len(nums) - 2
        while pivot >= 0 and nums[pivot] >= nums[pivot + 1]:
            pivot -= 1
        if pivot >= 0:
            successor = len(nums) - 1
            while nums[successor] <= nums[pivot]:
                successor -= 1
            nums[pivot], nums[successor] = nums[successor], nums[pivot]
        nums[pivot + 1:] = sorted(nums[pivot + 1:])
`,
      java: `import java.util.Arrays;

class Solution {
    public void nextPermutation(int[] nums) {
        int pivot = nums.length - 2;
        while (pivot >= 0 && nums[pivot] >= nums[pivot + 1]) {
            pivot--;
        }
        if (pivot >= 0) {
            int successor = nums.length - 1;
            while (nums[successor] <= nums[pivot]) {
                successor--;
            }
            int temporary = nums[pivot];
            nums[pivot] = nums[successor];
            nums[successor] = temporary;
        }
        Arrays.sort(nums, pivot + 1, nums.length);
    }
}
`,
    },
  ],
  'prep-arrays-remove-duplicates-in-place': [
    {
      id: 'seen-set-compaction',
      label: 'Seen-set compaction',
      goFile: 'seen-set-compaction.go',
      go: `func removeDuplicatesInPlace(nums []int) int {
	seen := make(map[int]struct{}, len(nums))
	write := 0
	for _, value := range nums {
		if _, found := seen[value]; found {
			continue
		}
		seen[value] = struct{}{}
		nums[write] = value
		write++
	}
	return write
}
`,
      python: `from typing import List

def removeDuplicatesInPlace(nums: List[int]) -> int:
    seen = set()
    write = 0
    for value in nums:
        if value in seen:
            continue
        seen.add(value)
        nums[write] = value
        write += 1
    return write
`,
      java: `import java.util.HashSet;
import java.util.Set;

class Solution {
    public int removeDuplicatesInPlace(long[] nums) {
        Set<Long> seen = new HashSet<>();
        int write = 0;
        for (long value : nums) {
            if (!seen.add(value)) {
                continue;
            }
            nums[write++] = value;
        }
        return write;
    }
}
`,
    },
  ],
  'prep-arrays-trap-most-water': [
    {
      id: 'all-pairs-area-scan',
      label: 'All-pairs area scan',
      goFile: 'all-pairs-area-scan.go',
      go: `func trapMostWater(height []int) int {
	best := 0
	for left := 0; left < len(height); left++ {
		for right := left + 1; right < len(height); right++ {
			wall := height[left]
			if height[right] < wall {
				wall = height[right]
			}
			area := (right - left) * wall
			if area > best {
				best = area
			}
		}
	}
	return best
}
`,
      python: `def trapMostWater(height):
    best = 0
    for left in range(len(height)):
        for right in range(left + 1, len(height)):
            wall = height[left]
            if height[right] < wall:
                wall = height[right]
            area = (right - left) * wall
            if area > best:
                best = area
    return best
`,
      java: `class Solution {
    long trapMostWater(long[] height) {
        long best = 0;
        for (int left = 0; left < height.length; left++) {
            for (int right = left + 1; right < height.length; right++) {
                long area = (long) (right - left) * Math.min(height[left], height[right]);
                best = Math.max(best, area);
            }
        }
        return best;
    }
}
`,
    },
  ],
  'prep-math-convert-integer-to-roman-numeral': [
    {
      id: 'place-value-lookup-table',
      label: 'Place-value lookup table',
      goFile: 'place-value-lookup-table.go',
      go: `import "strings"

func convertIntegerToRomanNumeral(num int) string {
	hundreds := []string{"", "C", "CC", "CCC", "CD", "D", "DC", "DCC", "DCCC", "CM"}
	tens := []string{"", "X", "XX", "XXX", "XL", "L", "LX", "LXX", "LXXX", "XC"}
	ones := []string{"", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"}
	return strings.Repeat("M", num/1000) +
		hundreds[num%1000/100] +
		tens[num%100/10] +
		ones[num%10]
}
`,
      python: `def convert_integer_to_roman_numeral(num: int) -> str:
    hundreds = ("", "C", "CC", "CCC", "CD", "D", "DC", "DCC", "DCCC", "CM")
    tens = ("", "X", "XX", "XXX", "XL", "L", "LX", "LXX", "LXXX", "XC")
    ones = ("", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX")
    return (
        "M" * (num // 1000)
        + hundreds[num % 1000 // 100]
        + tens[num % 100 // 10]
        + ones[num % 10]
    )
`,
      java: `class Solution {
    public String convertIntegerToRomanNumeral(long num) {
        String[] hundreds = {"", "C", "CC", "CCC", "CD", "D", "DC", "DCC", "DCCC", "CM"};
        String[] tens = {"", "X", "XX", "XXX", "XL", "L", "LX", "LXX", "LXXX", "XC"};
        String[] ones = {"", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"};
        StringBuilder roman = new StringBuilder();
        for (long index = 0; index < num / 1000; index++) {
            roman.append('M');
        }
        roman.append(hundreds[(int) (num % 1000 / 100)]);
        roman.append(tens[(int) (num % 100 / 10)]);
        roman.append(ones[(int) (num % 10)]);
        return roman.toString();
    }
}
`,
    },
  ],
  'prep-math-maximum-split-of-positive-even-integers': [
    {
      id: 'triangular-count-construction',
      label: 'Triangular-count construction',
      goFile: 'triangular-count-construction.go',
      go: `import "math"

func maximumEvenSplit(finalSum int64) []int64 {
	if finalSum%2 != 0 || finalSum == 0 {
		return []int64{}
	}
	count := int64((math.Sqrt(float64(1+4*finalSum)) - 1) / 2)
	for (count+1)*(count+2) <= finalSum {
		count++
	}
	for count*(count+1) > finalSum {
		count--
	}
	result := make([]int64, 0, count)
	for index := int64(1); index < count; index++ {
		result = append(result, 2*index)
	}
	result = append(result, finalSum-(count-1)*count)
	return result
}
`,
      python: `from math import isqrt
from typing import List

def maximumEvenSplit(finalSum: int) -> List[int]:
    if finalSum % 2 != 0 or finalSum == 0:
        return []
    count = (isqrt(1 + 4 * finalSum) - 1) // 2
    while (count + 1) * (count + 2) <= finalSum:
        count += 1
    while count * (count + 1) > finalSum:
        count -= 1
    result = [2 * index for index in range(1, count)]
    result.append(finalSum - (count - 1) * count)
    return result
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    public List<Long> maximumEvenSplit(long finalSum) {
        if (finalSum % 2 != 0 || finalSum == 0) {
            return new ArrayList<>();
        }
        long count = (long) ((Math.sqrt(1 + 4.0 * finalSum) - 1) / 2);
        while ((count + 1) * (count + 2) <= finalSum) {
            count++;
        }
        while (count * (count + 1) > finalSum) {
            count--;
        }
        List<Long> result = new ArrayList<>();
        for (long index = 1; index < count; index++) {
            result.add(2 * index);
        }
        result.add(finalSum - (count - 1) * count);
        return result;
    }
}
`,
    },
  ],
  'prep-math-maximum-swap': [
    {
      id: 'exhaustive-single-swap',
      label: 'Exhaustive single swap',
      goFile: 'exhaustive-single-swap.go',
      go: `import "strconv"

func maximumSwap(num int) int {
	digits := []byte(strconv.Itoa(num))
	best := num
	for left := 0; left < len(digits); left++ {
		for right := left + 1; right < len(digits); right++ {
			digits[left], digits[right] = digits[right], digits[left]
			candidate, _ := strconv.Atoi(string(digits))
			if candidate > best {
				best = candidate
			}
			digits[left], digits[right] = digits[right], digits[left]
		}
	}
	return best
}
`,
      python: `def maximumSwap(num: int) -> int:
    digits = list(str(num))
    best = num
    for left in range(len(digits)):
        for right in range(left + 1, len(digits)):
            digits[left], digits[right] = digits[right], digits[left]
            best = max(best, int("".join(digits)))
            digits[left], digits[right] = digits[right], digits[left]
    return best
`,
      java: `class Solution {
    public int maximumSwap(int num) {
        char[] digits = Integer.toString(num).toCharArray();
        int best = num;
        for (int left = 0; left < digits.length; left++) {
            for (int right = left + 1; right < digits.length; right++) {
                swap(digits, left, right);
                best = Math.max(best, Integer.parseInt(new String(digits)));
                swap(digits, left, right);
            }
        }
        return best;
    }

    private void swap(char[] digits, int left, int right) {
        char temporary = digits[left];
        digits[left] = digits[right];
        digits[right] = temporary;
    }
}
`,
    },
  ],
  'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations': [
    {
      id: 'sorted-potential-reductions',
      label: 'Sorted potential reductions',
      goFile: 'sorted-potential-reductions.go',
      go: `import "sort"

func minOperations(nums1 []int, nums2 []int) int {
	if len(nums1) > len(nums2)*6 || len(nums2) > len(nums1)*6 {
		return -1
	}
	sum1, sum2 := 0, 0
	for _, value := range nums1 {
		sum1 += value
	}
	for _, value := range nums2 {
		sum2 += value
	}
	if sum1 > sum2 {
		nums1, nums2 = nums2, nums1
		sum1, sum2 = sum2, sum1
	}
	difference := sum2 - sum1
	changes := make([]int, 0, len(nums1)+len(nums2))
	for _, value := range nums1 {
		changes = append(changes, 6-value)
	}
	for _, value := range nums2 {
		changes = append(changes, value-1)
	}
	sort.Sort(sort.Reverse(sort.IntSlice(changes)))
	operations := 0
	for _, change := range changes {
		if difference <= 0 {
			break
		}
		difference -= change
		operations++
	}
	if difference > 0 {
		return -1
	}
	return operations
}
`,
      python: `from typing import List

def minOperations(nums1: List[int], nums2: List[int]) -> int:
    if len(nums1) > len(nums2) * 6 or len(nums2) > len(nums1) * 6:
        return -1
    sum1, sum2 = sum(nums1), sum(nums2)
    if sum1 > sum2:
        nums1, nums2 = nums2, nums1
        sum1, sum2 = sum2, sum1
    difference = sum2 - sum1
    changes = [6 - value for value in nums1]
    changes.extend(value - 1 for value in nums2)
    changes.sort(reverse=True)
    operations = 0
    for change in changes:
        if difference <= 0:
            break
        difference -= change
        operations += 1
    return operations if difference <= 0 else -1
`,
      java: `import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

class Solution {
    public long minOperations(long[] nums1, long[] nums2) {
        if (nums1.length > nums2.length * 6 || nums2.length > nums1.length * 6) {
            return -1;
        }
        long sum1 = 0;
        long sum2 = 0;
        for (long value : nums1) {
            sum1 += value;
        }
        for (long value : nums2) {
            sum2 += value;
        }
        if (sum1 > sum2) {
            long[] temporary = nums1;
            nums1 = nums2;
            nums2 = temporary;
            long sum = sum1;
            sum1 = sum2;
            sum2 = sum;
        }
        long difference = sum2 - sum1;
        List<Long> changes = new ArrayList<>(nums1.length + nums2.length);
        for (long value : nums1) {
            changes.add(6 - value);
        }
        for (long value : nums2) {
            changes.add(value - 1);
        }
        changes.sort(Collections.reverseOrder());
        long operations = 0;
        for (long change : changes) {
            if (difference <= 0) {
                break;
            }
            difference -= change;
            operations++;
        }
        return difference <= 0 ? operations : -1;
    }
}
`,
    },
  ],
  'prep-sorting-minimum-deletions-to-make-character-frequencies-unique': [
    {
      id: 'descending-frequency-cap',
      label: 'Descending frequency cap',
      goFile: 'descending-frequency-cap.go',
      go: `import "sort"

func minDeletions(s string) int {
	var frequencies [26]int
	for index := 0; index < len(s); index++ {
		frequencies[s[index]-'a']++
	}
	sort.Sort(sort.Reverse(sort.IntSlice(frequencies[:])))
	deletions := 0
	previous := len(s) + 1
	for _, frequency := range frequencies {
		if frequency == 0 {
			break
		}
		allowed := frequency
		if allowed >= previous {
			allowed = previous - 1
		}
		if allowed < 0 {
			allowed = 0
		}
		deletions += frequency - allowed
		previous = allowed
	}
	return deletions
}
`,
      python: `from collections import Counter

def minDeletions(s: str) -> int:
    deletions = 0
    previous = len(s) + 1
    for frequency in sorted(Counter(s).values(), reverse=True):
        allowed = min(frequency, max(0, previous - 1))
        deletions += frequency - allowed
        previous = allowed
    return deletions
`,
      java: `import java.util.Arrays;

class Solution {
    public int minDeletions(String s) {
        int[] frequencies = new int[26];
        for (int index = 0; index < s.length(); index++) {
            frequencies[s.charAt(index) - 'a']++;
        }
        Arrays.sort(frequencies);
        int deletions = 0;
        int previous = s.length() + 1;
        for (int index = frequencies.length - 1; index >= 0 && frequencies[index] > 0; index--) {
            int allowed = Math.min(frequencies[index], Math.max(0, previous - 1));
            deletions += frequencies[index] - allowed;
            previous = allowed;
        }
        return deletions;
    }
}
`,
    },
  ],
  'prep-strings-minimum-time-to-make-rope-colorful': [
    {
      id: 'pairwise-cheaper-removal',
      label: 'Pairwise cheaper removal',
      goFile: 'pairwise-cheaper-removal.go',
      go: `func minCost(colors string, neededTime []int) int {
	if len(colors) == 0 {
		return 0
	}
	cost := 0
	keep := neededTime[0]
	for index := 1; index < len(colors); index++ {
		if colors[index] != colors[index-1] {
			keep = neededTime[index]
			continue
		}
		if neededTime[index] < keep {
			cost += neededTime[index]
		} else {
			cost += keep
			keep = neededTime[index]
		}
	}
	return cost
}
`,
      python: `def minCost(colors, neededTime):
    if not colors:
        return 0
    cost = 0
    keep = neededTime[0]
    for index in range(1, len(colors)):
        if colors[index] != colors[index - 1]:
            keep = neededTime[index]
        elif neededTime[index] < keep:
            cost += neededTime[index]
        else:
            cost += keep
            keep = neededTime[index]
    return cost
`,
      java: `class Solution {
    long minCost(String colors, long[] neededTime) {
        if (colors.isEmpty()) {
            return 0;
        }
        long cost = 0;
        long keep = neededTime[0];
        for (int index = 1; index < colors.length(); index++) {
            if (colors.charAt(index) != colors.charAt(index - 1)) {
                keep = neededTime[index];
            } else if (neededTime[index] < keep) {
                cost += neededTime[index];
            } else {
                cost += keep;
                keep = neededTime[index];
            }
        }
        return cost;
    }
}
`,
    },
  ],
};
