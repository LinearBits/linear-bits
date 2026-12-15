import { useCallback } from 'react';
import { useTimedKey } from '@/lib/hooks/useTimedKey';
import { COPY_FEEDBACK_MS } from '@/lib/utils/copyFeedback';
import { copyText } from '@/platform/clipboard';

/**
 * Copy-to-clipboard with timed success feedback across several targets: `copiedKey`
 * names the one just copied and reverts to `null` after `durationMs`. Each copy replaces
 * the pending timer, so an earlier copy — even of the same key — never clears a later one,
 * and nothing is scheduled or set once the owner unmounts.
 */
export function useKeyedCopyFeedback<K>(durationMs = COPY_FEEDBACK_MS) {
  const { key: copiedKey, mark: markCopied, reset } = useTimedKey<K>(durationMs);

  const copy = useCallback(
    async (key: K, text: string) => {
      const ok = await copyText(text);
      if (!ok) return false;
      markCopied(key);
      return true;
    },
    [markCopied],
  );

  // markCopied is for callers that do their own copying; reset clears at once.
  return { copiedKey, copy, markCopied, reset };
}

/** Copy-to-clipboard with timed success feedback for a single target. */
export function useCopyFeedback(durationMs = COPY_FEEDBACK_MS) {
  const keyed = useKeyedCopyFeedback<true>(durationMs);
  const { copy: copyKey, markCopied: markKeyCopied } = keyed;
  const copy = useCallback((text: string) => copyKey(true, text), [copyKey]);
  const markCopied = useCallback(() => markKeyCopied(true), [markKeyCopied]);
  return { copied: keyed.copiedKey !== null, copy, markCopied, reset: keyed.reset };
}
