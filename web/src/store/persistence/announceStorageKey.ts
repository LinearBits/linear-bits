import { safeLocalStorage } from '@/lib/persistence/safeStorage';

/**
 * Tell same-document readers that a per-item key changed under them.
 *
 * The browser only fires `storage` in OTHER documents, so an editor mounted on
 * the key never saw a value a server pull wrote behind its back: it kept its
 * stale buffer and the next keystroke pushed that buffer straight over the newer
 * remote value. Readers already know how to adopt a cross-tab event — give them
 * the same event for a same-tab sync write.
 */
export function announceStorageKey(key: string, newValue: string | null): void {
  if (typeof window === 'undefined' || typeof StorageEvent === 'undefined') return;
  window.dispatchEvent(
    new StorageEvent('storage', {
      key,
      newValue,
      storageArea: safeLocalStorage(),
    }),
  );
}
