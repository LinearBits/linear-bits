import { describe, expect, it } from 'vitest';
import {
  checkLanguageSteps,
  DEPTH_ROOM_STEP_SHARD_COUNT,
  depthRoomStepShard,
  matchLinesInOrder,
} from './languageStepCheck';

const JAVA = `class Solution {
    int[] twoSum(int[] numbers, int target) {
        int low = 0, high = numbers.length - 1;
        while (low < high) {
            int sum = numbers[low] + numbers[high];
            if (sum == target) return new int[]{low + 1, high + 1};
            if (sum < target) {
                low++;
            } else {
                high--;
            }
        }
        return null;
    }
}`;

const PYTHON = `def two_sum(numbers, target):
    low, high = 0, len(numbers) - 1
    while low < high:
        total = numbers[low] + numbers[high]
        if total == target:
            return [low + 1, high + 1]
        if total < target:
            low += 1
        else:
            high -= 1
    return None`;

const rules = (snippets: string[], reference: string, language: 'java' | 'python') =>
  checkLanguageSteps(snippets, reference, language).map((issue) => issue.rule);

describe('checkLanguageSteps', () => {
  it('passes slices of the reference, including a slice that ends inside its loop', () => {
    expect(
      checkLanguageSteps(
        [
          'int low = 0, high = numbers.length - 1;\nwhile (low < high) {\n    int sum = numbers[low] + numbers[high];',
          'if (sum < target) {\n    low++;\n} else {\n    high--;\n}',
          'return null;',
        ],
        JAVA,
        'java',
      ),
    ).toEqual([]);
    expect(
      checkLanguageSteps(
        [
          'low, high = 0, len(numbers) - 1\nwhile low < high:',
          'total = numbers[low] + numbers[high]\nif total == target:\n    return [low + 1, high + 1]',
          'if total < target:\n    low += 1\nelse:\n    high -= 1',
        ],
        PYTHON,
        'python',
      ),
    ).toEqual([]);
  });

  it('ignores whitespace differences but not reordering or invented lines', () => {
    expect(matchLinesInOrder(['int   low = 0,  high = numbers.length - 1;'], JAVA)).toEqual([2]);
    expect(
      rules(['return null;\nint low = 0, high = numbers.length - 1;'], JAVA, 'java'),
    ).toContain('order');
    expect(rules(['int sum = low + high;'], JAVA, 'java')).toEqual(['order']);
  });

  it('rejects a step that repeats another, or shows a line more often than the reference has it', () => {
    expect(rules(['return null;', 'return null;'], JAVA, 'java')).toEqual([
      'duplicate',
      'duplicate',
    ]);
    expect(rules(['low++;', 'if (sum < target) {\n    low++;\n}'], JAVA, 'java')).toEqual([
      'duplicate',
    ]);
  });

  it('rejects Java that closes a block it never opened, or leaves one empty', () => {
    expect(rules(['    low++;\n}'], JAVA, 'java')).toContain('indent');
    expect(rules(['low++;\n}'], JAVA, 'java')).toEqual(['brackets']);
    expect(rules(['if (sum < target) {\n}\nreturn null;'], JAVA, 'java')).toEqual(['empty-block']);
    expect(rules(['if (sum < target) {\nlow++;\n}'], JAVA, 'java')).toEqual(['empty-block']);
    expect(rules(['while (low < high) {\nreturn null;'], JAVA, 'java')).toContain('empty-block');
  });

  it('rejects Java whose indentation does not follow its blocks', () => {
    expect(
      rules(
        ['while (low < high) {\n    int sum = numbers[low] + numbers[high];\n        return null;'],
        JAVA,
        'java',
      ),
    ).toEqual(['indent']);
    expect(rules(['if (sum < target) {\n        low++;\n}'], JAVA, 'java')).toEqual(['indent']);
    expect(rules(['  return null;'], JAVA, 'java')).toEqual(['indent']);
  });

  it('rejects an else that hangs off no if', () => {
    expect(rules(['} else {\n    high--;\n}'], JAVA, 'java')).toEqual(['brackets']);
    expect(rules(['else:\n    high -= 1'], PYTHON, 'python')).toEqual(['chain']);
    expect(rules(['low += 1\nelse:\n    high -= 1'], PYTHON, 'python')).toEqual(['chain']);
  });

  it('rejects Python indented without a header, or a header whose body is missing', () => {
    expect(rules(['    low += 1'], PYTHON, 'python')).toEqual(['indent']);
    expect(rules(['low += 1\n    high -= 1'], PYTHON, 'python')).toEqual(['indent']);
    expect(rules(['if total < target:\nreturn None'], PYTHON, 'python')).toEqual(['empty-block']);
    expect(rules(['if total < target:\n        low += 1'], PYTHON, 'python')).toEqual([
      'empty-block',
    ]);
  });

  it('rejects a bracket the snippet leaves open', () => {
    const reference =
      'class Solution {\n    int f() {\n        return g(1,\n            2);\n    }\n}';
    expect(rules(['return g(1,'], reference, 'java')).toEqual(['brackets']);
    expect(rules(['return g(1,\n    2);'], reference, 'java')).toEqual([]);
  });

  it('rejects an empty step', () => {
    expect(rules(['  \n'], JAVA, 'java')).toEqual(['empty']);
  });
});

describe('depthRoomStepShard', () => {
  it('places a room in a stable shard', () => {
    const shard = depthRoomStepShard('arrays-two-sum-sorted-depth-v3-2026-10-27');
    expect(shard).toBe(depthRoomStepShard('arrays-two-sum-sorted-depth-v3-2026-10-27'));
    expect(shard).toBeGreaterThanOrEqual(0);
    expect(shard).toBeLessThan(DEPTH_ROOM_STEP_SHARD_COUNT);
  });
});
