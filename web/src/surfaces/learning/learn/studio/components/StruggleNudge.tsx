import { LightbulbIcon, LifeBuoyIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { nodeText } from '@linearbits/design/ui/typography';
import type { StruggleSignal } from '@/domain/learn/struggleSignals';

/**
 * A quiet, dismissible-by-progress nudge that appears when the rule-based
 * struggle detector fires. It never blocks the learner — it just surfaces the
 * lightest useful next step (a hint or a prerequisite refresher). The nudge
 * disappears on its own once the learner succeeds and the signal clears.
 */
export function StruggleNudge({
  struggle,
  onOfferHint,
}: {
  struggle: StruggleSignal;
  onOfferHint?: () => void;
}) {
  if (!struggle.struggling || struggle.intervention === 'none') return null;

  const prerequisite = struggle.intervention === 'suggest_prerequisite';
  const Icon = prerequisite ? LifeBuoyIcon : LightbulbIcon;

  return (
    <div
      role="status"
      className={cn(
        'code-studio-struggle mb-2 flex items-start gap-2 rounded-md border px-2.5 py-1.5',
        prerequisite
          ? 'border-warn/40 bg-warn/10 text-warn'
          : 'border-accent/40 bg-accent/10 text-ink2',
      )}
    >
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      <p className={cn('min-w-0 flex-1', nodeText['2xs'])}>{struggle.reason}</p>
      {!prerequisite && onOfferHint ? (
        <button
          tabIndex={0}
          type="button"
          onClick={onOfferHint}
          className={cn(
            'shrink-0 rounded border border-accent/50 px-1.5 py-0.5 font-semibold text-accent hover:bg-accent/15',
            nodeText['2xs'],
          )}
        >
          Show a hint
        </button>
      ) : null}
    </div>
  );
}
