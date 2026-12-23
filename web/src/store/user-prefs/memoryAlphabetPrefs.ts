import { useCallback, useLayoutEffect, useMemo } from 'react';
import {
  getUserSettings,
  mergeUserSettings,
  type UserSettings,
} from '@/platform/api/userSettingsApi';
import { getPlatformFetchAudienceKey } from '@/platform/api/platformClient';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { createMemoryStore, createSyncStore } from '@/store/createSyncStore';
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
  BUDGET_ERROR,
  DEFAULT_MEMORY_ALPHABET_LANGUAGE,
  LOCAL_DOCUMENT_KEY,
  cancelAlphabetSignInDraft,
  consumeAlphabetSignInDraft,
  documentFromSettings,
  hasDocumentContent,
  isWriteConflict,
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
  type MemoryAlphabetLanguage,
} from './memoryAlphabetMerge';

export type {
  MemoryAlphabetChoices,
  MemoryAlphabetDocument,
  MemoryAlphabetHook,
} from './memoryAlphabetDocument';
export { normalizeMemoryAlphabetDocument } from './memoryAlphabetDocument';
export { normalizeMemoryAlphabetLanguage, type MemoryAlphabetLanguage };

const LANGUAGE_KEY = STORAGE_KEYS.MEMORY_ALPHABET_LANGUAGE;

function loadLanguage(): MemoryAlphabetLanguage {
  const value = readStorageJson<unknown>(LANGUAGE_KEY, DEFAULT_MEMORY_ALPHABET_LANGUAGE);
  return normalizeMemoryAlphabetLanguage(value) ?? DEFAULT_MEMORY_ALPHABET_LANGUAGE;
}

const languageStore = createSyncStore<MemoryAlphabetLanguage>(LANGUAGE_KEY, loadLanguage);
const temporaryLanguageStore = createMemoryStore<MemoryAlphabetLanguage>(
  DEFAULT_MEMORY_ALPHABET_LANGUAGE,
);

type MemoryAlphabetSaveStatus = 'guest' | 'loading' | 'saved' | 'unsaved' | 'saving' | 'error';
export interface MemoryAlphabetAccount {
  userId: string | null;
  loading?: boolean;
  identityEpoch?: number;
  localOwner?: string | null;
}

export const MEMORY_ALPHABET_GUEST_OWNER = 'guest';
const LOCAL_WRITE_DELAY_MS = 250;

interface AlphabetState {
  document: MemoryAlphabetDocument;
  savedDocument: MemoryAlphabetDocument;
  saveStatus: MemoryAlphabetSaveStatus;
  error: string | null;
  userId: string | null;
  hydrated: boolean;
  guestDraft: MemoryAlphabetDocument | null;
  localOwner: string | null;
}

const initialState = (): AlphabetState => ({
  document: EMPTY_MEMORY_ALPHABET,
  savedDocument: EMPTY_MEMORY_ALPHABET,
  saveStatus: 'guest',
  error: null,
  userId: null,
  hydrated: true,
  guestDraft: null,
  localOwner: null,
});
const alphabetStore = createMemoryStore<AlphabetState>(initialState());
let accountKey = 'guest';
let accountAudience = getPlatformFetchAudienceKey();
let generation = 0;
let pendingSave: Promise<boolean> | null = null;
let accountRevisions: Record<AccountField, number> = readAccountRevisions(null);
let documentOwner: string | null = null;
let localWriteTimer: ReturnType<typeof setTimeout> | null = null;
let pendingLocalWrite: { owner: string; document: MemoryAlphabetDocument } | null = null;

function flushLocalDocument(): void {
  if (localWriteTimer !== null) {
    clearTimeout(localWriteTimer);
    localWriteTimer = null;
  }
  const write = pendingLocalWrite;
  pendingLocalWrite = null;
  if (write) writeStorageJson(LOCAL_DOCUMENT_KEY, write);
}

