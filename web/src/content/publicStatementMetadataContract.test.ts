import { describe, expect, it } from 'vitest';
import { PUBLIC_STATEMENT_METADATA } from './_generated/publicProblemStatementMetadata';
import { loadPublishedStatementMetadata } from './_generated/publicProblemStatementMetadataShards';

describe('published statement metadata shards', () => {
  it('serves every published statement from its own shard', async () => {
    const ids = Object.keys(PUBLIC_STATEMENT_METADATA);
    expect(ids.length).toBeGreaterThan(100);
    for (const id of ids) {
      await expect(loadPublishedStatementMetadata(id), id).resolves.toBe(
        PUBLIC_STATEMENT_METADATA[id],
      );
    }
    await expect(loadPublishedStatementMetadata('__proto__')).resolves.toBeUndefined();
    await expect(loadPublishedStatementMetadata('not-a-problem')).resolves.toBeUndefined();
  });
});
