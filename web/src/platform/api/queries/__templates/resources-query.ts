import { accountQuery, type AccountQuery } from '@/platform/api/query/accountQuery';
import { resourceKeys } from './keys';
import type { ResourceDto } from './resource-query';

export function resourcesQuery(filter?: string): AccountQuery<ResourceDto[]> {
  return accountQuery(resourceKeys.list(filter), async (signal) => {
    void signal;
    throw new Error('Replace with platformData(platformClient.get(...))');
  });
}
