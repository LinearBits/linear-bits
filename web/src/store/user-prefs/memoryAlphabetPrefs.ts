import { useCallback, useLayoutEffect, useMemo } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  getUserSettings,
  mergeUserSettings,
  type UserSettings,
} from '@/platform/api/userSettingsApi';
import { getPlatformFetchAudienceKey } from '@/platform/api/platformClient';
import { writeStorageJson } from '@/store/persistence/storage';
import { createMemoryStore, createSyncStore, type SyncStore } from '@/store/createSyncStore';
import { usePersonalizedStore } from './personalizationScope';
import {
  EMPTY_MEMORY_ALPHABET,
  MEMORY_ALPHABET_ACCOUNT_MAX_BYTES,
  memoryAlphabetAccountBytes,
  memoryAlphabetAccountPatch,
  normalizeMemoryAlphabetChoices,
  normalizeMemoryAlphabetDocument,
  normalizeMemoryAlphabetHook,
  type MemoryAlphabetChoices,
  type MemoryAlphabetDocument,
  type MemoryAlphabetHook,
} from './memoryAlphabetDocument';
import { EMPTY_MEMORY_ALPHABET_STORIES, type MemoryAlphabetStory } from './memoryAlphabetStories';
import {
  EMPTY_MEMORY_ALPHABET_ROOM,
  type MemoryAlphabetRoom,
  type MemoryAlphabetRoomItem,
} from './memoryAlphabetRoom';
import {
  ACCOUNT_FIELD_LABELS,
  ALPHABET_LANGUAGE_KEY,
  BUDGET_ERROR,
  DEFAULT_MEMORY_ALPHABET_LANGUAGE,
  LOCAL_DOCUMENT_KEY,
  LOCAL_WRITE_DELAY_MS,
  MEMORY_ALPHABET_GUEST_OWNER,
  cancelAlphabetSignInDraft,
  consumeAlphabetSignInDraft,
  documentFromSettings,
  hasDocumentContent,
  initialAlphabetState,
  isWriteConflict,
  loadAlphabetLanguage,
  mergeGuestDraftIntoDocument,
  normalizeMemoryAlphabetLanguage,
  prepareAlphabetSignInDraft,
  readAccountRevisions,
  readLocalAlphabetDocument,
  rebaseAlphabetFields,
  sameDocument,
  withRoom,
  withRoomItem,
  withStory,
  type AccountField,
  type AlphabetState,
  type MemoryAlphabetAccount,
  type MemoryAlphabetLanguage,
  type MemoryAlphabetSaveStatus,
} from './memoryAlphabetMerge';

export type {
  MemoryAlphabetChoices,
  MemoryAlphabetDocument,
  MemoryAlphabetHook,
} from './memoryAlphabetDocument';
export { normalizeMemoryAlphabetDocument } from './memoryAlphabetDocument';
export {
  normalizeMemoryAlphabetLanguage,
  type MemoryAlphabetLanguage,
  type MemoryAlphabetAccount,
  MEMORY_ALPHABET_GUEST_OWNER,
};

const LANGUAGE_KEY = ALPHABET_LANGUAGE_KEY;
const loadLanguage = loadAlphabetLanguage;
const initialState = initialAlphabetState;

interface MemoryAlphabetPrefsRecord {
  readonly languageStore: SyncStore<MemoryAlphabetLanguage>;
  readonly temporaryLanguageStore: SyncStore<MemoryAlphabetLanguage>;
  readonly alphabetStore: SyncStore<AlphabetState>;
  accountKey: string;
  accountAudience: string;
  generation: number;
  pendingSave: Promise<boolean> | null;
  accountRevisions: Record<AccountField, number>;
  documentOwner: string | null;
  localWriteTimer: ReturnType<typeof setTimeout> | null;
  pendingLocalWrite: { owner: string; document: MemoryAlphabetDocument } | null;
}

const MEMORY_ALPHABET_PREFS_TOKEN = createRuntimeToken<MemoryAlphabetPrefsRecord>(
  'store/user-prefs/memoryAlphabetPrefs',
);

