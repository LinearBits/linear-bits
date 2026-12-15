import { useMemo } from 'react';
import {
  createTypeAlongSound,
  type SoundPack,
  type TypeAlongSound,
} from '@linearbits/typealong/sound';
import { playOneShotTone } from '@/lib/utils/webAudio';

export type { SoundPack, TypeAlongSound };

export function useTypeAlongSound(enabled: boolean, pack: SoundPack = 'mech'): TypeAlongSound {
  return useMemo<TypeAlongSound>(
    () => createTypeAlongSound(enabled, pack, playOneShotTone),
    [enabled, pack],
  );
}
