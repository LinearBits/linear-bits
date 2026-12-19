import { useCallback, useLayoutEffect, useMemo } from 'react';
import {
  getUserSettings,
  mergeUserSettings,
  type UserSettings,
} from '@/platform/api/userSettingsApi';
import { getPlatformFetchAudienceKey } from '@/platform/api/platformClient';
import { safeSessionStorage } from '@/lib/persistence/safeStorage';
import { sameJsonValue } from '@/lib/utils/sameJsonValue';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { createMemoryStore, createSyncStore } from '@/store/createSyncStore';
import { usePersonalizedStore } from './personalizationScope';
import {
  EMPTY_MEMORY_ALPHABET,
  MEMORY_ALPHABET_ACCOUNT_MAX_BYTES,
  memoryAlphabetAccountPatch,
  memoryAlphabetAccountBytes,
  normalizeMemoryAlphabetChoices,
  normalizeMemoryAlphabetDocument,
  normalizeMemoryAlphabetHook,
  type MemoryAlphabetChoices,
  type MemoryAlphabetDocument,
  type MemoryAlphabetHook,
} from './memoryAlphabetDocument';
import {
  EMPTY_MEMORY_ALPHABET_STORIES,
  STORY_LIMITS,
  normalizeMemoryAlphabetStory,
  normalizeMemoryAlphabetStoryLibrary,
  type MemoryAlphabetStory,
} from './memoryAlphabetStories';
import {
  EMPTY_MEMORY_ALPHABET_ROOM,
  normalizeMemoryAlphabetRoom,
  normalizeMemoryAlphabetRoomItem,
  type MemoryAlphabetRoom,
  type MemoryAlphabetRoomItem,
} from './memoryAlphabetRoom';

export type {
  MemoryAlphabetChoices,
  MemoryAlphabetDocument,
  MemoryAlphabetHook,
} from './memoryAlphabetDocument';
export { normalizeMemoryAlphabetDocument } from './memoryAlphabetDocument';

const MEMORY_ALPHABET_LANGUAGES = ['en', 'es', 'fr', 'ar'] as const;
export type MemoryAlphabetLanguage = (typeof MEMORY_ALPHABET_LANGUAGES)[number];
const DEFAULT_MEMORY_ALPHABET_LANGUAGE: MemoryAlphabetLanguage = 'en';

const LANGUAGE_KEY = STORAGE_KEYS.MEMORY_ALPHABET_LANGUAGE;
const BUDGET_ERROR =
  'This alphabet, story library, and memory room are too large. Shorten custom picture explanations or story scenes, or remove an unused story, then retry.';
const ACCOUNT_FIELDS = ['memoryAlphabet', 'memoryAlphabetStories', 'memoryAlphabetRoom'] as const;
type AccountField = (typeof ACCOUNT_FIELDS)[number];
const ACCOUNT_FIELD_LABELS: Record<AccountField, string> = {
  memoryAlphabet: 'alphabet',
  memoryAlphabetStories: 'story library',
  memoryAlphabetRoom: 'memory room',
};

export function normalizeMemoryAlphabetLanguage(value: unknown): MemoryAlphabetLanguage | null {
  if (typeof value !== 'string') return null;
  const language = value.trim().toLowerCase();
  return MEMORY_ALPHABET_LANGUAGES.find((candidate) => candidate === language) ?? null;
}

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
  /**
   * Whose browser copy holds the document when it is not saved to the account
   * (`MEMORY_ALPHABET_GUEST_OWNER` or an account tag). Null keeps it for this
   * visit only (identity still settling, or a read-only view).
   */
  localOwner?: string | null;
}

/** The browser copy a signed-out learner keeps; it may follow them into their account. */
export const MEMORY_ALPHABET_GUEST_OWNER = 'guest';
/**
 * The guest / Free document, tagged with whose it is so one browser never
 * hands it to anyone else. Sign-out sets the key aside with the rest of the
 * account's local learning (`accountCleanupGate`).
 */
const LOCAL_DOCUMENT_KEY = STORAGE_KEYS.MEMORY_ALPHABET_CHOICES;
const LOCAL_WRITE_DELAY_MS = 250;

