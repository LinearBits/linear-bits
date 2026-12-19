import { describe, expect, it } from 'vitest';
import { PREP_DATA } from '../../prepManifest';
import { loadPrepSimulator } from '../runtime';
import { simulator } from './exclusive-time-of-functions';

describe('exclusive-time-of-functions stack walk', () => {
  it('attaches the authored simulator instead of the mnemonic scene', async () => {
    const problem = PREP_DATA.find(
      (entry) => entry.id === 'prep-design-exclusive-time-of-functions',
    );
    expect(problem).toBeDefined();
    const loaded = await loadPrepSimulator(problem!);
    expect(loaded?.inputs.map((input) => input.id)).toEqual(['ex1', 'ex2', 'ex3']);
  });

  it('keeps the paused caller under the nested start', () => {
    const frames = simulator.record({
      n: 2,
      logs: ['0:start:0', '1:start:2', '1:end:5', '0:end:6'],
    });
    const nested = frames.find(
      (frame) => frame.move.type === 'START' && frame.state.log === '1:start:2',
    );
    expect(nested?.state.stack).toEqual([0, 1]);

    const afterChild = frames.find(
      (frame) => frame.move.type === 'END' && frame.state.log === '1:end:5',
    );
    expect(afterChild?.state.stack).toEqual([0]);
    expect(afterChild?.state.res).toEqual([2, 4]);

    const done = frames[frames.length - 1]!;
    expect(done.state.res).toEqual([3, 4]);
  });
});
