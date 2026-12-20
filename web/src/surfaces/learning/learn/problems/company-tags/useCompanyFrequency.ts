import { useAccountQuery } from '@/platform/api/query/accountQuery';
import type { CompanyFrequencyPayload } from '@/platform/api/companyFrequencyApi';
import { companyFrequencyQuery } from '@/platform/api/queries/companyFrequencyQueries';
import { COMPANY_LOOPS, usePremiumFeature } from '../../premium/premiumFeatures';

/** Exact company scores for Pro viewers; undefined for everyone else. */
export function useCompanyFrequency(enabled = true): CompanyFrequencyPayload | undefined {
  const { allowed } = usePremiumFeature(COMPANY_LOOPS);
  const { data } = useAccountQuery(companyFrequencyQuery, { enabled: enabled && allowed });
  return allowed ? data : undefined;
}
