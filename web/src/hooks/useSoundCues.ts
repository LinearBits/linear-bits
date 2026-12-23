import { useEffect } from 'react';
import type { Frame } from '@/core/types';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { playOneShotTone } from '@/lib/utils/webAudio';

const SOUND_CUE_TONES = {
  good: { frequency: 660, durationMs: 120, releaseMs: 10, type: 'sine' as const, peak: 0.06 },
  bad: { frequency: 220, durationMs: 120, releaseMs: 10, type: 'sine' as const, peak: 0.06 },
  neutral: { frequency: 440, durationMs: 120, releaseMs: 10, type: 'sine' as const, peak: 0.06 },
} as const;

/** #121 Plays a short tone on each new frame, pitched by the move's tone. */
export function useSoundCues(enabled: boolean, frame: Frame | undefined) {
  const runtime = useAppRuntime();
  const moveTone = frame?.move.tone;
  const moveType = frame?.move.type;
  useEffect(() => {
    if (!enabled || !moveType) return;
    playOneShotTone({
      ...(moveTone === 'good'
        ? SOUND_CUE_TONES.good
        : moveTone === 'bad'
          ? SOUND_CUE_TONES.bad
          : SOUND_CUE_TONES.neutral),
      runtime,
    });
  }, [moveType, moveTone, frame, enabled, runtime]);
}
