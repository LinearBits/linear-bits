import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { createSyncStore } from '@/store/createSyncStore';
import { announceStorageKey } from '@/store/persistence/announceStorageKey';
import { readStorageJson, removeStorageValue, writeStorageJson } from '@/store/persistence/storage';
import { normalizeRecordItemId } from '@/store/persistence/normalize';
import {
  normalizeNoteList,
  normalizeNoteText,
  normalizeNoteTimestamp,
} from '@/store/persistence/normalizeNoteList';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { randomId } from '@linearbits/shared';
import { isRecord } from '@/lib/utils/isRecord';

export const MEMORIZE_ARRAY_CANVAS_IDS = [
  'atlas',
  'flashcards',
  'story',
  'forge',
  'mnemonics',
  'contrasts',
  'rebuild',
  'teach-back',
  'review',
] as const;

export type MemorizeArrayCanvasId = (typeof MEMORIZE_ARRAY_CANVAS_IDS)[number];

export const MEMORIZE_ARRAY_STATE_VERSION = 2 as const;

export interface MemorizeArrayProblemState {
  personalMnemonic: string;
  storyAnchor: string;
  selfTestResponse: string;
  teachBackNote: string;
  updatedAt: number;
}

export interface MemorizeArrayHubNote {
  id: string;
  title: string;
  body: string;
  createdAt: number;
}

export interface MemorizeArrayState {
  version: typeof MEMORIZE_ARRAY_STATE_VERSION;
  problems: Record<string, MemorizeArrayProblemState>;
  hubNotes: MemorizeArrayHubNote[];
  lastCanvas: MemorizeArrayCanvasId;
  lastProblem: string | null;
}

export type MemorizeArrayProblemPatch = Partial<
  Pick<
    MemorizeArrayProblemState,
    'personalMnemonic' | 'storyAnchor' | 'selfTestResponse' | 'teachBackNote'
  >
>;

const KEY = STORAGE_KEYS.MEMORIZE_ARRAY_STATE;
const CANVAS_IDS = new Set<string>(MEMORIZE_ARRAY_CANVAS_IDS);
export const MAX_HUB_NOTES = 18;
/** Matches the problem-id cap the other per-problem stores use. */
const MAX_PROBLEM_ID_LENGTH = 200;
const MAX_HUB_NOTE_ID_LENGTH = 120;
const MAX_HUB_NOTE_TITLE_LENGTH = 72;
const MAX_HUB_NOTE_BODY_LENGTH = 720;

function normalizeProblemId(value: unknown): string | null {
  return normalizeRecordItemId(value, MAX_PROBLEM_ID_LENGTH);
}

function normalizeCanvasId(value: unknown): MemorizeArrayCanvasId {
  return typeof value === 'string' && CANVAS_IDS.has(value)
    ? (value as MemorizeArrayCanvasId)
    : 'atlas';
}

/** Per-problem free text is kept verbatim — it is a draft, not an identifier. */
function normalizeFreeText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function normalizeHubNoteId(value: unknown): string | null {
  return normalizeRecordItemId(value, MAX_HUB_NOTE_ID_LENGTH);
}

function normalizeProblemState(value: unknown): MemorizeArrayProblemState | null {
  if (!isRecord(value)) return null;
  return {
    personalMnemonic: normalizeFreeText(value.personalMnemonic),
    storyAnchor: normalizeFreeText(value.storyAnchor),
    selfTestResponse: normalizeFreeText(value.selfTestResponse),
    teachBackNote: normalizeFreeText(value.teachBackNote),
    updatedAt: normalizeNoteTimestamp(value.updatedAt),
  };
}

function normalizeHubNotes(value: unknown): MemorizeArrayHubNote[] {
  return normalizeNoteList<MemorizeArrayHubNote>(value, {
    max: MAX_HUB_NOTES,
    maxId: MAX_HUB_NOTE_ID_LENGTH,
    maxTitle: MAX_HUB_NOTE_TITLE_LENGTH,
    maxBody: MAX_HUB_NOTE_BODY_LENGTH,
  });
}

export function createEmptyMemorizeArrayState(): MemorizeArrayState {
  return {
    version: MEMORIZE_ARRAY_STATE_VERSION,
    problems: {},
    hubNotes: [],
    lastCanvas: 'atlas',
    lastProblem: null,
  };
}

export function hydrateMemorizeArrayState(value: unknown): MemorizeArrayState {
  if (!isRecord(value) || value.version !== MEMORIZE_ARRAY_STATE_VERSION) {
    return createEmptyMemorizeArrayState();
  }

  const problems: Record<string, MemorizeArrayProblemState> = {};
  if (isRecord(value.problems)) {
    for (const [rawId, rawProblem] of Object.entries(value.problems)) {
      const id = normalizeProblemId(rawId);
      const problem = normalizeProblemState(rawProblem);
      if (id && problem) problems[id] = problem;
    }
  }

  return {
    version: MEMORIZE_ARRAY_STATE_VERSION,
    problems,
    hubNotes: normalizeHubNotes(value.hubNotes),
    lastCanvas: normalizeCanvasId(value.lastCanvas),
    lastProblem: normalizeProblemId(value.lastProblem),
  };
}

