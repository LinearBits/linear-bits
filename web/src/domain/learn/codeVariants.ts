import { normalizeProgrammingLanguage, type ProgrammingLanguage } from '@/lib/programmingLanguage';
import { normalizeRunLang } from '@/lib/run/runnerTypes';
import { isPrimaryChainVariant, runnerVariantKey } from '@/lib/run/runnerVariantIdentity';

export { isPrimaryChainVariant, runnerVariantKey } from '@/lib/run/runnerVariantIdentity';

export interface CodeVariant {
  text: string;
  starterCode?: string;
  lang?: string;
  file?: string;
  approachId?: string;
  approachLabel?: string;
  methodSummary?: string;
  methodTimeComplexity?: string;
  methodSpaceComplexity?: string;
  role?: 'primary' | 'alternative' | 'support';
}

export interface SolutionCodeVariant {
  language: string;
  file: string;
  code?: string;
  starterCode?: string;
  approachId?: string;
  approachLabel?: string;
  methodSummary?: string;
  methodTimeComplexity?: string;
  methodSpaceComplexity?: string;
  role?: 'primary' | 'alternative' | 'support';
  isPrimary?: boolean;
  sortOrder?: number;
}

/** Approach label from explicit metadata, else a title-cased filename stem. */
export function codeVariantMethodLabel(
  variant: Pick<CodeVariant, 'lang' | 'file' | 'approachId' | 'approachLabel' | 'role'>,
): string | null {
  if (variant.approachLabel?.trim()) return variant.approachLabel.trim();
  const file = variant.file;
  const name = file?.trim().split(/[\\/]/).pop();
  if (!name) return null;
  const label = name
    .replace(/\.[^.]+$/, '')
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/[-_.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!label) return null;
  return label.replace(/\b\w/g, (character) => character.toUpperCase());
}

export function codeVariantApproachLabel(
  variant: Pick<CodeVariant, 'lang' | 'file' | 'approachId' | 'approachLabel' | 'role'>,
  index = 0,
): string {
  const method = codeVariantMethodLabel(variant);
  if (method && !/^(solution|main)$/i.test(method)) return method;
  return isPrimaryChainVariant(variant) ? 'Reference' : `Method ${index + 1}`;
}

function isCodeVariant(value: CodeVariant | undefined): value is CodeVariant {
  if (!value) return false;
  if (value.role === 'support') return false;
  const file = value.file?.toLowerCase() ?? '';
  if (/(?:^|[._-])test(?:[._-]|$)|_test\.go$/.test(file)) return false;
  return !(/\bimport\s+["']testing["']/.test(value.text) && /\bfunc\s+Test[A-Z]/.test(value.text));
}

export function codeVariants(source: {
  code?: CodeVariant | undefined;
  extraCode?: CodeVariant[] | undefined;
}): CodeVariant[] {
  return [source.code, ...(source.extraCode ?? [])].filter(isCodeVariant);
}

export interface RunnerVariantInventoryEntry<T extends CodeVariant = CodeVariant> {
  key: string;
  source: string;
  role: 'primary' | 'alternative';
  variant: T;
}

/** Unknown or unstable rows are omitted and therefore denied by the runner allowlist. */
export function runnerVariantInventory<T extends CodeVariant>(
  variants: readonly T[],
): RunnerVariantInventoryEntry<T>[] {
  return variants.flatMap((variant) => {
    const key = runnerVariantKey(variant);
    return key
      ? [
          {
            key,
            source: variant.text,
            role: isPrimaryChainVariant(variant) ? 'primary' : 'alternative',
            variant,
          },
        ]
      : [];
  });
}

export function solutionCodeVariants(solutions: readonly SolutionCodeVariant[]): CodeVariant[] {
  return [...solutions]
    .sort(
      (a, b) =>
        Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary)) ||
        (a.sortOrder ?? 0) - (b.sortOrder ?? 0),
    )
    .map(
      ({
        language,
        file,
        code = '',
        starterCode,
        approachId,
        approachLabel,
        role,
        isPrimary,
        methodSummary,
        methodTimeComplexity,
        methodSpaceComplexity,
      }) => {
        // `is_primary` marks the problem's reference row — one per problem, so
        // every language port of that same approach comes back false. Reading
        // false as "alternative" filed those ports as Pro-only alternates and
        // left Go the only source any surface could show. Alternates are the
        // rows shipped under 'variants/<approach>.<ext>', which the role-less
        // path rule in isPrimaryChainVariant already recognises.
        const resolvedRole = role ?? (isPrimary === true ? 'primary' : undefined);
        const resolvedStarter = code === undefined ? (starterCode ?? '') : starterCode;
        return {
          lang: language,
          file,
          text: code,
          ...(resolvedStarter !== undefined ? { starterCode: resolvedStarter } : {}),
          ...(approachId ? { approachId } : {}),
          ...(approachLabel ? { approachLabel } : {}),
          ...(methodSummary ? { methodSummary } : {}),
          ...(methodTimeComplexity ? { methodTimeComplexity } : {}),
          ...(methodSpaceComplexity ? { methodSpaceComplexity } : {}),
          ...(resolvedRole ? { role: resolvedRole } : {}),
        };
      },
    )
    .filter(isCodeVariant);
}

/**
 * Prefer live `solutions` when populated (from `/solutions` or direct test
 * fixtures), otherwise expose non-secret `solutionMeta` descriptors + starter
 * stubs returned by `/problems/{id}`.
 */
export function problemMetadataVariants(
  problem:
    | {
        solutions?: readonly SolutionCodeVariant[] | null;
        solutionMeta?: readonly SolutionCodeVariant[] | null;
      }
    | null
    | undefined,
): readonly SolutionCodeVariant[] {
  if (problem?.solutions?.length) return problem.solutions;
  return problem?.solutionMeta ?? [];
}

/** Keep the default code on the reference approach that the lesson explains. */
export function preferredVariantIndex(
  variants: readonly Pick<CodeVariant, 'lang' | 'file' | 'role'>[],
  preferred: ProgrammingLanguage,
): number {
  const exactPrimary = variants.findIndex(
    (variant) =>
      isPrimaryChainVariant(variant) && normalizeProgrammingLanguage(variant.lang) === preferred,
  );
  if (exactPrimary >= 0) return exactPrimary;
  const supported = variants.findIndex(
    (variant) => isPrimaryChainVariant(variant) && normalizeProgrammingLanguage(variant.lang),
  );
  if (supported >= 0) return supported;
  const exact = variants.findIndex(
    (variant) => normalizeProgrammingLanguage(variant.lang) === preferred,
  );
  if (exact >= 0) return exact;
  const available = variants.findIndex((variant) => normalizeProgrammingLanguage(variant.lang));
  return available >= 0 ? available : 0;
}

export type CodeVariantIdentityInput = Pick<
  CodeVariant,
  'lang' | 'file' | 'approachId' | 'approachLabel' | 'role'
>;

/** Stable within a problem even when variants are reordered. */
export function codeVariantIdentity(variant: CodeVariantIdentityInput, index = 0): string {
  const language = normalizeRunLang(variant.lang) || 'text';
  const approach = variant.approachId?.trim();
  const file = variant.file?.trim();
  return `${language}:${approach || file || `variant-${index}`}`;
}
