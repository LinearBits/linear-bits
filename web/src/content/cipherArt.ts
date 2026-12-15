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

let pending: Promise<CipherArtManifest> | null = null;
let loaded: CipherArtManifest | null = null;

export function loadCipherArt(): Promise<CipherArtManifest> {
  pending ??= import('@/content/_generated/memoryLanguageCipherArt').then(
    (module) => {
      loaded = module.MEMORY_LANGUAGE_CIPHER_ART;
      return loaded;
    },
    (error: unknown) => {
      // A failed chunk load is not the manifest's final answer; the next caller retries.
      pending = null;
      throw error;
    },
  );
  return pending;
}

/** The manifest once it has resolved, so a remount paints art on its first frame. */
export function cipherArtSnapshot(): CipherArtManifest | null {
  return loaded;
}

export function resetCipherArtForTests(): void {
  pending = null;
  loaded = null;
}
