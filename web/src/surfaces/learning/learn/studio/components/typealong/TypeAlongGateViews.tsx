import { ScanEyeIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { useSharedTick } from '@/surfaces/career/interview/useSharedTick';
import { wpmOf } from '@/store/typealong/typeAlongSession';
import {
  PracticeAccessContext,
  type CatalogItemAccessState,
} from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { LockedDrillStage } from '@/surfaces/learning/learn/premium/lockedDrillStage';
import { SourceEmptyState } from '../CodeStudioSourceNotice';

/**
 * Live WPM and its delta against the best run. The 1000ms clock lives in this
 * leaf so a tick repaints the number, not the whole pane and every TypeLine.
 */
export function LiveWpm({
  typedSoFar,
  startedAt,
  endedAt,
  frozen,
  now,
  variant,
  best,
}: {
  typedSoFar: number;
  startedAt: number | null;
  endedAt: number | null | undefined;
  frozen: boolean;
  now: () => number;
  variant: 'value' | 'delta';
  best?: number;
}) {
  const ticking = startedAt != null && endedAt == null && !frozen;
  useSharedTick(1000, ticking);
  const runSeconds = startedAt != null ? ((endedAt ?? now()) - startedAt) / 1000 : 0;
  const liveWpm = wpmOf(typedSoFar, runSeconds);
  if (variant === 'delta') {
    const vsBest = liveWpm - (best ?? 0);
    return (
      <span className={cn(chromeText['2xs'], vsBest >= 0 ? 'text-good' : 'text-bad')}>
        {vsBest >= 0 ? '▲' : '▼'}
        {Math.abs(vsBest)}
      </span>
    );
  }
  return <>{liveWpm}</>;
}

/** Open problem with no solution source — or whose source has not arrived. */
export function TypeAlongNoSource({ className }: { className: string | undefined }) {
  return (
    <div className={cn('grid min-h-0 flex-1 place-items-center p-6', className)}>
      <SourceEmptyState
        icon={<ScanEyeIcon className="h-4 w-4" />}
        title="No source"
        hint="This problem has no solution to type along with."
      />
    </div>
  );
}

/** Full item wall for a pane mounted outside the route-level gate. */
export function TypeAlongLocked({
  access,
  className,
}: {
  access: CatalogItemAccessState;
  className: string | undefined;
}) {
  return (
    <PracticeAccessContext.Provider value={access}>
      <LockedDrillStage
        drill="Type-along"
        shape="typing"
        className={cn('flex', className)}
        testId="typealong-locked"
      />
    </PracticeAccessContext.Provider>
  );
}
