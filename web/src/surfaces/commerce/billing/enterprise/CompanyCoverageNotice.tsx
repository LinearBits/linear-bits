import { Building2Icon } from 'lucide-react';
import { useAppLink } from '@/hooks/useAppLink';
import { pagePath } from '@/lib/navigation/appRoute';
import { useCompanyPage } from '@/platform/api/queries/enterpriseQueries';
import { managesCompany } from './companyPlan';

/** Tells someone on the billing page that their company pays for Pro. */
export function CompanyCoverageNotice({
  signedIn,
  covered,
  ownPlanRenews,
}: {
  signedIn: boolean;
  /** The company's seat gives this account Pro right now. */
  covered: boolean;
  ownPlanRenews: boolean;
}) {
  const link = useAppLink();
  const page = useCompanyPage(signedIn).data;
  if (!page?.company_name) return null;
  return (
    <section
      aria-label="Company plan"
      className="flex flex-wrap items-center gap-3 rounded-lg border border-border-default bg-surface-100 px-4 py-3 text-sm text-ink2"
    >
      <Building2Icon className="h-4 w-4 shrink-0 text-accent" aria-hidden />
      <p className="min-w-0 flex-1 basis-60">
        {covered
          ? `${page.company_name} pays for your Pro.`
          : `You are in ${page.company_name}, but it does not give you Pro right now.`}
        {covered && ownPlanRenews
          ? ' You also pay for a plan yourself. You can cancel it and keep Pro.'
          : ''}
      </p>
      <a
        className="inline-flex items-center rounded-md border border-border-control bg-control px-3 py-2 text-xs font-medium text-foreground-light transition hover:border-border-control-hover hover:bg-surface-200 hover:text-ink pointer-coarse:min-h-11"
        {...link(pagePath('enterprise-manage'))}
      >
        {managesCompany(page) ? 'Manage company plan' : 'See company plan'}
      </a>
    </section>
  );
}
