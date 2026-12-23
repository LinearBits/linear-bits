import type { UserSettings } from '@/platform/api/userSettingsApi';
import { safeSessionStorage } from '@/lib/persistence/safeStorage';
import { readStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { sameJsonValue } from '@/lib/utils/sameJsonValue';
import {
  EMPTY_MEMORY_ALPHABET,
  normalizeMemoryAlphabetDocument,
  type MemoryAlphabetDocument,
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

const MEMORY_ALPHABET_LANGUAGES = ['en', 'es', 'fr', 'ar'] as const;
export type MemoryAlphabetLanguage = (typeof MEMORY_ALPHABET_LANGUAGES)[number];
export const DEFAULT_MEMORY_ALPHABET_LANGUAGE: MemoryAlphabetLanguage = 'en';

export const BUDGET_ERROR =
  'This alphabet, story library, and memory room are too large. Shorten custom picture explanations or story scenes, or remove an unused story, then retry.';
export const ACCOUNT_FIELDS = [
  'memoryAlphabet',
  'memoryAlphabetStories',
  'memoryAlphabetRoom',
] as const;
export type AccountField = (typeof ACCOUNT_FIELDS)[number];
export const ACCOUNT_FIELD_LABELS: Record<AccountField, string> = {
  memoryAlphabet: 'alphabet',
  memoryAlphabetStories: 'story library',
  memoryAlphabetRoom: 'memory room',
};

export function normalizeMemoryAlphabetLanguage(value: unknown): MemoryAlphabetLanguage | null {
  if (typeof value !== 'string') return null;
  const language = value.trim().toLowerCase();
  return MEMORY_ALPHABET_LANGUAGES.find((candidate) => candidate === language) ?? null;
}

export function sameDocument(a: MemoryAlphabetDocument, b: MemoryAlphabetDocument): boolean {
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

export function hasDocumentContent(document: MemoryAlphabetDocument): boolean {
  const room = document.room ?? EMPTY_MEMORY_ALPHABET_ROOM;
  return (
    Object.keys(document.choices).length > 0 ||
    Boolean(document.stories?.length) ||
    room.items.length > 0 ||
    room.title !== EMPTY_MEMORY_ALPHABET_ROOM.title
  );
}

export function readAccountRevisions(settings: UserSettings | null | undefined) {
  const revisions = {} as Record<AccountField, number>;
  for (const field of ACCOUNT_FIELDS) {
    const value = settings?.settingsRevisions?.[field];
    revisions[field] = typeof value === 'number' ? value : 0;
  }
  return revisions;
}

/** The account document stored in settings; throws when a namespace is unreadable. */
export function documentFromSettings(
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

export function isWriteConflict(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && (error as { status?: unknown }).status === 409
  );
}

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

export function mergeGuestDraftIntoDocument(
  document: MemoryAlphabetDocument,
  guestDraft: MemoryAlphabetDocument,
): { ok: true; next: MemoryAlphabetDocument } | { ok: false; error: string } {
  const accountRoom = document.room ?? EMPTY_MEMORY_ALPHABET_ROOM;
  const guestRoom = guestDraft.room;
  let room = document.room;
  if (guestRoom) {
    const items = [...accountRoom.items];
    const itemById = firstIndexBy(items, (item) => item.id);
    const itemByLocus = firstIndexBy(items, (item) => item.locus);
    for (const incoming of guestRoom.items) {
      const byId = itemById.get(incoming.id);
      const byLocus = itemByLocus.get(incoming.locus);
      const position =
        byId === undefined || (byLocus !== undefined && byLocus < byId) ? byLocus : byId;
      const collision = position === undefined ? undefined : items[position];
      if (collision && sameRoomItem(collision, incoming)) continue;
      if (collision) {
        return {
          ok: false,
          error: `Your draft conflicts with the saved room item at ${collision.locus.replace(/-/g, ' ')}. Move or remove that account item, then import the draft again.`,
        };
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
      return {
        ok: false,
        error:
          'Your draft and account rooms have different titles. Rename the account room to the draft title or My memory room, then import again.',
      };
    }
    room = {
      version: 1,
      title: accountTitle === EMPTY_MEMORY_ALPHABET_ROOM.title ? guestTitle : accountTitle,
      items,
    };
  }
  const stories = [...(document.stories ?? EMPTY_MEMORY_ALPHABET_STORIES)];
  const storyById = firstIndexBy(stories, (story) => story.id);
  for (const incoming of guestDraft.stories ?? EMPTY_MEMORY_ALPHABET_STORIES) {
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
    return {
      ok: false,
      error: `This draft would exceed ${STORY_LIMITS.maxStories} stories. Remove a story from your library and import again.`,
    };
  }
  return {
    ok: true,
    next: {
      version: document.version === 2 || guestDraft.version === 2 ? 2 : 1,
      choices: { ...document.choices, ...guestDraft.choices },
      hooks: { ...document.hooks, ...guestDraft.hooks },
      ...(document.version === 2 || guestDraft.version === 2 ? { stories } : null),
      ...(room ? { room } : null),
    },
  };
}

export const LOCAL_DOCUMENT_KEY = STORAGE_KEYS.MEMORY_ALPHABET_CHOICES;

export function readLocalAlphabetDocument(owner: string): MemoryAlphabetDocument | null {
  const stored = readStorageJson<unknown>(LOCAL_DOCUMENT_KEY, null);
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return null;
  const record = stored as { owner?: unknown; document?: unknown };
  if (record.owner !== owner) return null;
  const document = normalizeMemoryAlphabetDocument(record.document, true);
  return document && hasDocumentContent(document) ? document : null;
}

export function cancelAlphabetSignInDraft(): void {
  try {
    safeSessionStorage()?.removeItem(STORAGE_KEYS.MEMORY_ALPHABET_SIGN_IN_DRAFT);
  } catch {
    /* Session handoff is optional when storage is blocked. */
  }
}

export function prepareAlphabetSignInDraft(document: MemoryAlphabetDocument): boolean {
  if (!hasDocumentContent(document)) return true;
  try {
    const storage = safeSessionStorage();
    if (!storage) return false;
    const handoff = JSON.stringify({
      expiresAt: Date.now() + 30 * 60_000,
      document,
    });
    if (handoff.length > 100_000) return false;
    storage.setItem(STORAGE_KEYS.MEMORY_ALPHABET_SIGN_IN_DRAFT, handoff);
    return true;
  } catch {
    return false;
  }
}

export function consumeAlphabetSignInDraft(): MemoryAlphabetDocument | null {
  try {
    const raw = safeSessionStorage()?.getItem(STORAGE_KEYS.MEMORY_ALPHABET_SIGN_IN_DRAFT);
    cancelAlphabetSignInDraft();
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

export function withRoomItem(
  document: MemoryAlphabetDocument,
  value: MemoryAlphabetRoomItem,
): MemoryAlphabetDocument | null {
  const item = normalizeMemoryAlphabetRoomItem(value);
  if (!item) return null;
  const room = document.room ?? EMPTY_MEMORY_ALPHABET_ROOM;
  const existing = room.items.some((candidate) => candidate.id === item.id);
  return withRoom(document, {
    ...room,
    items: existing
      ? room.items.map((candidate) => (candidate.id === item.id ? item : candidate))
      : [...room.items, item],
  });
}

export function withRoom(
  document: MemoryAlphabetDocument,
  value: MemoryAlphabetRoom,
): MemoryAlphabetDocument | null {
  const room = normalizeMemoryAlphabetRoom(value);
  if (!room) return null;
  return {
    ...document,
    version: 2,
    stories: document.stories ?? EMPTY_MEMORY_ALPHABET_STORIES,
    room,
  };
}

export function withStory(
  document: MemoryAlphabetDocument,
  value: MemoryAlphabetStory,
): MemoryAlphabetDocument | null {
  const story = normalizeMemoryAlphabetStory(value, true);
  if (!story) return null;
  const stories = document.stories ?? EMPTY_MEMORY_ALPHABET_STORIES;
  const existing = stories.some((item) => item.id === story.id);
  if (!existing && stories.length >= STORY_LIMITS.maxStories) return null;
  return {
    ...document,
    version: 2,
    stories: existing
      ? stories.map((item) => (item.id === story.id ? story : item))
      : [story, ...stories],
  };
}

export function rebaseAlphabetFields(
  base: ReturnType<typeof import('./memoryAlphabetDocument').memoryAlphabetAccountPatch>,
  mine: ReturnType<typeof import('./memoryAlphabetDocument').memoryAlphabetAccountPatch>,
  theirs: ReturnType<typeof import('./memoryAlphabetDocument').memoryAlphabetAccountPatch>,
): { merged: typeof mine; conflicts: AccountField[] } {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const merged = { ...mine };
  const conflicts: AccountField[] = [];
  for (const field of ACCOUNT_FIELDS) {
    if (same(mine[field], base[field])) Object.assign(merged, { [field]: theirs[field] });
    else if (!same(theirs[field], base[field]) && !same(mine[field], theirs[field]))
      conflicts.push(field);
  }
  return { merged, conflicts };
}

export type MemoryAlphabetSaveStatus =
  'guest' | 'loading' | 'saved' | 'unsaved' | 'saving' | 'error';

export interface MemoryAlphabetAccount {
  userId: string | null;
  loading?: boolean;
  identityEpoch?: number;
  localOwner?: string | null;
}

export const MEMORY_ALPHABET_GUEST_OWNER = 'guest';
export const LOCAL_WRITE_DELAY_MS = 250;
export const ALPHABET_LANGUAGE_KEY = STORAGE_KEYS.MEMORY_ALPHABET_LANGUAGE;

export function loadAlphabetLanguage(): MemoryAlphabetLanguage {
  const value = readStorageJson<unknown>(ALPHABET_LANGUAGE_KEY, DEFAULT_MEMORY_ALPHABET_LANGUAGE);
  return normalizeMemoryAlphabetLanguage(value) ?? DEFAULT_MEMORY_ALPHABET_LANGUAGE;
}

export interface AlphabetState {
  document: MemoryAlphabetDocument;
  savedDocument: MemoryAlphabetDocument;
  saveStatus: MemoryAlphabetSaveStatus;
  error: string | null;
  userId: string | null;
  hydrated: boolean;
  guestDraft: MemoryAlphabetDocument | null;
  localOwner: string | null;
}

export const initialAlphabetState = (): AlphabetState => ({
  document: EMPTY_MEMORY_ALPHABET,
  savedDocument: EMPTY_MEMORY_ALPHABET,
  saveStatus: 'guest',
  error: null,
  userId: null,
  hydrated: true,
  guestDraft: null,
  localOwner: null,
});
