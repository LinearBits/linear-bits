/**
 * Shared Game Night services: local persistence (photo gallery, best scores,
 * mute), image preparation, and WebAudio sound effects. Everything is stored
 * on-device only (localStorage) — no backend.
 */

import {
  accountLocalKey,
  createModuleStateStore,
  readAccountLocalItem,
} from '@/lib/persistence/moduleState';
import { getAudioContext } from '@/lib/utils/webAudio';
import { readStorageJson, readStorageText } from '../../store/persistence/storage';
import { formatClock } from '../ui/clock';

const ERP_PUZZLE_CLOUD_EXTENSION = 'erp-games';
const GALLERY_KEY = 'lb.erp.games.puzzle-gallery.v1';
const BEST_KEY = 'lb.erp.games.puzzle-best.v1';
const MUTED_KEY = 'lb.erp.games.puzzle-muted.v1';
const stateStore = createModuleStateStore(ERP_PUZZLE_CLOUD_EXTENSION, {
  localPrefix: 'lb.erp.games.',
});

export interface SavedPuzzle {
  id: string;
  name: string;
  dataUrl: string;
  createdAt: number;
}

export interface BestScore {
  ms: number;
  moves: number;
}

function isSavedPuzzleList(value: unknown): value is SavedPuzzle[] {
  return (
    Array.isArray(value) &&
    value.every(
      (p) =>
        p &&
        typeof p === 'object' &&
        typeof (p as SavedPuzzle).id === 'string' &&
        typeof (p as SavedPuzzle).name === 'string' &&
        typeof (p as SavedPuzzle).dataUrl === 'string',
    )
  );
}

export function readGallery(): SavedPuzzle[] {
  return readStorageJson<SavedPuzzle[]>(GALLERY_KEY, [], isSavedPuzzleList);
}

/** Persist the gallery; returns false when storage rejects it (quota, privacy mode). */
export function writeGallery(puzzles: SavedPuzzle[]): boolean {
  try {
    globalThis.localStorage.setItem(GALLERY_KEY, JSON.stringify(puzzles));
    return true;
  } catch {
    return false;
  }
}

function readAccountJson<T>(baseKey: string, fallback: T, accountId?: string | null): T {
  try {
    const raw = readAccountLocalItem(globalThis.localStorage, baseKey, accountId);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function readBestScores(): Record<string, BestScore> {
  const current = readAccountJson<Record<string, BestScore>>(BEST_KEY, {});
  if (readStorageText(accountLocalKey(BEST_KEY)) === null) {
    stateStore.hydrate<Record<string, BestScore>>('puzzle-best.v1', (remote, accountId) => {
      if (!remote || typeof remote !== 'object' || Array.isArray(remote)) return;
      try {
        const key = accountLocalKey(BEST_KEY, accountId);
        if (globalThis.localStorage.getItem(key) === null) {
          globalThis.localStorage.setItem(key, JSON.stringify(remote));
        }
      } catch {
        // ignore
      }
    });
  }
  return current;
}

/** Records a finish; returns true when it beat the stored best AND persisted. */
export function recordScore(key: string, score: BestScore): boolean {
  const all = readBestScores();
  const prev = all[key];
  if (prev && prev.ms <= score.ms) return false;
  const next = { ...all, [key]: score };
  try {
    globalThis.localStorage.setItem(accountLocalKey(BEST_KEY), JSON.stringify(next));
    stateStore.scheduleWrite('puzzle-best.v1', next);
    return true;
  } catch {
    return false;
  }
}

export function readMuted(): boolean {
  return readAccountJson<boolean>(MUTED_KEY, false);
}

export function writeMuted(muted: boolean): void {
  try {
    globalThis.localStorage.setItem(accountLocalKey(MUTED_KEY), JSON.stringify(muted));
  } catch {
    // ignore storage failures
  }
  stateStore.scheduleWrite('puzzle-muted.v1', muted);
}

export function formatTime(ms: number): string {
  return formatClock(ms / 1000);
}

const MAX_EDGE = 900;

/** Read + downscale an image file to a compact JPEG data URL. */
export function fileToPuzzleDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      if (!img.width || !img.height) {
        reject(new Error('Could not read that image'));
        return;
      }
      const scale = Math.min(1, MAX_EDGE / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas unavailable'));
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that image'));
    };
    img.src = url;
  });
}

export function puzzleNameFromFile(file: File): string {
  const base = file.name
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  return (base || 'My photo').slice(0, 40);
}

/* ---------------------------------------------------------------- sounds -- */

function ctx(): AudioContext | null {
  try {
    const audioCtx = getAudioContext();
    if (!audioCtx) return null;
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    return audioCtx;
  } catch {
    return null;
  }
}

function tone(
  ac: AudioContext,
  freq: number,
  at: number,
  dur: number,
  type: OscillatorType,
  gain: number,
): void {
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(gain, ac.currentTime + at);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + at + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(ac.currentTime + at);
  osc.stop(ac.currentTime + at + dur + 0.02);
}

/** Bright two-note click for a successful match/snap. */
export function playSnap(): void {
  const ac = ctx();
  if (!ac) return;
  tone(ac, 660, 0, 0.09, 'sine', 0.12);
  tone(ac, 990, 0.06, 0.12, 'sine', 0.1);
}

/** Soft low thud for a miss. */
export function playMiss(): void {
  const ac = ctx();
  if (!ac) return;
  tone(ac, 150, 0, 0.14, 'triangle', 0.16);
  tone(ac, 110, 0.02, 0.16, 'sine', 0.12);
}

/** Tiny click for a card flip or tile slide. */
export function playTick(): void {
  const ac = ctx();
  if (!ac) return;
  tone(ac, 440, 0, 0.05, 'triangle', 0.08);
}

/** Descending plop for a disc landing. */
export function playPlop(): void {
  const ac = ctx();
  if (!ac) return;
  tone(ac, 520, 0, 0.06, 'sine', 0.1);
  tone(ac, 300, 0.05, 0.1, 'sine', 0.12);
}

/** Little fanfare for winning. */
export function playWin(): void {
  const ac = ctx();
  if (!ac) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((f, i) => tone(ac, f, i * 0.12, 0.28, 'sine', 0.12));
  tone(ac, 1318.5, 0.48, 0.4, 'sine', 0.08);
}
