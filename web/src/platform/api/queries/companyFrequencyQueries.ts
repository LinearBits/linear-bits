import { fetchCompanyFrequency, type CompanyFrequencyPayload } from '../companyFrequencyApi';
import { accountQuery, platformData, type AccountQuery } from '../query/accountQuery';

const STALE_MS = 60 * 60_000;

export const companyFrequencyQuery: AccountQuery<CompanyFrequencyPayload> = accountQuery(
  ['learning', 'company-frequency'],
  async (signal) => {
    const data = await platformData(fetchCompanyFrequency(signal));
    if (!data) throw new Error('Empty company frequency response');
    return data;
  },
  { staleTime: STALE_MS },
);
