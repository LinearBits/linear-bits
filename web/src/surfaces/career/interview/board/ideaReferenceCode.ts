/** Reference source is loaded for the current viewer and never stored in the board. */
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { problemContentIdForItem } from '@/content/catalog';
import { getLiveCatalog } from '@/content/catalogStore';
import { isPrimaryChainVariant, solutionCodeVariants } from '@/domain/learn/codeVariants';
import {
  DEFAULT_PROGRAMMING_LANGUAGE,
  normalizeProgrammingLanguage,
  PROGRAMMING_LANGUAGES,
  type ProgrammingLanguage,
} from '@/lib/programmingLanguage';
import {
  getContentBodyCacheEpoch,
  registerContentAudienceCacheClearer,
  subscribeContentBodyCacheEpoch,
} from '@/platform/api/contentBodyCache';
import { pullProblemSolutions } from '@/platform/api/contentApi';

export type ReferenceCode = Readonly<{ text: string; lang: ProgrammingLanguage }>;
type ReferenceInventory = Readonly<{
  codes: Partial<Record<ProgrammingLanguage, ReferenceCode>>;
  languages: ProgrammingLanguage[];
  proLanguages: ProgrammingLanguage[];
}>;

type ReferenceCodeState =
  | { status: 'loading' }
  | {
      status: 'ready';
      code: ReferenceCode;
      languages: ProgrammingLanguage[];
      proLanguages: ProgrammingLanguage[];
    }
  | { status: 'none' }
  | { status: 'failed' };

interface ReferenceCodeStore {
  loaded: Map<string, ReferenceInventory | null>;
  pending: Map<string, Promise<ReferenceInventory | null>>;
  failed: Set<string>;
  listeners: Set<() => void>;
  version: number;
  generation: number;
}

const REFERENCE_CODE_TOKEN = createRuntimeToken<ReferenceCodeStore>('career/idea-reference-code');

function changed(store: ReferenceCodeStore): void {
  store.version += 1;
  for (const listener of store.listeners) listener();
}

function clearStore(store: ReferenceCodeStore, deferNotification = false): void {
  store.generation += 1;
  store.loaded.clear();
  store.pending.clear();
  store.failed.clear();
  if (deferNotification) queueMicrotask(() => changed(store));
  else changed(store);
}

function storeOf(runtime: AppRuntime): ReferenceCodeStore {
  return runtime.get(REFERENCE_CODE_TOKEN, (rt) => {
    const store: ReferenceCodeStore = {
      loaded: new Map(),
      pending: new Map(),
      failed: new Set(),
      listeners: new Set(),
      version: 0,
      generation: 0,
    };
    registerContentAudienceCacheClearer(() => clearStore(store, true));
    rt.onAccountReset(() => clearStore(store, true));
    return store;
  });
}

async function fetchReferenceCodes(problemId: string): Promise<ReferenceInventory | null> {
  const item = getLiveCatalog().getItem(problemId) ?? { id: problemId };
  const result = await pullProblemSolutions(problemContentIdForItem(item), problemId);
  if (!result.ok || !result.data) throw new Error('Could not load the reference solution');
  if (result.data.locked) return null;
  const codes: Partial<Record<ProgrammingLanguage, ReferenceCode>> = {};
  for (const variant of solutionCodeVariants(result.data.solutions ?? [])) {
    if (!isPrimaryChainVariant(variant) || !variant.text.trim()) continue;
    const lang = normalizeProgrammingLanguage(variant.lang);
    if (lang && !codes[lang]) codes[lang] = { text: variant.text, lang };
  }
  const languages = PROGRAMMING_LANGUAGES.filter((lang) => codes[lang] !== undefined);
  if (languages.length === 0) return null;
  const proLanguages = PROGRAMMING_LANGUAGES.filter(
    (lang) =>
      !codes[lang] &&
      result.data?.proSolutionLanguages?.some(
        (listed) => normalizeProgrammingLanguage(listed) === lang,
      ),
  );
  return { codes, languages, proLanguages };
}

