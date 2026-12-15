/**
 * Where a signed-in account keeps its learning on this browser.
 *
 * `account` saves progress, notes, drafts, plans and review history to the
 * account so they follow the learner to any device. That needs Pro: a Free
 * account is device-only whatever it picks here. `device` keeps everything in
 * this browser even on Pro (someone who wants nothing stored with us, or a
 * shared machine they trust more than a server). Bookmarks and tags follow the
 * account on every plan and are not part of this choice.
 *
 * The choice is per account and per browser, and it survives sign-out: it is a
 * preference about this machine, not learning data.
 */
import { createSyncStore } from '@/store/createSyncStore';
import { readStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

export type LearningStorageMode = 'account' | 'device';

type DeviceOnlyAccounts = Record<string, true>;

const KEY = STORAGE_KEYS.LEARNING_STORAGE_MODE;
/** A browser rarely sees more than a handful of accounts; keep the map bounded. */
const MAX_ACCOUNTS = 32;

function isDeviceOnlyAccounts(value: unknown): value is DeviceOnlyAccounts {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.values(value as Record<string, unknown>).every((entry) => entry === true);
}

function load(): DeviceOnlyAccounts {
  return readStorageJson<DeviceOnlyAccounts>(KEY, {}, isDeviceOnlyAccounts);
}

const store = createSyncStore<DeviceOnlyAccounts>(KEY, load);

export function learningStorageModeFor(accountId: string | null | undefined): LearningStorageMode {
  const id = accountId?.trim();
  if (!id) return 'device';
  return store.get()[id] === true ? 'device' : 'account';
}

export function setLearningStorageMode(
  accountId: string | null | undefined,
  mode: LearningStorageMode,
): void {
  const id = accountId?.trim();
  if (!id) return;
  store.update((prev) => {
    if ((prev[id] === true) === (mode === 'device')) return prev;
    const next: DeviceOnlyAccounts = { ...prev };
    if (mode === 'device') next[id] = true;
    else delete next[id];
    const ids = Object.keys(next);
    if (ids.length > MAX_ACCOUNTS) {
      for (const stale of ids.slice(0, ids.length - MAX_ACCOUNTS)) {
        if (stale !== id) delete next[stale];
      }
    }
    return next;
  });
}

/** The account's chosen mode on this browser; `device` when nobody is signed in. */
export function useLearningStorageMode(accountId: string | null | undefined): LearningStorageMode {
  const id = accountId?.trim() ?? '';
  return store.useSelector((accounts) => (id && accounts[id] !== true ? 'account' : 'device'));
}

export function resetLearningStoragePrefsForTests(): void {
  store.set({});
}