interface AlphabetState {
  document: MemoryAlphabetDocument;
  savedDocument: MemoryAlphabetDocument;
  saveStatus: MemoryAlphabetSaveStatus;
  error: string | null;
  userId: string | null;
  hydrated: boolean;
  guestDraft: MemoryAlphabetDocument | null;
  /** Set while the document is kept in this browser rather than the account. */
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
// Server revisions of the three account namespaces as last read or written. A
// save names them, so a save over another tab's newer copy is refused (409)
// instead of silently replacing it.
let accountRevisions: Record<AccountField, number> = readAccountRevisions(null);
/** Whose content the in-memory guest document (or carried draft) is, once known. */
let documentOwner: string | null = null;
let localWriteTimer: ReturnType<typeof setTimeout> | null = null;
let pendingLocalWrite: { owner: string; document: MemoryAlphabetDocument } | null = null;

function readLocalDocument(owner: string): MemoryAlphabetDocument | null {
  const stored = readStorageJson<unknown>(LOCAL_DOCUMENT_KEY, null);
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return null;
  const record = stored as { owner?: unknown; document?: unknown };
  if (record.owner !== owner) return null;
  const document = normalizeMemoryAlphabetDocument(record.document, true);
  return document && hasDocumentContent(document) ? document : null;
}

function flushLocalDocument(): void {
  if (localWriteTimer !== null) {
    clearTimeout(localWriteTimer);
    localWriteTimer = null;
  }
  const write = pendingLocalWrite;
  pendingLocalWrite = null;
  if (write) writeStorageJson(LOCAL_DOCUMENT_KEY, write);
}

/** Coalesced: a story editor commits per keystroke, and the document can be large. */
function scheduleLocalDocument(owner: string, document: MemoryAlphabetDocument): void {
  pendingLocalWrite = { owner, document };
  if (localWriteTimer !== null) return;
  localWriteTimer = setTimeout(flushLocalDocument, LOCAL_WRITE_DELAY_MS);
}

if (typeof window !== 'undefined') window.addEventListener('pagehide', flushLocalDocument);

function cancelSignInDraft(): void {
  try {
    safeSessionStorage()?.removeItem(STORAGE_KEYS.MEMORY_ALPHABET_SIGN_IN_DRAFT);
  } catch {
    /* Session handoff is optional when storage is blocked. */
  }
}

function prepareSignIn(): boolean {
  const current = alphabetStore.get();
  if (current.userId || !hasDocumentContent(current.document)) return true;
  try {
    const storage = safeSessionStorage();
    if (!storage) return false;
    const handoff = JSON.stringify({
      expiresAt: Date.now() + 30 * 60_000,
      document: current.document,
    });
    if (handoff.length > 100_000) return false;
    storage.setItem(STORAGE_KEYS.MEMORY_ALPHABET_SIGN_IN_DRAFT, handoff);
    return true;
  } catch {
    return false;
  }
}

function consumeSignInDraft(): MemoryAlphabetDocument | null {
  try {
    const raw = safeSessionStorage()?.getItem(STORAGE_KEYS.MEMORY_ALPHABET_SIGN_IN_DRAFT);
    cancelSignInDraft();
    if (!raw || raw.length > 100_000) return null;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || !('expiresAt' in value) || !('document' in value))
      return null;
    if (
      typeof value.expiresAt !== 'number' ||
      value.expiresAt < Date.now() ||
      value.expiresAt > Date.now() + 30 * 60_000
    )
      return null;
    return normalizeMemoryAlphabetDocument(value.document, true);
  } catch {
    return null;
  }
}

function sameDocument(a: MemoryAlphabetDocument, b: MemoryAlphabetDocument): boolean {
  if (a === b) return true;
  return (
    sameJsonValue(a.choices, b.choices) &&
    sameJsonValue(a.hooks, b.hooks) &&
    sameJsonValue(
      a.stories ?? EMPTY_MEMORY_ALPHABET_STORIES,
      b.stories ?? EMPTY_MEMORY_ALPHABET_STORIES,
    ) &&
    sameJsonValue(a.room ?? EMPTY_MEMORY_ALPHABET_ROOM, b.room ?? EMPTY_MEMORY_ALPHABET_ROOM)
  );
}

function hasDocumentContent(document: MemoryAlphabetDocument): boolean {
  const room = document.room ?? EMPTY_MEMORY_ALPHABET_ROOM;
  return (
    Object.keys(document.choices).length > 0 ||
    Boolean(document.stories?.length) ||
    room.items.length > 0 ||
    room.title !== EMPTY_MEMORY_ALPHABET_ROOM.title
  );
}

function activeGeneration(expected: number): boolean {
  return generation === expected && accountAudience === getPlatformFetchAudienceKey();
}

function readAccountRevisions(settings: UserSettings | null | undefined) {
  const revisions = {} as Record<AccountField, number>;
  for (const field of ACCOUNT_FIELDS) {
    const value = settings?.settingsRevisions?.[field];
    revisions[field] = typeof value === 'number' ? value : 0;
  }
  return revisions;
}

