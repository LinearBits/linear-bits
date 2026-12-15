import { describe, expect, it } from 'vitest';
import { PREP_DATA } from '../../prepManifest';
import { loadPrepSimulator } from '../runtime';
import { simulator } from './print-from-end';

describe('print-from-end stack walk', () => {
  it('attaches the authored simulator instead of the mnemonic scene', async () => {
    const problem = PREP_DATA.find((entry) => entry.id === 'prep-linked-lists-print-from-end');
    expect(problem).toBeDefined();
    const loaded = await loadPrepSimulator(problem!);
    expect(loaded?.inputs.map((input) => input.id)).toEqual(['pfe1', 'pfe2', 'pfe3']);
  });

  it('stacks every node on the way down and appends values on the way back', () => {
    const frames = simulator.record({ values: [1, 2, 3, 4] });
    const descents = frames.filter((frame) => frame.move.type === 'DESCEND');
    const deepest = descents[descents.length - 1];
    expect(deepest?.state.stack).toEqual([0, 1, 2, 3]);

    const done = frames[frames.length - 1]!;
    expect(done.state.out).toEqual([4, 3, 2, 1]);
    expect(done.state.stack).toEqual([]);
  });
});
