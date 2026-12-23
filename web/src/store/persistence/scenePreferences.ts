import { useCallback, useMemo } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { createSyncStore } from '@/store/createSyncStore';
import { createServerSync } from '@/store/persistence/sync/syncEngine';
import {
  pullMemoryScenePreferences,
  pushMemoryScenePreferences,
  type MemoryScenePreferenceRow,
} from '@/platform';
import { SYNC_OK } from '@/lib/network/syncResult';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { isRecord } from '@/lib/utils/isRecord';
import { readStorageJson } from './storage';
import { clampedIsoDate, normalizeCatalogItemId } from './normalize';
import { hasFrontIllustration, isRemovedSceneSample } from '@/content/removedIllustrations';

export type SceneReactionId = 'locks-in' | 'over-the-top' | 'hard-to-picture';

export interface SceneReactionMeta {
  id: SceneReactionId;
  label: string;
  shortLabel: string;
  weight: number;
  tone: 'positive' | 'negative';
  description: string;
}

export const SCENE_REACTIONS: readonly SceneReactionMeta[] = [
  {
    id: 'locks-in',
    label: 'Clicks & Solid',
    shortLabel: 'Clicks',
    weight: 2,
    tone: 'positive',
    description: 'Clear, solid mental picture that clicks immediately',
  },
  {
    id: 'over-the-top',
    label: 'Over the Top',
    shortLabel: 'Over the Top',
    weight: -1,
    tone: 'negative',
    description: 'Too busy or theatrical for recall',
  },
  {
    id: 'hard-to-picture',
    label: 'Hard to Picture',
    shortLabel: 'Fuzzy',
    weight: -2,
    tone: 'negative',
    description: 'Fuzzy cue that misses the invariant',
  },
] as const;

export const FRONT_SCENE_ID = 'front-scene';

const REACTION_WEIGHT_BY_ID: Readonly<Record<SceneReactionId, number>> = {
  'locks-in': 2,
  'over-the-top': -1,
  'hard-to-picture': -2,
};

export function isSceneReactionId(value: unknown): value is SceneReactionId {
  // Own keys only: `in` also accepted 'constructor' / 'toString' from the prototype.
  return typeof value === 'string' && Object.hasOwn(REACTION_WEIGHT_BY_ID, value);
}

export function getSceneReactionWeight(reaction: SceneReactionId | '' | undefined): number {
  if (!reaction) return 0;
  return REACTION_WEIGHT_BY_ID[reaction] ?? 0;
}

interface ScenePreferenceEntry {
  problemId: string;
  sceneId: string;
  reaction: SceneReactionId | '';
  isDefault: boolean;
  updatedAt: number;
}

export interface ScenePreferencesData {
  version: 1;
  /** Keyed by `${problemId}:${sceneId}` */
  entries: Record<string, ScenePreferenceEntry>;
}

const KEY = STORAGE_KEYS.SCENE_PREFERENCES;
const MAX_PROBLEM_ID_LENGTH = 200;
const MAX_PREFERENCES = 2000;
const SCENE_ID_RE = /^[a-z0-9][a-z0-9-]{0,119}$/;

function makeEntryKey(problemId: string, sceneId: string): string {
  return `${problemId}:${sceneId}`;
}

function isRemovedIllustration(problemId: string, sceneId: string): boolean {
  return sceneId === FRONT_SCENE_ID
    ? !hasFrontIllustration(problemId)
    : isRemovedSceneSample(problemId, sceneId);
}

export function createEmptyScenePreferences(): ScenePreferencesData {
  return { version: 1, entries: {} };
}

function normalizeProblemId(value: unknown): string | null {
  return normalizeCatalogItemId(value, MAX_PROBLEM_ID_LENGTH);
}

function normalizeSceneId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const id = value.trim();
  return SCENE_ID_RE.test(id) ? id : null;
}

function normalizeUpdatedAt(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, Math.trunc(value));
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return Math.max(0, parsed);
  }
  return 0;
}

function normalizeReaction(value: unknown): SceneReactionId | '' {
  if (value === '' || value === undefined || value === null) return '';
  if (value === 'solid-cue') return 'locks-in';
  return isSceneReactionId(value) ? value : '';
}

