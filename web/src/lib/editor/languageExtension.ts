import { type LanguageSupport } from '@codemirror/language';
import { getInstalledLanguageAdapter } from '@/lib/extensions/installedLanguages';
import { once } from '@/lib/utils/pureMemo';
import { normalizeEditorLanguage } from './languageAliases';

const loaders: Record<string, () => Promise<LanguageSupport>> = {
  go: () => import('@codemirror/lang-go').then((module) => module.go()),
  javascript: () => import('@codemirror/lang-javascript').then((module) => module.javascript()),
  typescript: () =>
    import('@codemirror/lang-javascript').then((module) => module.javascript({ typescript: true })),
  python: () => import('@codemirror/lang-python').then((module) => module.python()),
  java: () => import('@codemirror/lang-java').then((module) => module.java()),
};

const grammarLoaderState = once(() => ({
  loaded: new Map<string, LanguageSupport>(),
  inflight: new Map<string, Promise<LanguageSupport | null>>(),
}));

/**
 * Which grammar pack backs this id, or null when we ship none.
 *
 * `normalizeEditorLanguage` has already resolved every alias in LANGUAGE_ALIASES
 * (js/ts/py/jsx/tsx/node/golang/python3), so only canonical ids reach this switch —
 * the alias cases that used to be listed here again were dead branches pretending
 * to be a fourth alias table. The membership list stays explicit and separate from
 * the alias table: it is the set of packs in `loaders`, not the set of known ids.
 */
function languageKey(lang?: string): string | null {
  const normalized = normalizeEditorLanguage(lang);
  switch (normalized) {
    case 'go':
    case 'javascript':
    case 'typescript':
    case 'python':
    case 'java':
      return normalized;
    default:
      return null;
  }
}

/** Cached grammar only — does not start a download. Unknown ids are null. */
export function languageExtension(lang?: string): LanguageSupport | null {
  const { loaded } = grammarLoaderState();
  const key = languageKey(lang);
  if (key) return loaded.get(key) ?? null;
  if (!lang) return null;
  const adapter = getInstalledLanguageAdapter(lang);
  if (!adapter?.loadLanguageSupport) return null;
  return loaded.get(`ext:${adapter.id}`) ?? null;
}

/** Load one language pack (code-split) and cache it, including extension-supplied grammars. */
export function loadLanguageExtension(lang?: string): Promise<LanguageSupport | null> {
  const { loaded, inflight } = grammarLoaderState();
  const key = languageKey(lang);
  if (!key) {
    const adapter = lang ? getInstalledLanguageAdapter(lang) : undefined;
    if (!adapter?.loadLanguageSupport) return Promise.resolve(null);
    const extKey = `ext:${adapter.id}`;
    const extCached = loaded.get(extKey);
    if (extCached) return Promise.resolve(extCached);
    const extPending = inflight.get(extKey);
    if (extPending) return extPending;
    const extRequest = Promise.resolve()
      .then(() => adapter.loadLanguageSupport!())
      .then((support) => {
        const resolved = (support as LanguageSupport | null) ?? null;
        if (resolved) loaded.set(extKey, resolved);
        inflight.delete(extKey);
        return resolved;
      })
      .catch((error) => {
        inflight.delete(extKey);
        throw error;
      });
    inflight.set(extKey, extRequest);
    return extRequest;
  }
  const cached = loaded.get(key);
  if (cached) return Promise.resolve(cached);
  const pending = inflight.get(key);
  if (pending) return pending;
  const request = loaders[key]!()
    .then((support) => {
      loaded.set(key, support);
      inflight.delete(key);
      return support;
    })
    .catch((error) => {
      inflight.delete(key);
      throw error;
    });
  inflight.set(key, request);
  return request;
}
