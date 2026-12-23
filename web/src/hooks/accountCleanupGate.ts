/**
 * Bridges sign-out to the account-data cleanup that lives in useLearningSync's
 * module (the only module that eagerly imports every sync-engine store, so the
 * only place a full reset is guaranteed to cover them all).
 *
 * AuthProvider cannot import that module directly — it would pull every
 * persistence store into the auth chunk that marketing routes load. Instead the
 * sync module registers its cleanup here at load time, and sign-out asks for it:
 * run it now when the module is loaded, or persist a marker the next
 * useLearningSync mount consumes. Without this, signing out on a route with no
 * sync hooks left the whole account's learner state in localStorage, and the
 * next sign-in batch-uploaded it into the NEW account as a guest migration.
 */

import {
  eachStorageKey,
  safeLocalStorage,
  safeSessionStorage,
} from '@/lib/persistence/safeStorage';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { IDEA_BOARD_INBOX_KEY } from '@/lib/navigation/ideaBoardInbox';
import { announceAccountStateCleared } from '@/lib/session/accountStateCleared';
import { announceStorageKey } from '@/store/persistence/announceStorageKey';
import {
  SHARED_LEARNING_OWNER,
  localLearningOwner,
  setLocalLearningOwner,
} from '@/store/persistence/localLearningOwner';
import { abandonPersistedDraftWrites } from '@/store/persistence/persistedDraftWriteQueue';
import { clearTemporaryCodeDrafts } from '@/store/persistence/temporaryCodeDrafts';
import { setMemorizationAllowed } from '@/store/study/memorizationGate';
import {
  STORAGE_DOJO_EXTRA_PROGRESS_KEYS,
  STORAGE_DOJO_PREFIX,
  STORAGE_KEYS,
  STORAGE_NS,
  STORAGE_TYPEALONG_RECORD_PREFIXES,
} from '@/store/storageKeys';

interface AccountCleanupGateState {
  cleanup: ((accountId?: string | null, deferred?: boolean, keepUnsent?: boolean) => void) | null;
  prepareCleanup: (() => boolean | void | Promise<boolean | void>) | null;
  keepUnsentSyncWrites: boolean;
}
const ACCOUNT_CLEANUP_GATE_TOKEN = createRuntimeToken<AccountCleanupGateState>(
  'hooks/accountCleanupGate',
);
function cleanupGate(runtime: AppRuntime): AccountCleanupGateState {
  return runtime.get(ACCOUNT_CLEANUP_GATE_TOKEN, () => ({
    cleanup: null,
    prepareCleanup: null,
    keepUnsentSyncWrites: false,
  }));
}

