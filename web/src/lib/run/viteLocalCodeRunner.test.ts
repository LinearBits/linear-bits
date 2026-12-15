import { describe, expect, it } from 'vitest';
import { commandPhase } from '../../../scripts/viteLocalCodeRunner.mts';

describe('commandPhase', () => {
  it('does not crash when a child exits before consuming stdin', async () => {
    const result = await commandPhase(
      '',
      process.cwd(),
      process.execPath,
      ['-e', 'process.exit(0)'],
      'x'.repeat(1_000_000),
      {},
      1_000,
    );

    expect(result.code).toBe(0);
  });
});
