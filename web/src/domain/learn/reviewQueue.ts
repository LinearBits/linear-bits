/**
 * Due item ids at `now`, most overdue first (earliest due date wins, matching
 * `srsSortKey`'s overdue-before-everything ordering).
 */
export function reviewQueue(
  cards: Record<string, { due: number }>,
  now: number,
  limit?: number,
): string[] {
  const due = Object.entries(cards)
    .filter(([, card]) => card.due <= now)
    .sort((a, b) => a[1].due - b[1].due)
    .map(([id]) => id);
  return limit === undefined ? due : due.slice(0, Math.max(0, limit));
}

export function dueCount(cards: Record<string, { due: number }>, now: number): number {
  let count = 0;
  for (const card of Object.values(cards)) {
    if (card.due <= now) count += 1;
  }
  return count;
}
