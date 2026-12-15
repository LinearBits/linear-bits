import { useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, ArrowUpRight, ChevronDown, Menu, X, type LucideIcon } from 'lucide-react';
import { useProductApps } from '@/platform/config/useProductApps';
import { AppGlyph } from '@/lib/products/AppGlyph';
import { Icon } from '@/surfaces/marketing/company-site/components/Icon';
import { BrandMark } from '@/surfaces/marketing/company-site/components/BrandMark';
import { layerStacks } from '@/surfaces/marketing/company-site/data/company';
import { useSurfaceHref, newTabProps } from '@/surfaces/marketing/company-site/lib/serviceHref';
import { useSession } from './SessionProvider';
import { useCompanyOverview } from './CompanyOverviewProvider';
import {
  SCROLL_ROOT_ATTR,
  companyScrollRoot,
} from '@/surfaces/marketing/company-site/lib/scrollRoot';
import { listFocusables, tabWrapTarget } from '@linearbits/shared/ui/focusable';

function drawerHost(): HTMLElement {
  return document.querySelector<HTMLElement>(`[${SCROLL_ROOT_ATTR}]`) ?? document.body;
}

interface MobileNavProps {
  nav: { href: string; label: string; icon: LucideIcon }[];
  activeSection: string;
  desktopFocusRef: RefObject<HTMLElement | null>;
}

/** Compact hamburger + full-height modal drawer for the marketing site on
 *  phones and tablets. The desktop nav and Products menu are hidden below `lg`. Behaves as a
 *  proper dialog: locks scroll, moves focus in on open, traps Tab, closes on
 *  Escape, and returns focus to the trigger on close. */
export function MobileNav({ nav, activeSection, desktopFocusRef }: MobileNavProps) {
  const [open, setOpen] = useState(false);
  const hrefFor = useSurfaceHref();
  const { services } = useCompanyOverview();
  const availableApps = useProductApps();
  const { signedIn, appUrl } = useSession();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const restoreFocusRef = useRef(true);

  const closeForNavigation = () => {
    // Anchor links scroll to an in-page section; moving focus back to the
    // top header hamburger yanks the viewport right back to y = 0.
    restoreFocusRef.current = false;
    setOpen(false);
  };

  // Dialog behavior while open: scroll lock, focus-in, Tab trap, Escape; and
  // focus is returned to the hamburger on user dismissal (unless navigated).
  useEffect(() => {
    if (!open) return;
    restoreFocusRef.current = true;
    const panel = panelRef.current;
    const trigger = triggerRef.current;
    const scrollRoot = companyScrollRoot();
    const prevOverflow = scrollRoot.style.overflowY;
    scrollRoot.style.overflowY = 'hidden';

    // Move focus into the drawer (its close button is the first focusable).
    if (panel) listFocusables(panel)[0]?.focus();

    const mq =
      typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 1024px)') : null;
    const onBreakpoint = () => {
      if (mq?.matches) {
        restoreFocusRef.current = false;
        setOpen(false);
        desktopFocusRef.current?.focus({ preventScroll: true });
      }
    };
    mq?.addEventListener?.('change', onBreakpoint);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const target = tabWrapTarget(listFocusables(panel), document.activeElement, e.shiftKey);
      if (target) {
        e.preventDefault();
        target.focus();
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      scrollRoot.style.overflowY = prevOverflow;
      mq?.removeEventListener?.('change', onBreakpoint);
      window.removeEventListener('keydown', onKey);
      if (restoreFocusRef.current && trigger?.isConnected) trigger.focus();
    };
  }, [desktopFocusRef, open]);

  const stacks = layerStacks(services, availableApps);
  const ctaHref = appUrl('/learn');

  return (
    <div className="lg:hidden">
      <button
        ref={triggerRef}
        type="button"
        aria-label={open ? 'Close menu' : 'Open menu'}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="company-masthead__control"
      >
        {open ? (
          <X className="size-5" aria-hidden="true" />
        ) : (
          <Menu className="size-5" aria-hidden="true" />
        )}
      </button>

      {open &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="company-mobile-navigation fixed inset-0 z-[60] flex flex-col bg-bg"
          >
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-edge px-5">
              <BrandMark size="sm" />
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setOpen(false)}
                className="company-masthead__control"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-8">
              <nav aria-label="Main" className="my-3 grid grid-cols-2 gap-1">
                {nav.map(({ href, label, icon: NavIcon }) => (
                  <a
                    key={href}
                    href={href}
                    aria-current={activeSection === href ? 'location' : undefined}
                    onClick={closeForNavigation}
                    className="company-masthead__link"
                  >
                    <NavIcon className="company-masthead__glyph" aria-hidden="true" />
                    {label}
                  </a>
                ))}
              </nav>

              {stacks.map(({ layer, product, apps }) => {
                const soon = product.status === 'soon';
                const productHref = hrefFor(product);
                return (
                  <details
                    key={layer.id}
                    name="company-mobile-products"
                    className="company-mobile-product"
                  >
                    <summary className="flex min-h-12 cursor-pointer items-center gap-2.5 rounded-lg px-2">
                      <span className="grid size-8 shrink-0 place-items-center rounded-md border border-edge bg-accent/10 text-accent">
                        <Icon name={product.icon} className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-ink">{product.name}</span>
                        <span
                          className={
                            soon
                              ? 'block truncate text-xs text-gold'
                              : 'block truncate text-xs text-ink3'
                          }
                        >
                          {soon ? 'Coming soon' : product.tagline}
                        </span>
                      </span>
                      <ChevronDown
                        className="company-mobile-product__chevron size-4 shrink-0 text-ink3"
                        aria-hidden="true"
                      />
                    </summary>
                    {!soon && (
                      <a
                        href={productHref}
                        {...newTabProps(productHref)}
                        onClick={() => setOpen(false)}
                        className="company-masthead__link mx-1"
                      >
                        Open {product.name}
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                      </a>
                    )}
                    <ul className="mb-2 grid grid-cols-2 gap-0.5">
                      {apps.map((app) => {
                        const href = hrefFor(app);
                        const row = (
                          <>
                            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-white">
                              <AppGlyph id={app.id} className="h-[1.15rem] w-[1.15rem]" />
                            </span>
                            <span className="truncate text-sm text-ink2">{app.name}</span>
                          </>
                        );
                        return (
                          <li key={app.id}>
                            {soon ? (
                              <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 opacity-75">
                                {row}
                              </div>
                            ) : (
                              <a
                                href={href}
                                {...newTabProps(href)}
                                onClick={() => setOpen(false)}
                                className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-accent/10"
                              >
                                {row}
                              </a>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                );
              })}

              <a
                href={ctaHref}
                {...newTabProps(ctaHref)}
                onClick={() => setOpen(false)}
                className="btn btn-primary mt-4 w-full justify-center"
              >
                {signedIn ? 'Open My Learning' : 'Start practicing for free'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>,
          drawerHost(),
        )}
    </div>
  );
}