const ACCOUNT_LOCAL_KEYS: ReadonlySet<string> = new Set([
  STORAGE_KEYS.PROJECTS,
  STORAGE_KEYS.PROGRESS,
  STORAGE_KEYS.LAST_ITEM,
  STORAGE_KEYS.ACTIVITY,
  STORAGE_KEYS.READINGS,
  STORAGE_KEYS.ASSESSMENTS,
  // A guest's checkpoint answers: replayed into the first account, never the next.
  STORAGE_KEYS.GUEST_CHECKPOINT_ANSWERS,
  // "Add to board" requests still waiting for an Ideas board to open.
  IDEA_BOARD_INBOX_KEY,
  STORAGE_KEYS.PREP_PLAN_ACTIVE,
  STORAGE_KEYS.REVIEW_SESSION,
  STORAGE_KEYS.PROBLEM_MEMORY_CARDS,
  // Memory Hub lab decks (Memorize Array, Memorize DP).
  STORAGE_KEYS.MEMORIZE_ARRAY_STATE,
  STORAGE_KEYS.MEMORIZE_DP_STATE,
  STORAGE_KEYS.CHESS_PUZZLE_STATE,
  STORAGE_KEYS.INTERVIEW_CONSOLE_TEMPLATES,
  STORAGE_KEYS.INTERVIEW_CONSOLE_CONFIG,
  STORAGE_KEYS.TYPEALONG_WEAKKEYS,
  STORAGE_KEYS.MEMORY_ROOM_CHOICES,
  STORAGE_KEYS.MEMORY_LANGUAGE_QUIZ_HIDDEN_ON,
  // City Decoder progress: its sync store loads lazily, so the store reset
  // on sign-out could miss it and the next account imported it as a guest's.
  STORAGE_KEYS.MEMORY_LANGUAGE_PROGRESS,
  STORAGE_KEYS.MEMORY_ROOM_RECALL_LOG,
  STORAGE_KEYS.MEMORY_ROOM_DRILL_SCORES,
  STORAGE_KEYS.MEMORY_ROOM_NOTES,
  STORAGE_KEYS.MEMORY_ROOM_STUDY_SYNC,
  STORAGE_KEYS.MEMORY_ROOMS_LAST_DOOR,
  STORAGE_KEYS.MEMORY_ROOM_SESSION_PLAN,
  STORAGE_KEYS.MEMORY_ROOMS_JUMP_RECENTS,
  STORAGE_KEYS.MEMORY_ROOMS_SIGNS_MET,
  STORAGE_KEYS.MEMORY_ALPHABET_CHOICES,
  STORAGE_KEYS.LEARNER_NOTES,
  STORAGE_KEYS.LEARNER_BOOKMARKS,
  STORAGE_KEYS.LEARNER_PROBLEM_TAGS,
  STORAGE_KEYS.LEARNER_DRAFTS,
  STORAGE_KEYS.LEARNER_ENROLLMENTS,
  STORAGE_KEYS.TYPEALONG_PROGRESS,
  // Account sync for run history and type-along records: the engine key (its
  // `:unpushed` marker) and record times travel with the records themselves.
  STORAGE_KEYS.SYNCED_RECORDS('run-history'),
  STORAGE_KEYS.SYNCED_RECORDS_TIMES('run-history'),
  STORAGE_KEYS.SYNCED_RECORDS('typealong-records'),
  STORAGE_KEYS.SYNCED_RECORDS_TIMES('typealong-records'),
  // Whole-store PUT bodies (drafts, notes, progress) that did not fit a
  // keepalive request: the account's own content, replayed on its next sync.
  STORAGE_KEYS.PENDING_UNLOAD_FLUSHES,
  STORAGE_KEYS.SRS_DECK,
  STORAGE_KEYS.MOBILE_SESSION,
  STORAGE_KEYS.ECHO_CONNECTIONS,
  STORAGE_KEYS.SCENE_CHOICES,
  STORAGE_KEYS.SCENE_PREFERENCES,
  STORAGE_KEYS.INTERVIEW_HOST_ROOM,
  STORAGE_KEYS.MOCK_ASSESSMENT,
  STORAGE_KEYS.INTERVIEW_STUDIO_PREP,
  STORAGE_KEYS.LEARN_PROFILE,
  STORAGE_KEYS.LEARN_WEEKLY_GOAL,
  STORAGE_KEYS.LEARN_WELCOME_DISMISSED,
  STORAGE_KEYS.PLACEMENT_DIAGNOSTIC,
  STORAGE_KEYS.LEARN_ONBOARDING,
  STORAGE_KEYS.WELCOME_DOCK_STATE,
  STORAGE_KEYS.LEARN_TOUR_SEEN,
  STORAGE_KEYS.LEARN_PAGE_TOURS_SEEN,
  STORAGE_KEYS.LEARN_PAGE_TOURS_OFF,
  // Open tab titles/URLs and ⌘K recents name what this account opened.
  STORAGE_KEYS.APP_TABS,
  STORAGE_KEYS.COMMAND_PALETTE_RECENTS,
  STORAGE_KEYS.LOCAL_LEARNING_OWNER,
  STORAGE_KEYS.REFERRAL_OWN,
  'lp-planning-poker-name',
  'linear-pad:session-toolkit',
  // Interview and room ids this account synced on this device.
  'linear-pad:collab-joined-rooms',
  `${STORAGE_NS}:learn-profile-sync`,
  `${STORAGE_NS}:daily-challenge`,
  `${STORAGE_NS}:learner-xp`,
  // 3D Rooms Studio quest doors and last room, kept here when not in the account.
  `${STORAGE_NS}:rooms-studio`,
  ...STORAGE_DOJO_EXTRA_PROGRESS_KEYS,
  // Jobs: the studio rail's scratchpad and pins, the hub's picked résumé, the
  // saved searches pulled from the account at sign-in, and the active role search.
  'linearbits:jobs:studio:v1',
  'linear-pad:jobs:hub-active-resume',
  'linear-pad:jobs:hub-saved-searches',
  'linear-pad:jobs:hub-work-search-state',
  'jobs.resume.parseNoticeDismissed.v1',
  'jobs.activeRole',
  // Article & YouTube Studio account drafts, notes, status, metadata, pending queues, reading history, and resources.
  'article-studio:custom-articles:v1',
  'article-studio:status-by-slug:v1',
  'article-studio:notes-by-slug:v1',
  'article-studio:staged-slugs:v1',
  'article-studio:staged-notes-by-slug:v1',
  'article-studio:meta-by-slug:v1',
  'article-studio:pending-uploads:v1',
  'article-studio:pending-moves:v1',
  'article-studio:reading-history:v1',
  'linear-youtube-studio:resources:v1',
]);