function flushLocalDocument(rec: MemoryAlphabetPrefsRecord): void {
  if (rec.localWriteTimer !== null) {
    clearTimeout(rec.localWriteTimer);
    rec.localWriteTimer = null;
  }
  const write = rec.pendingLocalWrite;
  rec.pendingLocalWrite = null;
  if (write) writeStorageJson(LOCAL_DOCUMENT_KEY, write);
}

function scheduleLocalDocument(
  rec: MemoryAlphabetPrefsRecord,
  owner: string,
  document: MemoryAlphabetDocument,
): void {
  rec.pendingLocalWrite = { owner, document };
  if (rec.localWriteTimer !== null) return;
  rec.localWriteTimer = setTimeout(() => flushLocalDocument(rec), LOCAL_WRITE_DELAY_MS);
}

function resetRecord(rec: MemoryAlphabetPrefsRecord): void {
  rec.generation += 1;
  rec.pendingSave = null;
  rec.accountRevisions = readAccountRevisions(null);
  rec.accountKey = 'guest';
  rec.accountAudience = getPlatformFetchAudienceKey();
  rec.documentOwner = null;
  if (rec.localWriteTimer !== null) clearTimeout(rec.localWriteTimer);
  rec.localWriteTimer = null;
  rec.pendingLocalWrite = null;
  rec.alphabetStore.set(initialState());
  rec.languageStore.set(loadLanguage());
  rec.temporaryLanguageStore.set(DEFAULT_MEMORY_ALPHABET_LANGUAGE);
}

function recordOf(runtime: AppRuntime): MemoryAlphabetPrefsRecord {
  return runtime.get(MEMORY_ALPHABET_PREFS_TOKEN, (rt) => {
    const rec: MemoryAlphabetPrefsRecord = {
      languageStore: createSyncStore<MemoryAlphabetLanguage>(LANGUAGE_KEY, loadLanguage),
      temporaryLanguageStore: createMemoryStore<MemoryAlphabetLanguage>(
        DEFAULT_MEMORY_ALPHABET_LANGUAGE,
      ),
      alphabetStore: createMemoryStore<AlphabetState>(initialState()),
      accountKey: 'guest',
      accountAudience: getPlatformFetchAudienceKey(),
      generation: 0,
      pendingSave: null,
      accountRevisions: readAccountRevisions(null),
      documentOwner: null,
      localWriteTimer: null,
      pendingLocalWrite: null,
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', () => flushLocalDocument(rec));
    }
    rt.onAccountReset(() => resetRecord(rec));
    return rec;
  });
}

function activeGeneration(rec: MemoryAlphabetPrefsRecord, expected: number): boolean {
  return rec.generation === expected && rec.accountAudience === getPlatformFetchAudienceKey();
}

function prepareSignIn(rec: MemoryAlphabetPrefsRecord): boolean {
  const current = rec.alphabetStore.get();
  return current.userId ? true : prepareAlphabetSignInDraft(current.document);
}

async function rebaseOnAccount(
  rec: MemoryAlphabetPrefsRecord,
  expected: number,
): Promise<MemoryAlphabetDocument | null> {
  const result = await getUserSettings();
  if (!activeGeneration(rec, expected)) return null;
  if (!result.ok) {
    throw new Error(
      'Your alphabet changed in another tab and its copy could not be loaded. Please retry.',
    );
  }
  const account = documentFromSettings(result.data);
  const latest = rec.alphabetStore.get();
  const { merged, conflicts } = rebaseAlphabetFields(
    memoryAlphabetAccountPatch(latest.savedDocument),
    memoryAlphabetAccountPatch(latest.document),
    memoryAlphabetAccountPatch(account),
  );
  const document = documentFromSettings(merged);
  rec.accountRevisions = readAccountRevisions(result.data);
  rec.alphabetStore.set({ ...latest, document, savedDocument: account });
  if (conflicts.length > 0) {
    const what = conflicts.map((field) => ACCOUNT_FIELD_LABELS[field]).join(' and ');
    throw new Error(
      `Your ${what} also changed in another tab or device. Save again to keep this tab's version, or reload to use the other one.`,
    );
  }
  return document;
}

