/**
 * Publication lifecycle for a memory room. Admin writes this; the learner
 * mirror reports it. Visibility for learners is `hidden`, which the server
 * derives as `status !== 'published'` — the same rule `memoryRoomHiddenFor`
 * encodes so the two clients cannot disagree.
 *
 * A room with no override row at all is `published`: catalog art is live by
 * default, so an operator only records a departure from that.
 */
export type MemoryRoomPublishStatus = 'published' | 'in_review' | 'unpublished';

export const MEMORY_ROOM_PUBLISH_STATUSES: readonly MemoryRoomPublishStatus[] = [
  'published',
  'in_review',
  'unpublished',
];

export const MEMORY_ROOM_STATUS_LABEL: Readonly<Record<MemoryRoomPublishStatus, string>> = {
  published: 'Published',
  in_review: 'In review',
  unpublished: 'Unpublished',
};

/** The verb for moving a room INTO each state — what the button says. */
export const MEMORY_ROOM_STATUS_ACTION: Readonly<Record<MemoryRoomPublishStatus, string>> = {
  published: 'Publish',
  in_review: 'Send to review',
  unpublished: 'Unpublish',
};

/** Learner visibility, derived from the lifecycle exactly as the server does. */
export function memoryRoomHiddenFor(status: MemoryRoomPublishStatus): boolean {
  return status !== 'published';
}

/**
 * Visibility for a public override row. When the lifecycle field is present it
 * wins over a stale or missing `hidden` flag, so the learner mirror cannot
 * disagree with the review desk.
 */
export function memoryRoomHiddenFromOverride(row: {
  publishStatus?: unknown;
  hidden: boolean;
}): boolean {
  if (row.publishStatus == null || row.publishStatus === '') return row.hidden;
  return isMemoryRoomPublishStatus(row.publishStatus)
    ? memoryRoomHiddenFor(row.publishStatus)
    : true;
}

export function isMemoryRoomPublishStatus(value: unknown): value is MemoryRoomPublishStatus {
  return MEMORY_ROOM_PUBLISH_STATUSES.includes(value as MemoryRoomPublishStatus);
}

/**
 * Every write is audited, and the server enforces the same 3-500 bound on the
 * operator's reason. Stated once so the overrides panel, the annotation tool
 * and the endpoints cannot drift into disagreeing about what it rejects.
 */
export function validateMemoryRoomReason(reason: string): string {
  const length = reason.trim().length;
  if (length < 3 || length > 500) return 'Reason must be 3-500 characters.';
  return '';
}
