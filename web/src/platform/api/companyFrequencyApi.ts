import { platformFetchResult, type PlatformResult } from './platformClient';
import type {
  CompanyFrequencyItem,
  CompanyFrequencyPayload,
} from '@/lib/utils/companyFrequencyTypes';

export type { CompanyFrequencyItem, CompanyFrequencyPayload };

/** Exact scores and report dates. The server answers Pro accounts only. */
export function fetchCompanyFrequency(
  signal?: AbortSignal,
): Promise<PlatformResult<CompanyFrequencyPayload>> {
  return platformFetchResult<CompanyFrequencyPayload>(
    '/api/learning/company-frequency',
    signal ? { signal } : {},
  );
}
