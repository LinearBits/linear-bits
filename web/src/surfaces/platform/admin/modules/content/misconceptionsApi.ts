import { platformFetchStatus, type FetchResult } from '@linearbits/shared/api/client';

interface MisconceptionCluster {
  clusterId: number;
  label: string;
  count: number;
  examples: string[];
}

export interface MisconceptionsResponse {
  contractVersion: number;
  itemId: string;
  policyVersion: string;
  clusters: MisconceptionCluster[];
}

export function fetchMisconceptions(itemId: string): Promise<FetchResult<MisconceptionsResponse>> {
  const id = itemId.trim();
  if (!id) return Promise.resolve({ ok: false, status: 400, error: 'itemId is required' });
  return platformFetchStatus<MisconceptionsResponse>(
    `/api/learning/misconceptions?itemId=${encodeURIComponent(id)}`,
  );
}
