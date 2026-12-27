import { runnerVariantSupportReady } from '@/lib/run/verifiedLanguages';
import { accountQuery, type AccountQuery } from '@/platform/api/query/accountQuery';

/**
 * Settles once the runner-support shards for these problem ids have loaded or
 * failed to. Each problem's support lives in its own hash shard, so a load that
 * settled for one problem says nothing about the next. The shards themselves
 * stay in `lib/run/verifiedLanguages`; this only tracks that they are readable.
 */
export function runnerVariantSupportQuery(...problemIds: string[]): AccountQuery<true> {
  return accountQuery(
    ['learning', 'runner-variant-support', ...problemIds],
    async (): Promise<true> => {
      await runnerVariantSupportReady(...problemIds);
      return true;
    },
    { staleTime: Infinity },
  );
}
