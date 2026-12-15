import { readStorageJson, writeStorageText } from '@/store/persistence/storage';

type StoredAudience = { kind: 'guest' } | { kind: 'account'; userId: string };

interface StoredEnvelope<T> {
  version: 2;
  audience: StoredAudience;
  data: T;
}

export interface AudienceEnvelopeConfig<T> {
  key: string;
  /** The blob when nothing trustworthy is stored. */
  empty: T;
  isData: (value: unknown) => value is T;
  normalize: (raw: T) => T;
}

interface StoredAudienceRead<T> {
  /** Account that owns the stored bytes; null for a local visitor. */
  accountAudience: string | null;
  data: T;
}

export interface AudienceEnvelope<T> {
  /** Owner + data as persisted. The first call serves the read taken at creation. */
  read: () => StoredAudienceRead<T>;
  /** Write `value` as owned by `accountAudience` (null = guest). */
  persist: (accountAudience: string | null, value: T) => void;
}

/**
 * Device-local blob stamped with who owns it, so a shared browser never shows
 * one account's offline estimate to the next visitor.
 *
 * Anything that is not a well-formed envelope (a raw blob, or bytes with no
 * trustworthy audience) is quarantined: unowned bytes must never become visible
 * guest data.
 */
export function createAudienceEnvelope<T>(config: AudienceEnvelopeConfig<T>): AudienceEnvelope<T> {
  const { key, empty, isData, normalize } = config;

  const isStoredAudience = (value: unknown): value is StoredAudience => {
    if (!value || typeof value !== 'object') return false;
    const audience = value as Partial<StoredAudience>;
    return (
      audience.kind === 'guest' ||
      (audience.kind === 'account' &&
        typeof audience.userId === 'string' &&
        audience.userId.trim().length > 0)
    );
  };

  const isEnvelope = (value: unknown): value is StoredEnvelope<T> => {
    if (!value || typeof value !== 'object') return false;
    const stored = value as Partial<StoredEnvelope<T>>;
    return stored.version === 2 && isStoredAudience(stored.audience) && isData(stored.data);
  };

  const readStored = (): StoredAudienceRead<T> => {
    const raw = readStorageJson<unknown>(key, null);
    if (isEnvelope(raw)) {
      return {
        accountAudience: raw.audience.kind === 'account' ? raw.audience.userId : null,
        data: normalize(raw.data),
      };
    }
    return { accountAudience: null, data: empty };
  };

  // Read once at creation so the store's first `load` does not parse the blob twice.
  let initial: StoredAudienceRead<T> | null = readStored();

  const read = (): StoredAudienceRead<T> => {
    const stored = initial ?? readStored();
    initial = null;
    return stored;
  };

  const persist = (accountAudience: string | null, value: T): void => {
    const stored: StoredEnvelope<T> = {
      version: 2,
      audience:
        accountAudience === null ? { kind: 'guest' } : { kind: 'account', userId: accountAudience },
      data: value,
    };
    writeStorageText(key, JSON.stringify(stored));
  };

  return { read, persist };
}
