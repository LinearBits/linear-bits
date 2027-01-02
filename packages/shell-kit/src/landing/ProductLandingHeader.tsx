import { type ReactNode } from 'react';
import {
  BookOpenIcon,
  BriefcaseBusinessIcon,
  ChevronDownIcon,
  LayersIcon,
  MoonIcon,
  SunIcon,
} from 'lucide-react';
import {
  PopoverMenuPanel,
  popoverMenuItemClass,
  usePopoverMenu,
} from '@linearbits/design/ui/popoverMenu';
import { toggleProductTheme, useProductTheme } from '../config/productTheme';
import { handleLandingLinkClick, landingHref, type LandingNavigate } from './landingNav';

const products = {
  learn: { label: 'Learn', href: '/', icon: BookOpenIcon },
  jobs: { label: 'Jobs', href: '/jobs/overview', icon: BriefcaseBusinessIcon },
  erp: { label: 'ERP', href: '/erp/site', icon: LayersIcon },
} as const;

export function ProductLandingHeader({
  mode,
  onNavigate,
  navigation,
  children,
}: {
  readonly mode: keyof typeof products;
  readonly onNavigate?: LandingNavigate | undefined;
  readonly navigation?: ReactNode;
  readonly children?: ReactNode;
}) {
  const menu = usePopoverMenu({ width: 224 });
  const dark = useProductTheme() === 'dark';
  const themeLabel = dark ? 'Switch to light theme' : 'Switch to dark theme';
  const ThemeIcon = dark ? SunIcon : MoonIcon;
  const { label, icon: Icon } = products[mode];
  return (
    <header className="lb-header">
      <div className="lb-landing__container flex min-h-[3.25rem] flex-wrap items-center justify-between gap-x-3 py-1">
        <button
          ref={menu.anchorRef}
          type="button"
          className="lb-header__brand"
          data-mode={mode}
          aria-label={`Switch mode, current mode: LinearBits ${label}`}
          aria-haspopup="menu"
          aria-expanded={menu.open}
          aria-controls={menu.open ? menu.panelId : undefined}
          onClick={menu.toggle}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' && !menu.open) {
              event.preventDefault();
              menu.toggle();
            }
          }}
        >
          <span className="lb-header__mark">
            <Icon className="size-4" aria-hidden="true" />
          </span>
          <span className="lb-header__brand-copy">
            <span className="brand-wordmark text-sm font-semibold">LinearBits</span>
            <span className="lb-header__mode-title">{label}</span>
          </span>
          <ChevronDownIcon className="lb-header__chevron size-3.5" aria-hidden="true" />
        </button>
        <PopoverMenuPanel menu={menu} role="menu" aria-label="Switch mode" className="gap-0.5 p-1">
          {Object.entries(products).map(([id, item]) => {
            if (id === mode) return null;
            const href = landingHref(item.href);
            return (
              <a
                key={id}
                role="menuitem"
                tabIndex={-1}
                href={href}
                data-mode={id}
                className={`${popoverMenuItemClass()} lb-header__mode-option rounded-md`}
                onClick={(event) => {
                  menu.close();
                  handleLandingLinkClick(href, event, onNavigate);
                }}
              >
                <span className="lb-header__mark">
                  <item.icon className="size-4" aria-hidden="true" />
                </span>
                LinearBits {item.label}
              </a>
            );
          })}
        </PopoverMenuPanel>
        {navigation ? (
          <nav
            aria-label="Primary navigation"
            className="lb-header__nav max-md:order-last max-md:w-full max-md:overflow-x-auto"
          >
            {navigation}
          </nav>
        ) : null}
        <div className="inline-flex items-center gap-2">
          <button
            type="button"
            className="lb-header__icon-btn"
            aria-label={themeLabel}
            title={themeLabel}
            onClick={() => toggleProductTheme(mode)}
          >
            <ThemeIcon className="size-4" aria-hidden="true" />
          </button>
          {children}
        </div>
      </div>
    </header>
  );
}