/** The account document stored in settings; throws when a namespace is unreadable. */
function documentFromSettings(
  settings: Pick<UserSettings, AccountField> | null | undefined,
): MemoryAlphabetDocument {
  const raw = settings?.memoryAlphabet;
  const alphabet =
    raw === undefined || raw === null
      ? EMPTY_MEMORY_ALPHABET
      : normalizeMemoryAlphabetDocument(raw, true);
  if (!alphabet || alphabet.version !== 1)
    throw new Error(
      'This saved alphabet could not be read. Your account copy has not been changed.',
    );
  const rawStories = settings?.memoryAlphabetStories;
  const stories =
    rawStories === undefined ? undefined : normalizeMemoryAlphabetStoryLibrary(rawStories);
  if (stories === null)
    throw new Error(
      'Your saved story library could not be read. Your account copy has not been changed.',
    );
  const rawRoom = settings?.memoryAlphabetRoom;
  const room = rawRoom === undefined ? undefined : normalizeMemoryAlphabetRoom(rawRoom);
  if (room === null)
    throw new Error(
      'Your saved memory room could not be read. Your account copy has not been changed.',
    );
  return stories || room
    ? normalizeMemoryAlphabetDocument(
        {
          ...alphabet,
          version: 2,
          stories: stories ?? EMPTY_MEMORY_ALPHABET_STORIES,
          ...(room ? { room } : null),
        },
        true,
      )!
    : alphabet;
}

function isWriteConflict(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { status?: unknown }).status === 409
  );
}

/**
 * Another tab or device saved since this one last read the account. Each
 * namespace this tab left untouched takes the account's copy; one changed on
 * both sides is kept as this tab's edit and the save stops, so saving again is
 * the learner's explicit choice to replace the other copy. Returns the merged
 * document to save, or null once the account context has moved on.
 */
async function rebaseOnAccount(expected: number): Promise<MemoryAlphabetDocument | null> {
  const result = await getUserSettings();
  if (!activeGeneration(expected)) return null;
  if (!result.ok)
    throw new Error(
      'Your alphabet changed in another tab and its copy could not be loaded. Please retry.',
    );
  const account = documentFromSettings(result.data);
  const latest = alphabetStore.get();
  const base = memoryAlphabetAccountPatch(latest.savedDocument);
  const mine = memoryAlphabetAccountPatch(latest.document);
  const theirs = memoryAlphabetAccountPatch(account);
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const merged = { ...mine };
  const conflicts: AccountField[] = [];
  for (const field of ACCOUNT_FIELDS) {
    if (same(mine[field], base[field])) Object.assign(merged, { [field]: theirs[field] });
    else if (!same(theirs[field], base[field]) && !same(mine[field], theirs[field]))
      conflicts.push(field);
  }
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
  // What this visit typed follows the learner from signed out into their own
  // browser copy, never from one account's copy into someone else's.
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

/** Applies an edit. Edits may pass the account save limit; only save() refuses. */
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

/**
 * Replaces the whole document (backup import, undo). Over the save limit it is refused unless it
 * shrinks the current document, so a replacement can bring a library back under the limit but
 * never push one further past it.
 */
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
  const room = normalizeMemoryAlphabetRoom(value);
  if (!room) return false;
  const document = alphabetStore.get().document;
  return commitDocument({
    ...document,
    version: 2,
    stories: document.stories ?? EMPTY_MEMORY_ALPHABET_STORIES,
    room,
  });
}