async function loadAccount(rec: MemoryAlphabetPrefsRecord): Promise<boolean> {
  const current = rec.alphabetStore.get();
  if (!current.userId) return false;
  const expected = rec.generation;
  rec.alphabetStore.set({ ...current, saveStatus: 'loading', error: null });
  try {
    const result = await getUserSettings();
    if (!activeGeneration(rec, expected)) return false;
    if (!result.ok) {
      throw new Error('Your saved alphabet could not be loaded. Retry before making changes.');
    }
    const document = documentFromSettings(result.data);
    rec.accountRevisions = readAccountRevisions(result.data);
    rec.alphabetStore.set({
      ...rec.alphabetStore.get(),
      document,
      savedDocument: document,
      hydrated: true,
      saveStatus: 'saved',
      error: null,
    });
    return true;
  } catch (error) {
    if (activeGeneration(rec, expected)) {
      rec.alphabetStore.set({
        ...rec.alphabetStore.get(),
        saveStatus: 'error',
        error:
          error instanceof Error
            ? error.message
            : 'Your saved alphabet could not be loaded. Please retry.',
      });
    }
    return false;
  }
}

function setAccount(rec: MemoryAlphabetPrefsRecord, account: MemoryAlphabetAccount): void {
  const owner = account.localOwner ?? null;
  const key = account.loading
    ? 'loading'
    : account.userId
      ? `${account.userId}:${account.identityEpoch ?? 0}`
      : owner
        ? `local:${owner}`
        : 'guest';
  const audience = getPlatformFetchAudienceKey();
  if (key === rec.accountKey && audience === rec.accountAudience) return;
  const previous = rec.alphabetStore.get();
  rec.generation += 1;
  rec.pendingSave = null;
  rec.accountRevisions = readAccountRevisions(null);
  rec.accountKey = key;
  rec.accountAudience = audience;
  let guestDraft = previous.userId
    ? null
    : hasDocumentContent(previous.document)
      ? previous.document
      : previous.guestDraft;
  if (!account.loading && account.userId) {
    guestDraft = guestDraft ?? consumeAlphabetSignInDraft();
  }
  if (!account.loading && !account.userId && previous.userId) cancelAlphabetSignInDraft();
  flushLocalDocument(rec);
  const local = !account.loading && !account.userId;
  const mayCarry =
    !owner ||
    rec.documentOwner === null ||
    rec.documentOwner === owner ||
    rec.documentOwner === MEMORY_ALPHABET_GUEST_OWNER;
  const carried = local && !previous.userId && mayCarry ? (guestDraft ?? previous.document) : null;
  const stored = local && owner ? readLocalAlphabetDocument(owner) : null;
  const guestDocument = stored ?? carried ?? EMPTY_MEMORY_ALPHABET;
  if (local) rec.documentOwner = owner;
  rec.alphabetStore.set({
    ...initialState(),
    document: guestDocument,
    userId: account.loading ? null : account.userId,
    hydrated: local,
    saveStatus: account.loading || account.userId ? 'loading' : 'guest',
    guestDraft: account.loading || account.userId ? guestDraft : null,
    localOwner: local ? owner : null,
  });
  if (local && owner && !stored && carried && hasDocumentContent(carried)) {
    scheduleLocalDocument(rec, owner, carried);
  }
  if (!account.loading && account.userId) void loadAccount(rec);
}

function commitDocument(
  rec: MemoryAlphabetPrefsRecord,
  value: unknown,
  budgetError: string | null = null,
): boolean {
  const current = rec.alphabetStore.get();
  if (!current.hydrated || rec.accountAudience !== getPlatformFetchAudienceKey()) return false;
  const document = normalizeMemoryAlphabetDocument(value);
  if (!document) return false;
  if (sameDocument(document, current.document)) return true;
  rec.alphabetStore.set({
    ...current,
    document,
    error: budgetError,
    saveStatus:
      current.saveStatus === 'saving'
        ? 'saving'
        : budgetError
          ? 'error'
          : current.userId
            ? sameDocument(document, current.savedDocument)
              ? 'saved'
              : 'unsaved'
            : 'guest',
  });
  if (!current.userId && current.localOwner) {
    scheduleLocalDocument(rec, current.localOwner, document);
  }
  return true;
}

