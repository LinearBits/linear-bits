import { describe, expect, it } from 'vitest';
import { DP_MEMORY_PROBLEMS } from '@/lib/memory/memorizeDpData';
import { DP_CHARACTER_STORIES } from './dpCharacterStories';

describe('DP character stories', () => {
  it('gives every canonical problem a distinct two-beat mnemonic relationship', () => {
    const problemIds = DP_MEMORY_PROBLEMS.map(({ id }) => id).sort();
    const storyIds = Object.keys(DP_CHARACTER_STORIES).sort();

    expect(storyIds).toEqual(problemIds);
    expect(
      new Set(Object.values(DP_CHARACTER_STORIES).map(({ memoryAnchor }) => memoryAnchor)).size,
    ).toBe(DP_MEMORY_PROBLEMS.length);

    for (const story of Object.values(DP_CHARACTER_STORIES)) {
      expect(story.setup).not.toHaveLength(0);
      expect(story.twist).not.toHaveLength(0);
      expect(story.twist).not.toBe(story.setup);
    }
  });
});
