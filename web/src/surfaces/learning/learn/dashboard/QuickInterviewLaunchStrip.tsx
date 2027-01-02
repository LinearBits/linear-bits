import { CompassIcon, FlameIcon, SwordsIcon, TimerIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

export interface QuickInterviewLaunchStripProps {
  readonly weakestTopicName?: string | undefined;
  readonly onStartDuel: () => void;
  readonly onStartBlindMock: () => void;
  readonly onDrillWeakSpot: () => void;
  readonly onRetakeDiagnostic: () => void;
  readonly showDuel?: boolean;
  readonly showMock?: boolean;
}

/**
 * Zero-decision-fatigue 1-click interview launch strip: warm-up duel, timed
 * blind mock, weakest-pattern drill, and on-demand placement re-check.
 */
export function QuickInterviewLaunchStrip({
  weakestTopicName,
  onStartDuel,
  onStartBlindMock,
  onDrillWeakSpot,
  onRetakeDiagnostic,
  showDuel = true,
  showMock = true,
}: QuickInterviewLaunchStripProps) {
  return (
    <section
      data-testid="quick-interview-launch-strip"
      aria-label="Quick interview drills"
      className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4"
    >
      {showMock ? (
        <button
          tabIndex={0}
          type="button"
          onClick={onStartBlindMock}
          className={cn(
            'flex items-start gap-2.5 rounded-lg border border-accent/35 bg-accent-bg/60 p-3 text-left transition-[border-color,background-color,transform] duration-150 hover:border-accent hover:bg-accent-bg active:scale-[0.98]',
          )}
        >
          <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md bg-accent/15 text-accent">
            <TimerIcon className="size-4" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-ink">45-Min Blind Mock</span>
            <span className="mt-0.5 block text-xs text-ink2">Timed Mediums · tags hidden</span>
          </span>
        </button>
      ) : null}

      {showDuel ? (
        <button
          tabIndex={0}
          type="button"
          onClick={onStartDuel}
          className="flex items-start gap-2.5 rounded-lg border border-border-default bg-surface-100 p-3 text-left transition-[border-color,background-color,transform] duration-150 hover:border-border-control-hover hover:bg-panel2/50 active:scale-[0.98]"
        >
          <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md bg-panel2 text-ink">
            <SwordsIcon className="size-4" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-ink">30s Pattern Duel</span>
            <span className="mt-0.5 block text-xs text-ink2">Reflex drill across 14 patterns</span>
          </span>
        </button>
      ) : null}

      <button
        tabIndex={0}
        type="button"
        onClick={onDrillWeakSpot}
        className="flex items-start gap-2.5 rounded-lg border border-border-default bg-surface-100 p-3 text-left transition-[border-color,background-color,transform] duration-150 hover:border-border-control-hover hover:bg-panel2/50 active:scale-[0.98]"
      >
        <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md bg-warnbg text-warn">
          <FlameIcon className="size-4" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-xs font-semibold text-ink">
            {weakestTopicName ? `Fix ${weakestTopicName}` : 'Pattern Flowchart'}
          </span>
          <span className="mt-0.5 block text-xs text-ink2">
            {weakestTopicName ? 'Drill lowest-mastery gap' : 'Match constraints to Big-O'}
          </span>
        </span>
      </button>

      <button
        tabIndex={0}
        type="button"
        onClick={onRetakeDiagnostic}
        className="flex items-start gap-2.5 rounded-lg border border-border-default bg-surface-100 p-3 text-left transition-[border-color,background-color,transform] duration-150 hover:border-border-control-hover hover:bg-panel2/50 active:scale-[0.98]"
      >
        <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md bg-panel2 text-ink2">
          <CompassIcon className="size-4" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block text-xs font-semibold text-ink">Placement Check</span>
          <span className="mt-0.5 block text-xs text-ink2">Re-calibrate track baseline</span>
        </span>
      </button>
    </section>
  );
}
