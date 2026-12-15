import { describe, it, expect } from 'vitest';
import { detectLanguage } from '@/store/learn/detectLanguage';

describe('detectLanguage', () => {
  it('detects Go code from package or func signatures', () => {
    const code = `
package main
import "fmt"

func twoSum(nums []int, target int) []int {
    m := make(map[int]int)
    for i, n := range nums {
        if j, ok := m[target-n]; ok {
            return []int{j, i}
        }
        m[n] = i
    }
    return nil
}
`;
    expect(detectLanguage(code)).toBe('go');
  });

  it('detects Python code from def, class, and self keywords', () => {
    const code = `
class Solution:
    def twoSum(self, nums: list[int], target: int) -> list[int]:
        seen = {}
        for i, n in enumerate(nums):
            diff = target - n
            if diff in seen:
                return [seen[diff], i]
            seen[n] = i
        return []
`;
    expect(detectLanguage(code)).toBe('python');
  });

  it('detects Python without class', () => {
    const code = `
def is_palindrome(s: str) -> bool:
    clean = [c.lower() for c in s if c.isalnum()]
    return clean == clean[::-1]
`;
    expect(detectLanguage(code)).toBe('python');
  });

  it('detects TypeScript code with types and interfaces', () => {
    const code = `
interface ListNode {
  val: number;
  next: ListNode | null;
}

function reverseList(head: ListNode | null): ListNode | null {
  let prev: ListNode | null = null;
  let curr = head;
  while (curr !== null) {
    const next = curr.next;
    curr.next = prev;
    prev = curr;
    curr = next;
  }
  return prev;
}
`;
    expect(detectLanguage(code)).toBe('typescript');
  });

  it('detects JavaScript code when without type annotations', () => {
    const code = `
function twoSum(nums, target) {
  const map = new Map();
  for (let i = 0; i < nums.length; i++) {
    const diff = target - nums[i];
    if (map.has(diff)) {
      return [map.get(diff), i];
    }
    map.set(nums[i], i);
  }
  return [];
}
`;
    expect(detectLanguage(code)).toBe('javascript');
  });

  it('detects Java solutions and complete programs', () => {
    const solution = `
class Solution {
    public int[] twoSum(int[] nums, int target) {
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            if (seen.containsKey(target - nums[i])) return new int[] { seen.get(target - nums[i]), i };
            seen.put(nums[i], i);
        }
        return new int[0];
    }
}
`;
    const program = `
public class Main {
    public static void main(String[] args) {
        System.out.println("hi");
    }
}
`;
    expect(detectLanguage(solution)).toBe('java');
    expect(detectLanguage(program)).toBe('java');
  });

  it('tells Java and TypeScript apart on object types, generics and packages', () => {
    expect(
      detectLanguage(`class Solution {
    public ListNode reverseList(ListNode head) {
        return head;
    }
}`),
    ).toBe('java');
    expect(
      detectLanguage(`class Solution {
    public List<List<Integer>> groups(List<Integer> nums) {
        return new ArrayList<>();
    }
}`),
    ).toBe('java');
    expect(detectLanguage('package com.example;\n\nclass Solution {}\n')).toBe('java');
    expect(
      detectLanguage(`function kthLargest(nums: number[], k: number): number {
  const pq = new PriorityQueue<number>((a, b) => a - b);
  return pq.size();
}`),
    ).toBe('typescript');
    expect(
      detectLanguage(`class LRUCache {
  private cache = new Map<number, number>();
  public async load(key: number): Promise<number> {
    return this.cache.get(key) ?? -1;
  }
}`),
    ).toBe('typescript');
  });

  it('defaults empty input to Java', () => {
    expect(detectLanguage('')).toBe('java');
  });
});
