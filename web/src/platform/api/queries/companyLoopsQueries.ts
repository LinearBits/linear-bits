import { fetchCompanyLoops, type CompanyLoopsPayload } from '../companyLoopsApi';
import { accountQuery, platformData, type AccountQuery } from '../query/accountQuery';

/**
 * Seeded Company Interview Loop Playbooks + viewer progress, keyed by the
 * viewer's billing standing so upgrading to Pro immediately refreshes unlocked
 * Mid/Senior rubrics without waiting for a manual reload.
 */
export function companyLoopsQuery(standingKey: string): AccountQuery<CompanyLoopsPayload> {
  return accountQuery(['learning', 'company-loops', standingKey], async (signal) => {
    const data = await platformData(fetchCompanyLoops(signal));
    if (!data) throw new Error('Empty company interview playbooks response');
    return data;
  });
}
