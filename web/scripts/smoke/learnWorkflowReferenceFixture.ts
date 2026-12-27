import {
  codeVariants,
  preferredVariantIndex,
  solutionCodeVariants,
  type CodeVariant,
  type SolutionCodeVariant,
} from '../../src/domain/learn/codeVariants';
import {
  DEFAULT_PROGRAMMING_LANGUAGE,
  normalizeProgrammingLanguage,
  type ProgrammingLanguage,
} from '../../src/lib/programmingLanguage';
import { codeVariantIdentity } from '../../src/surfaces/learning/learn/problems/codeVariants';
import { STORAGE_KEYS } from '../../src/store/storageKeys';

interface CodeSource {
  code?: CodeVariant | undefined;
  extraCode?: CodeVariant[] | undefined;
  solutions?: readonly SolutionCodeVariant[] | undefined;
}

export function buildReferenceDraftFixture(
  itemId: string,
  source: CodeSource,
  preferredLanguage: ProgrammingLanguage = DEFAULT_PROGRAMMING_LANGUAGE,
) {
  const variants = source.solutions ? solutionCodeVariants(source.solutions) : codeVariants(source);
  const active = preferredVariantIndex(variants, preferredLanguage);
  const variant = variants[active];
  const language = normalizeProgrammingLanguage(variant?.lang);
  if (!variant?.text.trim() || language !== preferredLanguage) {
    throw new Error(`${itemId}: no ${preferredLanguage} reference variant`);
  }
  const identity = codeVariantIdentity(variant, active);
  return {
    language,
    identity,
    reference: variant.text,
    draft: { itemId, language: `run-recall:${identity}`, code: variant.text },
    storageEntries: [
      [STORAGE_KEYS.PROGRAMMING_LANGUAGE, JSON.stringify(language)],
      [STORAGE_KEYS.CODE_VARIANT(itemId), identity],
    ] as const,
  };
}
