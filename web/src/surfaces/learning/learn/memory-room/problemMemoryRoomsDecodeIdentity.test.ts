import { describe, expect, it } from 'vitest';
import { catalogEntry } from '@linearbits/shared/assets';
import { problemRoomSelection } from '@linearbits/shared/assets/problem-room-selections';
import { problemMemoryRooms } from './problemMemoryRooms';

describe('problem memory-room decode identity', () => {
  it('retains the stable catalog key and intrinsic dimensions for every plate', () => {
    for (const room of problemMemoryRooms('prep-arrays-task-scheduler', 'Task Scheduler')) {
      const entry = catalogEntry(room.imageLogicalPath);
      expect(entry, room.imageLogicalPath).toBeTruthy();
      expect(room.imageAssetKey).toBe(entry?.key ?? room.imageLogicalPath);
      expect(room.imageWidth).toBe(entry?.width ?? null);
      expect(room.imageHeight).toBe(entry?.height ?? null);
    }
    expect(
      problemMemoryRooms('prep-arrays-task-scheduler', 'Task Scheduler')[0]?.imageLogicalPath,
    ).toBe(problemRoomSelection('prep-arrays-task-scheduler')?.selectedLogicalPath);
  });
});
