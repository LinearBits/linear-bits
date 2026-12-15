import { useMemo, useRef } from 'react';

/** Monotonic request sequencer — ignore stale async results after newer calls. */
function createRequestSeq() {
  let current = 0;
  return {
    next(): number {
      current += 1;
      return current;
    },
    isLatest(id: number): boolean {
      return id === current;
    },
  };
}

/** Stable React handle for {@link createRequestSeq} (safe in effect/callback deps). */
export function useLatestRequest() {
  const seq = useRef(createRequestSeq());
  return useMemo(
    () => ({
      begin: () => seq.current.next(),
      isLatest: (id: number) => seq.current.isLatest(id),
    }),
    [],
  );
}
