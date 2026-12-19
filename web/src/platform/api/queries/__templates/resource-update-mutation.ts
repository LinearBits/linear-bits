import { useMutation } from '@tanstack/react-query';
import { currentAccountSession } from '@/lib/session/accountSession';
import {
  cancelAccountQuery,
  invalidateAccountQueries,
  setAccountQueryData,
} from '@/platform/api/query/accountQuery';
import { resourceKeys } from './keys';
import { resourceQuery, type ResourceDto } from './resource-query';

export function useUpdateResourceMutation() {
  return useMutation({
    mutationFn: async (input: ResourceDto): Promise<ResourceDto> => {
      void input;
      throw new Error('Replace with platformData(platformClient.patch(...))');
    },
    onMutate: async (input) => {
      const { identity } = currentAccountSession();
      await cancelAccountQuery(identity, resourceQuery(input.id));
      return { identity };
    },
    onSuccess: (updated, _vars, context) => {
      if (context?.identity) {
        setAccountQueryData(context.identity, resourceQuery(updated.id), updated);
      }
      void invalidateAccountQueries(resourceKeys.all());
    },
  });
}