function codeFor(
  inventory: ReferenceInventory | null | undefined,
  language: ProgrammingLanguage,
): ReferenceCode | null | undefined {
  if (inventory === undefined || inventory === null) return inventory;
  return (
    inventory.codes[language] ??
    inventory.codes[DEFAULT_PROGRAMMING_LANGUAGE] ??
    inventory.codes[inventory.languages[0]!]
  );
}

function loadReferenceCodes(
  store: ReferenceCodeStore,
  problemId: string,
): Promise<ReferenceInventory | null> {
  if (store.loaded.has(problemId)) return Promise.resolve(store.loaded.get(problemId) ?? null);
  let request = store.pending.get(problemId);
  if (!request) {
    store.failed.delete(problemId);
    const epoch = store.generation;
    request = fetchReferenceCodes(problemId).then(
      (inventory) => {
        if (epoch !== store.generation) return null;
        store.pending.delete(problemId);
        store.loaded.set(problemId, inventory);
        changed(store);
        return inventory;
      },
      (error: unknown) => {
        if (epoch !== store.generation) return null;
        store.pending.delete(problemId);
        store.failed.add(problemId);
        changed(store);
        throw error;
      },
    );
    store.pending.set(problemId, request);
  }
  return request;
}

export function loadReferenceCode(
  problemId: string,
  language: ProgrammingLanguage = DEFAULT_PROGRAMMING_LANGUAGE,
  runtime?: AppRuntime,
): Promise<ReferenceCode | null> {
  if (!runtime) {
    return fetchReferenceCodes(problemId).then((inventory) => codeFor(inventory, language) ?? null);
  }
  return loadReferenceCodes(storeOf(runtime), problemId).then(
    (inventory) => codeFor(inventory, language) ?? null,
  );
}

export function cachedReferenceCode(
  problemId: string,
  language: ProgrammingLanguage = DEFAULT_PROGRAMMING_LANGUAGE,
  runtime?: AppRuntime,
): ReferenceCode | null | undefined {
  return runtime ? codeFor(storeOf(runtime).loaded.get(problemId), language) : undefined;
}

function stateOf(
  store: ReferenceCodeStore,
  problemId: string,
  language: ProgrammingLanguage,
): ReferenceCodeState {
  const inventory = store.loaded.get(problemId);
  if (inventory) {
    const code = codeFor(inventory, language);
    if (code)
      return {
        status: 'ready',
        code,
        languages: inventory.languages,
        proLanguages: inventory.proLanguages,
      };
  }
  if (inventory === null) return { status: 'none' };
  return store.failed.has(problemId) ? { status: 'failed' } : { status: 'loading' };
}

/** Changes whenever a reference load settles (for views that size themselves to the code). */
export function useReferenceCodesVersion(): number {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = storeOf(runtime);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [runtime],
  );
  const read = useCallback(() => storeOf(runtime).version, [runtime]);
  return useSyncExternalStore(subscribe, read, () => 0);
}

/** A failed load retries on remount; an empty id requests nothing. */
export function useReferenceCode(
  problemId: string,
  language: ProgrammingLanguage = DEFAULT_PROGRAMMING_LANGUAGE,
): ReferenceCodeState {
  const runtime = useAppRuntime();
  useReferenceCodesVersion();
  const audienceEpoch = useSyncExternalStore(
    subscribeContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
  );
  useEffect(() => {
    const store = storeOf(runtime);
    if (problemId && !store.loaded.has(problemId))
      void loadReferenceCodes(store, problemId).catch(() => {});
  }, [problemId, audienceEpoch, runtime]);
  return stateOf(storeOf(runtime), problemId, language);
}

export function resetReferenceCodeForTests(runtime?: AppRuntime): void {
  if (!runtime) return;
  clearStore(storeOf(runtime));
}