function replaceDocument(rec: MemoryAlphabetPrefsRecord, value: unknown): boolean {
  const current = rec.alphabetStore.get();
  if (!current.hydrated || rec.accountAudience !== getPlatformFetchAudienceKey()) return false;
  const document = normalizeMemoryAlphabetDocument(value);
  if (!document) return false;
  if (sameDocument(document, current.document)) return true;
  const bytes = memoryAlphabetAccountBytes(document);
  if (bytes <= MEMORY_ALPHABET_ACCOUNT_MAX_BYTES) return commitDocument(rec, document);
  if (bytes >= memoryAlphabetAccountBytes(current.document)) {
    rec.alphabetStore.set({ ...current, saveStatus: 'error', error: BUDGET_ERROR });
    return false;
  }
  return commitDocument(rec, document, BUDGET_ERROR);
}

function getDocumentSnapshot(rec: MemoryAlphabetPrefsRecord): MemoryAlphabetDocument | null {
  const current = rec.alphabetStore.get();
  return current.hydrated && rec.accountAudience === getPlatformFetchAudienceKey()
    ? current.document
    : null;
}

function save(rec: MemoryAlphabetPrefsRecord): Promise<boolean> {
  const current = rec.alphabetStore.get();
  if (!current.userId || !current.hydrated || !activeGeneration(rec, rec.generation)) {
    return Promise.resolve(false);
  }
  if (rec.pendingSave) return rec.pendingSave;
  const expected = rec.generation;
  const document = current.document;
  const patch = memoryAlphabetAccountPatch(document);
  if (memoryAlphabetAccountBytes(document) > MEMORY_ALPHABET_ACCOUNT_MAX_BYTES) {
    rec.alphabetStore.set({ ...current, saveStatus: 'error', error: BUDGET_ERROR });
    return Promise.resolve(false);
  }
  rec.alphabetStore.set({ ...current, saveStatus: 'saving', error: null });
  const request = (async () => {
    try {
      const write = (sending: MemoryAlphabetDocument) =>
        mergeUserSettings(
          sending === document ? patch : memoryAlphabetAccountPatch(sending),
          () => activeGeneration(rec, expected),
          { ...rec.accountRevisions },
        );
      let sent = document;
      let result: UserSettings | null;
      try {
        result = await write(sent);
      } catch (error) {
        if (!isWriteConflict(error) || !activeGeneration(rec, expected)) throw error;
        const rebased = await rebaseOnAccount(rec, expected);
        if (!rebased) return false;
        sent = rebased;
        result = await write(sent);
      }
      if (!activeGeneration(rec, expected)) return false;
      if (!result) {
        throw new Error('Your changes could not be saved. Keep this page open and retry.');
      }
      rec.accountRevisions = readAccountRevisions(result);
      const latest = rec.alphabetStore.get();
      rec.alphabetStore.set({
        ...latest,
        savedDocument: sent,
        saveStatus: sameDocument(latest.document, sent) ? 'saved' : 'unsaved',
        error: null,
      });
      return true;
    } catch (error) {
      if (activeGeneration(rec, expected)) {
        rec.alphabetStore.set({
          ...rec.alphabetStore.get(),
          saveStatus: 'error',
          error:
            error instanceof Error
              ? error.message
              : 'Your changes could not be saved. Please retry.',
        });
      }
      return false;
    } finally {
      if (activeGeneration(rec, expected)) rec.pendingSave = null;
    }
  })();
  rec.pendingSave = request;
  return request;
}

export function readMemoryAlphabetChoice(
  pegId: string,
  runtime: AppRuntime = currentAppRuntime(),
): string | undefined {
  const rec = recordOf(runtime);
  return rec.accountAudience === getPlatformFetchAudienceKey()
    ? rec.alphabetStore.get().document.choices[pegId]
    : undefined;
}

