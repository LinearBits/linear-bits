import { useEffect, useState } from 'react';
import { usePlayCue } from '../../lib/utils/audio';

interface Spin {
  readonly revealAt: number | null;
  readonly rolling: boolean;
}

const spinFor = (revealAt: number | null): Spin => ({
  revealAt,
  rolling: revealAt != null && revealAt > Date.now(),
});

/**
 * True while the "Surprise me" roulette is still rolling toward the host's
 * wall-clock `revealAt`; the reveal plays the GO cue on every client at once.
 * A new reveal time counts from the render that brings it, so the roulette and
 * the staged game never show for a frame without each other.
 */
export function useSpinReveal(revealAt: number | null): boolean {
  const playCue = usePlayCue();
  const [spin, setSpin] = useState(() => spinFor(revealAt));
  let current = spin;
  if (spin.revealAt !== revealAt) {
    current = spinFor(revealAt);
    setSpin(current);
  }
  const rolling = current.rolling;

  useEffect(() => {
    if (!rolling || revealAt == null) return;
    const id = window.setTimeout(
      () => {
        playCue('go');
        setSpin({ revealAt, rolling: false });
      },
      Math.max(0, revealAt - Date.now()) + 30,
    );
    return () => window.clearTimeout(id);
  }, [playCue, revealAt, rolling]);

  return rolling;
}
