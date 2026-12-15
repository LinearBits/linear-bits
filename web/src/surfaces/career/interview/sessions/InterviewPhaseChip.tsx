import { cn } from '@/lib/utils/cn';
import { PHASE_CHIP, PHASE_LABEL, type Phase } from './InterviewSessionTypes';

export function PhaseChip({ phase, study }: { phase: Phase; study?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full px-2 text-[0.6875rem] font-semibold leading-[1.2rem]',
        PHASE_CHIP[phase],
      )}
    >
      {phase === 'live' ? (
        <span
          aria-hidden
          className="h-1.5 w-1.5 animate-pulse rounded-full bg-good motion-reduce:animate-none"
        />
      ) : null}
      {study && phase === 'ended' ? 'Closed' : PHASE_LABEL[phase]}
    </span>
  );
}
