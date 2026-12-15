import { describe, expect, it } from 'vitest';
import { groupDoorsByWing } from './houseIndex';
import type { MemoryRoomDoor } from './useMemoryRoomWalk';

function door(
  partial: Partial<MemoryRoomDoor> & Pick<MemoryRoomDoor, 'itemId' | 'title'>,
): MemoryRoomDoor {
  return {
    pluginId: undefined,
    difficulty: undefined,
    courseId: 'arrays',
    courseTitle: 'Arrays',
    topicId: 'two-pointers',
    topicTitle: 'Two pointers',
    ordinal: 1,
    roomKey: partial.itemId,
    ...partial,
  };
}

describe('groupDoorsByWing', () => {
  it('keeps house order and groups wing then floor', () => {
    const wings = groupDoorsByWing([
      door({ itemId: 'a', title: 'A', ordinal: 1 }),
      door({
        itemId: 'b',
        title: 'B',
        ordinal: 2,
        topicId: 'sliding',
        topicTitle: 'Sliding window',
      }),
      door({
        itemId: 'c',
        title: 'C',
        ordinal: 3,
        courseId: 'trees',
        courseTitle: 'Trees',
        topicId: 'bst',
        topicTitle: 'BST',
      }),
    ]);
    expect(wings.map((wing) => wing.title)).toEqual(['Arrays', 'Trees']);
    expect(wings[0]?.floors.map((floor) => floor.title)).toEqual([
      'Two pointers',
      'Sliding window',
    ]);
    expect(wings[0]?.floors[0]?.doors.map((entry) => entry.itemId)).toEqual(['a']);
    expect(wings[1]?.floors[0]?.doors.map((entry) => entry.itemId)).toEqual(['c']);
  });
});
