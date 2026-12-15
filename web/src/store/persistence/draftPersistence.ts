import { recordCodeDraft } from './codeDrafts';
import {
  cancelPersistedDraftWrite,
  flushPersistedDraftWritesForTests,
  pendingPersistedDraft,
  schedulePersistedDraftWrite,
} from './persistedDraftWriteQueue';
import { readStorageText, tryRemoveStorageValue } from './storage';

export { flushPersistedDraftWritesForTests };

function normalizeDraftKey(draftKey: string): string {
  return draftKey.trim();
}

/**
 * Load a saved attempt — on an SPA item switch and on every full page load alike.
 *
 * A reload used to hide the attempt unless the previous page had set the
 * soft-reload marker, as a "hard refresh starts empty" rule. The marker was set
 * on every pagehide, so by then that rule only ever fired after a renderer
 * crash, a killed tab or a session restore: the editor showed the starter and
 * the first keystroke saved it over the hidden attempt. `itemSwitch` is kept for
 * callers; it no longer changes anything. Drafts are cleared only on explicit
 * user action.
 */
export function loadPersistedDraft(draftKey: string, _opts?: { itemSwitch?: boolean }): string {
  const key = normalizeDraftKey(draftKey);
  if (!key) return '';
  const pending = pendingPersistedDraft(key);
  if (pending !== undefined) return pending;
  return readStorageText(key, '') ?? '';
}

/** Persist the current attempt to localStorage. Empty string removes the key. */
export function savePersistedDraft(draftKey: string, value: string): void {
  if (value === '') {
    clearPersistedDraft(draftKey);
    return;
  }
  const key = normalizeDraftKey(draftKey);
  if (!key) return;
  schedulePersistedDraftWrite(key, value);
  recordCodeDraft(key, value);
}

/**
 * Remove a saved attempt from localStorage and record an empty sync row so the
 * clear rides the normal push channel and stays cleared across devices.
 */
export function clearPersistedDraft(draftKey: string): void {
  const key = normalizeDraftKey(draftKey);
  if (!key) return;
  cancelPersistedDraftWrite(key);
  if (!tryRemoveStorageValue(key)) schedulePersistedDraftWrite(key, '');
  recordCodeDraft(key, '');
}
