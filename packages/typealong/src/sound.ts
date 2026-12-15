export type SoundPack = 'off' | 'mech' | 'chip' | 'soft';

export type SoundWaveType = 'sine' | 'square' | 'sawtooth' | 'triangle';

export interface ToneCue {
  frequency: number;
  durationMs: number;
  type: SoundWaveType;
  peak: number;
  delayMs?: number;
}

export type TonePlayer = (cue: ToneCue) => void;

export interface TypeAlongSound {
  click: () => void;
  error: () => void;
  combo: (level: number) => void;
  lineDone: () => void;
  finish: () => void;
}

const NOOP = () => {};

export const NOOP_TYPEALONG_SOUND: TypeAlongSound = {
  click: NOOP,
  error: NOOP,
  combo: NOOP,
  lineDone: NOOP,
  finish: NOOP,
};

/** Build synthesized keypress audio cues over any platform-provided tone player. */
export function createTypeAlongSound(
  enabled: boolean,
  pack: SoundPack,
  playTone: TonePlayer,
): TypeAlongSound {
  if (!enabled || pack === 'off') return NOOP_TYPEALONG_SOUND;
  const tone = (
    frequency: number,
    durationMs: number,
    type: SoundWaveType,
    peak: number,
    delayMs = 0,
  ) => playTone({ frequency, durationMs, type, peak, delayMs });

  if (pack === 'chip') {
    return {
      click: () => tone(1320, 24, 'square', 0.025),
      error: () => tone(120, 140, 'square', 0.05),
      combo: (l) => tone(660 + Math.min(l, 12) * 70, 90, 'square', 0.045),
      lineDone: () => tone(990, 70, 'square', 0.035),
      finish: () => {
        tone(660, 90, 'square', 0.05, 0);
        tone(880, 90, 'square', 0.05, 80);
        tone(1320, 160, 'square', 0.055, 160);
      },
    };
  }
  if (pack === 'soft') {
    return {
      click: () => tone(1200, 34, 'sine', 0.02),
      error: () => tone(220, 120, 'sine', 0.035),
      combo: (l) => tone(440 + Math.min(l, 12) * 40, 110, 'sine', 0.035),
      lineDone: () => tone(660, 90, 'sine', 0.03),
      finish: () => {
        tone(440, 140, 'sine', 0.04, 0);
        tone(554, 140, 'sine', 0.04, 110);
        tone(659, 220, 'sine', 0.05, 220);
      },
    };
  }
  return {
    click: () => tone(1650, 28, 'sine', 0.03),
    error: () => tone(150, 130, 'sawtooth', 0.05),
    combo: (l) => tone(520 + Math.min(l, 12) * 55, 90, 'triangle', 0.05),
    lineDone: () => tone(880, 70, 'sine', 0.04),
    finish: () => {
      tone(523, 120, 'sine', 0.05, 0);
      tone(659, 120, 'sine', 0.05, 90);
      tone(784, 200, 'sine', 0.06, 180);
    },
  };
}