function loadMemorizeArrayState(): MemorizeArrayState {
  return hydrateMemorizeArrayState(readStorageJson<unknown>(KEY, null));
}

const store = createSyncStore<MemorizeArrayState>(KEY, loadMemorizeArrayState, (state) =>
  writeStorageJson(KEY, state),
);

// Sign-out can drop the key without an event this store hears; the departed
// account's mnemonics would stay on screen and the next edit would re-save them.
onAccountStateCleared(() => {
  removeStorageValue(KEY);
  announceStorageKey(KEY, null);
});

export function readMemorizeArrayState(): MemorizeArrayState {
  return store.get();
}

export function writeMemorizeArrayState(value: unknown): MemorizeArrayState {
  const next = hydrateMemorizeArrayState(value);
  store.set(next);
  return next;
}

export function updateMemorizeArrayState(
  recipe: (previous: MemorizeArrayState) => unknown,
): MemorizeArrayState {
  store.update((previous) => hydrateMemorizeArrayState(recipe(previous)));
  return store.get();
}

export function subscribeMemorizeArrayState(listener: () => void): () => void {
  return store.subscribe(listener);
}

export function useMemorizeArrayState(): MemorizeArrayState {
  return store.use();
}

export function updateMemorizeArrayProblem(
  problemId: string,
  patch: MemorizeArrayProblemPatch,
  updatedAt = Date.now(),
): MemorizeArrayState {
  const id = normalizeProblemId(problemId);
  const hasUpdate =
    typeof patch.personalMnemonic === 'string' ||
    typeof patch.storyAnchor === 'string' ||
    typeof patch.selfTestResponse === 'string' ||
    typeof patch.teachBackNote === 'string';
  if (!id || !hasUpdate) return store.get();

  return updateMemorizeArrayState((previous) => {
    const current = previous.problems[id] ?? {
      personalMnemonic: '',
      storyAnchor: '',
      selfTestResponse: '',
      teachBackNote: '',
      updatedAt: 0,
    };
    return {
      ...previous,
      problems: {
        ...previous.problems,
        [id]: {
          personalMnemonic:
            typeof patch.personalMnemonic === 'string'
              ? patch.personalMnemonic
              : current.personalMnemonic,
          storyAnchor:
            typeof patch.storyAnchor === 'string' ? patch.storyAnchor : current.storyAnchor,
          selfTestResponse:
            typeof patch.selfTestResponse === 'string'
              ? patch.selfTestResponse
              : current.selfTestResponse,
          teachBackNote:
            typeof patch.teachBackNote === 'string' ? patch.teachBackNote : current.teachBackNote,
          updatedAt: normalizeNoteTimestamp(updatedAt),
        },
      },
    };
  });
}

function nextHubNoteId(createdAt: number): string {
  return randomId(`hub-${createdAt.toString(36)}-`);
}

export function addMemorizeArrayHubNote(
  input: Pick<MemorizeArrayHubNote, 'title' | 'body'>,
  createdAt = Date.now(),
): MemorizeArrayState {
  const title = normalizeNoteText(input.title, MAX_HUB_NOTE_TITLE_LENGTH);
  const body = normalizeNoteText(input.body, MAX_HUB_NOTE_BODY_LENGTH);
  if (!title || !body || store.get().hubNotes.length >= MAX_HUB_NOTES) return store.get();

  return updateMemorizeArrayState((previous) => {
    const baseId = nextHubNoteId(createdAt);
    let id = baseId;
    let collision = 2;
    while (previous.hubNotes.some((note) => note.id === id)) id = `${baseId}-${collision++}`;
    return {
      ...previous,
      hubNotes: [
        ...previous.hubNotes,
        { id, title, body, createdAt: normalizeNoteTimestamp(createdAt) },
      ],
    };
  });
}

export function removeMemorizeArrayHubNote(noteId: string): MemorizeArrayState {
  const id = normalizeHubNoteId(noteId);
  if (!id || !store.get().hubNotes.some((note) => note.id === id)) return store.get();
  return updateMemorizeArrayState((previous) => ({
    ...previous,
    hubNotes: previous.hubNotes.filter((note) => note.id !== id),
  }));
}

export function setMemorizeArrayLocation(
  lastCanvas: MemorizeArrayCanvasId,
  lastProblem: string | null = null,
): MemorizeArrayState {
  // Same place as before: skip the re-hydrate + full-state serialize + write.
  const current = store.get();
  if (
    current.lastCanvas === normalizeCanvasId(lastCanvas) &&
    current.lastProblem === normalizeProblemId(lastProblem)
  ) {
    return current;
  }
  return updateMemorizeArrayState((previous) => ({
    ...previous,
    lastCanvas,
    lastProblem,
  }));
}
