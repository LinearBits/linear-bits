/** Reference source is loaded for the current viewer and never stored in the board. */
import { useEffect, useSyncExternalStore } from 'react';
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
import { pullContentProblemResult } from '@/platform/api/contentApi';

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

const loaded = new Map<string, ReferenceInventory | null>();
const pending = new Map<string, Promise<ReferenceInventory | null>>();
const failed = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;
let generation = 0;

function changed(): void {
  version += 1;
  for (const listener of listeners) listener();
}

function clear(deferNotification = false): void {
  generation += 1;
  loaded.clear();
  pending.clear();
  failed.clear();
  if (deferNotification) queueMicrotask(changed);
  else changed();
}

registerContentAudienceCacheClearer(() => clear(true));

async function fetchReferenceCodes(problemId: string): Promise<ReferenceInventory | null> {
  const item = getLiveCatalog().getItem(problemId) ?? { id: problemId };
  const result = await pullContentProblemResult(problemContentIdForItem(item), problemId);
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

function loadReferenceCodes(problemId: string): Promise<ReferenceInventory | null> {
  if (loaded.has(problemId)) return Promise.resolve(loaded.get(problemId) ?? null);
  let request = pending.get(problemId);
  if (!request) {
    failed.delete(problemId);
    const epoch = generation;
    request = fetchReferenceCodes(problemId).then(
      (inventory) => {
        if (epoch !== generation) return null;
        pending.delete(problemId);
        loaded.set(problemId, inventory);
        changed();
        return inventory;
      },
      (error: unknown) => {
        if (epoch !== generation) return null;
        pending.delete(problemId);
        failed.add(problemId);
        changed();
        throw error;
      },
    );
    pending.set(problemId, request);
  }
  return request;
}

export function loadReferenceCode(
  problemId: string,
  language: ProgrammingLanguage = DEFAULT_PROGRAMMING_LANGUAGE,
): Promise<ReferenceCode | null> {
  return loadReferenceCodes(problemId).then((inventory) => codeFor(inventory, language) ?? null);
}

export function cachedReferenceCode(
  problemId: string,
  language: ProgrammingLanguage = DEFAULT_PROGRAMMING_LANGUAGE,
): ReferenceCode | null | undefined {
  return codeFor(loaded.get(problemId), language);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function stateOf(problemId: string, language: ProgrammingLanguage): ReferenceCodeState {
  const inventory = loaded.get(problemId);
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
  return failed.has(problemId) ? { status: 'failed' } : { status: 'loading' };
}

/** Changes whenever a reference load settles (for views that size themselves to the code). */
export function useReferenceCodesVersion(): number {
  return useSyncExternalStore(subscribe, () => version);
}

/** A failed load retries on remount; an empty id requests nothing. */
export function useReferenceCode(
  problemId: string,
  language: ProgrammingLanguage = DEFAULT_PROGRAMMING_LANGUAGE,
): ReferenceCodeState {
  useSyncExternalStore(subscribe, () => version);
  const audienceEpoch = useSyncExternalStore(
    subscribeContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
  );
  useEffect(() => {
    if (problemId && !loaded.has(problemId)) void loadReferenceCodes(problemId).catch(() => {});
  }, [problemId, audienceEpoch]);
  return stateOf(problemId, language);
}

export function resetReferenceCodeForTests(): void {
  clear();
}
