import { describe, expect, it } from 'vitest';
import { PREP_DATA } from '../../prepManifest';
import { loadPrepSimulator } from '../runtime';
import { simulator } from './simplify-path';

describe('simplify-path stack walk', () => {
  it('attaches the authored simulator instead of the mnemonic scene', async () => {
    const problem = PREP_DATA.find((entry) => entry.id === 'prep-stacks-queues-simplify-path');
    expect(problem).toBeDefined();
    const loaded = await loadPrepSimulator(problem!);
    expect(loaded?.inputs.map((input) => input.id)).toEqual(['sp1', 'sp2', 'sp3', 'sp4']);
  });

  it('pushes names and pops on .. so the stack holds the canonical parts', () => {
    const frames = simulator.record({ path: '/a/./b/../../c/' });
    const afterB = frames.find(
      (frame) => frame.state.part === 'b' && frame.state.action === 'push',
    );
    expect(afterB?.state.stack).toEqual(['a', 'b']);

    const afterUp = frames.filter((frame) => frame.state.action === 'pop');
    expect(afterUp[afterUp.length - 1]?.state.stack).toEqual([]);

    const done = frames[frames.length - 1]!;
    expect(done.state.result).toBe('/c');
  });
});