function scheduleLocalDocument(owner: string, document: MemoryAlphabetDocument): void {
  pendingLocalWrite = { owner, document };
  if (localWriteTimer !== null) return;
  localWriteTimer = setTimeout(flushLocalDocument, LOCAL_WRITE_DELAY_MS);
}

if (typeof window !== 'undefined') window.addEventListener('pagehide', flushLocalDocument);

const cancelSignInDraft = cancelAlphabetSignInDraft;

function prepareSignIn(): boolean {
  const current = alphabetStore.get();
  if (current.userId) return true;
  return prepareAlphabetSignInDraft(current.document);
}

const consumeSignInDraft = consumeAlphabetSignInDraft;
const readLocalDocument = readLocalAlphabetDocument;

function activeGeneration(expected: number): boolean {
  return generation === expected && accountAudience === getPlatformFetchAudienceKey();
}

async function rebaseOnAccount(expected: number): Promise<MemoryAlphabetDocument | null> {
  const result = await getUserSettings();
  if (!activeGeneration(expected)) return null;
  if (!result.ok)
    throw new Error(
      'Your alphabet changed in another tab and its copy could not be loaded. Please retry.',
    );
  const account = documentFromSettings(result.data);
  const latest = alphabetStore.get();
  const { merged, conflicts } = rebaseAlphabetFields(
    memoryAlphabetAccountPatch(latest.savedDocument),
    memoryAlphabetAccountPatch(latest.document),
    memoryAlphabetAccountPatch(account),
  );
  const document = documentFromSettings(merged);
  accountRevisions = readAccountRevisions(result.data);
  alphabetStore.set({ ...latest, document, savedDocument: account });
  if (conflicts.length > 0) {
    const what = conflicts.map((field) => ACCOUNT_FIELD_LABELS[field]).join(' and ');
    throw new Error(
      `Your ${what} also changed in another tab or device. Save again to keep this tab's version, or reload to use the other one.`,
    );
  }
  return document;
}

