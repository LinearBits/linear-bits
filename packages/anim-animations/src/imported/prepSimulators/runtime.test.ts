import { describe, expect, it } from 'vitest';
import { PREP_DATA } from '../prepManifest';
import { loadPrepSimulator } from './runtime';

describe('runtime prep simulator registry', () => {
  it('maps every prep problem to exactly its authored simulator', async () => {
    const simulators = await Promise.all(
      PREP_DATA.map(async (problem) => ({
        id: problem.id,
        simulator: await loadPrepSimulator(problem),
      })),
    );

    expect(simulators).toHaveLength(281);
    expect(simulators.filter(({ simulator }) => simulator === undefined)).toEqual([]);
  }, 30_000);
});