/**
 * Tech Hub and company loop work, one key per viewer: `<prefix>guest` or
 * `<prefix>account:<id>`. The key names its owner, so a sweep run for one
 * account must not take another's copy with it.
 */
const VIEWER_COPY_PREFIXES: readonly string[] = [
  'linear-pad:tech-prep:v1:',
  'linear-pad:company-loops:v1:',
  'linear-pad:topic-reviews:v1:',
];

function isViewerCopy(key: string): boolean {
  return VIEWER_COPY_PREFIXES.some((prefix) => key.startsWith(prefix));
}

/** The account a per-viewer copy names; null for a guest's copy and every other key. */
function viewerCopyOwner(key: string): string | null {
  const prefix = VIEWER_COPY_PREFIXES.find((candidate) => key.startsWith(candidate));
  if (!prefix) return null;
  const viewer = key.slice(prefix.length);
  return viewer.startsWith('account:') ? viewer.slice('account:'.length).trim() || null : null;
}

const ACCOUNT_LOCAL_PREFIXES: readonly string[] = [
  STORAGE_KEYS.PREP_PLAN_ACTIVE_FOR_ACCOUNT(''),
  ...STORAGE_TYPEALONG_RECORD_PREFIXES,
  STORAGE_KEYS.NOTES(''),
  STORAGE_KEYS.EDGE_CASES(''),
  STORAGE_KEYS.DRAFT('', ''),
  STORAGE_KEYS.RUN_DRAFT('', ''),
  STORAGE_KEYS.CODE_PHASE('', ''),
  STORAGE_KEYS.REASSEMBLE_PROGRESS('', ''),
  STORAGE_KEYS.ASSEMBLE_GAME_BEST('rush', ''),
  STORAGE_KEYS.RUN_RECALL_DRAFT('', ''),
  STORAGE_KEYS.RUN_RECALL_ATTEMPT('', ''),
  STORAGE_KEYS.RUN_DRAFT_INDEPENDENT('', ''),
  STORAGE_KEYS.RUN_STDIN('', ''),
  STORAGE_KEYS.RUN_CASES(''),
  STORAGE_KEYS.RUN_HISTORY('', '', ''),
  STORAGE_KEYS.LESSON_RUN_STDIN('', ''),
  STORAGE_KEYS.LESSON_RUN_HISTORY('', ''),
  STORAGE_KEYS.LESSON_RUN_SNAPSHOTS('', ''),
  STORAGE_KEYS.SYNCED_RECORDS_BASELINE('run-history', ''),
  STORAGE_KEYS.SYNCED_RECORDS_BASELINE('typealong-records', ''),
  STORAGE_KEYS.BRIEF_GUIDED_MARKS(''),
  STORAGE_KEYS.STUDIO_JOURNEY(''),
  STORAGE_KEYS.NOTEBOOK_QUIZ(''),
  STORAGE_KEYS.MEMORY_ROOM_HIDDEN_UNTIL(''),
  STORAGE_KEYS.DATA_STRUCTURE_TOPIC_INTRO_HIDDEN_UNTIL(''),
  STORAGE_KEYS.FRAME_COMMENTS('', ''),
  STORAGE_KEYS.MEMORY_HUB_STATE(''),
  'linear-pad:frame-comments:',
  'linear-pad:resume-studio-state:',
  'linear-pad:session-toolkit:',
  STORAGE_DOJO_PREFIX,
  // Jobs mail reply drafts and saved employer candidate filters.
  'jobs.mail.draft.',
  'linear-pad:jobs:employer-candidate-views:',
  ...VIEWER_COPY_PREFIXES,
].map((prefix) => prefix.replace(/:+$/, ':'));

