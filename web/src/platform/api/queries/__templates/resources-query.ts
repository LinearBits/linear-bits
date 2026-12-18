import type { AccountQuery } from '@/platform/api/query/accountQuery';
import { resourceKeys } from './keys';
import type { ResourceDto } from './resource-query';

export function resourcesQuery(filter?: string): AccountQuery<ResourceDto[]> {
  return {
    queryKey: resourceKeys.list(filter),
    queryFn: async ({ signal }) => {
      void signal;
      throw new Error('Replace with platformData(platformClient.get(...))');
    },
  };
}
