import { useLayoutEffect, useRef } from 'react';
import { CheckCircle2Icon, HomeIcon, RotateCcwIcon, XCircleIcon } from 'lucide-react';
import type { PatternQuestDef } from '@/content/patternQuests/types';

export function PatternQuestResults({
  quest,
  pct,
  correctCount,
  total,
  onRetry,
  onBack,
  onHome,
  takeFocus = false,
}: {
  quest: PatternQuestDef;
  pct: number;
  correctCount: number;
  total: number;
  onRetry: () => void;
  onBack: () => void;
  /** Jump straight back to the mobile browse home. */
  onHome?: () => void;
  /** The finished session held the keyboard focus: the verdict heading takes it. */
  takeFocus?: boolean;
}) {
  const passed = pct === 100;
  const headingRef = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (takeFocus) headingRef.current?.focus();
  }, [takeFocus]);

  return (
    <div className="ws-scroll flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-10 pt-6">
      <div className="mx-auto flex w-full max-w-sm flex-col items-center text-center">
        {passed ? (
          <CheckCircle2Icon className="h-12 w-12 text-good" />
        ) : (
          <XCircleIcon className="h-12 w-12 text-bad" />
        )}
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="mt-3 text-[length:var(--fs-2xl)] font-semibold text-ink outline-none"
        >
          {passed ? 'Quest cleared' : 'Keep drilling'}
        </h1>
        <p className="mt-1 text-[length:var(--fs-sm)] text-ink2">
          {quest.title} · {correctCount}/{total} correct ({pct}%)
        </p>
        <p className="mt-1 text-[length:var(--fs-xs)] text-ink3">
          Perfect run required · progress syncs when signed in
        </p>

        <div className="mt-6 flex w-full flex-col gap-2">
          <button
            tabIndex={0}
            type="button"
            onClick={onRetry}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent px-4 py-2.5 text-[length:var(--fs)] font-semibold text-[var(--accent-contrast)]"
          >
            <RotateCcwIcon className="h-4 w-4" />
            Retry quest
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={onBack}
            className="inline-flex w-full items-center justify-center rounded-full border border-edge px-4 py-2.5 text-[length:var(--fs)] font-medium text-ink2"
          >
            All topics
          </button>
          {onHome && (
            <button
              tabIndex={0}
              type="button"
              onClick={onHome}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-[length:var(--fs-sm)] font-medium text-ink3 hover:text-ink"
            >
              <HomeIcon className="h-4 w-4" />
              Mobile home
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
