import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import type { CodeStudioPhase } from '@/store/user-prefs';
import { useCodeStudioContent, useCodeStudioPhase } from '../hooks/useCodeStudio';

const PHASE_HINT: Record<CodeStudioPhase, string> = {
  reassemble: 'Drag the blocks into source order',
  recall: 'Rebuild it from memory',
};

const complexityPillClass = cn(
  'code-studio-footer__pill rounded-md border border-edge bg-panel2 px-2 py-0.5 font-mono text-ink',
  chromeText.sm,
);

/** Phase hint + complexity strip for Structure. Stage advance lives in footer nav. */
export function CodeStudioFooter() {
  const { streak, timeLabel, spaceLabel } = useCodeStudioContent();
  const { phase } = useCodeStudioPhase();

  if (phase === 'recall') return null;

  return (
    <div className="code-studio-footer nodrag flex shrink-0 flex-wrap items-center gap-2 border-t border-edge/60 px-2 py-1.5">
      <span className={cn('code-studio-footer__hint text-ink3', chromeText.sm)}>
        {PHASE_HINT[phase]}
      </span>
      {streak > 0 && (
        <span
          className={cn(
            'code-studio-footer__pill code-studio-footer__pill--good rounded-md bg-goodbg px-2 py-0.5 text-good',
            chromeText.sm,
          )}
        >
          streak {streak}
        </span>
      )}
      <span className="flex-1" />
      {timeLabel && <span className={complexityPillClass}>Time {timeLabel}</span>}
      {spaceLabel && <span className={complexityPillClass}>Space {spaceLabel}</span>}
      {!timeLabel && !spaceLabel && (
        <span className={cn('code-studio-footer__empty text-ink3', chromeText.sm)}>
          Complexity unavailable for this method
        </span>
      )}
    </div>
  );
}
