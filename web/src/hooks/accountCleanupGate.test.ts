/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  addToIdeaBoard,
  IDEA_BOARD_INBOX_KEY,
  takeIdeaBoardInbox,
} from '@/lib/navigation/ideaBoardInbox';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { getDojoProgressStore } from '@/store/dojo/dojoProgress';
import {
  isMemorizationAllowed,
  resetMemorizationGateForTests,
  setMemorizationAllowed,
} from '@/store/study/memorizationGate';
import {
  abandonPersistedDraftWrites,
  flushPersistedDraftWritesForTests,
  scheduleDraftJsonWrite,
} from '@/store/persistence/persistedDraftWriteQueue';
import {
  loadTemporaryCodeDraft,
  saveTemporaryCodeDraft,
  clearTemporaryCodeDrafts,
} from '@/store/persistence/temporaryCodeDrafts';
import {
  ACCOUNT_VAULT_TTL_MS,
  clearAccountOnlyBrowserState,
  consumePendingAccountCleanup,
  eraseAccountVault,
  MAX_ACCOUNT_VAULTS,
  prepareAccountCleanup,
  pruneAccountVaults,
  registerAccountCleanup,
  requestAccountCleanup,
  resetAccountCleanupGateForTests,
  restoreAccountLearningState,
  stashAccountLearningState,
} from './accountCleanupGate';
import { resetAccountLocalState } from '@/surfaces/learning/sync/useLearningSync';
import {
  readGalleryPagerSession,
  recordGalleryPagerSession,
} from '@/store/study/galleryPagerSession';
import { publishPlanScope, readPlanScope } from '@/store/study/planRunSignal';

const vaulted = (accountId: string, key: string) => `linear-pad:account-vault:${accountId}:${key}`;

let runtime: AppRuntime;

