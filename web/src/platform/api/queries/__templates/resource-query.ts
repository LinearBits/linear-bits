import type { AccountQuery } from '@/platform/api/query/accountQuery';
import { resourceKeys } from './keys';

export interface ResourceDto {
  id: string;
}

export function resourceQuery(id: string): AccountQuery<ResourceDto> {
  return {
    queryKey: resourceKeys.detail(id),
    queryFn: async ({ signal }) => {
      void signal;
      throw new Error('Replace with platformData(platformClient.get(...))');
    },
  };
}
