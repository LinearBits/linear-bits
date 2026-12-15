import { useSyncExternalStore } from 'react';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { createMemoryStore, createSyncStore, type SyncStore } from '@/store/createSyncStore';
import { usePersonalizedStore } from '@/store/user-prefs/personalizationScope';
import { createServerSync, type ServerSync } from '@/store/persistence/sync/syncEngine';
import { SYNC_OK, syncFailure } from '@/lib/network/syncResult';
import { getUserSettings, mergeUserSettingsResult } from '@/platform';
import { STORAGE_KEYS, STORAGE_NS } from '@/store/storageKeys';
import { readStorageJson } from './storage';

/**
 * Learn-dashboard preparation profile + weekly goal.
 *
 * The profile shape (role focus, experience level, interview date) is owned by
 * the dashboard's interview blueprints, so this store round-trips raw JSON and
 * leaves normalization to `normalizeLearningProfile` — the command center stays
 * pure and a value that arrives from another client cannot crash this layer.
 *
 * Synced through the user-settings blob rather than a table of its own: the blob
 * already preserves keys it does not know about and `mergeUserSettings` is
 * serialized + abort-on-failed-read, so two settings patches can't lost-update
 * each other. Semantics are the shared last-write-wins + offline-first ones every
 * other learner store has, via the same `createServerSync` engine.
 */
export interface LearnProfileData {
  /** Raw, un-normalized preparation profile. */
  profile: unknown;
  weeklyGoal: number;
  /**
   * The learner chose the goal on this device. Without it a goal set back to
   * the default read as "never set", and a merge took the server's older value
   * over it. Never derived from a pull: every push stores a goal, chosen or not.
   */
  weeklyGoalSet?: true;
}

const DEFAULT_WEEKLY_GOAL = 5;

const KEY = `${STORAGE_NS}:learn-profile-sync`;
const EMPTY: LearnProfileData = { profile: null, weeklyGoal: DEFAULT_WEEKLY_GOAL };

/** The single clamp — input handlers, hydrate and the next load agree on bounds. */
function clampWeeklyGoal(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_WEEKLY_GOAL;
  return Math.max(1, Math.min(100, Math.round(value)));
}

function isLearnProfileData(value: unknown): value is LearnProfileData {
  return Boolean(value) && typeof value === 'object' && 'weeklyGoal' in (value as object);
}

/**
 * Reads the consolidated blob, falling back to the two pre-sync per-field keys so
 * an existing learner's interview date and weekly goal survive the move.
 */
function load(): LearnProfileData {
  const stored = readStorageJson<LearnProfileData | null>(KEY, null, isLearnProfileData);
  if (stored) {
    return {
      profile: stored.profile ?? null,
      weeklyGoal: clampWeeklyGoal(stored.weeklyGoal),
      ...(stored.weeklyGoalSet === true ? { weeklyGoalSet: true } : {}),
    };
  }
  return {
    profile: readStorageJson<unknown>(STORAGE_KEYS.LEARN_PROFILE, null),
    weeklyGoal: clampWeeklyGoal(readStorageJson<unknown>(STORAGE_KEYS.LEARN_WEEKLY_GOAL, null)),
  };
}

/** Last-write-wins on the whole record: remote is only adopted where local is empty. */
export function mergeLearnProfile(
  local: LearnProfileData,
  remote: LearnProfileData,
): LearnProfileData {
  const localGoalSet = local.weeklyGoalSet === true || local.weeklyGoal !== DEFAULT_WEEKLY_GOAL;
  return {
    profile: local.profile ?? remote.profile ?? null,
    weeklyGoal: localGoalSet ? local.weeklyGoal : remote.weeklyGoal,
    ...(local.weeklyGoalSet ? { weeklyGoalSet: true } : {}),
  };
}