/**
 * Jobs records filed under a résumé id. A cloud résumé's belong to the account;
 * a guest `local-…` résumé's stay with that résumé, which stays on the device.
 */
const ACCOUNT_RESUME_RECORD_PREFIXES: readonly string[] = [
  'jobs.resume.draft.v1.',
  'jobs.resume.history.v1.',
  'jobs.resume.target.v1.',
  'jobs.resume.skillprep.practised.v1.',
  'jobs.resume.tokenSavings.v1.',
  'jobs.resume.view.v1.',
  'jobs.resume.pageTarget.v1.',
];

const ACCOUNT_DEVICE_KEYS = new Set<string>([
  STORAGE_KEYS.DOJO_MUTED,
  STORAGE_KEYS.DOJO_THEME,
  STORAGE_KEYS.DOJO_ACCENT,
]);

const ACCOUNT_SESSION_KEYS: ReadonlySet<string> = new Set([
  STORAGE_KEYS.INTERVIEW_STUDIO_LAUNCH,
  STORAGE_KEYS.APP_TABS,
  STORAGE_KEYS.INTERVIEW_GUEST_INVITE_TOKEN,
  STORAGE_KEYS.INTERVIEW_GUEST_INVITE_ROOM,
  STORAGE_KEYS.PENDING_CANVAS_ADDITION,
  // Library searches, filters and the last-opened row name what this account looked at.
  STORAGE_KEYS.STUDIO_GALLERY_RECENT_QUERIES,
  STORAGE_KEYS.STUDIO_LIBRARY_VIEW,
  'linear-pad:toolkit-echo',
  'lp-toolkit-room',
]);
const ACCOUNT_SESSION_PREFIXES: readonly string[] = [
  STORAGE_KEYS.INTERVIEW_CANDIDATE_JOINED(''),
  STORAGE_KEYS.INTERVIEW_HOST_SESSION(''),
  'linear-pad:room-pid:',
  // Session Toolkit note composer drafts (SessionNotes NOTES_DRAFT_PREFIX).
  'linear_notes_draft_',
  // Unsaved Jobs employer job posts and organization settings.
  'linear-pad:jobs:employer-job-draft:',
  'linear-pad:jobs:employer-settings-draft:',
];

function isListed(key: string, exact: ReadonlySet<string>, prefixes: readonly string[]): boolean {
  return exact.has(key) || prefixes.some((prefix) => key.startsWith(prefix));
}

function isAccountLocal(key: string): boolean {
  return (
    isListed(key, ACCOUNT_LOCAL_KEYS, ACCOUNT_LOCAL_PREFIXES) ||
    ACCOUNT_RESUME_RECORD_PREFIXES.some(
      (prefix) => key.startsWith(prefix) && !key.startsWith(`${prefix}local-`),
    )
  );
}

