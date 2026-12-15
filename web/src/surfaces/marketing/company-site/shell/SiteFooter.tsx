import { reopenConsent } from '@/lib/consent/consentStore';
import { legalPageHref } from '@/lib/navigation/legalPages';
import { BrandMark } from '@/surfaces/marketing/company-site/components/BrandMark';
import { COMPANY } from '@/surfaces/marketing/company-site/data/company';
import { newTabProps } from '@/surfaces/marketing/company-site/lib/serviceHref';
import { useCompanyOverview } from '@/surfaces/marketing/company-site/shell/CompanyOverviewProvider';
import { useSession } from '@/surfaces/marketing/company-site/shell/SessionProvider';

export function SiteFooter() {
  const { signedIn, appUrl } = useSession();
  const { name, tagline } = useCompanyOverview();
  const year = new Date().getFullYear();

  const links = [
    { href: '#products', label: 'Tracks' },
    { href: '#how', label: 'How it works' },
    { href: '#pricing', label: 'Pricing' },
    { href: '#faq', label: 'FAQ' },
    { href: appUrl('/learn'), label: signedIn ? 'Tech Prep Dashboard' : 'Open Tech Prep' },
    { href: appUrl('/learn/tech'), label: 'Full-Stack Hub' },
    { href: appUrl('/learn/memory'), label: 'Memory System' },
    { href: appUrl('/jobs'), label: 'Career & Pipeline' },
    { href: appUrl('/erp'), label: 'Linear ERP' },
    { href: appUrl('/reset-password'), label: 'Forgot password?' },
  ];

  const legalLinks = [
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
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-ink2">{COMPANY.mission}</p>
          <p className="mt-3 text-xs text-ink3">
            One account for technical interview prep and career workflow — plus Linear ERP at{' '}
            <a href={appUrl('/erp')} {...newTabProps(appUrl('/erp'))} className="text-ink2 underline-offset-2 hover:text-ink hover:underline">
              /erp
            </a>
            .
          </p>
        </div>

        <div>
          <h3 className="font-brand text-co-2xs uppercase tracking-widest text-ink3">
            Tech Prep
          </h3>
          <ul className="mt-3 flex flex-col gap-2 text-sm text-ink2">
            {links.slice(0, 6).map((item) => (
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
            Career &amp; Products
          </h3>
          <ul className="mt-3 flex flex-col gap-2 text-sm text-ink2">
            {links.slice(6).map((item) => (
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
            Legal &amp; Company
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
