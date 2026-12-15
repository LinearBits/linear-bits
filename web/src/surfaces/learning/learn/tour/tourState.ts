/**
 * Whether this browser has already been walked through the app.
 *
 * Device-local on purpose. The walkthrough explains the shape of the UI, not
 * the learner's data, so it belongs with the other device-local learn keys and
 * is cleared by `accountCleanupGate` on sign-out like all of them. A learner on
 * a second device gets it again, which is the behaviour we want — the tour is
 * about a screen they have not seen yet.
 */

import {
  readStorageJson,
  readStorageText,
  removeStorageValue,
  writeStorageJson,
  writeStorageText,
} from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import type { PageTourSurface } from './tourSurface';

const SEEN = '1';

export function hasSeenLearnTour(): boolean {
  return readStorageText(STORAGE_KEYS.LEARN_TOUR_SEEN, null) === SEEN;
}

/**
 * Written when the walkthrough ends for ANY reason — finished, skipped, or
 * closed. A learner who dismissed it must not meet it again on the next load.
 */
export function markLearnTourSeen(): void {
  writeStorageText(STORAGE_KEYS.LEARN_TOUR_SEEN, SEEN);
}

/** Used by the manual replay entry, and by tests that need a cold learner. */
export function forgetLearnTour(): void {
  removeStorageValue(STORAGE_KEYS.LEARN_TOUR_SEEN);
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

function seenPageTours(): string[] {
  return readStorageJson<string[]>(STORAGE_KEYS.LEARN_PAGE_TOURS_SEEN, [], isStringList);
}

/** Whether this browser has been shown the tour of one screen. */
export function hasSeenPageTour(surface: PageTourSurface): boolean {
  return seenPageTours().includes(surface);
}

/** Same rule as the walkthrough: any ending counts, except "never found it". */
export function markPageTourSeen(surface: PageTourSurface): void {
  const seen = seenPageTours();
  if (seen.includes(surface)) return;
  writeStorageJson(STORAGE_KEYS.LEARN_PAGE_TOURS_SEEN, [...seen, surface]);
}

/**
 * "Don't show page tours" — stops every automatic page tour on this browser.
 * Help → Tour this page still works; asking is not the nagging this turns off.
 */
export function pageToursMuted(): boolean {
  return readStorageText(STORAGE_KEYS.LEARN_PAGE_TOURS_OFF, null) === SEEN;
}

export function mutePageTours(): void {
  writeStorageText(STORAGE_KEYS.LEARN_PAGE_TOURS_OFF, SEEN);
}

/** Test-only: a cold browser for every page tour. */
export function forgetPageTours(): void {
  removeStorageValue(STORAGE_KEYS.LEARN_PAGE_TOURS_SEEN);
  removeStorageValue(STORAGE_KEYS.LEARN_PAGE_TOURS_OFF);
}
