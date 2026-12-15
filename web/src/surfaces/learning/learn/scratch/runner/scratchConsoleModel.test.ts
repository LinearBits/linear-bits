import { describe, expect, it } from 'vitest';
import { scratchConsoleCases } from './scratchConsoleModel';

describe('scratchConsoleCases', () => {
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
