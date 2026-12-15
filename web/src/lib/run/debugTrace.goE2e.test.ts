import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { extractDebugTrace, instrumentDebugSource } from './debugTrace';
import { buildRunnableProgram } from './runnerHarness';

const goWrapper = process.env.LINEAR_TEST_GO_WRAPPER?.trim();
const goCommand = goWrapper ? '/bin/sh' : 'go';
const goArgs = (args: string[]) => (goWrapper ? [goWrapper, ...args] : args);

function goAvailable(): boolean {
  try {
    execFileSync(goCommand, goArgs(['version']), { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const GO_TWO_SUM = [
  'func twoSum(nums []int, target int) []int {',
  '\tseen := make(map[int]int)',
  '\tfor index, value := range nums {',
  '\t\tneed := target - value',
  '\t\tif at, ok := seen[need]; ok {',
  '\t\t\treturn []int{at, index}',
  '\t\t}',
  '\t\tseen[value] = index',
  '\t}',
  '\treturn nil',
  '}',
].join('\n');

// Compiles and runs the instrumented program with a real Go toolchain when one is
// installed; skipped otherwise so CI without Go stays green.
describe.skipIf(!goAvailable())('debugTrace go end-to-end', () => {
  it('compiles, runs, and yields an ordered trace with clean output', () => {
    const inst = instrumentDebugSource(GO_TWO_SUM, 'go', 'twoSum');
    expect(inst.ok).toBe(true);
    if (!inst.ok) return;
    const program = buildRunnableProgram(inst.instrumented.code, 'go', {
      nums: [2, 7, 11, 15],
      target: 9,
    });
    expect(program.ok).toBe(true);
    if (!program.ok) return;
    expect(program.program.entrypoint).toBe('twoSum');

    const dir = mkdtempSync(join(tmpdir(), 'dbg-go-'));
    try {
      writeFileSync(join(dir, 'main.go'), program.program.source);
      const stdout = execFileSync(goCommand, goArgs(['run', 'main.go']), {
        cwd: dir,
        encoding: 'utf8',
        timeout: 60_000,
      });
      const trace = extractDebugTrace(stdout, inst.instrumented.lineOffset);
      expect(trace.cleanStdout).toBe('[0,1]');
      expect(trace.truncated).toBe(false);
      expect(trace.steps.length).toBeGreaterThanOrEqual(5);
      expect(trace.steps[0]).toMatchObject({
        line: 1,
        vars: { nums: [2, 7, 11, 15], target: 9 },
      });
      const needStep = trace.steps.find((step) => 'need' in step.vars);
      expect(needStep?.vars).toMatchObject({ need: 7, index: 0, value: 2 });
      const returnStep = trace.steps.at(-1);
      expect(returnStep?.line).toBe(6);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 90_000);

  it('shows byte grids as characters and unexported struct fields by name', () => {
    const code = [
      'type pair struct {',
      '\tval, idx int',
      '}',
      '',
      'func numIslands(grid [][]byte) int {',
      '\trow := grid[0]',
      '\tbest := pair{val: len(row), idx: 1}',
      '\treturn best.val',
      '}',
    ].join('\n');
    const inst = instrumentDebugSource(code, 'go', 'numIslands');
    expect(inst.ok).toBe(true);
    if (!inst.ok) return;
    const program = buildRunnableProgram(inst.instrumented.code, 'go', {
      grid: [
        ['1', '1', '0'],
        ['0', '1', '0'],
      ],
    });
    expect(program.ok).toBe(true);
    if (!program.ok) return;
    const dir = mkdtempSync(join(tmpdir(), 'dbg-go-'));
    try {
      writeFileSync(join(dir, 'main.go'), program.program.source);
      const stdout = execFileSync(goCommand, goArgs(['run', 'main.go']), {
        cwd: dir,
        encoding: 'utf8',
        timeout: 60_000,
      });
      const trace = extractDebugTrace(stdout, inst.instrumented.lineOffset);
      // encoding/json printed every row as base64 ("MTEw") and a struct with
      // only unexported fields as {}.
      expect(trace.steps[0]?.vars.grid).toEqual([
        ['1', '1', '0'],
        ['0', '1', '0'],
      ]);
      expect(trace.steps.find((step) => 'row' in step.vars)?.vars.row).toEqual(['1', '1', '0']);
      expect(trace.steps.find((step) => 'best' in step.vars)?.vars.best).toBe('{val:3 idx:1}');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 90_000);
});
