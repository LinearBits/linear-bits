import type { ReactNode } from 'react';
import { useAppPathname } from '@/lib/navigation/useAppLocation';
import { useCompanyPage } from './companyPage';
import { isJobsSharedResumePath } from './sidebarViewer';

/** Notices and tools of LinearBits, which external customers and résumé readers never see. */
export function SiteOnly({ children }: { readonly children: ReactNode }) {
  const companyPage = useCompanyPage();
  const sharedResume = isJobsSharedResumePath(useAppPathname());
  return companyPage || sharedResume ? null : children;
}
