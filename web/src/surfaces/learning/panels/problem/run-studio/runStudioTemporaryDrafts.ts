import { readDraftJson } from '@/store/persistence/persistedDraftWriteQueue';
import { accountScopedMap } from '@/lib/session/accountScopedMap';

export const isString = (value: unknown): value is string => typeof value === 'string';
export const isNullableString = (value: unknown): value is string | null =>
  value === null || isString(value);

/**
 * Drafts for viewers who cannot save yet (identity settling, a read-only staff view): they
 * outlive a problem switch, not a reload or the account leaving. Guests and Free save like Pro.
 */
export const temporaryRunDrafts = accountScopedMap<string, string>();
export const temporaryRunInputs = accountScopedMap<string, string>();
/** Unsaved run buffers kept for this visit. Older problems drop out so a long session cannot retain every solution. */
export const TEMPORARY_RUN_LIMIT = 24;
export const temporaryKey = (ownerKey: string, key: string): string =>
  JSON.stringify([ownerKey, key]);

export function rememberTemporary(map: Map<string, string>, key: string, value: string): void {
  map.delete(key);
  map.set(key, value);
  while (map.size > TEMPORARY_RUN_LIMIT) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

/** Test hook: the maps are module-level and would otherwise leak between cases. */
export function clearTemporaryRunStoresForTests(): void {
  temporaryRunDrafts.clear();
  temporaryRunInputs.clear();
}

export function readStoredDraft(
  draftKey: string,
  canSave: boolean,
  ownerKey: string,
): string | null {
  if (!canSave) return temporaryRunDrafts.get(temporaryKey(ownerKey, draftKey)) ?? null;
  return readDraftJson<string | null>(draftKey, null, isNullableString);
}

export function readStoredInput(
  key: string,
  canSave: boolean,
  ownerKey: string,
  fallback: string,
): string {
  if (!canSave) return temporaryRunInputs.get(temporaryKey(ownerKey, key)) ?? fallback;
  return readDraftJson<string>(key, fallback, isString);
}

/** Storage events carry the raw serialized value; the draft key holds a JSON string. */
export function decodeDraftValue(raw: string): string | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return isString(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
