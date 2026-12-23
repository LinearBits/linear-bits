import { BadgeCheckIcon, ClipboardCheckIcon, EyeOffIcon } from 'lucide-react';
import type { ProblemMemoryRoom } from '@/lib/memory/problemMemoryRoom';
import type { AdminMemoryRoomOverride, MemoryRoomPublishStatus } from './memoryRoomsApi';

export type AdminRoomProblem = {
  itemId: string;
  title: string;
  pluginId?: string;
  courseId: string;
  topicId: string;
  topicTitle: string;
};

export type RoomOverrideDraft = {
  /**
   * Owned by the lifecycle actions, not by the draft: Publish / Send to review
   * / Unpublish write straight through to the server so each transition lands
   * in the audit log under its own name. It lives in the draft only so a card
   * renders one consistent snapshot, and so the version a later Save echoes
   * back stays in step with the transition that just bumped it.
   */
  publishStatus: MemoryRoomPublishStatus;
  statusNote: string | null;
  /** Null for a room no operator has ever touched — it has always been published. */
  statusChangedAt: string | null;
  statusBy: string | null;
  isDefault: boolean;
  sortOrder: number | null;
  version: number;
};

export const STATUS_TONE: Readonly<Record<MemoryRoomPublishStatus, string>> = {
  published:
    'border-[color:color-mix(in_srgb,var(--good)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] text-good',
  in_review:
    'border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn',
  unpublished:
    'border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] text-bad',
};

export const STATUS_ICON = {
  published: BadgeCheckIcon,
  in_review: ClipboardCheckIcon,
  unpublished: EyeOffIcon,
} as const;

/** What each transition means for learners — shown on the confirm dialog. */
export const STATUS_CONSEQUENCE: Readonly<Record<MemoryRoomPublishStatus, string>> = {
  published: 'Learners see this room in the problem gallery again.',
  in_review: 'The room is withheld from learners while it sits at the review desk.',
  unpublished: 'The room is pulled from every learner gallery until it is published again.',
};

export type ProblemDraft = {
  /** Room ids in display order. */
  order: string[];
  rooms: Record<string, RoomOverrideDraft>;
  reason: string;
};

function orderRoomIds(
  rooms: readonly ProblemMemoryRoom[],
  overridesForItem: ReadonlyMap<string, AdminMemoryRoomOverride>,
): string[] {
  return rooms
    .map((room, index) => ({ room, index }))
    .sort((a, b) => {
      const weightA = overridesForItem.get(a.room.id)?.sortOrder ?? Number.MAX_SAFE_INTEGER;
      const weightB = overridesForItem.get(b.room.id)?.sortOrder ?? Number.MAX_SAFE_INTEGER;
      return weightA !== weightB ? weightA - weightB : a.index - b.index;
    })
    .map(({ room }) => room.id);
}

export function buildProblemDraft(
  rooms: readonly ProblemMemoryRoom[],
  overridesForItem: ReadonlyMap<string, AdminMemoryRoomOverride>,
): ProblemDraft {
  const rooms_: Record<string, RoomOverrideDraft> = {};
  for (const room of rooms) {
    if (!room.id) continue;
    const override = overridesForItem.get(room.id);
    rooms_[room.id] = {
      // No override row means published: art that reaches the catalog is live
      // by default, so an operator only ever records a departure from that.
      publishStatus: override?.publishStatus ?? 'published',
      statusNote: override?.statusNote ?? null,
      statusChangedAt: override?.statusChangedAt ?? null,
      statusBy: override?.updatedBy ?? null,
      isDefault: override?.isDefault ?? false,
      sortOrder: override?.sortOrder ?? null,
      version: override?.version ?? 0,
    };
  }
  return { order: orderRoomIds(rooms, overridesForItem), rooms: rooms_, reason: '' };
}

export function cloneDraft(draft: ProblemDraft): ProblemDraft {
  return {
    order: [...draft.order],
    rooms: Object.fromEntries(Object.entries(draft.rooms).map(([id, room]) => [id, { ...room }])),
    reason: draft.reason,
  };
}

/**
 * Moves a draft edited while a save was in flight onto the snapshot that save
 * returned: the operator's order, default pin and reason stay, while the
 * server-owned status and version fields come from the new snapshot so the next
 * save does not 409 on the version this one bumped.
 */
export function rebaseDraft(
  draft: ProblemDraft,
  submitted: ProblemDraft,
  saved: ProblemDraft,
): ProblemDraft {
  const rooms: Record<string, RoomOverrideDraft> = {};
  for (const [id, room] of Object.entries(saved.rooms)) {
    const mine = draft.rooms[id];
    rooms[id] = mine
      ? { ...room, isDefault: mine.isDefault, sortOrder: mine.sortOrder }
      : { ...room };
  }
  const order = draft.order.filter((id) => id in rooms);
  for (const id of saved.order) if (!order.includes(id)) order.push(id);
  // The submitted reason was spent by the save; one typed since is kept.
  const reason = draft.reason === submitted.reason ? '' : draft.reason;
  return { order, rooms, reason };
}

// Drafts are replaced, never mutated, so one serialization per object holds —
// a keystroke in one card no longer re-serializes every card's pair.
const draftStateKeys = new WeakMap<ProblemDraft, string>();

/** Compares everything except `reason` — the field a save clears but a reload never should. */
export function draftStateKey(draft: ProblemDraft): string {
  let key = draftStateKeys.get(draft);
  if (key === undefined) {
    key = JSON.stringify({ order: draft.order, rooms: draft.rooms });
    draftStateKeys.set(draft, key);
  }
  return key;
}

export function renumber(
  order: readonly string[],
  rooms: Record<string, RoomOverrideDraft>,
): Record<string, RoomOverrideDraft> {
  const next = { ...rooms };
  order.forEach((id, index) => {
    const current = next[id];
    if (current) next[id] = { ...current, sortOrder: index };
  });
  return next;
}

export function roomLabel(room: ProblemMemoryRoom): string {
  return room.variant ? `${room.name} — ${room.variant}` : room.name;
}

export function countByStatus(
  draft: ProblemDraft,
): Readonly<Record<MemoryRoomPublishStatus, number>> {
  const counts: Record<MemoryRoomPublishStatus, number> = {
    published: 0,
    in_review: 0,
    unpublished: 0,
  };
  for (const room of Object.values(draft.rooms)) counts[room.publishStatus] += 1;
  return counts;
}
