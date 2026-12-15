import { fnv1a32 } from '@/lib/utils/fnv1a';

/** Title, course link and brief key for one published problem statement page. */
export interface PublishedStatementMetadata {
  itemId: string;
  title: string;
  difficulty?: string;
  course?: Readonly<{ id: string; title: string; path?: string }>;
  briefKey: string;
}

export const PUBLIC_STATEMENT_METADATA_SHARD_COUNT = 16;

/** FNV-1a keeps shard placement stable across the generator and browser runtime. */
export function publicStatementMetadataShardIndex(itemId: string): number {
  return fnv1a32(itemId) % PUBLIC_STATEMENT_METADATA_SHARD_COUNT;
}
