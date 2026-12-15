import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { extractDebugTrace, instrumentDebugSource } from './debugTrace';
import { buildRunnableProgram } from './runnerHarness';

function pythonAvailable(): boolean {
  try {
    execFileSync('python3', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function runPython(source: string): string {
  return execFileSync('python3', ['-c', source], { encoding: 'utf8', timeout: 30_000 });
}

// Runs the instrumented program with a real CPython when one is installed; skipped
// otherwise so CI without python3 stays green.
describe.skipIf(!pythonAvailable())('debugTrace python end-to-end', () => {
  it('traces a recursive entrypoint through every nested call', () => {
    const draft = [
      'def fib(n):',
      '    if n < 2:',
      '        return n',
      '    return fib(n - 1) + fib(n - 2)',
      '',
    ].join('\n');
    const inst = instrumentDebugSource(draft, 'python', 'fib');
    expect(inst.ok).toBe(true);
    if (!inst.ok) return;
    const program = buildRunnableProgram(inst.instrumented.code, 'python', { n: 5 });
    expect(program.ok).toBe(true);
    if (!program.ok) return;
    const trace = extractDebugTrace(
      runPython(program.program.source),
      inst.instrumented.lineOffset,
    );
    expect(trace.cleanStdout).toBe('5');
    // Every recursive frame is traced: fib(5) executes far more than one call's worth
    // of line events, and base-case returns (line 3) appear repeatedly.
    expect(trace.steps.length).toBeGreaterThan(20);
    expect(trace.steps.filter((step) => step.line === 3).length).toBeGreaterThan(2);
  });

  it('keeps tracing when a local holds float("inf")', () => {
    const draft = [
      'def smallest(nums):',
      "    best = float('inf')",
      '    for n in nums:',
      '        best = min(best, n)',
      '    return best',
      '',
    ].join('\n');
    const inst = instrumentDebugSource(draft, 'python', 'smallest');
    expect(inst.ok).toBe(true);
    if (!inst.ok) return;
    const program = buildRunnableProgram(inst.instrumented.code, 'python', { nums: [3, 1, 2] });
    expect(program.ok).toBe(true);
    if (!program.ok) return;
    const trace = extractDebugTrace(
      runPython(program.program.source),
      inst.instrumented.lineOffset,
    );
    // json.dumps wrote a bare Infinity, every step failed to parse, and the raw
    // __DBG__ lines landed in the learner's output.
    expect(trace.cleanStdout).toBe('1');
    expect(trace.steps.length).toBeGreaterThan(3);
    expect(trace.steps.some((step) => step.vars.best === 'inf')).toBe(true);
  });

  it('keeps decorated entrypoints runnable by tracing through __wrapped__', () => {
    const draft = [
      'import functools',
      '',
      '@functools.lru_cache(maxsize=None)',
      'def fib(n):',
      '    if n < 2:',
      '        return n',
      '    return fib(n - 1) + fib(n - 2)',
      '',
    ].join('\n');
    const inst = instrumentDebugSource(draft, 'python', 'fib');
    expect(inst.ok).toBe(true);
    if (!inst.ok) return;
    const program = buildRunnableProgram(inst.instrumented.code, 'python', { n: 6 });
    expect(program.ok).toBe(true);
    if (!program.ok) return;
    // The old wrapper crashed with AttributeError here; now it must produce the answer.
    const trace = extractDebugTrace(
      runPython(program.program.source),
      inst.instrumented.lineOffset,
    );
    expect(trace.cleanStdout).toBe('8');
    expect(trace.steps.length).toBeGreaterThan(0);
  });
});
