import { describe, expect, it } from 'vitest';
import { PREP_DATA } from '../../prepManifest';
import { loadPrepSimulator } from '../runtime';
import { simulator } from './max-chunks-to-make-sorted-ii';

describe('max-chunks-to-make-sorted-ii stack walk', () => {
  it('attaches the authored simulator instead of the mnemonic scene', async () => {
    const problem = PREP_DATA.find(
      (entry) => entry.id === 'prep-sorting-max-chunks-to-make-sorted-ii',
    );
    expect(problem).toBeDefined();
    const loaded = await loadPrepSimulator(problem!);
    expect(loaded?.inputs.map((input) => input.id)).toEqual(['mc1', 'mc2', 'mc3']);
  });

  it('merges a later smaller value back into the earlier chunk max', () => {
    const frames = simulator.record({ arr: [0, 3, 1, 2, 5, 4] });
    const afterThree = frames.find((frame) => frame.move.type === 'PUSH' && frame.state.i === 1);
    expect(afterThree?.state.stack).toEqual([0, 3]);

    const afterTwo = frames.find((frame) => frame.move.type === 'PUSH' && frame.state.i === 3);
    expect(afterTwo?.state.stack).toEqual([0, 3]);

    const done = frames[frames.length - 1]!;
    expect(done.state.stack).toEqual([0, 3, 5]);
    expect(simulator.verdict?.(frames)).toEqual({ ok: true, label: '3 chunks' });
  });
});