/** `linear-pad:account-vault:<accountId>:<key>` holds one account's set-aside copy of `<key>`. */
const VAULT_NS = `${STORAGE_NS}:account-vault:`;
/** Synced marks, tab traces, the owner tag and the replay stash are never set aside. */
const UNVAULTED_KEYS: ReadonlySet<string> = new Set([
  STORAGE_KEYS.LEARNER_BOOKMARKS,
  STORAGE_KEYS.LEARNER_PROBLEM_TAGS,
  STORAGE_KEYS.APP_TABS,
  STORAGE_KEYS.COMMAND_PALETTE_RECENTS,
  IDEA_BOARD_INBOX_KEY,
  STORAGE_KEYS.LOCAL_LEARNING_OWNER,
  STORAGE_KEYS.PENDING_UNLOAD_FLUSHES,
]);
/** Type-along prefs ride a learning sync engine, whose reset empties them. */
const VAULTED_EXTRA_KEYS: ReadonlySet<string> = new Set([STORAGE_KEYS.TYPEALONG_PREFS]);
const UNPUSHED_SUFFIX = ':unpushed';

function vaultPrefix(accountId: string): string {
  return `${VAULT_NS}${accountId}:`;
}

/** `linear-pad:account-vault-stamp:<accountId>`: when that account last used this browser. */
const VAULT_STAMP_NS = `${STORAGE_NS}:account-vault-stamp:`;
/** Mobile's rule for other accounts' data: dropped after 90 days unused, and at most 5 kept. */
export const ACCOUNT_VAULT_TTL_MS = 90 * 24 * 60 * 60 * 1000;
export const MAX_ACCOUNT_VAULTS = 5;

function removeStorageKey(key: string, storage: Storage | null = safeLocalStorage()): void {
  try {
    storage?.removeItem(key);
  } catch {
    // Continue with independent keys when one storage operation is blocked.
  }
}

/** Moves one shared key into an account's vault. Returns whether it got there. */
function moveToVault(key: string, accountId: string, storage: Storage): boolean {
  const value = storage.getItem(key);
  if (value === null) return false;
  // Removed first so a store near its quota has room for the moved copy.
  storage.removeItem(key);
  storage.setItem(`${vaultPrefix(accountId)}${key}`, value);
  return true;
}

function stampVaults(accountIds: ReadonlySet<string>): void {
  if (accountIds.size === 0) return;
  const now = Date.now();
  for (const accountId of accountIds) stampVault(accountId, now);
  pruneAccountVaults(now);
}

function stampVault(accountId: string, now: number): void {
  try {
    safeLocalStorage()?.setItem(`${VAULT_STAMP_NS}${accountId}`, String(now));
  } catch {
    // An unstamped vault starts its clock at the next sweep.
  }
}

/** Drop every set-aside copy of one account's learning data (a closed account's, say). */
export function eraseAccountVault(accountId: string): void {
  const owner = accountId.trim();
  if (!owner) return;
  eachStorageKey(vaultPrefix(owner), (key, storage) => removeStorageKey(key, storage));
  removeStorageKey(`${VAULT_STAMP_NS}${owner}`);
}

/**
 * Drop vaults unused for {@link ACCOUNT_VAULT_TTL_MS} and keep at most
 * {@link MAX_ACCOUNT_VAULTS}, least recently used going first. `keep` is the
 * account signing back in: its own vault is never another account's to evict.
 * A vault written before stamps existed starts its clock now.
 */
export function pruneAccountVaults(now = Date.now(), keep?: string): void {
  const accountIds = new Set<string>();
  eachStorageKey(VAULT_NS, (key) => {
    const accountId = key.slice(VAULT_NS.length).split(':', 1)[0];
    if (accountId) accountIds.add(accountId);
  });
  eachStorageKey(VAULT_STAMP_NS, (key, storage) => {
    if (!accountIds.has(key.slice(VAULT_STAMP_NS.length))) removeStorageKey(key, storage);
  });
  const vaults = [...accountIds]
    .filter((accountId) => accountId !== keep)
    .map((accountId) => {
      let usedAt = Number.NaN;
      try {
        usedAt = Number(safeLocalStorage()?.getItem(`${VAULT_STAMP_NS}${accountId}`));
      } catch {
        // Treated as unstamped.
      }
      if (!Number.isFinite(usedAt) || usedAt <= 0 || usedAt > now) {
        usedAt = now;
        stampVault(accountId, now);
      }
      return { accountId, usedAt };
    })
    .sort((left, right) => right.usedAt - left.usedAt);
  vaults.forEach((vault, index) => {
    if (index >= MAX_ACCOUNT_VAULTS || now - vault.usedAt > ACCOUNT_VAULT_TTL_MS) {
      eraseAccountVault(vault.accountId);
    }
  });
}

