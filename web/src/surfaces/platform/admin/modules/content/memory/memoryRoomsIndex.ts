import type { ApiContentCourse } from '@linearbits/shared/api/types';
import type { ProblemMemoryRoom } from '@/lib/memory/problemMemoryRoom';
import { rawProblemMemoryRoomsFromPublicArt as listProblemMemoryRoomsForAdmin } from '@/surfaces/learning/learn/memory-room/entitledProblemMemoryRooms';
import {
  MEMORY_ROOM_PUBLISH_STATUSES,
  type AdminMemoryRoomOverride,
  type MemoryRoomPublishStatus,
} from './memoryRoomsApi';
import {
  buildProblemDraft,
  countByStatus,
  type AdminRoomProblem,
  type ProblemDraft,
} from './memoryRoomDraft';

export function buildManagedMemoryRoomsIndex(
  courses: readonly ApiContentCourse[],
  overrideRows: readonly AdminMemoryRoomOverride[],
): {
  managedProblems: AdminRoomProblem[];
  roomsByItem: Map<string, readonly ProblemMemoryRoom[]>;
  savedByItem: Map<string, ProblemDraft>;
} {
  const nextProblems: AdminRoomProblem[] = [];
  for (const course of courses) {
    for (const topicEntry of course.topics ?? []) {
      for (const item of topicEntry.items ?? []) {
        if (item.kind !== 'problem') continue;
        nextProblems.push({
          itemId: item.id,
          title: item.title,
          ...(item.pluginId ? { pluginId: item.pluginId } : {}),
          courseId: course.id,
          topicId: topicEntry.id,
          topicTitle: topicEntry.title,
        });
      }
    }
  }

  const roomsByItem = new Map<string, readonly ProblemMemoryRoom[]>();
  for (const problem of nextProblems) {
    roomsByItem.set(
      problem.itemId,
      listProblemMemoryRoomsForAdmin({
        itemId: problem.itemId,
        label: problem.title,
        pluginId: problem.pluginId,
        courseId: problem.courseId,
      }),
    );
  }

  const overridesByItem = new Map<string, Map<string, AdminMemoryRoomOverride>>();
  for (const row of overrideRows) {
    let byRoom = overridesByItem.get(row.itemId);
    if (!byRoom) {
      byRoom = new Map();
      overridesByItem.set(row.itemId, byRoom);
    }
    byRoom.set(row.roomId, row);
  }

  const savedByItem = new Map<string, ProblemDraft>();
  const managedProblems: AdminRoomProblem[] = [];
  for (const problem of nextProblems) {
    const rooms = roomsByItem.get(problem.itemId) ?? [];
    if (!rooms.length) continue;
    managedProblems.push(problem);
    savedByItem.set(
      problem.itemId,
      buildProblemDraft(rooms, overridesByItem.get(problem.itemId) ?? new Map()),
    );
  }

  return { managedProblems, roomsByItem, savedByItem };
}

export function patchRoomDraftStatus(
  draft: ProblemDraft,
  override: AdminMemoryRoomOverride,
): ProblemDraft {
  const current = draft.rooms[override.roomId];
  if (!current) return draft;
  return {
    ...draft,
    rooms: {
      ...draft.rooms,
      [override.roomId]: {
        ...current,
        publishStatus: override.publishStatus,
        statusNote: override.statusNote,
        statusChangedAt: override.statusChangedAt,
        statusBy: override.updatedBy,
        isDefault: override.isDefault,
        version: override.version,
      },
    },
  };
}

export function computeMemoryRoomStatusTotals(savedByItem: ReadonlyMap<string, ProblemDraft>): {
  statusTotals: Record<MemoryRoomPublishStatus, number>;
  countsByItem: Map<string, Readonly<Record<MemoryRoomPublishStatus, number>>>;
} {
  const totals: Record<MemoryRoomPublishStatus, number> = {
    published: 0,
    in_review: 0,
    unpublished: 0,
  };
  const byItem = new Map<string, Readonly<Record<MemoryRoomPublishStatus, number>>>();
  for (const [itemId, draft] of savedByItem) {
    const counts = countByStatus(draft);
    byItem.set(itemId, counts);
    for (const key of MEMORY_ROOM_PUBLISH_STATUSES) totals[key] += counts[key];
  }
  return { statusTotals: totals, countsByItem: byItem };
}
