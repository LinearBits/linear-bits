import { describe, expect, it } from 'vitest';
import { PREP_DATA } from '../../prepManifest';
import { loadPrepSimulator } from '../runtime';
import { simulator } from './print-side-view';

describe('print-side-view queue walk', () => {
  it('attaches the authored simulator instead of the mnemonic scene', async () => {
    const problem = PREP_DATA.find((entry) => entry.id === 'prep-trees-print-side-view');
    expect(problem).toBeDefined();
    const loaded = await loadPrepSimulator(problem!);
    expect(loaded?.inputs.map((input) => input.id)).toEqual(['sv1', 'sv2']);
  });

  it('records the last node of each BFS level', () => {
    const frames = simulator.record({ tree: [1, 2, 3, null, 5, null, 4] });
    const done = frames[frames.length - 1]!;
    expect(done.state.view).toEqual([1, 3, 4]);
    expect(done.state.queue).toEqual([]);
  });
});
