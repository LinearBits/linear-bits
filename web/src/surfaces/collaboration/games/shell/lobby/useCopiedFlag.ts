import { useCallback } from 'react';
import { useTimedKey } from '@/lib/hooks/useTimedKey';

/** A "Copied!" flag that clears itself after `ms`, and never fires after unmount. */
export function useCopiedFlag(ms: number): [boolean, () => void] {
  const { key, mark } = useTimedKey<true>(ms);
  const markCopied = useCallback(() => mark(true), [mark]);
  return [key !== null, markCopied];
}
