import { describe, expect, it } from 'vitest';
import { echoesForText, loadedEchoIndex, loadEchoIndex } from './echoes';

describe('browser-safe Code Echoes access', () => {
  it('returns a structurally valid empty index', async () => {
    const index = loadedEchoIndex();

    expect(index).toEqual({
      groups: [],
      byKey: {},
      concepts: [],
      stats: { problems: 0, blocks: 0, groups: 0, concepts: 0 },
    });
    expect(echoesForText(index!, 'left++')).toEqual([]);
    expect(await loadEchoIndex()).toBe(index);
  });
});