// Explicitly annotated (here and on `store` below): the pull reads `store`, which
// is itself built from this engine's `save`, and TypeScript cannot infer through
// that cycle — without the annotations both collapse to `any`.
const profileSync: ServerSync<LearnProfileData> = createServerSync<LearnProfileData>({
  key: KEY,
  empty: EMPTY,
  pull: async (): Promise<LearnProfileData | null> => {
    const local = store.get();
    // A failed read is "no answer" (null), like every other adapter — never an
    // empty account, and never `local` posing as the server: handing local back
    // made the engine see remote === local, settle as synced, clear the unpushed
    // marker and skip the converge push, so an offline edit was later replaced
    // by the server's stale value and a guest import reported done unpushed.
    const result = await getUserSettings();
    if (!result.ok) return null;
    const settings = result.data;
    // A field the account has never stored falls back to this device's value —
    // otherwise the very first load after this shipped would REPLACE an existing
    // learner's migrated interview date with nothing and lose it for good. Safe
    // across accounts: `useLearningSync` resets every engine before a switch, so
    // `local` is empty by then.
    return {
      profile:
        settings?.learnProfile === undefined ? local.profile : (settings.learnProfile ?? null),
      weeklyGoal:
        settings?.weeklyGoal === undefined
          ? local.weeklyGoal
          : clampWeeklyGoal(settings.weeklyGoal),
    };
  },
  push: async (data) => {
    const put = await mergeUserSettingsResult({
      learnProfile: data.profile ?? null,
      weeklyGoal: data.weeklyGoal,
    });
    // null means the write was skipped (audience moved on) — retry it. An HTTP
    // rejection keeps its status so the engine can treat 4xx as permanent
    // instead of retrying a 401/413 every 30 s forever.
    if (put === null) return syncFailure(0, 'settings merge skipped');
    return put.ok ? SYNC_OK : syncFailure(put.status, put.error);
  },
  merge: mergeLearnProfile,
});

const store: SyncStore<LearnProfileData> = createSyncStore<LearnProfileData>(
  KEY,
  load,
  profileSync.save,
);
profileSync.attach(store);

/**
 * Whether this device has heard back from the account's profile since the last
 * reset (sign-in, sign-out, account switch): its first pull landed, or failed.
 * The engine hydrates at background priority, so on a new device an empty
 * profile says nothing about the account until then — an interview saved on
 * another device has simply not arrived yet.
 *
 * Tracked by wrapping the registered engine in place: the hydrate orchestrator
 * calls these methods on the same object, after the pulled value is applied.
 */
let firstSyncSettled = false;
let settleEpoch = 0;
const settleListeners = new Set<() => void>();

function setFirstSyncSettled(next: boolean): void {
  if (firstSyncSettled === next) return;
  firstSyncSettled = next;
  for (const listener of settleListeners) listener();
}

function settlesFirstSync(run: () => Promise<boolean>): () => Promise<boolean> {
  return () => {
    const epoch = settleEpoch;
    return run().finally(() => {
      // A pull that outlived a reset belongs to the account that left.
      if (epoch === settleEpoch) setFirstSyncSettled(true);
    });
  };
}

const resetEngine = profileSync.reset;
profileSync.hydrate = settlesFirstSync(profileSync.hydrate);
profileSync.hydrateReplace = settlesFirstSync(profileSync.hydrateReplace);
profileSync.reset = () => {
  settleEpoch += 1;
  setFirstSyncSettled(false);
  resetEngine();
};

function subscribeFirstSync(listener: () => void): () => void {
  settleListeners.add(listener);
  return () => settleListeners.delete(listener);
}

function readFirstSyncSettled(): boolean {
  return firstSyncSettled;
}

/** True once the account's profile has synced to this device (or the pull failed). */
export function useLearnProfileFirstSyncSettled(): boolean {
  return useSyncExternalStore(subscribeFirstSync, readFirstSyncSettled, readFirstSyncSettled);
}
const temporaryStore = createMemoryStore<LearnProfileData>(EMPTY);
onAccountStateCleared(() => temporaryStore.set(EMPTY));

export function useLearnProfile(): LearnProfileData {
  return usePersonalizedStore(store, temporaryStore)[0];
}

/**
 * The interview saved on this device.
 *
 * Pro sync scopes `useLearnProfile` to an empty memory store until the plan
 * resolves, and free accounts stay on that store. The interview is local for
 * both, so the chip, setup dialog, and upgrade lede read the persisted store.
 */
export function useDeviceLearnProfile(): LearnProfileData {
  return store.use();
}

export function learnProfileSnapshot(persist = true): LearnProfileData {
  return (persist ? store : temporaryStore).get();
}

export function saveLearnProfile(profile: unknown, persist = true): void {
  (persist ? store : temporaryStore).update((data) => ({ ...data, profile }));
}

/** Persists the clamped goal and returns it, so callers echo the stored value. */
export function saveWeeklyGoal(value: number, persist = true): number {
  const clamped = clampWeeklyGoal(value);
  (persist ? store : temporaryStore).update((data) => ({
    ...data,
    weeklyGoal: clamped,
    weeklyGoalSet: true,
  }));
  return clamped;
}
