import { useSyncExternalStore } from 'react';
import { subscribeSharedAppLocation } from '@/lib/navigation/useAppLocation';

/**
 * Pages of `/erp` that a company shows its own customers: its booking page, a
 * document it sent, the customer's own page, a restaurant's menu, the order a
 * guest made from it, and the link that stops a company's marketing mail. The
 * visitor is not a LinearBits user, so nothing of the site is drawn around
 * them: no header, search, sign-in, notices or feedback. The page draws its own
 * frame (linear-erp `web/apps/erp/shell/public/CompanyPage.tsx`).
 */
export const COMPANY_PAGE_PREFIXES = [
  '/erp/book',
  '/erp/shared',
  '/erp/my',
  '/erp/order',
  '/erp/stop-emails',
] as const;

function isCompanyPagePath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '');
  return COMPANY_PAGE_PREFIXES.some((prefix) => clean === prefix || clean.startsWith(`${prefix}/`));
}

const readCompanyPage = () =>
  typeof location !== 'undefined' && isCompanyPagePath(location.pathname);

export function useCompanyPage(): boolean {
  return useSyncExternalStore(subscribeSharedAppLocation, readCompanyPage, () => false);
}
