import { describe, expect, it } from 'vitest';
import { PREP_DATA } from '../../prepManifest';
import { loadPrepSimulator } from '../runtime';
import { simulator } from './implement-stack-with-min';

describe('implement-stack-with-min stack walk', () => {
  it('attaches the authored simulator instead of the mnemonic scene', async () => {
    const problem = PREP_DATA.find(
      (entry) => entry.id === 'prep-stacks-queues-implement-stack-with-min',
    );
    expect(problem).toBeDefined();
    const loaded = await loadPrepSimulator(problem!);
    expect(loaded?.inputs.map((input) => input.id)).toEqual(['ms1', 'ms2', 'ms3']);
  });

  it('stores a running min beside each value so pop restores the previous floor', () => {
    const frames = simulator.record({
      ops: [
        { kind: 'push', val: 5 },
        { kind: 'push', val: 3 },
        { kind: 'push', val: 7 },
        { kind: 'push', val: 2 },
        { kind: 'min' },
        { kind: 'pop' },
        { kind: 'min' },
      ],
    });
    const afterSeven = frames.find(
      (frame) => frame.move.type === 'PUSH' && frame.state.op === 'push 7',
    );
    expect(afterSeven?.state.vals).toEqual([5, 3, 7]);
    expect(afterSeven?.state.mins).toEqual([5, 3, 3]);

    const afterMinTwo = frames.find((frame) => frame.move.type === 'MIN' && frame.state.out === 2);
    expect(afterMinTwo?.state.vals).toEqual([5, 3, 7, 2]);

    const pops = frames.filter((frame) => frame.move.type === 'POP');
    const afterPop = pops[pops.length - 1];
    expect(afterPop?.state.vals).toEqual([5, 3, 7]);
    expect(afterPop?.state.mins).toEqual([5, 3, 3]);

    const done = frames[frames.length - 1]!;
    expect(done.state.outputs).toEqual([2, 2, 3]);
  });
});
