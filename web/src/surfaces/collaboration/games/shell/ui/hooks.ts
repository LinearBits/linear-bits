import { useCallback, useSyncExternalStore } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useMediaQuery } from '../../lib/utils/useMediaQuery';
import { isSoundMuted, subscribeSoundMuted, toggleSoundMuted } from '../../lib/utils/audio';

export type SoundMuteState = readonly [muted: boolean, toggleMuted: () => void];

/** True when the user asked the OS to reduce motion. */
export function usePrefersReducedMotion(): boolean {
  return useMediaQuery('(prefers-reduced-motion: reduce)');
}

/** Live-bound sound mute state plus a toggle, backed by lib/audio. */
export function useSoundMuted(): SoundMuteState {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => subscribeSoundMuted(runtime, listener),
    [runtime],
  );
  const getSnapshot = useCallback(() => isSoundMuted(runtime), [runtime]);
  const toggle = useCallback(() => toggleSoundMuted(runtime), [runtime]);
  const muted = useSyncExternalStore(subscribe, getSnapshot, () => true);
  return [muted, toggle];
}
