import { normalizeProgrammingLanguage } from '@/lib/programmingLanguage';

export function normalizeRunnerVariantLanguage(value: string | undefined): string | null {
  const normalized = normalizeProgrammingLanguage(value);
  if (normalized) return normalized;
  const language = value?.trim().toLowerCase();
  return language === 'typescript' || language === 'ts' ? 'typescript' : null;
}

/** Minimal fields needed to identity an executable solution variant. */
export type RunnerVariantIdentity = {
  lang?: string;
  file?: string;
  approachId?: string;
  role?: 'primary' | 'alternative' | 'support';
};

/**
 * The primary solution chain: the reference approach plus its language ports.
 * Server rows carry no role — their alternates ship under the
 * 'variants/<approachId>.<ext>' transport path, so a role-less row outside that
 * path is a primary-chain port.
 */
export function isPrimaryChainVariant(variant: RunnerVariantIdentity): boolean {
  if (variant.role) return variant.role === 'primary';
  return !variant.file?.trim().toLowerCase().startsWith('variants/');
}

function normalizedVariantFile(file: string | undefined): string {
  return (file ?? '').trim().replaceAll('\\', '/').replace(/^\.\//, '').toLowerCase();
}

/**
 * Stable executable identity shared by the production compatibility plan and
 * Run Studio. File wins because it is also the content API's transport key;
 * approach metadata may be added later without changing the tested identity.
 */
export function runnerVariantKey(
  variant: Pick<RunnerVariantIdentity, 'lang' | 'file' | 'approachId'>,
): string | null {
  const language = normalizeRunnerVariantLanguage(variant.lang);
  if (!language) return null;
  const file = normalizedVariantFile(variant.file);
  if (file) return `${language}:file:${encodeURIComponent(file)}`;
  const approach = variant.approachId?.trim().toLowerCase() ?? '';
  return approach ? `${language}:approach:${encodeURIComponent(approach)}` : null;
}