async function loadAccount(): Promise<boolean> {
  const current = alphabetStore.get();
  if (!current.userId) return false;
  const expected = generation;
  alphabetStore.set({ ...current, saveStatus: 'loading', error: null });
  try {
    const result = await getUserSettings();
    if (!activeGeneration(expected)) return false;
    if (!result.ok)
      throw new Error('Your saved alphabet could not be loaded. Retry before making changes.');
    const document = documentFromSettings(result.data);
    accountRevisions = readAccountRevisions(result.data);
    alphabetStore.set({
      ...alphabetStore.get(),
      document,
      savedDocument: document,
      hydrated: true,
      saveStatus: 'saved',
      error: null,
    });
    return true;
  } catch (error) {
    if (activeGeneration(expected)) {
      alphabetStore.set({
        ...alphabetStore.get(),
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

function setAccount(account: MemoryAlphabetAccount): void {
  const owner = account.localOwner ?? null;
  const key = account.loading
    ? 'loading'
    : account.userId
      ? `${account.userId}:${account.identityEpoch ?? 0}`
      : owner
        ? `local:${owner}`
        : 'guest';
  const audience = getPlatformFetchAudienceKey();
  if (key === accountKey && audience === accountAudience) return;
  const previous = alphabetStore.get();
  generation += 1;
  pendingSave = null;
  accountRevisions = readAccountRevisions(null);
  accountKey = key;
  accountAudience = audience;
  let guestDraft = previous.userId
    ? null
    : hasDocumentContent(previous.document)
      ? previous.document
      : previous.guestDraft;
  if (!account.loading && account.userId) {
    const handoff = consumeSignInDraft();
    guestDraft = guestDraft ?? handoff;
  }
  if (!account.loading && !account.userId && previous.userId) cancelSignInDraft();
  flushLocalDocument();
  const local = !account.loading && !account.userId;
  const mayCarry =
    !owner ||
    documentOwner === null ||
    documentOwner === owner ||
    documentOwner === MEMORY_ALPHABET_GUEST_OWNER;
  const carried = local && !previous.userId && mayCarry ? (guestDraft ?? previous.document) : null;
  const stored = local && owner ? readLocalDocument(owner) : null;
  const guestDocument = stored ?? carried ?? EMPTY_MEMORY_ALPHABET;
  if (local) documentOwner = owner;
  alphabetStore.set({
    ...initialState(),
    document: guestDocument,
    userId: account.loading ? null : account.userId,
    hydrated: local,
    saveStatus: account.loading || account.userId ? 'loading' : 'guest',
    guestDraft: account.loading || account.userId ? guestDraft : null,
    localOwner: local ? owner : null,
  });
  if (local && owner && !stored && carried && hasDocumentContent(carried)) {
    scheduleLocalDocument(owner, carried);
  }
  if (!account.loading && account.userId) void loadAccount();
}

function commitDocument(value: unknown, budgetError: string | null = null): boolean {
  const current = alphabetStore.get();
  if (!current.hydrated || accountAudience !== getPlatformFetchAudienceKey()) return false;
  const document = normalizeMemoryAlphabetDocument(value);
  if (!document) return false;
  if (sameDocument(document, current.document)) return true;
  alphabetStore.set({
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
  if (!current.userId && current.localOwner) scheduleLocalDocument(current.localOwner, document);
  return true;
}

function replaceDocument(value: unknown): boolean {
  const current = alphabetStore.get();
  if (!current.hydrated || accountAudience !== getPlatformFetchAudienceKey()) return false;
  const document = normalizeMemoryAlphabetDocument(value);
  if (!document) return false;
  if (sameDocument(document, current.document)) return true;
  const bytes = memoryAlphabetAccountBytes(document);
  if (bytes <= MEMORY_ALPHABET_ACCOUNT_MAX_BYTES) return commitDocument(document);
  if (bytes >= memoryAlphabetAccountBytes(current.document)) {
    alphabetStore.set({ ...current, saveStatus: 'error', error: BUDGET_ERROR });
    return false;
  }
  return commitDocument(document, BUDGET_ERROR);
}

function getDocumentSnapshot(): MemoryAlphabetDocument | null {
  const current = alphabetStore.get();
  return current.hydrated && accountAudience === getPlatformFetchAudienceKey()
    ? current.document
    : null;
}

function choose(pegId: string, optionId: string): void {
  const document = alphabetStore.get().document;
  const nextChoices = normalizeMemoryAlphabetChoices({ [pegId]: optionId });
  if (!nextChoices[pegId]) return;
  commitDocument({ ...document, choices: { ...document.choices, ...nextChoices } });
}

function clearChoice(pegId: string): void {
  const document = alphabetStore.get().document;
  const choices = { ...document.choices };
  delete choices[pegId];
  commitDocument({ ...document, choices });
}

function replaceAll(choices: Partial<Record<string, unknown>>): void {
  commitDocument({ ...alphabetStore.get().document, choices });
}

function clearAll(): void {
  const document = alphabetStore.get().document;
  commitDocument({
    ...document,
    choices: EMPTY_MEMORY_ALPHABET.choices,
    hooks: EMPTY_MEMORY_ALPHABET.hooks,
  });
}

function replaceRoom(value: MemoryAlphabetRoom): boolean {
  const next = withRoom(alphabetStore.get().document, value);
  return next ? commitDocument(next) : false;
}

function upsertRoomItem(value: MemoryAlphabetRoomItem): boolean {
  const next = withRoomItem(alphabetStore.get().document, value);
  return next ? commitDocument(next) : false;
}

function removeRoomItem(id: string): void {
  const room = alphabetStore.get().document.room;
  if (!room || !room.items.some((item) => item.id === id)) return;
  replaceRoom({ ...room, items: room.items.filter((item) => item.id !== id) });
}

function setRoomTitle(title: string): boolean {
  const room = alphabetStore.get().document.room ?? EMPTY_MEMORY_ALPHABET_ROOM;
  return replaceRoom({ ...room, title });
}

function upsertStory(value: MemoryAlphabetStory): boolean {
  const next = withStory(alphabetStore.get().document, value);
  return next ? commitDocument(next) : false;
}

function removeStory(id: string): void {
  const document = alphabetStore.get().document;
  if (document.version !== 2) return;
  commitDocument({
    ...document,
    stories: document.stories?.filter((story) => story.id !== id) ?? EMPTY_MEMORY_ALPHABET_STORIES,
  });
}

function setHook(pegId: string, value: MemoryAlphabetHook): void {
  const document = alphabetStore.get().document;
  const hook = normalizeMemoryAlphabetHook(value);
  const hooks = { ...document.hooks };
  if (hook) hooks[pegId] = hook;
  else delete hooks[pegId];
  commitDocument({ ...document, hooks });
}

function clearHook(pegId: string): void {
  setHook(pegId, { text: '', scene: '' });
}

function save(): Promise<boolean> {
  const current = alphabetStore.get();
  if (!current.userId || !current.hydrated || !activeGeneration(generation))
    return Promise.resolve(false);
  if (pendingSave) return pendingSave;
  const expected = generation;
  const document = current.document;
  const patch = memoryAlphabetAccountPatch(document);
  if (memoryAlphabetAccountBytes(document) > MEMORY_ALPHABET_ACCOUNT_MAX_BYTES) {
    alphabetStore.set({ ...current, saveStatus: 'error', error: BUDGET_ERROR });
    return Promise.resolve(false);
  }
  alphabetStore.set({ ...current, saveStatus: 'saving', error: null });
  const request = (async () => {
    try {
      const write = (sending: MemoryAlphabetDocument) =>
        mergeUserSettings(
          sending === document ? patch : memoryAlphabetAccountPatch(sending),
          () => activeGeneration(expected),
          { ...accountRevisions },
        );
      let sent = document;
      let result: UserSettings | null;
      try {
        result = await write(sent);
      } catch (error) {
        if (!isWriteConflict(error) || !activeGeneration(expected)) throw error;
        const rebased = await rebaseOnAccount(expected);
        if (!rebased) return false;
        sent = rebased;
        result = await write(sent);
      }
      if (!activeGeneration(expected)) return false;
      if (!result)
        throw new Error('Your changes could not be saved. Keep this page open and retry.');
      accountRevisions = readAccountRevisions(result);
      const latest = alphabetStore.get();
      alphabetStore.set({
        ...latest,
        savedDocument: sent,
        saveStatus: sameDocument(latest.document, sent) ? 'saved' : 'unsaved',
        error: null,
      });
      return true;
    } catch (error) {
      if (activeGeneration(expected)) {
        alphabetStore.set({
          ...alphabetStore.get(),
          saveStatus: 'error',
          error:
            error instanceof Error
              ? error.message
              : 'Your changes could not be saved. Please retry.',
        });
      }
      return false;
    } finally {
      if (activeGeneration(expected)) pendingSave = null;
    }
  })();
  pendingSave = request;
  return request;
}

function retry(): Promise<boolean> {
  return alphabetStore.get().hydrated ? save() : loadAccount();
}

function importGuestDraft(): boolean {
  const current = alphabetStore.get();
  if (!current.userId || !current.hydrated || !current.guestDraft) return false;
  const merged = mergeGuestDraftIntoDocument(current.document, current.guestDraft);
  if (!merged.ok) {
    alphabetStore.set({ ...current, error: merged.error, saveStatus: 'error' });
    return false;
  }
  const success = commitDocument(merged.next);
  if (success) alphabetStore.set({ ...alphabetStore.get(), guestDraft: null });
  return success;
}

export function readMemoryAlphabetChoice(pegId: string): string | undefined {
  return accountAudience === getPlatformFetchAudienceKey()
    ? alphabetStore.get().document.choices[pegId]
    : undefined;
}

export interface MemoryAlphabetChoiceApi {
  choices: MemoryAlphabetChoices;
  document: MemoryAlphabetDocument;
  hooks: Readonly<Record<string, MemoryAlphabetHook>>;
  stories: readonly MemoryAlphabetStory[];
  room: MemoryAlphabetRoom;
  choose: typeof choose;
  clearChoice: typeof clearChoice;
  replaceAll: typeof replaceAll;
  clearAll: typeof clearAll;
  replaceDocument: typeof replaceDocument;
  getDocumentSnapshot: typeof getDocumentSnapshot;
  setHook: typeof setHook;
  clearHook: typeof clearHook;
  upsertStory: typeof upsertStory;
  removeStory: typeof removeStory;
  replaceRoom: typeof replaceRoom;
  upsertRoomItem: typeof upsertRoomItem;
  removeRoomItem: typeof removeRoomItem;
  setRoomTitle: typeof setRoomTitle;
  saveStatus: MemoryAlphabetSaveStatus;
  save: typeof save;
  retry: typeof retry;
  isSignedIn: boolean;
  canEdit: boolean;
  error: string | null;
  hasUnsavedChanges: boolean;
  hasGuestDraft: boolean;
  keptLocally: boolean;
  importGuestDraft: typeof importGuestDraft;
  prepareSignIn: typeof prepareSignIn;
  cancelSignInDraft: typeof cancelSignInDraft;
}

export function useMemoryAlphabetChoices(account?: MemoryAlphabetAccount): MemoryAlphabetChoiceApi {
  const hasAccount = account !== undefined;
  const userId = account?.userId ?? null;
  const loading = account?.loading ?? false;
  const identityEpoch = account?.identityEpoch ?? 0;
  const localOwner = account?.localOwner ?? null;
  useLayoutEffect(() => {
    if (hasAccount) setAccount({ userId, loading, identityEpoch, localOwner });
  }, [hasAccount, userId, loading, identityEpoch, localOwner]);
  const state = alphabetStore.use();
  const document = state.document;
  const savedDocument = state.savedDocument;
  const hasUnsavedChanges = useMemo(
    () => !sameDocument(document, savedDocument),
    [document, savedDocument],
  );
  const expected = generation;
  const actions = useMemo(() => {
    const guard =
      <Args extends unknown[], Result>(callback: (...args: Args) => Result, fallback: Result) =>
      (...args: Args): Result =>
        activeGeneration(expected) ? callback(...args) : fallback;
    return {
      choose: guard(choose, undefined),
      clearChoice: guard(clearChoice, undefined),
      replaceAll: guard(replaceAll, undefined),
      clearAll: guard(clearAll, undefined),
      replaceDocument: guard(replaceDocument, false),
      getDocumentSnapshot: guard(getDocumentSnapshot, null),
      setHook: guard(setHook, undefined),
      clearHook: guard(clearHook, undefined),
      upsertStory: guard(upsertStory, false),
      removeStory: guard(removeStory, undefined),
      replaceRoom: guard(replaceRoom, false),
      upsertRoomItem: guard(upsertRoomItem, false),
      removeRoomItem: guard(removeRoomItem, undefined),
      setRoomTitle: guard(setRoomTitle, false),
      save: guard(save, Promise.resolve(false)),
      retry: guard(retry, Promise.resolve(false)),
      importGuestDraft: guard(importGuestDraft, false),
      prepareSignIn: guard(prepareSignIn, false),
      cancelSignInDraft: guard(cancelSignInDraft, undefined),
    };
  }, [expected]);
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

export function resetMemoryAlphabetPrefsForTests(): void {
  generation += 1;
  pendingSave = null;
  accountRevisions = readAccountRevisions(null);
  accountKey = 'guest';
  accountAudience = getPlatformFetchAudienceKey();
  documentOwner = null;
  if (localWriteTimer !== null) clearTimeout(localWriteTimer);
  localWriteTimer = null;
  pendingLocalWrite = null;
  alphabetStore.set(initialState());
  languageStore.set(loadLanguage());
  temporaryLanguageStore.set(DEFAULT_MEMORY_ALPHABET_LANGUAGE);
}
