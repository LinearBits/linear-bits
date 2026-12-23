import { useMemo } from 'react';
import {
  createTypeAlongSound,
  type SoundPack,
  type TypeAlongSound,
} from '@linearbits/typealong/sound';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { playOneShotTone } from '@/lib/utils/webAudio';

export type { SoundPack, TypeAlongSound };

export function useTypeAlongSound(enabled: boolean, pack: SoundPack = 'mech'): TypeAlongSound {
  const runtime = useAppRuntime();
  return useMemo<TypeAlongSound>(
    () => createTypeAlongSound(enabled, pack, (tone) => playOneShotTone({ ...tone, runtime })),
    [enabled, pack, runtime],
  );
}
