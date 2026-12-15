import { reopenConsent } from '@/lib/consent/consentStore';
import { legalPageHref } from '@/lib/navigation/legalPages';
import { BrandMark } from '@/surfaces/marketing/company-site/components/BrandMark';
import { newTabProps } from '@/surfaces/marketing/company-site/lib/serviceHref';
import { useCompanyOverview } from '@/surfaces/marketing/company-site/shell/CompanyOverviewProvider';
import { useSession } from '@/surfaces/marketing/company-site/shell/SessionProvider';

export function SiteFooter() {
  const { appUrl } = useSession();
  const { name, tagline, mission } = useCompanyOverview();
  const year = new Date().getFullYear();

  const links = [
    { href: '#products', label: 'Products' },
    { href: '#how', label: 'How it works' },
    { href: '#pricing', label: 'Pricing' },
    { href: '#faq', label: 'FAQ' },
    { href: '#contact', label: 'Contact' },
    { href: appUrl('/learn'), label: 'LinearBits Learn' },
    { href: appUrl('/jobs'), label: 'Linear Jobs' },
    { href: appUrl('/erp'), label: 'Linear ERP' },
    { href: appUrl('/learn/map'), label: 'Courses' },
    { href: appUrl('/learn/memory'), label: 'Memory System' },
  ];

  const legalLinks = [
    { href: appUrl('/reset-password'), label: 'Forgot password?' },
    { href: legalPageHref('terms'), label: 'Terms' },
    { href: legalPageHref('privacy'), label: 'Privacy' },
    { href: legalPageHref('cookies'), label: 'Cookie policy' },
    { href: '/software-licenses.txt', label: 'Software licenses' },
  ];

  return (
    <footer className="relative border-t border-edge py-14 pb-24">
      <div className="shell grid gap-10 md:grid-cols-[1.2fr_1fr_1fr_1fr]">
        <div>
          <BrandMark />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-ink2">{mission}</p>
        </div>

        <div>
          <h3 className="font-brand text-co-2xs uppercase tracking-widest text-ink3">
            Explore
          </h3>
          <ul className="mt-3 flex flex-col gap-2 text-sm text-ink2">
            {links.slice(0, 5).map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  {...newTabProps(item.href)}
                  className="transition-colors hover:text-ink"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="font-brand text-co-2xs uppercase tracking-widest text-ink3">
            Products and tools
          </h3>
          <ul className="mt-3 flex flex-col gap-2 text-sm text-ink2">
            {links.slice(5).map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  {...newTabProps(item.href)}
                  className="transition-colors hover:text-ink"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="font-brand text-co-2xs uppercase tracking-widest text-ink3">
            Account and policies
          </h3>
          <ul className="mt-3 flex flex-col gap-2 text-sm text-ink2">
            {legalLinks.map((item) => (
              <li key={item.href}>
                <a href={item.href} className="transition-colors hover:text-ink">
                  {item.label}
                </a>
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={() => reopenConsent()}
                className="cursor-pointer text-left transition-colors hover:text-ink"
              >
                Cookie settings
              </button>
            </li>
            <li>
              <a href={`mailto:${COMPANY.email}`} className="transition-colors hover:text-ink">
                {COMPANY.email}
              </a>
            </li>
            <li>
              <a href="#contact" className="transition-colors hover:text-ink">
                Contact
              </a>
            </li>
          </ul>
        </div>
      </div>

      <div className="shell mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-edge pt-6 text-xs text-ink3">
        <span>
          © {year} {name}. All rights reserved.
        </span>
        <span className="font-brand">{tagline}</span>
      </div>
    </footer>
  );
}
