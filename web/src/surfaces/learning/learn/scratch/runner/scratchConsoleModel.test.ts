import { describe, expect, it } from 'vitest';
import { prepareScratchRun, scratchConsoleCases } from './scratchConsoleModel';

describe('scratchConsoleCases', () => {
  it('pipes the course sample directly to the program without JSON quoting', () => {
    const stdin = '6 18\n1 8 18 18 26 40\n';
    const [row] = scratchConsoleCases({
      problemExamples: [
        { id: 'example', label: 'Example', input: stdin, stdin, workedOutcome: '2' },
      ],
      customStdin: '',
    });
    expect(prepareScratchRun('package main\nfunc main() {}', 'go', row!)).toMatchObject({
      ok: true,
      stdin,
    });
    expect(row?.outcome?.text).toBe('2');
  });

  it('strips Java type prefixes from imported argument keys', () => {
    const [imported] = scratchConsoleCases({
      examples: [{ id: 'a', label: 'Example 1', input: '{"int[] nums":[2,7],"int target":9}' }],
      customStdin: '',
    });
    expect(imported?.args).toEqual({ value: { nums: [2, 7], target: 9 } });
    expect(imported?.stdin).toBe('{"nums":[2,7],"target":9}');
  });

  it('keeps clean imported keys untouched', () => {
    const [imported] = scratchConsoleCases({
      examples: [{ id: 'a', label: 'Example 1', input: '{"nums":[1],"target":1}' }],
      customStdin: '',
    });
    expect(imported?.stdin).toBe('{"nums":[1],"target":1}');
  });
});
