/**
 * Small derived-preference helpers shared across the type-along feature set, so
 * every consumer answers "is motion off?" / "does sound play?" the same way.
 */
import type { TypeAlongPrefs } from '@/store/typealong/typeAlongStats';
import { prefersReducedMotion } from './typeAlongViewHelpers';

/**
 * All motion cues (shake, combo fill, bloom, connector tween, ghost caret,
 * whisper fade) are suppressed under the OS reduced-motion flag OR the learner's
 * explicit Still switch. Consult this everywhere instead of {@link prefersReducedMotion}
 * directly, so no cue can escape the Still toggle.
 */
export function motionStill(prefs: Pick<TypeAlongPrefs, 'stillMode'>): boolean {
  return prefs.stillMode || prefersReducedMotion();
}

/** Audio cues actually play only when the channel is `sound` and a pack is chosen. */
export function soundEnabled(prefs: Pick<TypeAlongPrefs, 'cueMode' | 'soundPack'>): boolean {
  return prefs.cueMode === 'sound' && prefs.soundPack !== 'off';
}
