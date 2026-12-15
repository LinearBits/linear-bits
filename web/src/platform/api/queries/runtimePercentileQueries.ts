/** How an accepted suite's runtime ranks against learner-reported accepted submissions. */
import { platformFetchResult } from '../platformClient';
import { createRuntimePercentileApi, type RuntimePercentile } from '../runtimePercentile';
import { accountQuery, type AccountQuery } from '../query/accountQuery';

const runtimePercentileApi = createRuntimePercentileApi({
  async get(path, signal) {
    const result = await platformFetchResult<unknown>(path, signal ? { signal } : {});
    // A 401 is the ordinary anonymous read, not an outage — both mean there is no
    // server tier for this learner, and the panel says the comparison is offline.
    return result.ok ? (result.data ?? null) : null;
  },
});

/** `null`: the server could not be read (signed out, offline, not deployed). */
export function runtimePercentileQuery(
  itemId: string,
  language: string,
  runtimeMs: number,
): AccountQuery<RuntimePercentile | null> {
  return accountQuery(['learning', 'runtime-percentile', itemId, language, runtimeMs], (signal) =>
    runtimePercentileApi.read({ itemId, language, runtimeMs }, signal),
  );
}