function isVaulted(key: string, ownerQueueKeys: ReadonlySet<string>): boolean {
  if (UNVAULTED_KEYS.has(key) || ACCOUNT_DEVICE_KEYS.has(key)) return false;
  if (ownerQueueKeys.has(key) || VAULTED_EXTRA_KEYS.has(key)) return true;
  // A sync engine's "unpushed" marker: the account's next Pro sign-in merges, not replaces.
  const base = key.endsWith(UNPUSHED_SUFFIX) ? key.slice(0, -UNPUSHED_SUFFIX.length) : key;
  return isAccountLocal(base);
}

/**
 * Move a Free account's local-only learning data — its only copy — out of the
 * shared keys and under that account, so the next guest or account on this
 * browser starts clean and the account gets it back at its next sign-in here
 * ({@link restoreAccountLearningState}). A set two accounts wrote belongs to
 * neither and is not kept. The caller clears the shared keys and stores next.
 */
export function stashAccountLearningState(accountId: string | null | undefined): void {
  const owner = accountId?.trim();
  if (!owner || owner === SHARED_LEARNING_OWNER) return;
  const ownerQueueKeys = new Set([
    STORAGE_KEYS.LEARNING_EVENTS(owner),
    STORAGE_KEYS.LEARNING_EVENTS_QUARANTINE(owner),
  ]);
  const moved = new Set<string>();
  eachStorageKey('', (key, storage) => {
    if (key.startsWith(VAULT_NS) || !isVaulted(key, ownerQueueKeys)) return;
    const keeper = viewerCopyOwner(key) ?? owner;
    try {
      if (moveToVault(key, keeper, storage)) moved.add(keeper);
    } catch {
      // Continue with independent keys when one storage operation is blocked.
    }
  });
  stampVaults(moved);
}

/**
 * Put back what {@link stashAccountLearningState} set aside for this account,
 * over whatever a guest wrote to the same keys since, and tag it as the
 * account's again. Returns whether anything came back.
 */
export function restoreAccountLearningState(accountId: string): boolean {
  if (!accountId.trim()) return false;
  pruneAccountVaults(Date.now(), accountId);
  const prefix = vaultPrefix(accountId);
  let restored = false;
  eachStorageKey(prefix, (vaultKey, storage) => {
    const key = vaultKey.slice(prefix.length);
    try {
      const value = storage.getItem(vaultKey);
      if (value !== null) {
        storage.setItem(key, value);
        announceStorageKey(key, value);
        restored = true;
      }
      storage.removeItem(vaultKey);
    } catch {
      // A copy that cannot be written back stays in the vault for the next sign-in.
    }
  });
  let emptied = true;
  eachStorageKey(prefix, () => {
    emptied = false;
  });
  if (emptied) removeStorageKey(`${VAULT_STAMP_NS}${accountId}`);
  if (restored) setLocalLearningOwner(accountId);
  return restored;
}

function announceRemoved(key: string, storageArea: Storage | null): void {
  if (typeof window === 'undefined' || typeof StorageEvent !== 'function') return;
  window.dispatchEvent(
    new StorageEvent('storage', { key, oldValue: null, newValue: null, storageArea }),
  );
}

/**
 * Remove persisted learner content even when the lazy sync module never loaded.
 * The marker below still resets module state on its next mount; this immediate
 * sweep closes the shared-browser window between sign-out and that mount.
 */
