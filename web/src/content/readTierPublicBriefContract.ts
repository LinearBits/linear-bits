import { fnv1a32 } from '@/lib/utils/fnv1a';

/** Public statement, pattern name and I/O; no recipe, runner comparators or example notes. */
interface ReadTierPublicCase {
  label: string;
  input: string;
  output?: string;
}

export interface ReadTierPublicBrief {
  statements: [string, string];
  pattern: string;
  cases: ReadTierPublicCase[];
}

export const READ_TIER_PUBLIC_BRIEF_SHARD_COUNT = 32;

/** FNV-1a keeps shard placement stable across the generator and browser runtime. */
export function readTierPublicBriefShardIndex(key: string): number {
  return fnv1a32(key) % READ_TIER_PUBLIC_BRIEF_SHARD_COUNT;
}
