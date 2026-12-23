import type { ReactNode } from 'react';
import { useCompanyPage } from './companyPage';

/** Notices and tools of LinearBits, which a company's own customers never see. */
export function SiteOnly({ children }: { readonly children: ReactNode }) {
  return useCompanyPage() ? null : children;
}