/**
 * Enforce at most one `isDefault: true` per `problemId` (keeping the newest)
 * and cap total entries to `MAX_PREFERENCES`.
 */
function sanitizeEntries(
  rawEntries: Record<string, ScenePreferenceEntry>,
): Record<string, ScenePreferenceEntry> {
  const defaultWinnerByProblem = new Map<string, { key: string; updatedAt: number }>();
  for (const [key, entry] of Object.entries(rawEntries)) {
    if (isRemovedIllustration(entry.problemId, entry.sceneId)) continue;
    if (!entry.isDefault) continue;
    const prev = defaultWinnerByProblem.get(entry.problemId);
    if (!prev || entry.updatedAt >= prev.updatedAt) {
      defaultWinnerByProblem.set(entry.problemId, { key, updatedAt: entry.updatedAt });
    }
  }
  const list: [string, ScenePreferenceEntry][] = [];
  for (const [key, entry] of Object.entries(rawEntries)) {
    if (isRemovedIllustration(entry.problemId, entry.sceneId)) continue;
    const isDefault = entry.isDefault && defaultWinnerByProblem.get(entry.problemId)?.key === key;
    list.push([key, isDefault === entry.isDefault ? entry : { ...entry, isDefault }]);
  }
  if (list.length > MAX_PREFERENCES) {
    list.sort((a, b) => b[1].updatedAt - a[1].updatedAt);
    list.length = MAX_PREFERENCES;
  }
  return Object.fromEntries(list);
}

/** A legacy alias and its curated twin collapse to one key; the newer entry wins, not the later row. */
function putEntry(
  entries: Record<string, ScenePreferenceEntry>,
  entry: ScenePreferenceEntry,
): void {
  const key = makeEntryKey(entry.problemId, entry.sceneId);
  const current = entries[key];
  if (!current || entry.updatedAt >= current.updatedAt) entries[key] = entry;
}

export function hydrateScenePreferences(value: unknown): ScenePreferencesData {
  if (!isRecord(value)) return createEmptyScenePreferences();
  const raw = isRecord(value.entries) ? value.entries : value;
  const entries: Record<string, ScenePreferenceEntry> = {};
  for (const candidate of Object.values(raw)) {
    if (!isRecord(candidate)) continue;
    const problemId = normalizeProblemId(candidate.problemId);
    const sceneId = normalizeSceneId(candidate.sceneId);
    if (!problemId || !sceneId || isRemovedIllustration(problemId, sceneId)) continue;
    const reaction = normalizeReaction(candidate.reaction);
    const isDefault = candidate.isDefault === true;
    const updatedAt = normalizeUpdatedAt(candidate.updatedAt);
    putEntry(entries, { problemId, sceneId, reaction, isDefault, updatedAt });
  }
  return { version: 1, entries: sanitizeEntries(entries) };
}

export function mergeScenePreferences(
  local: ScenePreferencesData,
  remote: ScenePreferencesData,
): ScenePreferencesData {
  const merged: Record<string, ScenePreferenceEntry> = { ...local.entries };
  for (const [key, incoming] of Object.entries(remote.entries)) {
    const current = merged[key];
    if (!current || incoming.updatedAt >= current.updatedAt) {
      merged[key] = incoming;
    }
  }
  return { version: 1, entries: sanitizeEntries(merged) };
}

function rowsToData(rows: MemoryScenePreferenceRow[]): ScenePreferencesData {
  const entries: Record<string, ScenePreferenceEntry> = {};
  for (const row of rows) {
    const problemId = normalizeProblemId(row.problemId);
    const sceneId = normalizeSceneId(row.sceneId);
    if (!problemId || !sceneId || isRemovedIllustration(problemId, sceneId)) continue;
    putEntry(entries, {
      problemId,
      sceneId,
      reaction: normalizeReaction(row.reaction),
      isDefault: row.isDefault === true,
      updatedAt: normalizeUpdatedAt(row.updatedAt),
    });
  }
  return { version: 1, entries: sanitizeEntries(entries) };
}

