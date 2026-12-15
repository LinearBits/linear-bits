import type { AlternativeApproach } from './alternativeApproaches';

export const GREEDY_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-math-count-set-bits-in-number': [
    {
      id: 'bit-by-bit-shift',
      label: 'Bit-by-bit shift',
      goFile: 'bit-shift.go',
      go: `func countSetBitsInNumber(n int) int {
\tvalue := uint(n)
\tcount := 0
\tfor value != 0 {
\t\tcount += int(value & 1)
\t\tvalue >>= 1
\t}
\treturn count
}`,
      python: `MASK64 = 0xFFFFFFFFFFFFFFFF

def count_set_bits_in_number(n: int) -> int:
    value = n & MASK64
    count = 0
    while value != 0:
        count += value & 1
        value >>= 1
    return count`,
      java: `class Solution {
    public int countSetBitsInNumber(long n) {
        long value = n;
        int count = 0;
        while (value != 0) {
            count += (int) (value & 1L);
            value >>>= 1;
        }
        return count;
    }
}`,
    },
  ],
  'prep-arrays-trap-rain-water': [
    {
      id: 'prefix-suffix-maxima',
      label: 'Prefix/suffix maxima',
      goFile: 'prefix-suffix.go',
      go: `func trapRainWater(height []int) int {
\tn := len(height)
\tif n == 0 {
\t\treturn 0
\t}
\tleftMax := make([]int, n)
\trightMax := make([]int, n)
\tleftMax[0] = height[0]
\tfor index := 1; index < n; index++ {
\t\tleftMax[index] = leftMax[index-1]
\t\tif height[index] > leftMax[index] {
\t\t\tleftMax[index] = height[index]
\t\t}
\t}
\trightMax[n-1] = height[n-1]
\tfor index := n - 2; index >= 0; index-- {
\t\trightMax[index] = rightMax[index+1]
\t\tif height[index] > rightMax[index] {
\t\t\trightMax[index] = height[index]
\t\t}
\t}
\twater := 0
\tfor index, value := range height {
\t\tboundary := leftMax[index]
\t\tif rightMax[index] < boundary {
\t\t\tboundary = rightMax[index]
\t\t}
\t\twater += boundary - value
\t}
\treturn water
}`,
      python: `from typing import List

def trapRainWater(height: List[int]) -> int:
    n = len(height)
    if n == 0:
        return 0
    left_max = [0] * n
    right_max = [0] * n
    left_max[0] = height[0]
    for index in range(1, n):
        left_max[index] = max(left_max[index - 1], height[index])
    right_max[n - 1] = height[n - 1]
    for index in range(n - 2, -1, -1):
        right_max[index] = max(right_max[index + 1], height[index])
    water = 0
    for index, value in enumerate(height):
        water += min(left_max[index], right_max[index]) - value
    return water`,
      java: `class Solution {
    long trapRainWater(int[] height) {
        int n = height.length;
        if (n == 0) {
            return 0;
        }
        int[] leftMax = new int[n];
        int[] rightMax = new int[n];
        leftMax[0] = height[0];
        for (int index = 1; index < n; index++) {
            leftMax[index] = Math.max(leftMax[index - 1], height[index]);
        }
        rightMax[n - 1] = height[n - 1];
        for (int index = n - 2; index >= 0; index--) {
            rightMax[index] = Math.max(rightMax[index + 1], height[index]);
        }
        long water = 0;
        for (int index = 0; index < n; index++) {
            water += Math.min(leftMax[index], rightMax[index]) - height[index];
        }
        return water;
    }
}`,
    },
  ],
  'prep-math-find-missing-number': [
    {
      id: 'arithmetic-series',
      label: 'Arithmetic series',
      goFile: 'arithmetic-series.go',
      go: `func findMissingNumber(nums []int) int {
\tn := len(nums)
\texpected := n * (n + 1) / 2
\tactual := 0
\tfor _, value := range nums {
\t\tactual += value
\t}
\treturn expected - actual
}`,
      python: `from typing import List

def find_missing_number(nums: List[int]) -> int:
    n = len(nums)
    expected = n * (n + 1) // 2
    actual = sum(nums)
    return expected - actual`,
      java: `class Solution {
    long findMissingNumber(long[] nums) {
        long n = nums.length;
        long expected = n * (n + 1) / 2;
        long actual = 0;
        for (long value : nums) {
            actual += value;
        }
        return expected - actual;
    }
}`,
    },
  ],
  'prep-math-find-single-number': [
    {
      id: 'frequency-counting',
      label: 'Frequency counting',
      goFile: 'frequency-map.go',
      go: `func findSingleNumber(nums []int) int {
\tfrequencies := map[int]int{}
\tfor _, value := range nums {
\t\tfrequencies[value]++
\t}
\tfor value, count := range frequencies {
\t\tif count == 1 {
\t\t\treturn value
\t\t}
\t}
\treturn 0
}`,
      python: `def find_single_number(nums):
    frequencies = {}
    for value in nums:
        frequencies[value] = frequencies.get(value, 0) + 1
    for value, count in frequencies.items():
        if count == 1:
            return value
    return 0`,
      java: `import java.util.*;

class Solution {
    long findSingleNumber(long[] nums) {
        Map<Long, Integer> frequencies = new HashMap<>();
        for (long value : nums) {
            frequencies.put(value, frequencies.getOrDefault(value, 0) + 1);
        }
        for (Map.Entry<Long, Integer> entry : frequencies.entrySet()) {
            if (entry.getValue() == 1) {
                return entry.getKey();
            }
        }
        return 0;
    }
}`,
    },
  ],
  'prep-math-hamming-distance': [
    {
      id: 'bit-by-bit-shift',
      label: 'Bit-by-bit shift',
      goFile: 'bit-shift.go',
      go: `func hammingDistance(x int, y int) int {
\txor := uint(x ^ y)
\tcount := 0
\tfor xor != 0 {
\t\tcount += int(xor & 1)
\t\txor >>= 1
\t}
\treturn count
}`,
      python: `MASK64 = (1 << 64) - 1

def hammingDistance(x: int, y: int) -> int:
    xor = (x ^ y) & MASK64
    count = 0
    while xor != 0:
        count += xor & 1
        xor >>= 1
    return count`,
      java: `class Solution {
    public long hammingDistance(long x, long y) {
        long xor = x ^ y;
        long count = 0;
        while (xor != 0) {
            count += xor & 1L;
            xor >>>= 1;
        }
        return count;
    }
}`,
    },
  ],
  'prep-math-power-two': [
    {
      id: 'repeated-halving',
      label: 'Repeated halving',
      goFile: 'repeated-halving.go',
      go: `func powerTwo(n int) bool {
\tif n <= 0 {
\t\treturn false
\t}
\tfor n > 1 {
\t\tif n%2 != 0 {
\t\t\treturn false
\t\t}
\t\tn /= 2
\t}
\treturn true
}`,
      python: `def power_two(n):
    if n <= 0:
        return False
    while n > 1:
        if n % 2 != 0:
            return False
        n //= 2
    return True`,
      java: `class Solution {
    boolean powerTwo(long n) {
        if (n <= 0) {
            return false;
        }
        while (n > 1) {
            if (n % 2 != 0) {
                return false;
            }
            n /= 2;
        }
        return true;
    }
}`,
    },
  ],
};
