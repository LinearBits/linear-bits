import { readStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { createMemoryStore, createSyncStore } from '@/store/createSyncStore';
import {
  readPinnedDefaultScene,
  resetScenePreferencesForTests,
  setPinnedDefaultScene,
  usePinnedDefaultScene,
} from '@/store/persistence/scenePreferences';
import { isRecord } from '@/lib/utils/isRecord';
import { isRemovedSceneSample } from '@/content/removedIllustrations';

/**
 * Which memory scene the learner picked for each problem, keyed by problem id.
 * A scene only works as a memory hook if it is the SAME picture every time, so
 * the choice outlives the session and follows the learner across surfaces.
 */
export type SceneChoices = Readonly<Record<string, string>>;

const KEY = STORAGE_KEYS.SCENE_CHOICES;
const EMPTY: SceneChoices = Object.freeze(Object.create(null) as Record<string, string>);

/** Ids are content slugs; keep the persisted map small and free of junk keys. */
const ID = /^[a-z0-9][a-z0-9-]{0,119}$/;

function clampChoices(data: Partial<Record<string, unknown>>): SceneChoices {
  const entries = Object.entries(data).filter(
    (entry): entry is [string, string] =>
      typeof entry[1] === 'string' &&
      ID.test(entry[0]) &&
      ID.test(entry[1]) &&
      !isRemovedSceneSample(entry[0], entry[1]),
  );
  if (!entries.length) return EMPTY;
  // Null prototype: a stored "__proto__" key must never reach a lookup.
  const map: Record<string, string> = Object.create(null);
  for (const [problemId, sampleId] of entries) map[problemId] = sampleId;
  return Object.freeze(map);
}

function load(): SceneChoices {
  const data = readStorageJson(
    KEY,
    null as Record<string, unknown> | null,
    (value): value is Record<string, unknown> => isRecord(value),
  );
  return data ? clampChoices(data) : EMPTY;
}

const store = createSyncStore<SceneChoices>(KEY, load);
const temporary = createMemoryStore<SceneChoices>(EMPTY);

/** Read one problem's chosen scene id without subscribing (non-React callers). */
export function readSceneChoice(problemId: string, saveDefault = true): string | undefined {
  if (!saveDefault) return temporary.get()[problemId];
  return readPinnedDefaultScene(problemId) ?? store.get()[problemId];
}

/** Persist one problem's scene choice. Holds no subscription, so a writer-only caller need not re-render. */
export function chooseSceneChoice(problemId: string, sampleId: string, saveDefault = true): void {
  if (!ID.test(problemId) || !ID.test(sampleId)) {
    if (import.meta.env.DEV) {
      console.warn(`[sceneChoicePrefs] ignored unslugged choice ${problemId} -> ${sampleId}`);
    }
    return;
  }
  if (isRemovedSceneSample(problemId, sampleId)) return;
  // update() re-reads storage first, so a choice made in another tab survives.
  (saveDefault ? store : temporary).update((prev) =>
    clampChoices({ ...prev, [problemId]: sampleId }),
  );
}

/** Clear one problem's saved default scene choice. */
export function clearSceneChoice(problemId: string, saveDefault = true): void {
  if (!ID.test(problemId)) return;
  if (saveDefault) {
    setPinnedDefaultScene(problemId, null);
  }
  (saveDefault ? store : temporary).update((prev) => {
    const next: Record<string, unknown> = { ...prev };
    delete next[problemId];
    return clampChoices(next);
  });
}

/** One problem's choice; re-renders only when THAT problem's entry changes. */
export function useSceneChoice(problemId: string, saveDefault = true): string | undefined {
  const [pinned] = usePinnedDefaultScene(problemId);
  const saved = store.useSelector((choices) => choices[problemId]);
  const session = temporary.useSelector((choices) => choices[problemId]);
  return saveDefault ? (pinned ?? saved) : session;
}

export function useSceneChoices(
  saveDefault = true,
): [SceneChoices, (problemId: string, sampleId: string) => void] {
  const saved = store.use();
  const session = temporary.use();
  return [
    saveDefault ? saved : session,
    (problemId, sampleId) => chooseSceneChoice(problemId, sampleId, saveDefault),
  ];
}

/** Re-read storage after seeding or clearing localStorage in tests. */
export function resetSceneChoicesForTests(): void {
  store.set(load());
  temporary.set(EMPTY);
  resetScenePreferencesForTests();
}
