import { useCallback } from 'react';
import { buildRunnableProgram } from '@/lib/run';
import { isPrimaryChainVariant, type CodeVariant } from '@/domain/learn/codeVariants';
import { usePremiumActionIntentHandler } from '@/surfaces/commerce/billing/checkout/premiumActionResume';
import type { PremiumActionIntent } from '@/store/billing/premiumActionIntent';

export type PreparedProgram = ReturnType<typeof buildRunnableProgram>;

export const PREPARE_DEBOUNCE_MS = 150;

/**
 * A `prepared` view that builds on first read instead of on render. The run path
 * needs the live draft, but building it eagerly re-ran the whole program assembly
 * (several regex scans over the source) on every keystroke.
 */
export function lazyPrepared(build: () => PreparedProgram): PreparedProgram {
  let resolved: PreparedProgram | null = null;
  const resolve = () => (resolved ??= build());
  return {
    get ok() {
      return resolve().ok;
    },
    get error() {
      const current = resolve();
      return current.ok ? '' : current.error;
    },
    get program() {
      const current = resolve();
      return current.ok ? current.program : undefined;
    },
  } as unknown as PreparedProgram;
}

export function useRunStudioPremiumResume({
  itemId,
  practiceAllowed,
  debugSupported,
  runnable,
  running,
  suiteRunning,
  enterDebugMode,
  variants,
  setActive,
  setReferenceOpen,
}: {
  itemId: string;
  practiceAllowed: boolean;
  debugSupported: boolean;
  runnable: boolean;
  running: boolean;
  suiteRunning: boolean;
  enterDebugMode: () => void;
  variants: readonly CodeVariant[];
  setActive: (index: number) => void;
  setReferenceOpen: (open: boolean) => void;
}): void {
  const resumePremiumAction = useCallback(
    (intent: PremiumActionIntent): boolean => {
      if ('itemId' in intent && intent.itemId !== itemId) return false;
      if (intent.kind === 'start-debug-trace') {
        if (!practiceAllowed || !debugSupported || !runnable || running || suiteRunning) {
          return false;
        }
        enterDebugMode();
        return true;
      }
      if (intent.kind === 'open-alternative-solution') {
        if (!practiceAllowed) return false;
        const alternativeIndex = variants.findIndex((variant) => !isPrimaryChainVariant(variant));
        if (alternativeIndex < 0) return false;
        setActive(alternativeIndex);
        setReferenceOpen(true);
        return true;
      }
      return false;
    },
    [
      debugSupported,
      enterDebugMode,
      itemId,
      practiceAllowed,
      runnable,
      running,
      setActive,
      setReferenceOpen,
      suiteRunning,
      variants,
    ],
  );
  usePremiumActionIntentHandler(resumePremiumAction);
}