describe('accountCleanupGate', () => {
  beforeEach(() => {
    runtime = createTestRuntime();
    localStorage.clear();
    sessionStorage.clear();
    clearTemporaryCodeDrafts(runtime);
    resetAccountCleanupGateForTests(runtime);
    resetMemorizationGateForTests();
  });

  afterEach(() => {
    abandonPersistedDraftWrites();
    vi.unstubAllGlobals();
  });

  it('drops the departed account’s practice pager and plan scope held in memory', () => {
    recordGalleryPagerSession({
      itemIds: ['two-sum', 'three-sum-core'],
      source: 'practice',
      planId: 'plan-a',
      filterDescription: 'Practice · A’s interview plan',
    });
    publishPlanScope({
      planId: 'plan-a',
      title: 'A’s interview plan',
      itemIds: ['two-sum'],
      completed: new Set(['two-sum']),
      running: false,
      runnerIndex: 0,
    });

    requestAccountCleanup({ accountId: 'profile-a' });

    expect(readGalleryPagerSession()).toBeNull();
    expect(sessionStorage.getItem(STORAGE_KEYS.STUDIO_GALLERY_PAGER_SESSION)).toBeNull();
    expect(readPlanScope()).toMatchObject({ planId: null, title: '', itemIds: [] });
  });

  it('defers to a persistent marker when no sync module is loaded', () => {
    // Sign-out on a marketing route: the sync hooks never mounted, so the
    // cleanup cannot run now — but the stale account state survives the tab,
    // so the marker must too.
    requestAccountCleanup(undefined, runtime);
    expect(localStorage.getItem(STORAGE_KEYS.PENDING_ACCOUNT_CLEANUP)).toBe('1');
    expect(consumePendingAccountCleanup()).toBe(true);
    expect(localStorage.getItem(STORAGE_KEYS.PENDING_ACCOUNT_CLEANUP)).toBeNull();
    expect(consumePendingAccountCleanup()).toBe(false);
  });

  it('clears only the signed-out account’s learning-event queue before sync mounts', () => {
    const ownerQueue = STORAGE_KEYS.LEARNING_EVENTS('profile-1');
    const ownerQuarantine = STORAGE_KEYS.LEARNING_EVENTS_QUARANTINE('profile-1');
    const guestQueue = STORAGE_KEYS.LEARNING_EVENTS('guest-1');
    localStorage.setItem(ownerQueue, '[{"private":"owner"}]');
    localStorage.setItem(ownerQuarantine, '[{"private":"owner"}]');
    localStorage.setItem(guestQueue, '[{"guest":"draft"}]');

    requestAccountCleanup({ accountId: 'profile-1' });

    expect(localStorage.getItem(ownerQueue)).toBeNull();
    expect(localStorage.getItem(ownerQuarantine)).toBeNull();
    expect(localStorage.getItem(guestQueue)).toBe('[{"guest":"draft"}]');
  });

  it('immediately removes personal data before the deferred sync cleanup can mount', () => {
    setMemorizationAllowed(true);
    const noteKey = STORAGE_KEYS.MEMORY_ROOM_NOTES;
    const codeKey = STORAGE_KEYS.LESSON_RUN_SNAPSHOTS('lesson-1', 'go');
    const phaseKey = STORAGE_KEYS.CODE_PHASE('two-sum', 'go');
    const reassembleKey = STORAGE_KEYS.REASSEMBLE_PROGRESS('two-sum', 'go');
    const rushBestKey = STORAGE_KEYS.ASSEMBLE_GAME_BEST('rush', 'account-a:two-sum:go');
    const preferenceKey = STORAGE_KEYS.RUN_AUTOCOMPLETE;
    const mockKey = STORAGE_KEYS.MOCK_ASSESSMENT;
    const prepKey = STORAGE_KEYS.INTERVIEW_STUDIO_PREP;
    const dojoKey = STORAGE_KEYS.DOJO_PROGRESS('heaps');
    const dojoThemeKey = STORAGE_KEYS.DOJO_THEME;
    const unloadKey = STORAGE_KEYS.PENDING_UNLOAD_FLUSHES;
    localStorage.setItem(noteKey, '{"two-sum":{"body":"private mnemonic"}}');
    localStorage.setItem(unloadKey, '[{"path":"/api/progress","body":"{\\"problems\\":{}}"}]');
    localStorage.setItem(codeKey, '[{"code":"private solution"}]');
    localStorage.setItem(phaseKey, '"recall"');
    localStorage.setItem(reassembleKey, '{"placedIds":["first"],"trayIds":[],"mistakes":0}');
    localStorage.setItem(rushBestKey, '5');
    localStorage.setItem(preferenceKey, '1');
    localStorage.setItem(mockKey, '{"session":{"id":"private"}}');
    localStorage.setItem(prepKey, '{"candidate":"Ada","company":"Private Co"}');
    localStorage.setItem(dojoKey, '{"levels":{"heap-1":{"completed":true}}}');
    localStorage.setItem(dojoThemeKey, 'dark');
    sessionStorage.setItem(
      STORAGE_KEYS.INTERVIEW_STUDIO_LAUNCH,
      '{"config":{"brief":{"candidate":"Ada"}}}',
    );

    requestAccountCleanup(undefined, runtime);

    expect(isMemorizationAllowed()).toBe(false);
    expect(localStorage.getItem(noteKey)).toBeNull();
    expect(localStorage.getItem(codeKey)).toBeNull();
    expect(localStorage.getItem(phaseKey)).toBeNull();
    expect(localStorage.getItem(reassembleKey)).toBeNull();
    expect(localStorage.getItem(rushBestKey)).toBeNull();
    expect(localStorage.getItem(mockKey)).toBeNull();
    expect(localStorage.getItem(prepKey)).toBeNull();
    expect(localStorage.getItem(dojoKey)).toBeNull();
    expect(localStorage.getItem(unloadKey)).toBeNull();
    expect(localStorage.getItem(preferenceKey)).toBe('1');
    expect(localStorage.getItem(dojoThemeKey)).toBe('dark');
    expect(sessionStorage.getItem(STORAGE_KEYS.INTERVIEW_STUDIO_LAUNCH)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.PENDING_ACCOUNT_CLEANUP)).toBe('1');
  });

  it('clears type-along records immediately when sync hooks have not loaded', () => {
    const bestKey = STORAGE_KEYS.TYPEALONG_BEST('two-sum', 'go');
    const historyKey = STORAGE_KEYS.TYPEALONG_HISTORY('two-sum', 'go');
    localStorage.setItem(bestKey, '{"wpm":42}');
    localStorage.setItem(historyKey, '[{"wpm":42}]');
    localStorage.setItem(STORAGE_KEYS.TYPEALONG_WEAKKEYS, '{"x":3}');
    localStorage.setItem(STORAGE_KEYS.TYPEALONG_PREFS, '{"sound":false}');

    requestAccountCleanup(undefined, runtime);

    expect(localStorage.getItem(bestKey)).toBeNull();
    expect(localStorage.getItem(historyKey)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.TYPEALONG_WEAKKEYS)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.TYPEALONG_PREFS)).toBe('{"sound":false}');
  });

  it('abandons a queued code draft before the next account can read it', () => {
    const key = STORAGE_KEYS.RUN_RECALL_DRAFT('private-problem', 'go');
    scheduleDraftJsonWrite(key, 'private solution');

    requestAccountCleanup(undefined, runtime);
    flushPersistedDraftWritesForTests();

    expect(localStorage.getItem(key)).toBeNull();
  });

  it('clears a Free Code Studio draft before another account can read it', () => {
    saveTemporaryCodeDraft('two-sum-sorted:go', 'private Free attempt', runtime);
    expect(loadTemporaryCodeDraft('two-sum-sorted:go', runtime)).toBe('private Free attempt');

    requestAccountCleanup(undefined, runtime);

    expect(loadTemporaryCodeDraft('two-sum-sorted:go', runtime)).toBe('');
  });

  it("removes City Decoder progress so the next account can't import it", () => {
    // Its sync store loads lazily, so the store reset alone could miss it.
    const key = STORAGE_KEYS.MEMORY_LANGUAGE_PROGRESS;
    localStorage.setItem(key, '{"version":"v2.2","completedQuestionIds":["q1"]}');

    requestAccountCleanup(undefined, runtime);

    expect(localStorage.getItem(key)).toBeNull();
  });

  it('drops the signed-out account stash of oversized unload flushes', () => {
    // A whole-store PUT that did not fit a keepalive request: the body is the
    // account's own code and notes, and the next sign-in must not inherit it.
    localStorage.setItem(
      STORAGE_KEYS.PENDING_UNLOAD_FLUSHES,
      JSON.stringify([
        { path: '/api/drafts', method: 'PUT', body: '{"drafts":[]}', at: 1, owner: 'user:A' },
      ]),
    );

    requestAccountCleanup(undefined, runtime);

    expect(localStorage.getItem(STORAGE_KEYS.PENDING_UNLOAD_FLUSHES)).toBeNull();
  });

  it('keeps the stash a forced sign-out left for the same account to replay', () => {
    const noteKey = STORAGE_KEYS.MEMORY_ROOM_NOTES;
    const stash = JSON.stringify([
      { path: '/api/notes', method: 'PUT', body: '{"notes":[]}', at: 1, owner: 'user:A' },
    ]);
    localStorage.setItem(noteKey, '{"two-sum":{"body":"private mnemonic"}}');
    localStorage.setItem(STORAGE_KEYS.PENDING_UNLOAD_FLUSHES, stash);

    requestAccountCleanup({ keepUnsentSyncWrites: true });

    expect(localStorage.getItem(noteKey)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.PENDING_UNLOAD_FLUSHES)).toBe(stash);

    // The option is per call: an ordinary sign-out still drops the stash.
    requestAccountCleanup(undefined, runtime);
    expect(localStorage.getItem(STORAGE_KEYS.PENDING_UNLOAD_FLUSHES)).toBeNull();
  });

  it('still clears per-tab account state when localStorage is blocked', () => {
    sessionStorage.setItem(
      STORAGE_KEYS.INTERVIEW_STUDIO_LAUNCH,
      '{"config":{"brief":{"candidate":"Ada"}}}',
    );
    vi.stubGlobal('localStorage', {
      get length() {
        throw new DOMException('blocked', 'SecurityError');
      },
    });

    requestAccountCleanup(undefined, runtime);

    expect(sessionStorage.getItem(STORAGE_KEYS.INTERVIEW_STUDIO_LAUNCH)).toBeNull();
  });

  it('drops persisted open-tab keys on cleanup so the next account never sees them', () => {
    localStorage.setItem(STORAGE_KEYS.APP_TABS, JSON.stringify([{ url: '/learn' }]));
    sessionStorage.setItem(
      STORAGE_KEYS.APP_TABS,
      JSON.stringify([{ url: '/learn/tech/kubernetes' }]),
    );

    requestAccountCleanup({ accountId: 'profile-1' });

    expect(localStorage.getItem(STORAGE_KEYS.APP_TABS)).toBeNull();
    expect(sessionStorage.getItem(STORAGE_KEYS.APP_TABS)).toBeNull();
  });

  it('drops cards still waiting for an Ideas board, and never sets them aside', () => {
    addToIdeaBoard({ kind: 'problem', id: 'two-sum' }, { open: false });
    sessionStorage.setItem(STORAGE_KEYS.PENDING_CANVAS_ADDITION, '{"kind":"problem","id":"a"}');
    localStorage.setItem(STORAGE_KEYS.LOCAL_LEARNING_OWNER, 'free-1');
    expect(localStorage.getItem(IDEA_BOARD_INBOX_KEY)).not.toBeNull();

    requestAccountCleanup({ accountId: 'free-1' });

    expect(takeIdeaBoardInbox()).toEqual([]);
    expect(localStorage.getItem(vaulted('free-1', IDEA_BOARD_INBOX_KEY))).toBeNull();
    expect(sessionStorage.getItem(STORAGE_KEYS.PENDING_CANVAS_ADDITION)).toBeNull();
  });

  it('sets a Free account’s tagged learning data aside when no sync module is loaded', () => {
    // The same outcome as the sync module's own Free sign-out: progress and
    // notes leave the shared keys for the account's vault, so the next guest
    // sees none of it; marks and tab traces go.
    const dojoKey = STORAGE_KEYS.DOJO_PROGRESS('heaps');
    localStorage.setItem(STORAGE_KEYS.LOCAL_LEARNING_OWNER, 'profile-1');
    localStorage.setItem(STORAGE_KEYS.PROGRESS, '{"stats":{"two-sum":{}}}');
    localStorage.setItem(STORAGE_KEYS.LEARNER_NOTES, '{"two-sum":"mine"}');
    localStorage.setItem(dojoKey, '{"levels":{"heap-1":{"completed":true}}}');
    localStorage.setItem(STORAGE_KEYS.LEARNER_BOOKMARKS, '{"itemIds":["two-sum"]}');
    localStorage.setItem(STORAGE_KEYS.COMMAND_PALETTE_RECENTS, '["open:two-sum"]');

    requestAccountCleanup({ accountId: 'profile-1' });

    expect(localStorage.getItem(STORAGE_KEYS.PROGRESS)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.LEARNER_NOTES)).toBeNull();
    expect(localStorage.getItem(dojoKey)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.LOCAL_LEARNING_OWNER)).toBeNull();
    expect(localStorage.getItem(vaulted('profile-1', STORAGE_KEYS.PROGRESS))).toBe(
      '{"stats":{"two-sum":{}}}',
    );
    expect(localStorage.getItem(vaulted('profile-1', STORAGE_KEYS.LEARNER_NOTES))).toBe(
      '{"two-sum":"mine"}',
    );
    expect(localStorage.getItem(STORAGE_KEYS.LEARNER_BOOKMARKS)).toBeNull();
    expect(localStorage.getItem(vaulted('profile-1', STORAGE_KEYS.LEARNER_BOOKMARKS))).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.COMMAND_PALETTE_RECENTS)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.PENDING_ACCOUNT_CLEANUP)).toBe('1');

    // The same account's next sign-in here gets all of it back, as its own.
    expect(restoreAccountLearningState('profile-1')).toBe(true);
    expect(localStorage.getItem(STORAGE_KEYS.PROGRESS)).toBe('{"stats":{"two-sum":{}}}');
    expect(localStorage.getItem(dojoKey)).toBe('{"levels":{"heap-1":{"completed":true}}}');
    expect(localStorage.getItem(STORAGE_KEYS.LOCAL_LEARNING_OWNER)).toBe('profile-1');
    expect(localStorage.getItem(vaulted('profile-1', STORAGE_KEYS.PROGRESS))).toBeNull();
  });

  it('restores an account’s vault over a guest’s writes and never into another account', () => {
    localStorage.setItem(vaulted('profile-1', STORAGE_KEYS.LEARNER_NOTES), '{"two-sum":"mine"}');
    localStorage.setItem(STORAGE_KEYS.LEARNER_NOTES, '{"two-sum":"guest"}');

    expect(restoreAccountLearningState('profile-2')).toBe(false);
    expect(localStorage.getItem(STORAGE_KEYS.LEARNER_NOTES)).toBe('{"two-sum":"guest"}');

    expect(restoreAccountLearningState('profile-1')).toBe(true);
    expect(localStorage.getItem(STORAGE_KEYS.LEARNER_NOTES)).toBe('{"two-sum":"mine"}');
  });

  it('keeps every Free account’s vault through another account’s sign-out sweep', () => {
    const key = vaulted('profile-1', STORAGE_KEYS.LEARNER_NOTES);
    localStorage.setItem(key, '{"two-sum":"mine"}');

    clearAccountOnlyBrowserState('profile-2');

    expect(localStorage.getItem(key)).toBe('{"two-sum":"mine"}');
  });

  describe('Tech Hub and company loop device copies', () => {
    const keys = ['linear-pad:tech-prep:v1:', 'linear-pad:company-loops:v1:'];

    it('sets each copy aside under the account it names and brings it back', () => {
      for (const prefix of keys) {
        localStorage.setItem(`${prefix}account:profile-1`, 'mine');
        localStorage.setItem(`${prefix}account:profile-2`, 'theirs');
      }

      requestAccountCleanup({ accountId: 'profile-1' });

      for (const prefix of keys) {
        expect(localStorage.getItem(`${prefix}account:profile-1`)).toBeNull();
        expect(localStorage.getItem(`${prefix}account:profile-2`)).toBeNull();
        expect(localStorage.getItem(vaulted('profile-2', `${prefix}account:profile-2`))).toBe(
          'theirs',
        );
        expect(localStorage.getItem(vaulted('profile-1', `${prefix}account:profile-2`))).toBeNull();
      }
      expect(restoreAccountLearningState('profile-1')).toBe(true);
      for (const prefix of keys) {
        expect(localStorage.getItem(`${prefix}account:profile-1`)).toBe('mine');
        expect(localStorage.getItem(`${prefix}account:profile-2`)).toBeNull();
      }
    });

    it('keeps an unmerged guest copy with the account that signed in over it', () => {
      const key = `${keys[0]}guest`;
      localStorage.setItem(key, 'guest work');

      requestAccountCleanup({ accountId: 'profile-1' });

      expect(localStorage.getItem(key)).toBeNull();
      expect(restoreAccountLearningState('profile-2')).toBe(false);
      expect(restoreAccountLearningState('profile-1')).toBe(true);
      expect(localStorage.getItem(key)).toBe('guest work');
    });

    it('prunes them after 90 days unused and erases them with the account', () => {
      const key = `${keys[0]}account:profile-1`;
      localStorage.setItem(key, 'mine');
      stashAccountLearningState('profile-1');
      pruneAccountVaults(Date.now() + ACCOUNT_VAULT_TTL_MS + 60_000);
      expect(localStorage.getItem(vaulted('profile-1', key))).toBeNull();

      localStorage.setItem(key, 'mine');
      requestAccountCleanup({ accountId: 'profile-1' });
      eraseAccountVault('profile-1');
      expect(Object.keys(localStorage).filter((name) => name.includes('profile-1'))).toEqual([]);
    });
  });

  it('erases one account’s vault and its stamp, leaving the others', () => {
    localStorage.setItem(STORAGE_KEYS.LEARNER_NOTES, '{"two-sum":"mine"}');
    stashAccountLearningState('profile-1');
    localStorage.setItem(vaulted('profile-2', STORAGE_KEYS.PROGRESS), '{}');

    eraseAccountVault('profile-1');

    expect(Object.keys(localStorage).filter((key) => key.includes('profile-1'))).toEqual([]);
    expect(localStorage.getItem(vaulted('profile-2', STORAGE_KEYS.PROGRESS))).toBe('{}');
  });

  it('expires a vault no sign-in reclaimed, starting unstamped ones on the clock', () => {
    const now = Date.UTC(2026, 11, 14);
    localStorage.setItem(vaulted('stale', STORAGE_KEYS.LEARNER_NOTES), '{"a":"old"}');
    localStorage.setItem(
      'linear-pad:account-vault-stamp:stale',
      String(now - ACCOUNT_VAULT_TTL_MS - 1),
    );
    localStorage.setItem(vaulted('legacy', STORAGE_KEYS.LEARNER_NOTES), '{"a":"legacy"}');

    pruneAccountVaults(now);

    expect(localStorage.getItem(vaulted('stale', STORAGE_KEYS.LEARNER_NOTES))).toBeNull();
    expect(localStorage.getItem('linear-pad:account-vault-stamp:stale')).toBeNull();
    expect(localStorage.getItem(vaulted('legacy', STORAGE_KEYS.LEARNER_NOTES))).toBe(
      '{"a":"legacy"}',
    );
    expect(localStorage.getItem('linear-pad:account-vault-stamp:legacy')).toBe(String(now));
    expect(restoreAccountLearningState('legacy')).toBe(true);
    expect(localStorage.getItem('linear-pad:account-vault-stamp:legacy')).toBeNull();
  });

  it('keeps the five most recently used vaults, evicting the least recently used', () => {
    const now = Date.UTC(2026, 11, 14);
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    ids.forEach((id, age) => {
      localStorage.setItem(vaulted(id, STORAGE_KEYS.LEARNER_NOTES), `{"${id}":1}`);
      localStorage.setItem(`linear-pad:account-vault-stamp:${id}`, String(now - age * 1000));
    });

    pruneAccountVaults(now);

    const kept = ids.filter((id) => localStorage.getItem(vaulted(id, STORAGE_KEYS.LEARNER_NOTES)));
    expect(kept).toEqual(ids.slice(0, MAX_ACCOUNT_VAULTS));
    expect(localStorage.getItem('linear-pad:account-vault-stamp:g')).toBeNull();
  });

  it('gives an account signing back in its own vault, however old, and evicts from the others', () => {
    const now = Date.now();
    localStorage.setItem(vaulted('returning', STORAGE_KEYS.LEARNER_NOTES), '{"a":"mine"}');
    localStorage.setItem(
      'linear-pad:account-vault-stamp:returning',
      String(now - ACCOUNT_VAULT_TTL_MS - 60_000),
    );
    for (let index = 0; index < MAX_ACCOUNT_VAULTS + 1; index += 1) {
      localStorage.setItem(vaulted(`other-${index}`, STORAGE_KEYS.PROGRESS), '{}');
      localStorage.setItem(
        `linear-pad:account-vault-stamp:other-${index}`,
        String(now - (index + 1) * 1000),
      );
    }

    expect(restoreAccountLearningState('returning')).toBe(true);
    expect(localStorage.getItem(STORAGE_KEYS.LEARNER_NOTES)).toBe('{"a":"mine"}');
    expect(localStorage.getItem(vaulted('other-0', STORAGE_KEYS.PROGRESS))).toBe('{}');
    expect(
      localStorage.getItem(vaulted(`other-${MAX_ACCOUNT_VAULTS}`, STORAGE_KEYS.PROGRESS)),
    ).toBeNull();
  });

  it('forgets the Library recent searches, saved view and joined rooms, not its density', () => {
    sessionStorage.setItem(STORAGE_KEYS.STUDIO_GALLERY_RECENT_QUERIES, '["dp knapsack"]');
    sessionStorage.setItem(STORAGE_KEYS.STUDIO_LIBRARY_VIEW, '{"query":"dp","lastOpenedId":"x"}');
    sessionStorage.setItem(STORAGE_KEYS.STUDIO_GALLERY_DENSITY, 'comfortable');
    sessionStorage.setItem('linear_notes_draft_ROOMA_decisions', 'Hire Ada');
    localStorage.setItem('linear-pad:collab-joined-rooms', '["interview:s1"]');

    requestAccountCleanup({ accountId: 'profile-1' });

    // The Session Toolkit's note composer drafts go with the account.
    expect(sessionStorage.getItem('linear_notes_draft_ROOMA_decisions')).toBeNull();

    expect(sessionStorage.getItem(STORAGE_KEYS.STUDIO_GALLERY_RECENT_QUERIES)).toBeNull();
    expect(sessionStorage.getItem(STORAGE_KEYS.STUDIO_LIBRARY_VIEW)).toBeNull();
    expect(sessionStorage.getItem(STORAGE_KEYS.STUDIO_GALLERY_DENSITY)).toBe('comfortable');
    expect(localStorage.getItem('linear-pad:collab-joined-rooms')).toBeNull();
  });

  it('still wipes untagged learning data when no sync module is loaded', () => {
    localStorage.setItem(STORAGE_KEYS.PROGRESS, '{"stats":{"two-sum":{}}}');

    requestAccountCleanup({ accountId: 'profile-1' });

    expect(localStorage.getItem(STORAGE_KEYS.PROGRESS)).toBeNull();
  });

  it('forgets the command palette recents', () => {
    localStorage.setItem(STORAGE_KEYS.COMMAND_PALETTE_RECENTS, '["open:two-sum"]');

    requestAccountCleanup({ accountId: 'profile-1' });

    expect(localStorage.getItem(STORAGE_KEYS.COMMAND_PALETTE_RECENTS)).toBeNull();
  });

  it('runs a registered cleanup immediately instead of deferring', () => {
    const cleanup = vi.fn();
    registerAccountCleanup(cleanup, undefined, runtime);
    requestAccountCleanup(undefined, runtime);
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(STORAGE_KEYS.PENDING_ACCOUNT_CLEANUP)).toBeNull();
    expect(consumePendingAccountCleanup()).toBe(false);
  });

  it('prepares writes without resetting until cleanup is confirmed', async () => {
    const cleanup = vi.fn();
    const prepare = vi.fn();
    registerAccountCleanup(cleanup, prepare, runtime);

    await prepareAccountCleanup(runtime);
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(cleanup).not.toHaveBeenCalled();

    requestAccountCleanup(undefined, runtime);
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('clears account learner state end-to-end through the gate', () => {
    // The registration itself happens at useLearningSync init; here it is
    // re-registered explicitly because the reset in beforeEach cleared the slot.
    registerAccountCleanup(resetAccountLocalState, undefined, runtime);
    setMemorizationAllowed(true);
    const store = getDojoProgressStore('backtrack');
    store.write({ levels: { 'bt-01': { completed: true, bestMoves: 4, stars: 3 } } });
    saveTemporaryCodeDraft('two-sum-sorted:go', 'private Free attempt', runtime);
    expect(Object.keys(store.read().levels)).toHaveLength(1);
    const ownerQueue = STORAGE_KEYS.LEARNING_EVENTS('profile-1');
    localStorage.setItem(ownerQueue, '[{"private":"owner"}]');

    requestAccountCleanup({ accountId: 'profile-1' }, runtime);

    expect(isMemorizationAllowed()).toBe(false);
    expect(Object.keys(store.read().levels)).toHaveLength(0);
    expect(loadTemporaryCodeDraft('two-sum-sorted:go', runtime)).toBe('');
    expect(localStorage.getItem(STORAGE_KEYS.PENDING_ACCOUNT_CLEANUP)).toBeNull();
  });

  it('clears room pids, resume studio state, and interview toolkit keys on sign-out', () => {
    localStorage.setItem('linear-pad:resume-studio-state:v1', '{"resumeText":"private"}');
    localStorage.setItem('linear-pad:session-toolkit', '{"notes":"private"}');
    localStorage.setItem('lp-planning-poker-name', 'Alice');
    sessionStorage.setItem('linear-pad:room-pid:room-123', 'pid-alice');
    sessionStorage.setItem(STORAGE_KEYS.INTERVIEW_GUEST_INVITE_TOKEN, 'guest-tok');

    requestAccountCleanup({ accountId: 'profile-1' });

    expect(localStorage.getItem('linear-pad:resume-studio-state:v1')).toBeNull();
    expect(localStorage.getItem('linear-pad:session-toolkit')).toBeNull();
    expect(localStorage.getItem('lp-planning-poker-name')).toBeNull();
    expect(sessionStorage.getItem('linear-pad:room-pid:room-123')).toBeNull();
    expect(sessionStorage.getItem(STORAGE_KEYS.INTERVIEW_GUEST_INVITE_TOKEN)).toBeNull();
  });

  it('clears article-studio, youtube-studio resources, memory-hub, dp, chess, and interview console keys (F039/F040)', () => {
    const keys = [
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
      STORAGE_KEYS.MEMORIZE_DP_STATE,
      STORAGE_KEYS.CHESS_PUZZLE_STATE,
      STORAGE_KEYS.INTERVIEW_CONSOLE_TEMPLATES,
      STORAGE_KEYS.INTERVIEW_CONSOLE_CONFIG,
      STORAGE_KEYS.MEMORY_HUB_STATE('hub-1'),
    ];
    for (const key of keys) localStorage.setItem(key, '{"private":true}');
    // UI preferences stay intact.
    localStorage.setItem('article-studio:reader-prefs', '{"size":"lg"}');

    requestAccountCleanup({ accountId: 'profile-1' });

    for (const key of keys) {
      expect(localStorage.getItem(key), `expected ${key} to be cleared`).toBeNull();
    }
    expect(localStorage.getItem('article-studio:reader-prefs')).toBe('{"size":"lg"}');
  });
});
