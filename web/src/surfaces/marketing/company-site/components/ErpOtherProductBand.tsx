import { ArrowRight, Boxes } from 'lucide-react';
import { GlassCard } from '@/surfaces/marketing/company-site/components/GlassCard';
import { Reveal } from '@/surfaces/marketing/company-site/components/Reveal';
import { newTabProps } from '@/surfaces/marketing/company-site/lib/serviceHref';
import { useSession } from '@/surfaces/marketing/company-site/shell/SessionProvider';

const ERP_HIGHLIGHT_PILLARS = [
  { id: 'pos', name: 'POS & Storefront', appPath: '/product/pos' },
  { id: 'inventory', name: 'Inventory & Warehouses', appPath: '/product/inventory' },
  { id: 'finance', name: 'Double-Entry Accounting', appPath: '/product/finance' },
  { id: 'hr', name: 'People & Payroll', appPath: '/product/hr' },
  { id: 'crm', name: 'Sales & CRM', appPath: '/product/sales' },
] as const;

/**
 * Quiet, uncluttered callout separating Linear ERP as its own companion business
 * suite at `/erp` so Tech Prep stays the primary experience on `/`.
 */
export function ErpOtherProductBand() {
  const { appUrl, erpUrl } = useSession();
  const erpHome = erpUrl() ?? appUrl('/erp');

  return (
    <section id="erp-product" className="relative py-12">
      <div className="shell">
        <Reveal>
          <GlassCard hover={false} className="rounded-panel p-6 sm:p-8">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
              <div className="max-w-2xl space-y-2.5">
                <div className="inline-flex items-center gap-2 font-brand text-co-2xs uppercase tracking-widest text-ink3">
                  <Boxes className="h-3.5 w-3.5 text-primaryBright" aria-hidden="true" />
                  <span>Another product by LinearBits</span>
                </div>
                <h2 className="text-2xl font-bold text-ink sm:text-3xl">
                  Running a business too? Meet Linear ERP.
                </h2>
                <p className="text-sm leading-relaxed text-ink2 sm:text-base">
                  Point of Sale, Inventory, Purchasing, Double-Entry Accounting, and People live in
                  their own separate suite at <span className="font-brand text-ink">/erp</span> on
                  the same LinearBits account — starting at $5/mo — keeping your interview prep clean
                  and distraction-free.
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-3">
                <a href={erpHome} {...newTabProps(erpHome)} className="btn btn-ghost">
                  Explore Linear ERP
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
                <a
                  href={appUrl('/erp/pricing')}
                  {...newTabProps(appUrl('/erp/pricing'))}
                  className="text-sm font-medium text-ink2 underline-offset-4 hover:text-ink hover:underline"
                >
                  ERP pricing
                </a>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-2 border-t border-edge pt-4">
              {ERP_HIGHLIGHT_PILLARS.map((item) => {
                const href = erpUrl(item.appPath) ?? appUrl(`/erp${item.appPath}`);
                return (
                  <a
                    key={item.id}
                    href={href}
                    {...newTabProps(href)}
                    className="rounded-lg border border-edge bg-bg/50 px-3 py-1.5 text-xs font-medium text-ink2 transition-colors hover:border-accent/40 hover:text-ink"
                  >
                    {item.name}
                  </a>
                );
              })}
            </div>
          </GlassCard>
        </Reveal>
      </div>
    </section>
  );
}