export interface MemoryAlphabetChoiceApi {
  choices: MemoryAlphabetChoices;
  document: MemoryAlphabetDocument;
  hooks: Readonly<Record<string, MemoryAlphabetHook>>;
  stories: readonly MemoryAlphabetStory[];
  room: MemoryAlphabetRoom;
  choose: (pegId: string, optionId: string) => void;
  clearChoice: (pegId: string) => void;
  replaceAll: (choices: Partial<Record<string, unknown>>) => void;
  clearAll: () => void;
  replaceDocument: (value: unknown) => boolean;
  getDocumentSnapshot: () => MemoryAlphabetDocument | null;
  setHook: (pegId: string, value: MemoryAlphabetHook) => void;
  clearHook: (pegId: string) => void;
  upsertStory: (value: MemoryAlphabetStory) => boolean;
  removeStory: (id: string) => void;
  replaceRoom: (value: MemoryAlphabetRoom) => boolean;
  upsertRoomItem: (value: MemoryAlphabetRoomItem) => boolean;
  removeRoomItem: (id: string) => void;
  setRoomTitle: (title: string) => boolean;
  saveStatus: MemoryAlphabetSaveStatus;
  save: () => Promise<boolean>;
  retry: () => Promise<boolean>;
  isSignedIn: boolean;
  canEdit: boolean;
  error: string | null;
  hasUnsavedChanges: boolean;
  hasGuestDraft: boolean;
  keptLocally: boolean;
  importGuestDraft: () => boolean;
  prepareSignIn: () => boolean;
  cancelSignInDraft: typeof cancelAlphabetSignInDraft;
}

