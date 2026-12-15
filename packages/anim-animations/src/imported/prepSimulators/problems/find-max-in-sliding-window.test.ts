import { describe, expect, it } from 'vitest';
import { PREP_DATA } from '../../prepManifest';
import { loadPrepSimulator } from '../runtime';
import { simulator } from './find-max-in-sliding-window';

describe('find-max-in-sliding-window deque walk', () => {
  it('attaches the authored simulator instead of the mnemonic scene', async () => {
    const problem = PREP_DATA.find(
      (entry) => entry.id === 'prep-stacks-queues-find-max-in-sliding-window',
    );
    expect(problem).toBeDefined();
    const loaded = await loadPrepSimulator(problem!);
    expect(loaded?.inputs.map((input) => input.id)).toEqual(['mw1', 'mw2', 'mw3']);
  });

  it('keeps a decreasing deque of indices whose front is the window max', () => {
    const frames = simulator.record({ nums: [1, 3, -1, -3, 5, 3], k: 3 });
    const firstWindow = frames.find((frame) => frame.state.res.length === 1);
    expect(firstWindow?.state.dq[0]).toBe(1);
    expect(firstWindow?.state.res).toEqual([3]);

    const done = frames[frames.length - 1]!;
    expect(done.state.res).toEqual([3, 3, 5, 5]);
  });
});
