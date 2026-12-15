import { useCallback } from 'react';
import { ASSEMBLE_BLOCKS_DEFAULT, clampAssembleBlocksPct } from '@/lib/editor/resizeSplit';
import { readStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { createMemoryStore, createSyncStore } from '@/store/createSyncStore';
import { usePersonalizedStore } from './personalizationScope';

export interface AssembleLayoutPrefs {
  blocksPct: number;
}

const KEY = STORAGE_KEYS.ASSEMBLE_LAYOUT;
const DEFAULTS: AssembleLayoutPrefs = {
  blocksPct: ASSEMBLE_BLOCKS_DEFAULT,
};

function clampPrefs(data: Partial<AssembleLayoutPrefs>): AssembleLayoutPrefs {
  return {
    blocksPct: clampAssembleBlocksPct(
      typeof data.blocksPct === 'number' && Number.isFinite(data.blocksPct)
        ? data.blocksPct
        : DEFAULTS.blocksPct,
    ),
  };
}

function load(): AssembleLayoutPrefs {
  const data = readStorageJson(
    KEY,
    null as Partial<AssembleLayoutPrefs> | null,
    (value): value is Partial<AssembleLayoutPrefs> => value !== null && typeof value === 'object',
  );
  return data ? clampPrefs(data) : DEFAULTS;
}

const store = createSyncStore<AssembleLayoutPrefs>(KEY, load);
const temporary = createMemoryStore<AssembleLayoutPrefs>(DEFAULTS);

export function useAssembleLayoutPrefs(): [
  AssembleLayoutPrefs,
  (patch: Partial<AssembleLayoutPrefs>) => void,
] {
  const [current, target] = usePersonalizedStore(store, temporary);
  const set = useCallback(
    (patch: Partial<AssembleLayoutPrefs>) => {
      target.set(clampPrefs({ ...target.get(), ...patch }));
    },
    [target],
  );
  return [current, set];
}

/** Exposed for tests — clamps respect ASSEMBLE_BLOCKS_* bounds. */
export function clampAssembleLayoutPrefs(data: Partial<AssembleLayoutPrefs>): AssembleLayoutPrefs {
  return clampPrefs(data);
}
