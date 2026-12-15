import type { LanguageAdapterSpec } from '@linearbits/sdk/plugin';
import { PACK_LANGUAGES, type PackLanguages } from '@/lib/_generated/packLanguages';

/**
 * Editor languages contributed by installed packs. The build imports only the
 * packs that declare languages and records the flags each needs, so the editor,
 * the scratch runner and the language pickers never load the full pack registry.
 * `installedPacks` still validates the same packs and owns every other contribution.
 */
export function indexPackLanguages(entries: readonly PackLanguages[]) {
  const adapters = new Map<string, LanguageAdapterSpec>();
  const activations = new Map<string, readonly string[] | null>();
  for (const { activation, languages } of entries) {
    for (const language of languages) {
      for (const id of [language.id, ...(language.aliases ?? [])]) {
        adapters.set(id, language);
        activations.set(id, activation);
      }
    }
  }
  return {
    languages: Object.freeze([
      ...new Map([...adapters.values()].map((adapter) => [adapter.id, adapter])).values(),
    ]),
    getLanguageAdapter(id: string): LanguageAdapterSpec | undefined {
      return adapters.get(id.trim().toLowerCase());
    },
    /** False only for a pack language whose pack is off; other IDs are not gated here. */
    isLanguageEnabled(id: string, isFlagEnabled: (key: string) => boolean): boolean {
      const key = id.trim().toLowerCase();
      if (!activations.has(key)) return true;
      const flags = activations.get(key);
      return !!flags && flags.every(isFlagEnabled);
    },
  };
}

const index = indexPackLanguages(PACK_LANGUAGES);

export const installedLanguageAdapters: readonly LanguageAdapterSpec[] = index.languages;
export const getInstalledLanguageAdapter = index.getLanguageAdapter;
export const isInstalledLanguageEnabled = index.isLanguageEnabled;
