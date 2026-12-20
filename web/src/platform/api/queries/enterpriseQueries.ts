import {
  getCompanyPage,
  getEnterprisePricing,
  previewCompanyInvite,
  type CompanyInvite,
  type CompanyPage,
  type EnterprisePricing,
} from '../enterpriseApi';
import {
  accountQuery,
  invalidateAccountQueries,
  platformData,
  useAccountQuery,
  type AccountQuery,
} from '../query/accountQuery';

const enterprisePricingQuery: AccountQuery<EnterprisePricing | null> = accountQuery(
  ['enterprise', 'pricing'],
  (signal) => platformData(getEnterprisePricing(signal)),
);

const companyPageQuery: AccountQuery<CompanyPage | null> = accountQuery(
  ['enterprise', 'company'],
  (signal) => platformData(getCompanyPage(signal)),
);

export function useEnterprisePricing() {
  return useAccountQuery(enterprisePricingQuery);
}

export function useCompanyPage(signedIn: boolean, refetchInterval: number | false = false) {
  return useAccountQuery(companyPageQuery, { enabled: signedIn, refetchInterval });
}

/** The company behind an invitation link, or an error once the link stopped working. */
export function useCompanyInvite(token: string) {
  const query: AccountQuery<CompanyInvite | null> | null = token
    ? accountQuery(
        ['enterprise', 'invitation', token],
        () => platformData(previewCompanyInvite(token)),
        { staleTime: Infinity },
      )
    : null;
  return useAccountQuery(query);
}

export function refreshCompanyPage(): Promise<void> {
  return invalidateAccountQueries(['enterprise', 'company']);
}
