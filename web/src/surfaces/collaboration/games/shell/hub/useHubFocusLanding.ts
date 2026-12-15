import { useCallback, useEffect, useRef } from 'react';
import { rescueFocus, useFocusRescue } from '@linearbits/sdk/ui';

/**
 * Room transitions often remove the focused control (the dock's buttons, the
 * finished match): land on the match, the roulette while it rolls, or the game
 * it was about. The roulette's pick takes focus once it is revealed. Only the
 * browse layer is watched: a running match leaves focus to the game, which
 * reclaims it for the next move.
 */
export function useHubFocusLanding(stagedId: string | null, spinning: boolean, started: boolean) {
  const hubRef = useRef<HTMLDivElement>(null);
  const browseRef = useRef<HTMLDivElement>(null);
  const lastStagedRef = useRef(stagedId);
  if (stagedId) lastStagedRef.current = stagedId;
  const landing = useCallback(() => {
    const root = hubRef.current;
    if (!root) return null;
    return (
      root.querySelector<HTMLElement>('[data-hub-landing]') ??
      root.querySelector<HTMLElement>(
        `[data-game-action="${lastStagedRef.current ?? ''}"]:not([disabled])`,
      ) ??
      root.querySelector<HTMLElement>('[data-game-action]:not([disabled])')
    );
  }, []);
  useFocusRescue(browseRef, { fallback: landing });
  const wasSpinning = useRef(spinning);
  useEffect(() => {
    if (wasSpinning.current && !spinning) rescueFocus(landing);
    wasSpinning.current = spinning;
  }, [spinning, landing]);
  const wasStarted = useRef(started);
  useEffect(() => {
    if (wasStarted.current && !started) rescueFocus(landing);
    wasStarted.current = started;
  }, [started, landing]);
  return { hubRef, browseRef };
}
