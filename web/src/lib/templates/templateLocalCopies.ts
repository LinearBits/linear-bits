import { accountLocalKey } from '@/lib/persistence/moduleState';
import { eachStorageKey } from '@/lib/persistence/safeStorage';
import { currentAccountSession } from '@/lib/session/accountSession';
import {
  mergeTemplateLibraries,
  readTemplateLibrary,
  type TemplateLibraryState,
} from './templateLibraryState';

const STORES = 'linearbits:mod:templates-';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A library as this browser keeps it. `pending` marks changes the account does not have yet. */
export const localCopy = (state: TemplateLibraryState, pending: boolean) =>
  pending ? { ...state, pending } : state;

export const isPendingCopy = (value: unknown): boolean =>
  isRecord(value) && value['pending'] === true;

function parsed(text: string | null): unknown {
  try {
    return JSON.parse(text ?? 'null');
  } catch {
    return null;
  }
}

/** The surfaces this account, or this guest, has a copy of in the browser. */
export function localTemplateSurfaces(storeId: string, onlyPending = false): string[] {
  const prefix = `linearbits:mod:${storeId}:`;
  const suffix = accountLocalKey('');
  const surfaces: string[] = [];
  eachStorageKey(prefix, (key, storage) => {
    if (!key.endsWith(suffix)) return;
    const surface = key.slice(prefix.length, key.length - suffix.length);
    if (!surface || surface.includes('@')) return;
    if (!onlyPending || isPendingCopy(parsed(storage.getItem(key)))) surfaces.push(surface);
  });
  return surfaces;
}

/**
 * Give what a guest made here to the account that signs in, as the rest of the app
 * does. All of it moves at once and the guest's copy goes, so none of it can reach
 * the next account.
 */
export function claimGuestTemplates(): void {
  const { accountId } = currentAccountSession();
  if (!accountId) return;
  eachStorageKey(STORES, (key, storage) => {
    const guest = key.includes('@') ? null : storage.getItem(key);
    if (guest === null) return;
    const mine = accountLocalKey(key, accountId);
    const joined = mergeTemplateLibraries(
      readTemplateLibrary(parsed(storage.getItem(mine))),
      readTemplateLibrary(parsed(guest)),
    );
    // Removed first, so a full browser has room for the copy.
    storage.removeItem(key);
    try {
      storage.setItem(mine, JSON.stringify(localCopy(joined, true)));
    } catch {
      storage.setItem(key, guest);
    }
  });
}