export function scenePreferencesToRows(data: ScenePreferencesData): MemoryScenePreferenceRow[] {
  return Object.values(sanitizeEntries(data.entries)).map((entry) => ({
    problemId: entry.problemId,
    sceneId: entry.sceneId,
    reaction: entry.reaction,
    isDefault: entry.isDefault,
    updatedAt: clampedIsoDate(entry.updatedAt),
  }));
}

const preferencesSync = createServerSync<ScenePreferencesData>({
  key: KEY,
  empty: createEmptyScenePreferences(),
  pull: async () => {
    const pulled = await pullMemoryScenePreferences();
    if (!pulled.ok) return null;
    return rowsToData(pulled.data ?? []);
  },
  push: async (data, opts) => {
    const rows = scenePreferencesToRows(data);
    if (rows.length === 0) return SYNC_OK;
    return pushMemoryScenePreferences(rows, opts);
  },
  merge: mergeScenePreferences,
  debounceMs: 350,
});

const store = createSyncStore<ScenePreferencesData>(
  KEY,
  () => hydrateScenePreferences(readStorageJson<unknown>(KEY, null)),
  preferencesSync.save,
);
preferencesSync.attach(store);

export function scenePreferencesSnapshot(): ScenePreferencesData {
  return store.get();
}

export function readSceneReaction(problemId: string, sceneId: string): SceneReactionId | undefined {
  const pid = normalizeProblemId(problemId);
  const sid = normalizeSceneId(sceneId);
  if (!pid || !sid || isRemovedIllustration(pid, sid)) return undefined;
  const reaction = store.get().entries[makeEntryKey(pid, sid)]?.reaction;
  return reaction || undefined;
}

export function setSceneReaction(
  problemId: string,
  sceneId: string,
  reaction: SceneReactionId | '',
  updatedAt = Date.now(),
): void {
  const pid = normalizeProblemId(problemId);
  const sid = normalizeSceneId(sceneId);
  if (!pid || !sid || isRemovedIllustration(pid, sid)) return;
  const validReaction = normalizeReaction(reaction);
  const key = makeEntryKey(pid, sid);
  store.update((data) => {
    const existing = data.entries[key];
    // The default flag is left as it was, so an unchanged reaction is a no-op.
    // A new stamp here would win last-write-wins over another device's reaction.
    if (existing && existing.reaction === validReaction) return data;
    const nextEntry: ScenePreferenceEntry = {
      problemId: pid,
      sceneId: sid,
      reaction: validReaction,
      isDefault: existing?.isDefault ?? false,
      updatedAt,
    };
    return {
      version: 1,
      entries: sanitizeEntries({
        ...data.entries,
        [key]: nextEntry,
      }),
    };
  });
}

export function toggleSceneReaction(
  problemId: string,
  sceneId: string,
  reaction: SceneReactionId,
  updatedAt = Date.now(),
): SceneReactionId | '' {
  const current = readSceneReaction(problemId, sceneId);
  const next: SceneReactionId | '' = current === reaction ? '' : reaction;
  setSceneReaction(problemId, sceneId, next, updatedAt);
  return next;
}

export function readPinnedDefaultScene(problemId: string): string | undefined {
  const pid = normalizeProblemId(problemId);
  if (!pid) return undefined;
  for (const entry of Object.values(store.get().entries)) {
    if (entry.problemId === pid && entry.isDefault) {
      return entry.sceneId;
    }
  }
  return undefined;
}

export function setPinnedDefaultScene(
  problemId: string,
  sceneId: string | null,
  updatedAt = Date.now(),
): void {
  const pid = normalizeProblemId(problemId);
  if (!pid) return;
  const sid = sceneId ? normalizeSceneId(sceneId) : null;
  if (sceneId !== null && (!sid || isRemovedIllustration(pid, sid))) return;

  store.update((data) => {
    if (sid) {
      const target = data.entries[makeEntryKey(pid, sid)];
      const anotherDefault = Object.values(data.entries).some(
        (entry) => entry.problemId === pid && entry.isDefault && entry.sceneId !== sid,
      );
      if (target?.isDefault && !anotherDefault) return data;
    } else if (
      !Object.values(data.entries).some((entry) => entry.problemId === pid && entry.isDefault)
    ) {
      return data;
    }
    const nextEntries: Record<string, ScenePreferenceEntry> = { ...data.entries };
    for (const [key, entry] of Object.entries(nextEntries)) {
      if (entry.problemId === pid && entry.isDefault && entry.sceneId !== sid) {
        nextEntries[key] = {
          ...entry,
          isDefault: false,
          updatedAt: Math.max(entry.updatedAt, updatedAt),
        };
      }
    }
    if (sid) {
      const targetKey = makeEntryKey(pid, sid);
      const existing = nextEntries[targetKey];
      nextEntries[targetKey] = {
        problemId: pid,
        sceneId: sid,
        reaction: existing?.reaction ?? '',
        isDefault: true,
        updatedAt,
      };
    }
    return {
      version: 1,
      entries: sanitizeEntries(nextEntries),
    };
  });
}

