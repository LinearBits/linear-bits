import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { extractDebugTrace, instrumentDebugSource } from './debugTrace';
import { buildRunnableProgram } from './runnerHarness';

function findJavaCommand(): string | null {
  const candidates = [
    'java',
    ...(process.env.JAVA_HOME ? [join(process.env.JAVA_HOME, 'bin', 'java')] : []),
    '/opt/homebrew/opt/openjdk/bin/java',
  ];
  for (const candidate of candidates) {
    try {
      // macOS ships a /usr/bin/java stub that fails without a JDK, so probe by running it.
      execFileSync(candidate, ['--version'], { stdio: 'ignore' });
      return candidate;
    } catch {
      // Try the next installed JDK location.
    }
  }
  return null;
}

const JAVA_COMMAND = findJavaCommand();

const JAVA_TWO_SUM = [
  'class Solution {',
  '  public int[] twoSum(int[] nums, int target) {',
  '    java.util.Map<Integer, Integer> seen = new java.util.HashMap<>();',
  '    for (int index = 0; index < nums.length; index++) {',
  '      int need = target - nums[index];',
  '      if (seen.containsKey(need)) {',
  '        return new int[]{seen.get(need), index};',
  '      }',
  '      seen.put(nums[index], index);',
  '    }',
  '    return new int[0];',
  '  }',
  '}',
].join('\n');

// Compiles and runs the instrumented program with a real JDK when one is installed
// (single-file source launch, JDK 11+); skipped otherwise so CI without Java stays green.
describe.skipIf(!JAVA_COMMAND)('debugTrace java end-to-end', () => {
  it('compiles, runs, and yields an ordered trace with clean output', () => {
    const inst = instrumentDebugSource(JAVA_TWO_SUM, 'java', 'twoSum');
    expect(inst.ok).toBe(true);
    if (!inst.ok) return;
    const program = buildRunnableProgram(inst.instrumented.code, 'java', {
      nums: [2, 7, 11, 15],
      target: 9,
    });
    expect(program.ok).toBe(true);
    if (!program.ok) return;
    expect(program.program.entrypoint).toBe('twoSum');

    const dir = mkdtempSync(join(tmpdir(), 'dbg-java-'));
    try {
      writeFileSync(join(dir, 'Main.java'), program.program.source);
      const stdout = execFileSync(JAVA_COMMAND!, ['Main.java'], {
        cwd: dir,
        encoding: 'utf8',
        timeout: 90_000,
      });
      const trace = extractDebugTrace(stdout, inst.instrumented.lineOffset);
      expect(trace.cleanStdout).toBe('[0,1]');
      expect(trace.truncated).toBe(false);
      expect(trace.steps.length).toBeGreaterThanOrEqual(5);
      expect(trace.steps[0]).toMatchObject({
        line: 2,
        vars: { nums: [2, 7, 11, 15], target: 9 },
      });
      const needStep = trace.steps.find((step) => 'need' in step.vars);
      expect(needStep?.vars).toMatchObject({ need: 7, index: 0 });
      const mapStep = trace.steps.find(
        (step) => step.vars.seen && Object.keys(step.vars.seen as object).length > 0,
      );
      expect(mapStep?.vars.seen).toMatchObject({ '2': 0 });
      const returnStep = trace.steps.at(-1);
      expect(returnStep?.line).toBe(7);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000);
});
