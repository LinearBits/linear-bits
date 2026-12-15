import { useState } from 'react';

/**
 * The pick a canvas card shows (problem, scene, article, animation) when that
 * pick is also written to its node data. Seeded from the data once, the card
 * kept its own copy forever: a collaborator's pick or a canvas undo rewrote the
 * data — and the header title with it — while the body stayed on the old one.
 * A changed data id now replaces the local pick; `onFollow` resets whatever
 * per-pick state the card keeps beside it.
 */
export function useNodeDataChoice(
  dataId: string | undefined,
  fallback: string,
  onFollow?: () => void,
): [string, (next: string) => void] {
  const [selected, setSelected] = useState(dataId ?? fallback);
  const [seenDataId, setSeenDataId] = useState(dataId);
  if (dataId !== seenDataId) {
    setSeenDataId(dataId);
    if (dataId && dataId !== selected) {
      setSelected(dataId);
      onFollow?.();
    }
  }
  return [selected, setSelected];
}
