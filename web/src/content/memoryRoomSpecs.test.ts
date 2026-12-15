import { describe, expect, it } from 'vitest';
import { GENERATED_DIFFICULTY_LEVELS } from './_generated/difficultyLevels';
import { MEMORY_ROOM_SPEC_INDEX } from './_generated/memoryRoomSpecIndex';
import { loadMemoryRoomSpec } from './memoryRoomSpecs';
import { memoryRoomRug } from '@/lib/memory/roomSpec';

describe('memory room difficulty', () => {
  it('matches the problem catalog in summaries and full room specs', async () => {
    const mismatches = Object.entries(MEMORY_ROOM_SPEC_INDEX).flatMap(([id, summary]) => {
      const difficulty = GENERATED_DIFFICULTY_LEVELS[id];
      if (!difficulty) return [];
      const expected = memoryRoomRug(difficulty);
      return summary.rug.difficulty === expected.difficulty &&
        summary.rug.color === expected.color &&
        summary.rug.stripes === expected.stripes
        ? []
        : [id];
    });
    expect(mismatches).toEqual([]);

    const sortedTwoSum = await loadMemoryRoomSpec('two-sum-sorted');
    expect(sortedTwoSum?.rug).toEqual(memoryRoomRug('Medium'));
  });
});