export function useMemoryAlphabetChoices(account?: MemoryAlphabetAccount): MemoryAlphabetChoiceApi {
  const runtime = useAppRuntime();
  const rec = recordOf(runtime);
  const hasAccount = account !== undefined;
  const userId = account?.userId ?? null;
  const loading = account?.loading ?? false;
  const identityEpoch = account?.identityEpoch ?? 0;
  const localOwner = account?.localOwner ?? null;
  useLayoutEffect(() => {
    if (hasAccount) setAccount(rec, { userId, loading, identityEpoch, localOwner });
  }, [hasAccount, identityEpoch, loading, localOwner, rec, userId]);
  const state = rec.alphabetStore.use();
  const { document, savedDocument } = state;
  const hasUnsavedChanges = useMemo(
    () => !sameDocument(document, savedDocument),
    [document, savedDocument],
  );
  const expected = rec.generation;
  const actions = useMemo(() => {
    const guard =
      <Args extends unknown[], Result>(callback: (...args: Args) => Result, fallback: Result) =>
      (...args: Args): Result =>
        activeGeneration(rec, expected) ? callback(...args) : fallback;
    const replaceRoom = (value: MemoryAlphabetRoom) => {
      const next = withRoom(rec.alphabetStore.get().document, value);
      return next ? commitDocument(rec, next) : false;
    };
    const setHook = (pegId: string, value: MemoryAlphabetHook) => {
      const doc = rec.alphabetStore.get().document;
      const hook = normalizeMemoryAlphabetHook(value);
      const hooks = { ...doc.hooks };
      if (hook) hooks[pegId] = hook;
      else delete hooks[pegId];
      commitDocument(rec, { ...doc, hooks });
    };
    return {
      choose: guard((pegId: string, optionId: string) => {
        const doc = rec.alphabetStore.get().document;
        const nextChoices = normalizeMemoryAlphabetChoices({ [pegId]: optionId });
        if (nextChoices[pegId]) {
          commitDocument(rec, { ...doc, choices: { ...doc.choices, ...nextChoices } });
        }
      }, undefined),
      clearChoice: guard((pegId: string) => {
        const doc = rec.alphabetStore.get().document;
        const choices = { ...doc.choices };
        delete choices[pegId];
        commitDocument(rec, { ...doc, choices });
      }, undefined),
      replaceAll: guard((choices: Partial<Record<string, unknown>>) => {
        commitDocument(rec, { ...rec.alphabetStore.get().document, choices });
      }, undefined),
      clearAll: guard(() => {
        const doc = rec.alphabetStore.get().document;
        commitDocument(rec, {
          ...doc,
          choices: EMPTY_MEMORY_ALPHABET.choices,
          hooks: EMPTY_MEMORY_ALPHABET.hooks,
        });
      }, undefined),
      replaceDocument: guard((value: unknown) => replaceDocument(rec, value), false),
      getDocumentSnapshot: guard(() => getDocumentSnapshot(rec), null),
      setHook: guard(setHook, undefined),
      clearHook: guard((pegId: string) => setHook(pegId, { text: '', scene: '' }), undefined),
      upsertStory: guard((value: MemoryAlphabetStory) => {
        const next = withStory(rec.alphabetStore.get().document, value);
        return next ? commitDocument(rec, next) : false;
      }, false),
      removeStory: guard((id: string) => {
        const doc = rec.alphabetStore.get().document;
        if (doc.version !== 2) return;
        commitDocument(rec, {
          ...doc,
          stories: doc.stories?.filter((s) => s.id !== id) ?? EMPTY_MEMORY_ALPHABET_STORIES,
        });
      }, undefined),
      replaceRoom: guard(replaceRoom, false),
      upsertRoomItem: guard((value: MemoryAlphabetRoomItem) => {
        const next = withRoomItem(rec.alphabetStore.get().document, value);
        return next ? commitDocument(rec, next) : false;
      }, false),
      removeRoomItem: guard((id: string) => {
        const room = rec.alphabetStore.get().document.room;
        if (!room || !room.items.some((item) => item.id === id)) return;
        replaceRoom({ ...room, items: room.items.filter((item) => item.id !== id) });
      }, undefined),
      setRoomTitle: guard((title: string) => {
        const room = rec.alphabetStore.get().document.room ?? EMPTY_MEMORY_ALPHABET_ROOM;
        return replaceRoom({ ...room, title });
      }, false),
      save: guard(() => save(rec), Promise.resolve(false)),
      retry: guard(
        () => (rec.alphabetStore.get().hydrated ? save(rec) : loadAccount(rec)),
        Promise.resolve(false),
      ),
      importGuestDraft: guard(() => {
        const current = rec.alphabetStore.get();
        if (!current.userId || !current.hydrated || !current.guestDraft) return false;
        const merged = mergeGuestDraftIntoDocument(current.document, current.guestDraft);
        if (!merged.ok) {
          rec.alphabetStore.set({ ...current, error: merged.error, saveStatus: 'error' });
          return false;
        }
        const ok = commitDocument(rec, merged.next);
        if (ok) rec.alphabetStore.set({ ...rec.alphabetStore.get(), guestDraft: null });
        return ok;
      }, false),
      prepareSignIn: guard(() => prepareSignIn(rec), false),
      cancelSignInDraft: guard(cancelAlphabetSignInDraft, undefined),
    };
  }, [expected, rec]);
  return {
    choices: document.choices,
    document,
    hooks: document.hooks,
    stories: document.stories ?? EMPTY_MEMORY_ALPHABET_STORIES,
    room: document.room ?? EMPTY_MEMORY_ALPHABET_ROOM,
    ...actions,
    saveStatus: state.saveStatus,
    isSignedIn: Boolean(state.userId),
    canEdit: state.hydrated,
    error: state.error,
    hasUnsavedChanges,
    hasGuestDraft: Boolean(state.guestDraft && hasDocumentContent(state.guestDraft)),
    keptLocally: !state.userId && state.localOwner !== null,
  };
}

export function useMemoryAlphabetLanguage(): [MemoryAlphabetLanguage, (value: unknown) => void] {
  const runtime = useAppRuntime();
  const { languageStore, temporaryLanguageStore } = recordOf(runtime);
  const [language, store] = usePersonalizedStore(languageStore, temporaryLanguageStore);
  const setLanguage = useCallback(
    (value: unknown) => {
      const next = normalizeMemoryAlphabetLanguage(value);
      if (next) store.set(next);
    },
    [store],
  );
  return [language, setLanguage];
}

export function resetMemoryAlphabetPrefsForTests(runtime: AppRuntime = currentAppRuntime()): void {
  resetRecord(recordOf(runtime));
}
