import type { AlternativeApproach } from './alternativeApproaches';

export const ARRAY_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-arrays-find-intersection-of-two-sorted': [
    {
      id: 'frequency-counted-intersection',
      label: 'Frequency-counted intersection',
      goFile: 'frequency-counter.go',
      go: `func findIntersectionOfTwoSorted(a, b []int) []int {
	counts := make(map[int]int, len(b))
	for _, value := range b {
		counts[value]++
	}
	intersection := make([]int, 0)
	for _, value := range a {
		if counts[value] == 0 {
			continue
		}
		intersection = append(intersection, value)
		counts[value]--
	}
	return intersection
}
`,
      python: `from collections import Counter
from typing import List

def find_intersection_of_two_sorted(a: List[int], b: List[int]) -> List[int]:
    counts = Counter(b)
    intersection: List[int] = []
    for value in a:
        if counts[value] == 0:
            continue
        intersection.append(value)
        counts[value] -= 1
    return intersection
`,
      java: `import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

class Solution {
    long[] findIntersectionOfTwoSorted(long[] a, long[] b) {
        Map<Long, Integer> counts = new HashMap<>();
        for (long value : b) {
            counts.put(value, counts.getOrDefault(value, 0) + 1);
        }
        List<Long> intersection = new ArrayList<>();
        for (long value : a) {
            int count = counts.getOrDefault(value, 0);
            if (count == 0) {
                continue;
            }
            intersection.add(value);
            counts.put(value, count - 1);
        }
        long[] result = new long[intersection.size()];
        for (int index = 0; index < intersection.size(); index++) {
            result[index] = intersection.get(index);
        }
        return result;
    }
}
`,
    },
  ],
  'prep-arrays-max-product-of-subarray': [
    {
      id: 'brute-force-subarray-products',
      label: 'Brute-force subarray products',
      goFile: 'brute-force.go',
      go: `func maxProductOfSubarray(nums []int) int {
	if len(nums) == 0 {
		return 0
	}
	best := nums[0]
	for start := 0; start < len(nums); start++ {
		product := 1
		for end := start; end < len(nums); end++ {
			product *= nums[end]
			if product > best {
				best = product
			}
		}
	}
	return best
}
`,
      python: `def max_product_of_subarray(nums: list[int]) -> int:
    if not nums:
        return 0
    best = nums[0]
    for start in range(len(nums)):
        product = 1
        for end in range(start, len(nums)):
            product *= nums[end]
            if product > best:
                best = product
    return best
`,
      java: `class Solution {
    int maxProductOfSubarray(int[] nums) {
        if (nums.length == 0) {
            return 0;
        }
        int best = nums[0];
        for (int start = 0; start < nums.length; start++) {
            int product = 1;
            for (int end = start; end < nums.length; end++) {
                product *= nums[end];
                if (product > best) {
                    best = product;
                }
            }
        }
        return best;
    }
}
`,
    },
  ],
  'prep-arrays-max-sum-of-subarray-size-k': [
    {
      id: 'brute-force-windows',
      label: 'Brute-force windows',
      goFile: 'brute-force.go',
      go: `func maxSumOfSubarraySizeK(nums []int, k int) int {
	if len(nums) < k {
		return 0
	}
	best := 0
	for start := 0; start+k <= len(nums); start++ {
		sum := 0
		for index := start; index < start+k; index++ {
			sum += nums[index]
		}
		if start == 0 || sum > best {
			best = sum
		}
	}
	return best
}
`,
      python: `from typing import List

def max_sum_of_subarray_size_k(nums: List[int], k: int) -> int:
    if len(nums) < k:
        return 0
    best = 0
    for start in range(len(nums) - k + 1):
        window_sum = 0
        for index in range(start, start + k):
            window_sum += nums[index]
        if start == 0 or window_sum > best:
            best = window_sum
    return best
`,
      java: `class Solution {
    long maxSumOfSubarraySizeK(long[] nums, int k) {
        if (nums.length < k) {
            return 0;
        }
        long best = 0;
        for (int start = 0; start + k <= nums.length; start++) {
            long sum = 0;
            for (int index = start; index < start + k; index++) {
                sum += nums[index];
            }
            if (start == 0 || sum > best) {
                best = sum;
            }
        }
        return best;
    }
}
`,
    },
  ],
  'prep-arrays-reverse-array': [
    {
      id: 'extra-buffer-copy',
      label: 'Extra-buffer copy',
      goFile: 'extra-buffer.go',
      go: `func reverseArray(nums []int) {
	reversed := make([]int, len(nums))
	for index, value := range nums {
		reversed[len(nums)-1-index] = value
	}
	copy(nums, reversed)
}
`,
      python: `from typing import List

def reverseArray(nums: List[int]) -> None:
    reversed_nums = [0] * len(nums)
    for index, value in enumerate(nums):
        reversed_nums[len(nums) - 1 - index] = value
    nums[:] = reversed_nums
`,
      java: `class Solution {
    void reverseArray(long[] nums) {
        long[] reversed = new long[nums.length];
        for (int index = 0; index < nums.length; index++) {
            reversed[nums.length - 1 - index] = nums[index];
        }
        System.arraycopy(reversed, 0, nums, 0, nums.length);
    }
}
`,
    },
  ],
  'prep-arrays-self-exclude-product': [
    {
      id: 'division-with-zero-count',
      label: 'Division with zero count (not allowed here)',
      goFile: 'division.go',
      go: `func selfExcludeProduct(nums []int) []int {
	zeroCount := 0
	product := 1
	for _, value := range nums {
		if value == 0 {
			zeroCount++
			continue
		}
		product *= value
	}
	result := make([]int, len(nums))
	if zeroCount > 1 {
		return result
	}
	for index, value := range nums {
		if zeroCount == 1 {
			if value == 0 {
				result[index] = product
			}
			continue
		}
		result[index] = product / value
	}
	return result
}
`,
      python: `from typing import List

def self_exclude_product(nums: List[int]) -> List[int]:
    zero_count = 0
    product = 1
    for value in nums:
        if value == 0:
            zero_count += 1
            continue
        product *= value
    result = [0] * len(nums)
    if zero_count > 1:
        return result
    for index, value in enumerate(nums):
        if zero_count == 1:
            if value == 0:
                result[index] = product
            continue
        result[index] = product // value
    return result
`,
      java: `class Solution {
    long[] selfExcludeProduct(long[] nums) {
        int zeroCount = 0;
        long product = 1;
        for (long value : nums) {
            if (value == 0) {
                zeroCount++;
                continue;
            }
            product *= value;
        }
        long[] result = new long[nums.length];
        if (zeroCount > 1) {
            return result;
        }
        for (int index = 0; index < nums.length; index++) {
            if (zeroCount == 1) {
                if (nums[index] == 0) {
                    result[index] = product;
                }
                continue;
            }
            result[index] = product / nums[index];
        }
        return result;
    }
}
`,
    },
  ],
  'prep-arrays-two-sum': [
    {
      id: 'brute-force-pairs',
      label: 'Brute-force pairs',
      goFile: 'brute-force.go',
      go: `func twoSum(nums []int, target int) []int {
	for left := 0; left < len(nums); left++ {
		for right := left + 1; right < len(nums); right++ {
			if nums[left]+nums[right] == target {
				return []int{left, right}
			}
		}
	}
	return nil
}
`,
      python: `from typing import List, Optional

def two_sum(nums: List[int], target: int) -> Optional[List[int]]:
    for left in range(len(nums)):
        for right in range(left + 1, len(nums)):
            if nums[left] + nums[right] == target:
                return [left, right]
    return None
`,
      java: `class Solution {
    long[] twoSum(long[] nums, long target) {
        for (int left = 0; left < nums.length; left++) {
            for (int right = left + 1; right < nums.length; right++) {
                if (nums[left] + nums[right] == target) {
                    return new long[] {left, right};
                }
            }
        }
        return null;
    }
}
`,
    },
  ],
};
