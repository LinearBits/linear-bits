import { describe, expect, it } from 'vitest';
import { PREP_DATA } from '../../prepManifest';
import { loadPrepSimulator } from '../runtime';
import { simulator } from './max-rectangle-in-histogram';

describe('max-rectangle-in-histogram stack walk', () => {
  it('attaches the authored simulator instead of the mnemonic scene', async () => {
    const problem = PREP_DATA.find(
      (entry) => entry.id === 'prep-arrays-max-rectangle-in-histogram',
    );
    expect(problem).toBeDefined();
    const loaded = await loadPrepSimulator(problem!);
    expect(loaded?.inputs.map((input) => input.id)).toEqual(['mh1', 'mh2', 'mh3']);
  });

  it('pushes rising bars and pops a taller top when a shorter bar arrives', () => {
    const frames = simulator.record({ heights: [2, 1, 5, 6, 2, 3] });
    const afterFive = frames.find((frame) => frame.move.type === 'PUSH' && frame.state.i === 2);
    expect(afterFive?.state.stack).toEqual([1, 2]);

    const afterSix = frames.find((frame) => frame.move.type === 'PUSH' && frame.state.i === 3);
    expect(afterSix?.state.stack).toEqual([1, 2, 3]);

    const popSix = frames.find((frame) => frame.move.type === 'POP' && frame.state.top === 3);
    expect(popSix?.state.area).toBe(6);

    const done = frames[frames.length - 1]!;
    expect(done.state.best).toBe(10);
  });
});
