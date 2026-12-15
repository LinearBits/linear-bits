/**
 * Carry each room's previous row array into a freshly parsed log when that
 * room's rows did not change.
 *
 * The recall and drill logs re-parse the whole stored string on any write, so
 * every room came back as a new array and each per-room reader
 * (`useRecallAttempts`, `useDrillScores`) re-rendered for writes to OTHER rooms.
 * Rows are compared by value, never by `at` alone: a recall session amends its
 * own record in place under the same start time.
 */
export function keepUnchangedRooms<Row>(
  previous: Readonly<Record<string, readonly Row[]>>,
  next: Record<string, readonly Row[]>,
  sameRow: (held: Row, fresh: Row) => boolean,
): Record<string, readonly Row[]> {
  for (const [itemId, rows] of Object.entries(next)) {
    const held = previous[itemId];
    if (
      held &&
      held !== rows &&
      held.length === rows.length &&
      held.every((row, index) => sameRow(row, rows[index]!))
    ) {
      next[itemId] = held;
    }
  }
  return next;
}
