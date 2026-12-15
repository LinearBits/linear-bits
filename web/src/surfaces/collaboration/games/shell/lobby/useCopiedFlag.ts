import { useCallback, useEffect, useRef, useState } from 'react';

/** A "Copied!" flag that clears itself after `ms`, and never fires after unmount. */
export function useCopiedFlag(ms: number): [boolean, () => void] {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timer.current != null) window.clearTimeout(timer.current);
    },
    [],
  );
  const markCopied = useCallback(() => {
    setCopied(true);
    if (timer.current != null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setCopied(false);
    }, ms);
  }, [ms]);
  return [copied, markCopied];
}
