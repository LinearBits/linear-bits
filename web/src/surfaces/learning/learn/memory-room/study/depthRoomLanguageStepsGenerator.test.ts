import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  renderDepthRoomLanguageStepFiles,
  translateRoomSteps,
} from '../../../../../../scripts/generators/depthRoomLanguageSteps.mts';
import { DEPTH_ROOM_STEP_SHARD_COUNT, depthRoomStepShard } from './languageStepCheck';

const GO = `func twoSum(nums []int, target int) []int {
	left, right := 0, len(nums)-1
	for left < right {
		sum := nums[left] + nums[right]
		if sum == target {
			return []int{left + 1, right + 1}
		}
		if sum < target {
			left++
		} else {
			right--
		}
	}
	return nil
}
`;

const JAVA = `class Solution {
    int[] twoSum(int[] numbers, int target) {
        int low = 0, high = numbers.length - 1;
        while (low < high) {
            int sum = numbers[low] + numbers[high];
            if (sum == target) return new int[]{low + 1, high + 1};
            if (sum < target) low++;
            else high--;
        }
        return null;
    }
}`;

const PYTHON = `def two_sum(numbers: list[int], target: int) -> list[int] | None:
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

/** Steps as the Build rung composes them: the first opens the loop, the last closes it. */
const STEPS = [
  {
    factId: 'input',
    goSnippet:
      'left, right := 0, len(nums)-1\nfor left < right {\n\tsum := nums[left] + nums[right]',
  },
  {
    factId: 'hit',
    goSnippet: '\tif sum == target {\n\t\treturn []int{left + 1, right + 1}\n\t}',
  },
  { factId: 'result', goSnippet: '}\nreturn nil' },
];

describe('translateRoomSteps', () => {
  it('copies each step from the Java reference, renamed variables and all', () => {
    const result = translateRoomSteps({
      steps: STEPS,
      goReference: GO,
      targetReference: JAVA,
      language: 'java',
    });
    expect(result).toMatchObject({
      ok: true,
      snippets: {
        input:
          'int low = 0, high = numbers.length - 1;\nwhile (low < high) {\n    int sum = numbers[low] + numbers[high];',
        hit: 'if (sum == target) return new int[]{low + 1, high + 1};',
        result: 'return null;',
      },
    });
  });

  it('copies each step from the Python reference', () => {
    const result = translateRoomSteps({
      steps: STEPS,
      goReference: GO,
      targetReference: PYTHON,
      language: 'python',
    });
    expect(result).toMatchObject({
      ok: true,
      snippets: {
        input:
          'low, high = 0, len(numbers) - 1\nwhile low < high:\n    total = numbers[low] + numbers[high]',
        hit: 'if total == target:\n    return [low + 1, high + 1]',
        result: 'return None',
      },
    });
  });

  it('emits nothing for a room whose step is not in its Go reference', () => {
    const result = translateRoomSteps({
      steps: [
        ...STEPS,
        { factId: 'extra', goSnippet: 'memo := map[int]bool{}\nmemo[target] = true' },
      ],
      goReference: GO,
      targetReference: JAVA,
      language: 'java',
    });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.reason).toMatch(/^step extra: .* found in the Go reference/);
  });

  it('emits nothing when two steps would show the same reference lines', () => {
    const result = translateRoomSteps({
      steps: [STEPS[1]!, { factId: 'again', goSnippet: STEPS[1]!.goSnippet }],
      goReference: GO,
      targetReference: JAVA,
      language: 'java',
    });
    expect(result.ok).toBe(false);
  });
});

describe('renderDepthRoomLanguageStepFiles', () => {
  it('writes an index of lazy shards and files every room into its hash shard', () => {
    const entries = {
      'room-a': { 'problem-a': { java: { step: 'return null;' } } },
      'room-b': { 'problem-b': { python: { step: 'return None' } } },
    };
    const options = {
      shardCount: DEPTH_ROOM_STEP_SHARD_COUNT,
      shardOf: depthRoomStepShard,
      coverage: 'test',
    };
    const files = renderDepthRoomLanguageStepFiles(entries, options);
    expect(files).toEqual(renderDepthRoomLanguageStepFiles(entries, options));
    expect(files.map(([name]) => name)).toEqual([
      'depthRoomLanguageSteps.ts',
      ...Array.from(
        { length: DEPTH_ROOM_STEP_SHARD_COUNT },
        (_, shard) => `depthRoomLanguageSteps/shard${shard}.ts`,
      ),
    ]);
    const index = files[0]![1];
    expect(index.match(/=> import\(/g)).toHaveLength(DEPTH_ROOM_STEP_SHARD_COUNT);
    const shardA = files[1 + depthRoomStepShard('room-a')]![1];
    expect(shardA).toContain('"room-a"');
    expect(shardA).toContain('"return null;"');
  });
});

describe('build-depth-room-language-steps --check', () => {
  const learnRoot = join(dirname(fileURLToPath(import.meta.url)), '../../../../../..');
  const generated = join(learnRoot, 'src/content/_generated');
  const viteNode = join(
    dirname(createRequire(import.meta.url).resolve('vite-node/package.json')),
    'dist/cli.mjs',
  );

  it('passes the committed shards and fails the one that drifted', () => {
    const out = mkdtempSync(join(tmpdir(), 'depth-room-steps-'));
    try {
      cpSync(join(generated, 'depthRoomLanguageSteps.ts'), join(out, 'depthRoomLanguageSteps.ts'));
      cpSync(join(generated, 'depthRoomLanguageSteps'), join(out, 'depthRoomLanguageSteps'), {
        recursive: true,
      });
      const drifted = join(out, 'depthRoomLanguageSteps/shard3.ts');
      writeFileSync(drifted, `${readFileSync(drifted, 'utf8')}// hand edit\n`);
      const run = spawnSync(
        process.execPath,
        [viteNode, 'scripts/generators/build-depth-room-language-steps.mts', '--', '--check'],
        {
          cwd: learnRoot,
          encoding: 'utf8',
          env: { ...process.env, DEPTH_ROOM_LANGUAGE_STEPS_OUT: out },
        },
      );
      expect(run.status).toBe(1);
      const stale = run.stderr.split('\n').filter((line) => line.startsWith('✗'));
      expect(stale).toEqual([
        '✗ shard3.ts is out of date — run `npm run build-depth-room-language-steps`.',
      ]);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }, 240_000);
});
