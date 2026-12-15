import { normalizeRunnerVariantLanguage } from './runnerVariantIdentity';
import { runnerVariantSupportShardIndex } from './runnerVariantSupportSharding';
import {
  loadRunnerVariantSupportShard,
  RUNNER_VARIANT_SUPPORT_MANIFEST_VALID,
} from './runnerVariantSupportShards';

type SnippetSupportRequest = {
  itemId: string;
  code: string;
  language: string;
};

type GeneratedSnippetSupport = {
  language: string;
  sourceSha256: string;
};

function validSnippetSupport(value: unknown): value is GeneratedSnippetSupport {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const entry = value as Partial<GeneratedSnippetSupport>;
  return (
    normalizeRunnerVariantLanguage(entry.language) === entry.language &&
    typeof entry.sourceSha256 === 'string' &&
    /^[a-f0-9]{64}$/.test(entry.sourceSha256)
  );
}

async function sourceSha256(source: string): Promise<string | null> {
  try {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) return null;
    const digest = await subtle.digest('SHA-256', new TextEncoder().encode(source));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join(
      '',
    );
  } catch {
    return null;
  }
}

/** Default-deny every snippet launcher to an exact, source-bound compatibility row. */
export async function runnerSnippetSupported({
  itemId,
  code,
  language,
}: SnippetSupportRequest): Promise<boolean> {
  if (!itemId.trim() || !code.trim()) return false;
  const normalizedLanguage = normalizeRunnerVariantLanguage(language);
  if (!normalizedLanguage) return false;
  // Only the hash shard holding this item's row is fetched, not the whole table.
  const [shard, digest] = await Promise.all([
    loadRunnerVariantSupportShard(runnerVariantSupportShardIndex(itemId)),
    sourceSha256(code),
  ]);
  if (!shard || !digest || !RUNNER_VARIANT_SUPPORT_MANIFEST_VALID) return false;
  const direct = shard.RUNNER_SNIPPET_SUPPORT_SHARD[itemId];
  if (direct !== undefined) {
    return (
      validSnippetSupport(direct) &&
      direct.language === normalizedLanguage &&
      direct.sourceSha256 === digest
    );
  }
  return false;
}
