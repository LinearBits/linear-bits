export function createUploadPlan<Row extends { updatedAt: string }, Entry extends object>(
  limit: number,
  held?: WeakSet<Entry>,
) {
  const rows: Row[] = [];
  const entries = new Map<Row, Entry>();
  return {
    add(entry: Entry, encode: () => Row) {
      if (held?.has(entry)) return;
      const row = encode();
      rows.push(row);
      entries.set(row, entry);
    },
    finish() {
      // Both budgets drop from the tail. Preserve insertion order for equal timestamps.
      rows.sort((a, b) => (a.updatedAt === b.updatedAt ? 0 : a.updatedAt < b.updatedAt ? 1 : -1));
      const omittedBeforeChunking = rows.length > limit;
      if (omittedBeforeChunking) rows.length = limit;
      return { rows, entries, omittedBeforeChunking };
    },
  };
}

export function acknowledgeRows<Row, Entry extends object>(
  chunk: readonly Row[],
  entries: ReadonlyMap<Row, Entry>,
  held: WeakSet<Entry>,
  accepted?: (row: Row) => boolean,
): void {
  for (const row of chunk) {
    const entry = entries.get(row);
    if (entry && (!accepted || accepted(row))) held.add(entry);
  }
}
