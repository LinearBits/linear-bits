/**
 * Link into the free room (Two Sum with the welcome dock) from a page that
 * cannot run the SPA navigation itself — a public atlas or company portal.
 *
 * It goes through `/start`, which forwards to Two Sum and asks for the dock;
 * the extra params (`ref`, `company`) ride along for attribution. The `/start`
 * walk that once opened a room per pattern is retired, so these links promise
 * the free room, never a pattern's own room.
 */
export function freeRoomEntryHref(extra: Readonly<Record<string, string>> = {}): string {
  const query = new URLSearchParams(extra).toString();
  return `/start${query ? `?${query}` : ''}#room`;
}
