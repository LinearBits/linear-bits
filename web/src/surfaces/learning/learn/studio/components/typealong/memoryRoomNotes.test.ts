import { describe, expect, it } from 'vitest';
import { memoryRoomNotes } from './memoryRoomNotes';

const cues = (itemId: string, source: string) =>
  [...memoryRoomNotes(itemId, source).values()].map((note) => note.cue);

describe('sorted Two Sum memory room cues', () => {
  it('maps the Go and Java two-pointer branches to opposing jaws and one-based return', () => {
    const go = `lo, hi := 0, len(numbers)-1
for lo < hi {
  sum := numbers[lo] + numbers[hi]
  case sum == target:
    return []int{lo + 1, hi + 1}
  case sum < target:
    lo++
  default:
    hi--
}`;
    expect(cues('two-sum-sorted', go)).toEqual([
      'sorted-start',
      'sorted-window',
      'sorted-weigh',
      'sorted-match',
      'sorted-return',
      'sorted-light',
      'sorted-heavy',
    ]);

    const java = `int low = 0, high = numbers.length - 1;
while (low < high) {
  int sum = numbers[low] + numbers[high];
  if (sum == target) return new int[]{low + 1, high + 1};
  if (sum < target) low++;
  else high--;
}`;
    expect(cues('two-sum-sorted', java)).toEqual([
      'sorted-start',
      'sorted-window',
      'sorted-weigh',
      'sorted-return',
      'sorted-light',
      'sorted-heavy',
    ]);

    const python = `low, high = 0, len(numbers) - 1
while low < high:
    total = numbers[low] + numbers[high]
    if total == target:
        return [low + 1, high + 1]
    if total < target:
        low += 1
    else:
        high -= 1`;
    expect(cues('two-sum-sorted', python)).toEqual([
      'sorted-start',
      'sorted-window',
      'sorted-weigh',
      'sorted-match',
      'sorted-return',
      'sorted-light',
      'sorted-heavy',
    ]);
  });

  it('maps both binary-search languages to fixed jar, halving, and found pair', () => {
    const go = `for left, value := range numbers {
  complement := target - value
  low, high := left+1, len(numbers)
  for low < high {
    middle := low + (high-low)/2
    if numbers[middle] < complement {
      low = middle + 1
    } else {
      high = middle
    }
  }
  if low < len(numbers) && numbers[low] == complement {
    return []int{left + 1, low + 1}
  }
}`;
    const java = `for (int left = 0; left < numbers.length; left++) {
  int complement = target - numbers[left];
  int low = left + 1;
  int high = numbers.length;
  while (low < high) {
    int middle = low + (high - low) / 2;
    if (numbers[middle] < complement) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  if (low < numbers.length && numbers[low] == complement) {
    return new int[] {left + 1, low + 1};
  }
}`;
    const expected = [
      'sorted-fixed',
      'sorted-needed',
      'sorted-range',
      'sorted-midpoint',
      'sorted-lower-half',
      'sorted-upper-half',
      'sorted-found',
      'sorted-return',
    ];
    expect(cues('two-sum-sorted', go)).toEqual(expected);
    expect(cues('two-sum-sorted', java)).toEqual(expected);
    const python = `for left, value in enumerate(numbers):
    complement = target - value
    low, high = left + 1, len(numbers)
    while low < high:
        middle = low + (high - low) // 2
        if numbers[middle] < complement:
            low = middle + 1
        else:
            high = middle
    if low < len(numbers) and numbers[low] == complement:
        return [left + 1, low + 1]`;
    expect(cues('two-sum-sorted', python)).toEqual(expected);
  });
});

