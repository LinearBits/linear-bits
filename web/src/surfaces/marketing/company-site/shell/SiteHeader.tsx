import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Boxes,
  CircleHelp,
  Compass,
  Layers3,
  Mail,
  Search,
  Wallet,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { BrandMark } from '@/surfaces/marketing/company-site/components/BrandMark';
import { openCommandPalette } from '@/surfaces/marketing/company-site/lib/commandPalette';
import { newTabProps } from '@/surfaces/marketing/company-site/lib/serviceHref';
import { companyScrollRoot, onAnyScroll } from '@/surfaces/marketing/company-site/lib/scrollRoot';
import { useSession } from './SessionProvider';
import { shortcutHint } from '@/lib/utils/keyboard';
import { ProductsMenu } from './ProductsMenu';
import { SiteDisplayMenu } from '../components/SiteDisplay';
import { MobileNav } from './MobileNav';

const NAV = [
  { href: '#how', label: 'How it works', icon: Compass },
  { href: '#pricing', label: 'Pricing', icon: Wallet },
  { href: '#faq', label: 'FAQ', icon: CircleHelp },
  { href: '#contact', label: 'Contact', icon: Mail },
];

const MOBILE_NAV = [
  { href: '#products', label: 'Tracks', icon: Layers3 },
  ...NAV.slice(0, 2),
  { href: '#erp-product', label: 'Linear ERP', icon: Boxes },
  ...NAV.slice(2),
];

export function SiteHeader() {
  const { signedIn, appUrl } = useSession();
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState('');
  const headerRef = useRef<HTMLElement>(null);
  const homeLink = useRef<HTMLAnchorElement>(null);
  const ctaHref = appUrl('/learn');
  const erpHref = appUrl('/erp');

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      setScrolled(companyScrollRoot().scrollTop > 12);
      const line = (headerRef.current?.getBoundingClientRect().bottom ?? 56) + 40;
      let section = '';
      for (const { href } of MOBILE_NAV) {
        if (href === '#erp-product') continue;
        const top = document.getElementById(href.slice(1))?.getBoundingClientRect().top;
        if (top !== undefined && top <= line) section = href;
      }
      setActiveSection(section);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    const stopScroll = onAnyScroll(schedule);
    window.addEventListener('resize', schedule);
    return () => {
      stopScroll();
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <header
      className={cn(
        'company-masthead fixed inset-x-0 top-0 z-50 border-b border-edge transition-colors duration-200 motion-reduce:transition-none',
        scrolled ? 'bg-bg' : 'bg-surface',
      )}
      ref={headerRef}
    >
      <div className="company-masthead__inner shell flex min-h-(--studio-header-h) items-center justify-between gap-1.5 sm:gap-3">
        <a
          ref={homeLink}
          href="#top"
          aria-label="LinearBits home"
          className="shrink-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <BrandMark size="sm" />
        </a>

        <nav
          aria-label="Main"
          className="company-masthead__nav hidden items-center gap-0.5 lg:flex"
        >
          <ProductsMenu active={activeSection === '#products'} resizeFocusRef={homeLink} />
          {NAV.map(({ href, label, icon: Icon }) => (
            <a
              key={href}
              href={href}
              aria-current={activeSection === href ? 'location' : undefined}
              className="company-masthead__link"
            >
              <Icon
                className="company-masthead__glyph company-masthead__section-glyph"
                aria-hidden="true"
              />
              {label}
            </a>
          ))}
          <a href={erpHref} {...newTabProps(erpHref)} className="company-masthead__link">
            <Boxes className="company-masthead__glyph" aria-hidden="true" />
            Linear ERP
          </a>
        </nav>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
          <button
            type="button"
            onClick={openCommandPalette}
            aria-label="Search this site"
            aria-keyshortcuts="Meta+K Control+K"
            title={`Search this site (${shortcutHint('K')})`}
            className="company-masthead__control md:px-2.5"
          >
            <Search className="size-[1.125rem]" aria-hidden="true" />
            <kbd
              aria-hidden="true"
              className="hidden whitespace-nowrap rounded border border-edge bg-bg/40 px-1.5 py-0.5 font-brand text-co-2xs xl:inline"
            >
              {shortcutHint('K')}
            </kbd>
          </button>
          <SiteDisplayMenu />
          {/* Wrapper (not the .btn itself) owns the hide — .btn sets its own
              display, which would otherwise beat the `hidden` utility. */}
          <div className="hidden sm:flex">
            <a
              href={ctaHref}
              {...newTabProps(ctaHref)}
              className="company-masthead__cta btn btn-primary whitespace-nowrap"
            >
              {signedIn ? 'Open Dashboard' : 'Get started free'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
          <MobileNav activeSection={activeSection} nav={MOBILE_NAV} desktopFocusRef={homeLink} />
        </div>
      </div>
    </header>
  );
}
