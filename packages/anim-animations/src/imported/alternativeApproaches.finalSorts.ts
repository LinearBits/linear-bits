import type { AlternativeApproach } from './alternativeApproaches';

export const FINAL_SORT_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'bubble-sort': [
    {
      id: 'cocktail-shaker-passes',
      label: 'Cocktail shaker passes',
      goFile: 'cocktail-shaker-passes.go',
      go: `func bubbleSort(nums []int) {
	left, right := 0, len(nums)-1
	for left < right {
		swapped := false
		for index := left; index < right; index++ {
			if nums[index] > nums[index+1] {
				nums[index], nums[index+1] = nums[index+1], nums[index]
				swapped = true
			}
		}
		right--
		for index := right; index > left; index-- {
			if nums[index-1] > nums[index] {
				nums[index-1], nums[index] = nums[index], nums[index-1]
				swapped = true
			}
		}
		left++
		if !swapped {
			return
		}
	}
}
`,
      python: `def bubble_sort(nums: list[int]) -> None:
    left, right = 0, len(nums) - 1
    while left < right:
        swapped = False
        for index in range(left, right):
            if nums[index] > nums[index + 1]:
                nums[index], nums[index + 1] = nums[index + 1], nums[index]
                swapped = True
        right -= 1
        for index in range(right, left, -1):
            if nums[index - 1] > nums[index]:
                nums[index - 1], nums[index] = nums[index], nums[index - 1]
                swapped = True
        left += 1
        if not swapped:
            return
`,
      java: `class Solution {
    public void bubbleSort(int[] nums) {
        int left = 0;
        int right = nums.length - 1;
        while (left < right) {
            boolean swapped = false;
            for (int index = left; index < right; index++) {
                if (nums[index] > nums[index + 1]) {
                    int value = nums[index];
                    nums[index] = nums[index + 1];
                    nums[index + 1] = value;
                    swapped = true;
                }
            }
            right--;
            for (int index = right; index > left; index--) {
                if (nums[index - 1] > nums[index]) {
                    int value = nums[index - 1];
                    nums[index - 1] = nums[index];
                    nums[index] = value;
                    swapped = true;
                }
            }
            left++;
            if (!swapped) {
                return;
            }
        }
    }
}
`,
    },
  ],
  'selection-sort': [
    {
      id: 'bidirectional-min-max-selection',
      label: 'Bidirectional min-max selection',
      goFile: 'bidirectional-min-max-selection.go',
      go: `func selectionSort(nums []int) {
	for left, right := 0, len(nums)-1; left < right; left, right = left+1, right-1 {
		minimum, maximum := left, left
		for index := left + 1; index <= right; index++ {
			if nums[index] < nums[minimum] {
				minimum = index
			}
			if nums[index] > nums[maximum] {
				maximum = index
			}
		}
		nums[left], nums[minimum] = nums[minimum], nums[left]
		if maximum == left {
			maximum = minimum
		}
		nums[right], nums[maximum] = nums[maximum], nums[right]
	}
}
`,
      python: `def selection_sort(nums: list[int]) -> None:
    left, right = 0, len(nums) - 1
    while left < right:
        minimum = maximum = left
        for index in range(left + 1, right + 1):
            if nums[index] < nums[minimum]:
                minimum = index
            if nums[index] > nums[maximum]:
                maximum = index
        nums[left], nums[minimum] = nums[minimum], nums[left]
        if maximum == left:
            maximum = minimum
        nums[right], nums[maximum] = nums[maximum], nums[right]
        left += 1
        right -= 1
`,
      java: `class Solution {
    public void selectionSort(int[] nums) {
        for (int left = 0, right = nums.length - 1; left < right; left++, right--) {
            int minimum = left;
            int maximum = left;
            for (int index = left + 1; index <= right; index++) {
                if (nums[index] < nums[minimum]) {
                    minimum = index;
                }
                if (nums[index] > nums[maximum]) {
                    maximum = index;
                }
            }
            int value = nums[left];
            nums[left] = nums[minimum];
            nums[minimum] = value;
            if (maximum == left) {
                maximum = minimum;
            }
            value = nums[right];
            nums[right] = nums[maximum];
            nums[maximum] = value;
        }
    }
}
`,
    },
  ],
  'insertion-sort': [
    {
      id: 'binary-position-insertion',
      label: 'Binary-position insertion',
      goFile: 'binary-position-insertion.go',
      go: `func insertionSort(nums []int) {
	for index := 1; index < len(nums); index++ {
		value := nums[index]
		left, right := 0, index
		for left < right {
			middle := left + (right-left)/2
			if nums[middle] <= value {
				left = middle + 1
			} else {
				right = middle
			}
		}
		copy(nums[left+1:index+1], nums[left:index])
		nums[left] = value
	}
}
`,
      python: `def insertion_sort(nums: list[int]) -> None:
    for index in range(1, len(nums)):
        value = nums[index]
        left, right = 0, index
        while left < right:
            middle = left + (right - left) // 2
            if nums[middle] <= value:
                left = middle + 1
            else:
                right = middle
        nums[left + 1 : index + 1] = nums[left:index]
        nums[left] = value
`,
      java: `class Solution {
    public void insertionSort(int[] nums) {
        for (int index = 1; index < nums.length; index++) {
            int value = nums[index];
            int left = 0;
            int right = index;
            while (left < right) {
                int middle = left + (right - left) / 2;
                if (nums[middle] <= value) {
                    left = middle + 1;
                } else {
                    right = middle;
                }
            }
            System.arraycopy(nums, left, nums, left + 1, index - left);
            nums[left] = value;
        }
    }
}
`,
    },
  ],
  'quick-sort': [
    {
      id: 'three-way-middle-pivot',
      label: 'Three-way middle-pivot partition',
      goFile: 'three-way-middle-pivot.go',
      go: `func quickSort(nums []int) {
	var sortRange func(int, int)
	sortRange = func(left int, right int) {
		if left >= right {
			return
		}
		pivot := nums[left+(right-left)/2]
		less, scan, greater := left, left, right
		for scan <= greater {
			if nums[scan] < pivot {
				nums[less], nums[scan] = nums[scan], nums[less]
				less++
				scan++
			} else if nums[scan] > pivot {
				nums[scan], nums[greater] = nums[greater], nums[scan]
				greater--
			} else {
				scan++
			}
		}
		sortRange(left, less-1)
		sortRange(greater+1, right)
	}
	sortRange(0, len(nums)-1)
}
`,
      python: `def quick_sort(nums: list[int]) -> None:
    def sort_range(left: int, right: int) -> None:
        if left >= right:
            return
        pivot = nums[left + (right - left) // 2]
        less = scan = left
        greater = right
        while scan <= greater:
            if nums[scan] < pivot:
                nums[less], nums[scan] = nums[scan], nums[less]
                less += 1
                scan += 1
            elif nums[scan] > pivot:
                nums[scan], nums[greater] = nums[greater], nums[scan]
                greater -= 1
            else:
                scan += 1
        sort_range(left, less - 1)
        sort_range(greater + 1, right)
    sort_range(0, len(nums) - 1)
`,
      java: `class Solution {
    public void quickSort(int[] nums) {
        sortRange(nums, 0, nums.length - 1);
    }

    private void sortRange(int[] nums, int left, int right) {
        if (left >= right) {
            return;
        }
        int pivot = nums[left + (right - left) / 2];
        int less = left;
        int scan = left;
        int greater = right;
        while (scan <= greater) {
            if (nums[scan] < pivot) {
                swap(nums, less++, scan++);
            } else if (nums[scan] > pivot) {
                swap(nums, scan, greater--);
            } else {
                scan++;
            }
        }
        sortRange(nums, left, less - 1);
        sortRange(nums, greater + 1, right);
    }

    private void swap(int[] nums, int left, int right) {
        int value = nums[left];
        nums[left] = nums[right];
        nums[right] = value;
    }
}
`,
    },
  ],
  'merge-sort': [
    {
      id: 'top-down-shared-buffer',
      label: 'Top-down shared-buffer merge',
      goFile: 'top-down-shared-buffer.go',
      go: `func mergeSort(nums []int) {
	buffer := make([]int, len(nums))
	var sortRange func(int, int)
	sortRange = func(start int, end int) {
		if end-start <= 1 {
			return
		}
		middle := start + (end-start)/2
		sortRange(start, middle)
		sortRange(middle, end)
		left, right, write := start, middle, start
		for left < middle && right < end {
			if nums[left] <= nums[right] {
				buffer[write] = nums[left]
				left++
			} else {
				buffer[write] = nums[right]
				right++
			}
			write++
		}
		for left < middle {
			buffer[write] = nums[left]
			left++
			write++
		}
		for right < end {
			buffer[write] = nums[right]
			right++
			write++
		}
		copy(nums[start:end], buffer[start:end])
	}
	sortRange(0, len(nums))
}
`,
      python: `def merge_sort(nums: list[int]) -> None:
    buffer = [0] * len(nums)

    def sort_range(start: int, end: int) -> None:
        if end - start <= 1:
            return
        middle = start + (end - start) // 2
        sort_range(start, middle)
        sort_range(middle, end)
        left = start
        right = middle
        write = start
        while left < middle and right < end:
            if nums[left] <= nums[right]:
                buffer[write] = nums[left]
                left += 1
            else:
                buffer[write] = nums[right]
                right += 1
            write += 1
        while left < middle:
            buffer[write] = nums[left]
            left += 1
            write += 1
        while right < end:
            buffer[write] = nums[right]
            right += 1
            write += 1
        nums[start:end] = buffer[start:end]
    sort_range(0, len(nums))
`,
      java: `class Solution {
    public void mergeSort(int[] nums) {
        int[] buffer = new int[nums.length];
        sortRange(nums, buffer, 0, nums.length);
    }

    private void sortRange(int[] nums, int[] buffer, int start, int end) {
        if (end - start <= 1) {
            return;
        }
        int middle = start + (end - start) / 2;
        sortRange(nums, buffer, start, middle);
        sortRange(nums, buffer, middle, end);
        int left = start;
        int right = middle;
        int write = start;
        while (left < middle && right < end) {
            if (nums[left] <= nums[right]) {
                buffer[write++] = nums[left++];
            } else {
                buffer[write++] = nums[right++];
            }
        }
        while (left < middle) {
            buffer[write++] = nums[left++];
        }
        while (right < end) {
            buffer[write++] = nums[right++];
        }
        System.arraycopy(buffer, start, nums, start, end - start);
    }
}
`,
    },
  ],
};