export function togglePinnedDefaultScene(
  problemId: string,
  sceneId: string,
  updatedAt = Date.now(),
): boolean {
  const current = readPinnedDefaultScene(problemId);
  const nextPinned = current !== sceneId;
  setPinnedDefaultScene(problemId, nextPinned ? sceneId : null, updatedAt);
  return nextPinned;
}

export function useSceneReaction(problemId: string, sceneId: string): SceneReactionId | undefined {
  const pid = normalizeProblemId(problemId) ?? '';
  const sid = normalizeSceneId(sceneId) ?? '';
  const key = pid && sid ? makeEntryKey(pid, sid) : '';
  return store.useSelector((data) => {
    if (!key) return undefined;
    const reaction = data.entries[key]?.reaction;
    return reaction || undefined;
  });
}

export function useProblemSceneReactions(
  problemId: string,
): Readonly<Record<string, SceneReactionId>> {
  const pid = normalizeProblemId(problemId) ?? '';
  const data = store.use();
  return useMemo(() => {
    const out: Record<string, SceneReactionId> = {};
    if (!pid) return out;
    for (const entry of Object.values(data.entries)) {
      if (entry.problemId === pid && entry.reaction) {
        out[entry.sceneId] = entry.reaction;
      }
    }
    return out;
  }, [data.entries, pid]);
}

// Keyed on the entries map identity: one reader per problem row scanning every
// entry on every render and store change was O(rows x entries).
interface PinnedByProblemCache {
  entries: Record<string, ScenePreferenceEntry> | null;
  pinned: Map<string, string>;
}

const PINNED_BY_PROBLEM_TOKEN = createRuntimeToken<PinnedByProblemCache>(
  'store/scenePreferences/pinnedByProblem',
);

function pinnedByProblem(
  runtime: AppRuntime,
  entries: Record<string, ScenePreferenceEntry>,
): Map<string, string> {
  const cache = runtime.get(PINNED_BY_PROBLEM_TOKEN, (rt) => {
    const state: PinnedByProblemCache = { entries: null, pinned: new Map() };
    rt.onAccountReset(() => {
      state.entries = null;
      state.pinned = new Map();
    });
    return state;
  });
  if (cache.entries === entries) return cache.pinned;
  const pinned = new Map<string, string>();
  for (const entry of Object.values(entries)) {
    if (entry.isDefault && !pinned.has(entry.problemId)) pinned.set(entry.problemId, entry.sceneId);
  }
  cache.entries = entries;
  cache.pinned = pinned;
  return pinned;
}

export function usePinnedDefaultScene(
  problemId: string,
): [string | undefined, (sceneId: string | null) => void] {
  const runtime = useAppRuntime();
  const pid = normalizeProblemId(problemId) ?? '';
  const selectPinned = useCallback(
    (data: ScenePreferencesData) =>
      pid ? pinnedByProblem(runtime, data.entries).get(pid) : undefined,
    [pid, runtime],
  );
  const pinned = store.useSelector(selectPinned);
  const setPinned = useCallback(
    (sceneId: string | null) => {
      if (pid) setPinnedDefaultScene(pid, sceneId);
    },
    [pid],
  );
  return [pinned, setPinned];
}

export function resetScenePreferencesForTests(): void {
  store.set(hydrateScenePreferences(readStorageJson<unknown>(KEY, null)));
}
