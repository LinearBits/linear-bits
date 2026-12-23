/**
 * Wires the pure games sound engine (@/lib/utils/audio) to the store's
 * persistence for the "muted" preference. Keeps the store dependency in the
 * shell/games layer instead of leaking it into lib. Call `ensureSoundConfig()`
 * from the arcade entry; it is idempotent.
 */
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { configureSoundPersistence } from '../lib/utils/audio';
import { readStorageText, writeStorageText } from '../store/persistence';
import { STORAGE_KEYS } from '../store/storageKeys';

const MUTED = '1';
const UNMUTED = '0';

const SOUND_CONFIG_TOKEN = createRuntimeToken<{ configured: boolean }>(
  'collaboration/games-sound-config',
);

export function ensureSoundConfig(runtime: AppRuntime): void {
  const state = runtime.get(SOUND_CONFIG_TOKEN, () => ({ configured: false }));
  if (state.configured) return;
  configureSoundPersistence(runtime, readStorageText(STORAGE_KEYS.GAMES_MUTED) === MUTED, (muted) =>
    writeStorageText(STORAGE_KEYS.GAMES_MUTED, muted ? MUTED : UNMUTED),
  );
  state.configured = true;
}
