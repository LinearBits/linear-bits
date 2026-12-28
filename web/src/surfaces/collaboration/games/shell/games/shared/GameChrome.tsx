import { useEffect, useRef, type ReactNode } from 'react';
import { hapticError, hapticSuccess } from '@linearbits/shared/ui/haptic';
import { usePlayCue } from '../../../lib/utils/audio';
import { cn } from '@linearbits/shared/ui/cn';
import { TILE } from './chrome';

/** The inverted "vs" chip between two scores, in the room language (`GameCommonStrings.versus`). */
export function VsChip({ label, small = false }: { label: string; small?: boolean }) {
  return (
    <span
      className={cn(
        'rounded-full bg-ink px-2 py-0.5 font-black text-panel',
        small ? 'text-[length:var(--fs-2xs)] uppercase tracking-wide' : 'text-xs',
      )}
    >
      {label}
    </span>
  );
}

/** The quiet note a spectator (or a waiting guest) sees where the rematch button would be. */
export function SpectatorNote({
  children,
  large = false,
}: {
  children: ReactNode;
  large?: boolean;
}) {
  return (
    <p
      className={cn(
        'rounded-2xl border px-3 py-3 text-center font-semibold text-ink3 shadow-sm',
        TILE,
        large ? 'text-sm' : 'text-xs',
      )}
    >
      {children}
    </p>
  );
}

/**
 * Plays the end-of-match cue once when a summary mounts: a win at or above
 * `winAt`, a draw from half way, a loss below.
 */
export function SummaryCue({
  ratio,
  winAt,
  reduced,
}: {
  ratio: number;
  winAt: number;
  reduced: boolean;
}) {
  const playCue = usePlayCue();
  const firedRef = useRef(false);
  useEffect(() => {
    if (firedRef.current) return;
    firedRef.current = true;
    if (ratio >= winAt) {
      playCue('win');
      if (!reduced) hapticSuccess();
    } else if (ratio >= 0.5) {
      playCue('draw');
    } else {
      playCue('lose');
      hapticError();
    }
  }, [ratio, winAt, reduced, playCue]);
  return null;
}
