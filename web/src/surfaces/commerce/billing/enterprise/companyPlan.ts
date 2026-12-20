import type { Company, CompanyPage } from '@/platform/api/enterpriseApi';

const LONG_DATE: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' };

export function longDate(iso: string | null | undefined): string {
  const date = iso ? new Date(iso) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString(undefined, LONG_DATE) : '';
}

export type CompanyStanding = 'draft' | 'active' | 'ending' | 'payment-failed' | 'paused' | 'ended';

export function companyStanding(company: Company): CompanyStanding {
  switch (company.status) {
    case 'active':
    case 'trialing':
      // Still subscribed, but the period was refunded: it renews, and nobody has Pro until then.
      if (!company.active) return company.billing_mode === 'stripe' ? 'paused' : 'ended';
      return company.cancel_at_period_end ? 'ending' : 'active';
    case 'paused':
      return 'paused';
    case 'past_due':
    case 'unpaid':
      return 'payment-failed';
    case 'none':
    case 'incomplete':
    case 'incomplete_expired':
      return 'draft';
    default:
      return 'ended';
  }
}

export function managesCompany(page: CompanyPage): boolean {
  return page.role === 'owner' || page.role === 'admin';
}

/** Whether checkout would accept this person: the same cases the server refuses. */
export function canBuyCompanyPlan(page: CompanyPage | null | undefined): boolean {
  if (!page?.company_name) return true;
  const company = page.company;
  if (!company || company.billing_mode !== 'stripe') return false;
  const standing = companyStanding(company);
  return standing === 'draft' || standing === 'ended';
}

export function freeSeats(company: Company): number {
  return company.unlimited ? Infinity : Math.max(0, company.seats - company.seats_used);
}
