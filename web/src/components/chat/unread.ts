/**
 * Messages after the last one read. The room keeps only its newest messages,
 * so a count stops moving once the log is full; the last-read id still finds
 * where reading stopped. A read message that has scrolled off the log means
 * everything left is newer.
 */
export function unreadAfter(
  messages: readonly { id: string }[],
  lastReadId: string | null,
): number {
  if (lastReadId == null) return messages.length;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index]!.id === lastReadId) return messages.length - 1 - index;
  }
  return messages.length;
}