function upsertRoomItem(value: MemoryAlphabetRoomItem): boolean {
  const item = normalizeMemoryAlphabetRoomItem(value);
  if (!item) return false;
  const room = alphabetStore.get().document.room ?? EMPTY_MEMORY_ALPHABET_ROOM;
  const existing = room.items.some((candidate) => candidate.id === item.id);
  return replaceRoom({
    ...room,
    items: existing
      ? room.items.map((candidate) => (candidate.id === item.id ? item : candidate))
      : [...room.items, item],
  });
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
  const story = normalizeMemoryAlphabetStory(value, true);
  if (!story) return false;
  const document = alphabetStore.get().document;
  const stories = document.stories ?? EMPTY_MEMORY_ALPHABET_STORIES;
  const existing = stories.some((item) => item.id === story.id);
  if (!existing && stories.length >= STORY_LIMITS.maxStories) return false;
  return commitDocument({
    ...document,
    version: 2,
    stories: existing
      ? stories.map((item) => (item.id === story.id ? story : item))
      : [story, ...stories],
  });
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
    alphabetStore.set({
      ...current,
      saveStatus: 'error',
      error: BUDGET_ERROR,
    });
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

/** Position of the first entry per key, so each incoming entry is one lookup instead of a scan. */
function firstIndexBy<T>(entries: readonly T[], key: (entry: T) => string): Map<string, number> {
  const index = new Map<string, number>();
  entries.forEach((entry, position) => {
    const value = key(entry);
    if (!index.has(value)) index.set(value, position);
  });
  return index;
}

function sameRoomItem(a: MemoryAlphabetRoomItem, b: MemoryAlphabetRoomItem): boolean {
  return (
    a.id === b.id &&
    a.locus === b.locus &&
    a.cueId === b.cueId &&
    a.pegId === b.pegId &&
    a.optionId === b.optionId &&
    a.memory === b.memory &&
    a.timeCue === b.timeCue &&
    a.time === b.time
  );
}

function sameStory(a: MemoryAlphabetStory, b: MemoryAlphabetStory): boolean {
  const cast = Object.keys(a.cast);
  return (
    a.id === b.id &&
    a.title === b.title &&
    a.digits === b.digits &&
    a.themeId === b.themeId &&
    a.scene === b.scene &&
    a.chunkSize === b.chunkSize &&
    a.intensity === b.intensity &&
    a.favorite === b.favorite &&
    cast.length === Object.keys(b.cast).length &&
    cast.every((pegId) => a.cast[pegId] === b.cast[pegId])
  );
}

function importGuestDraft(): boolean {
  const current = alphabetStore.get();
  if (!current.userId || !current.hydrated || !current.guestDraft) return false;
  const accountRoom = current.document.room ?? EMPTY_MEMORY_ALPHABET_ROOM;
  const guestRoom = current.guestDraft.room;
  let room = current.document.room;
  if (guestRoom) {
    const items = [...accountRoom.items];
    const itemById = firstIndexBy(items, (item) => item.id);
    const itemByLocus = firstIndexBy(items, (item) => item.locus);
    for (const incoming of guestRoom.items) {
      // The earlier of an id match and a locus match, as a front-to-back scan finds it.
      const byId = itemById.get(incoming.id);
      const byLocus = itemByLocus.get(incoming.locus);
      const position =
        byId === undefined || (byLocus !== undefined && byLocus < byId) ? byLocus : byId;
      const collision = position === undefined ? undefined : items[position];
      if (collision && sameRoomItem(collision, incoming)) continue;
      if (collision) {
        alphabetStore.set({
          ...current,
          error: `Your draft conflicts with the saved room item at ${collision.locus.replace(/-/g, ' ')}. Move or remove that account item, then import the draft again.`,
          saveStatus: 'error',
        });
        return false;
      }
      itemById.set(incoming.id, items.length);
      itemByLocus.set(incoming.locus, items.length);
      items.push(incoming);
    }
    const accountTitle = accountRoom.title;
    const guestTitle = guestRoom.title;
    if (
      accountTitle !== EMPTY_MEMORY_ALPHABET_ROOM.title &&
      guestTitle !== EMPTY_MEMORY_ALPHABET_ROOM.title &&
      accountTitle !== guestTitle
    ) {
      alphabetStore.set({
        ...current,
        error:
          'Your draft and account rooms have different titles. Rename the account room to the draft title or My memory room, then import again.',
        saveStatus: 'error',
      });
      return false;
    }
    room = {
      version: 1,
      title: accountTitle === EMPTY_MEMORY_ALPHABET_ROOM.title ? guestTitle : accountTitle,
      items,
    };
  }
  const stories = [...(current.document.stories ?? EMPTY_MEMORY_ALPHABET_STORIES)];
  const storyById = firstIndexBy(stories, (story) => story.id);
  for (const incoming of current.guestDraft.stories ?? EMPTY_MEMORY_ALPHABET_STORIES) {
    const position = storyById.get(incoming.id);
    const collision = position === undefined ? undefined : stories[position];
    if (collision && sameStory(collision, incoming)) continue;
    let id = incoming.id;
    for (let index = 1; storyById.has(id); index += 1) {
      const suffix = `-import-${index}`;
      id = incoming.id.slice(0, STORY_LIMITS.maxIdLength - suffix.length) + suffix;
    }
    storyById.set(id, stories.length);
    stories.push({ ...incoming, id });
  }
  if (stories.length > STORY_LIMITS.maxStories) {
    alphabetStore.set({
      ...current,
      error: `This draft would exceed ${STORY_LIMITS.maxStories} stories. Remove a story from your library and import again.`,
      saveStatus: 'error',
    });
    return false;
  }
  const success = commitDocument({
    version: current.document.version === 2 || current.guestDraft.version === 2 ? 2 : 1,
    choices: { ...current.document.choices, ...current.guestDraft.choices },
    hooks: { ...current.document.hooks, ...current.guestDraft.hooks },
    ...(current.document.version === 2 || current.guestDraft.version === 2 ? { stories } : null),
    ...(room ? { room } : null),
  });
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
  /** Edits are kept in this browser (not the account) and survive a reload. */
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
  // Two stringifies of the whole library: once per change, not per consumer render.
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
