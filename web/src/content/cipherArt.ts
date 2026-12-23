import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

/**
 * The public cipher-art manifest, loaded once and on demand.
 *
 * Every sign the memory language draws (beacons, props, settings, modifiers,
 * tones, climbs) has a hand-cropped thumb and a full reference sheet. The
 * manifest that names them is ~60 KB of paths and alt text, so surfaces outside
 * the Language Bible reach it only through this cached dynamic import and never
 * put it on their own route's critical path.
 */
type CipherArtEntry = Readonly<{
  thumb: string;
  tile: string;
  sheet: string;
  alt: string;
  sheetWidth: number;
  sheetHeight: number;
}>;

export type CipherArtManifest = Readonly<Record<string, CipherArtEntry>>;

interface CipherArtState {
  pending: Promise<CipherArtManifest> | null;
  loaded: CipherArtManifest | null;
}

const CIPHER_ART_TOKEN = createRuntimeToken<CipherArtState>('content/cipherArt');

function cipherArtStateFor(runtime: AppRuntime): CipherArtState {
  return runtime.get(CIPHER_ART_TOKEN, () => ({ pending: null, loaded: null }));
}

function importCipherArtManifest(): Promise<CipherArtManifest> {
  return import('@/content/_generated/memoryLanguageCipherArt').then(
    (module) => module.MEMORY_LANGUAGE_CIPHER_ART,
  );
}

export function loadCipherArt(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<CipherArtManifest> {
  const state = cipherArtStateFor(runtime);
  state.pending ??= importCipherArtManifest().then(
    (manifest) => {
      state.loaded = manifest;
      return manifest;
    },
    (error: unknown) => {
      // A failed chunk load is not the manifest's final answer; the next caller retries.
      state.pending = null;
      throw error;
    },
  );
  return state.pending;
}

/** The manifest once it has resolved, so a remount paints art on its first frame. */
export function cipherArtSnapshot(
  runtime: AppRuntime = currentAppRuntime(),
): CipherArtManifest | null {
  return cipherArtStateFor(runtime).loaded;
}

export function resetCipherArtForTests(runtime: AppRuntime = currentAppRuntime()): void {
  const state = cipherArtStateFor(runtime);
  state.pending = null;
  state.loaded = null;
}