describe('3Sum memory room cues', () => {
  it('maps the Go pivot, pair sweep, branch directions, and duplicate stop', () => {
    const go = `sort.Ints(nums)
for i := 0; i < n-2; i++ {
  if i > 0 && nums[i] == nums[i-1] {
    continue
  }
  l, r := i+1, n-1
  for l < r {
    sum := nums[i] + nums[l] + nums[r]
    if sum == 0 {
      res = append(res, []int{nums[i], nums[l], nums[r]})
      l++
      r--
      for l < r && nums[l] == nums[l-1] {
        l++
      }
      for l < r && nums[r] == nums[r+1] {
        r--
      }
    } else if sum < 0 {
      l++
    } else {
      r--
    }
  }
}
return res`;
    expect(cues('three-sum-core', go)).toEqual([
      'three-sort',
      'three-pivot',
      'three-pivot-skip',
      'three-jaws',
      'three-sweep',
      'three-balance',
      'three-match',
      'three-values',
      'three-advance',
      'three-pointer-skip',
      'three-pointer-skip',
      'three-light',
      'three-heavy',
      'three-result',
    ]);
  });

  it('recognizes the Java and Python implicit match branch', () => {
    const java = `Arrays.sort(nums);
for (int i = 0; i < nums.length; i++) {
  if (i > 0 && nums[i] == nums[i - 1]) continue;
  int low = i + 1, high = nums.length - 1;
  while (low < high) {
    int sum = nums[i] + nums[low] + nums[high];
    if (sum < 0) low++;
    else if (sum > 0) high--;
    else {
      result.add(List.of(nums[i], nums[low++], nums[high--]));
      while (low < high && nums[low] == nums[low - 1]) low++;
    }
  }
}
return result;`;
    const python = `nums.sort()
for index, value in enumerate(nums):
    if index and value == nums[index - 1]:
        continue
    low, high = index + 1, len(nums) - 1
    while low < high:
        total = value + nums[low] + nums[high]
        if total < 0:
            low += 1
        elif total > 0:
            high -= 1
        else:
            result.append([value, nums[low], nums[high]])
            low += 1
            high -= 1
            while low < high and nums[low] == nums[low - 1]:
                low += 1
return result`;
    expect(cues('three-sum-core', java)).toEqual([
      'three-sort',
      'three-pivot',
      'three-pivot-skip',
      'three-jaws',
      'three-sweep',
      'three-balance',
      'three-light',
      'three-heavy',
      'three-match',
      'three-values',
      'three-pointer-skip',
      'three-result',
    ]);
    expect(cues('three-sum-core', python)).toEqual([
      'three-sort',
      'three-pivot',
      'three-pivot-skip',
      'three-jaws',
      'three-sweep',
      'three-balance',
      'three-light',
      'three-heavy',
      'three-match',
      'three-values',
      'three-advance',
      'three-pointer-skip',
      'three-result',
    ]);
  });

  it('keeps the hash-set alternate in its own previous-value alcove', () => {
    const go = `sort.Ints(nums)
found := make(map[[3]int]bool)
for first := 0; first < len(nums); first++ {
  if first > 0 && nums[first] == nums[first-1] { continue }
  previous := make(map[int]bool)
  for third := first + 1; third < len(nums); third++ {
    second := -nums[first] - nums[third]
    if previous[second] {
      triple := [3]int{nums[first], second, nums[third]}
      if !found[triple] {
        result = append(result, []int{triple[0], triple[1], triple[2]})
      }
    }
    previous[nums[third]] = true
  }
}
sort.Slice(result, func(left int, right int) bool { return false })
return result`;
    const python = `nums.sort()
found = set()
for first, value in enumerate(nums):
    if first and value == nums[first - 1]: continue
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
return result`;
    const java = `Arrays.sort(nums);
Set<List<Integer>> found = new HashSet<>();
for (int first = 0; first < nums.length; first++) {
    if (first > 0 && nums[first] == nums[first - 1]) continue;
    Set<Integer> previous = new HashSet<>();
    for (int third = first + 1; third < nums.length; third++) {
        int second = -nums[first] - nums[third];
        if (previous.contains(second)) {
            List<Integer> triple = List.of(nums[first], second, nums[third]);
            if (found.add(triple)) result.add(triple);
        }
        previous.add(nums[third]);
    }
}
result.sort((left, right) -> 0);
return result;`;
    const common = [
      'three-sort',
      'three-unique',
      'three-pivot',
      'three-pivot-skip',
      'three-seen',
      'three-third',
      'three-needed',
      'three-lookup',
      'three-values',
      'three-unique',
    ];
    expect(cues('three-sum-core', go)).toEqual([
      ...common,
      'three-values',
      'three-seen',
      'three-result-sort',
      'three-result',
    ]);
    expect(cues('three-sum-core', python)).toEqual([
      ...common,
      'three-values',
      'three-seen',
      'three-result-sort',
      'three-result',
    ]);
    expect(cues('three-sum-core', java)).toEqual([
      ...common,
      'three-seen',
      'three-result-sort',
      'three-result',
    ]);
    expect(cues('unrelated-problem', java)).toEqual([]);
  });
});
