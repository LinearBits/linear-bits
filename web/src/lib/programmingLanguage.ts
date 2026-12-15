import { LANGUAGE_ALIASES } from '@/lib/editor/languageAliases';

export const PROGRAMMING_LANGUAGES = ['java', 'python', 'go'] as const;

export type ProgrammingLanguage = (typeof PROGRAMMING_LANGUAGES)[number];

export const DEFAULT_PROGRAMMING_LANGUAGE: ProgrammingLanguage = 'java';

export const PROGRAMMING_LANGUAGE_LABELS: Record<ProgrammingLanguage, string> = {
  go: 'Go',
  python: 'Python',
  java: 'Java',
};

/**
 * The CLOSED three-value enum: anything outside PROGRAMMING_LANGUAGES is `null`.
 *
 * The `null` is load-bearing, not a formality — `runnerVariantIdentity` reads it to
 * decide which solution variants are executable, and two build-time generators
 * (`scripts/runnerVariantSupportGeneration.mts`,
 * `scripts/check-production-runner-compatibility.mts`) read it in turn, so widening
 * the accept-set would move generated artifacts and the runner-compat attestation
 * digest. Aliases come from the shared table; membership does not.
 */
export function normalizeProgrammingLanguage(value: unknown): ProgrammingLanguage | null {
  if (typeof value !== 'string') return null;
  const lowered = value.trim().toLowerCase();
  const canonical = LANGUAGE_ALIASES[lowered] ?? lowered;
  return (PROGRAMMING_LANGUAGES as readonly string[]).includes(canonical)
    ? (canonical as ProgrammingLanguage)
    : null;
}