export function clearAccountOnlyBrowserState(
  accountId?: string | null,
  keepUnsent?: boolean,
): void {
  setMemorizationAllowed(false);
  abandonPersistedDraftWrites();
  const owner = accountId?.trim();
  const ownerQueueKeys = owner
    ? new Set([STORAGE_KEYS.LEARNING_EVENTS(owner), STORAGE_KEYS.LEARNING_EVENTS_QUARANTINE(owner)])
    : null;
  const moved = new Set<string>();
  eachStorageKey('', (key, storage) => {
    if (
      ACCOUNT_DEVICE_KEYS.has(key) ||
      (keepUnsent === true && key === STORAGE_KEYS.PENDING_UNLOAD_FLUSHES) ||
      (!isAccountLocal(key) && !ownerQueueKeys?.has(key))
    ) {
      return;
    }
    // These may not have reached any account yet, so they are set aside under
    // the owner they name instead of dropped.
    const keeper = isViewerCopy(key) ? (viewerCopyOwner(key) ?? owner) : null;
    try {
      if (keeper) {
        if (moveToVault(key, keeper, storage)) moved.add(keeper);
      } else {
        storage.removeItem(key);
      }
      announceRemoved(key, null);
    } catch {
      // Continue clearing independent keys when one storage operation is blocked.
    }
  });
  stampVaults(moved);
  try {
    eachStorageKey(
      '',
      (key, storage) => {
        if (!isListed(key, ACCOUNT_SESSION_KEYS, ACCOUNT_SESSION_PREFIXES)) return;
        storage.removeItem(key);
        announceRemoved(key, storage);
      },
      safeSessionStorage(),
    );
  } catch {
    // localStorage was still cleared when per-tab storage is unavailable.
  }
}

/** Called once, when useLearningSync initializes on a runtime. */
export function registerAccountCleanup(
  fn: (accountId?: string | null, deferred?: boolean, keepUnsent?: boolean) => void,
  prepare?: () => boolean | void | Promise<boolean | void>,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = cleanupGate(runtime);
  state.cleanup = fn;
  state.prepareCleanup = prepare ?? null;
}

/** Flush account writes while the current session cookie is still valid. */
export async function prepareAccountCleanup(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<boolean> {
  return (await cleanupGate(runtime).prepareCleanup?.()) !== false;
}

export function requestAccountCleanup(
  options?: {
    keepUnsentSyncWrites?: boolean;
    accountId?: string | null;
    deferred?: boolean;
  },
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const keepUnsent = options?.keepUnsentSyncWrites === true;
  const state = cleanupGate(runtime);
  if (state) state.keepUnsentSyncWrites = keepUnsent;
  try {
    clearTemporaryCodeDrafts(runtime);
    if (state?.cleanup) {
      state.cleanup(options?.accountId, options?.deferred === true, keepUnsent);
      return;
    }
    // A tagged local learning set means a Free session wrote it: it moves under
    // its account first, the same as the sync module's own Free sign-out.
    stashAccountLearningState(localLearningOwner());
    clearAccountOnlyBrowserState(options?.accountId, keepUnsent);
  } finally {
    if (state) state.keepUnsentSyncWrites = false;
    announceAccountStateCleared();
  }
  try {
    localStorage.setItem(STORAGE_KEYS.PENDING_ACCOUNT_CLEANUP, '1');
  } catch {
    // Storage may be unavailable (private mode) — best effort.
  }
}

/** Read-and-clear the deferred-cleanup marker. */
export function consumePendingAccountCleanup(): boolean {
  try {
    const pending = localStorage.getItem(STORAGE_KEYS.PENDING_ACCOUNT_CLEANUP) === '1';
    if (pending) localStorage.removeItem(STORAGE_KEYS.PENDING_ACCOUNT_CLEANUP);
    return pending;
  } catch {
    return false;
  }
}

/** Test helper. */
export function resetAccountCleanupGateForTests(runtime: AppRuntime = currentAppRuntime()): void {
  if (runtime) {
    const state = cleanupGate(runtime);
    state.cleanup = null;
    state.prepareCleanup = null;
    state.keepUnsentSyncWrites = false;
  }
  try {
    localStorage.removeItem(STORAGE_KEYS.PENDING_ACCOUNT_CLEANUP);
  } catch {
    // ignore
  }
}
