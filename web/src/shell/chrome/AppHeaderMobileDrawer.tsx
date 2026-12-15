import { useEffect, useId, useRef, useState } from 'react';
import {
  ChevronDown,
  FolderTree,
  LayoutGrid,
  Lock,
  Moon,
  Search,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { EagleMark } from '@/shell/EagleMark';
import { BrandWordmark } from '@/shell/BrandLogo';
import { PRIMARY_CTA } from '@/lib/chrome/landingCta';
import type { NavItem } from './navItems';

export interface AppHeaderMobileDrawerProps {
  open: boolean;
  onClose: () => void;
  primary: NavItem[];
  signedIn: boolean;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenSearch?: () => void;
  showGuestCta?: boolean;
  onStartRoom?: () => void;
  hasSidebarNav?: boolean;
  /** What the sidebar opener opens: Learn's course shelf, or the app rail alone. */
  sidebarKind?: 'course-shelf' | 'apps';
  onOpenCourseSidebar?: () => void;
}

function DrawerDestination({
  item,
  onSelect,
  nested = false,
}: {
  item: NavItem;
  onSelect: (item: NavItem) => void;
  nested?: boolean;
}) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      className={nested ? 'app-header-drawer__subitem' : 'app-header-drawer__item'}
      data-skin={item.skin}
      data-tier={item.tier}
      data-active={item.active ? '' : undefined}
      aria-current={item.active ? 'page' : undefined}
      onClick={() => onSelect(item)}
    >
      <Icon className="app-header-drawer__item-icon" aria-hidden="true" />
      <span className="app-header-drawer__item-label">{item.label}</span>
      {item.planLocked && <Lock className="size-3 shrink-0 opacity-70" aria-hidden="true" />}
      {item.badge && <span className="app-header-drawer__badge">{item.badge}</span>}
    </button>
  );
}

function DrawerNavItem({ item, onSelect }: { item: NavItem; onSelect: (item: NavItem) => void }) {
  const Icon = item.icon;
  const submenuId = useId();
  const children = item.menu?.filter((entry) => !entry.sameAsParent) ?? [];
  const current = item.active || item.activeArea || children.some((entry) => entry.active);
  const [expandedOverride, setExpandedOverride] = useState<boolean>();
  const expanded = expandedOverride ?? Boolean(current);

  if (!children.length) return <DrawerDestination item={item} onSelect={onSelect} />;

  const submenuOnly = item.skin === 'tools';

  return (
    <div className="app-header-drawer__item-block" data-current={current ? '' : undefined}>
      <div className="app-header-drawer__item-row">
        {!submenuOnly && <DrawerDestination item={item} onSelect={onSelect} />}
        <button
          type="button"
          className={submenuOnly ? 'app-header-drawer__item' : 'app-header-drawer__disclosure'}
          aria-label={submenuOnly ? undefined : (item.menuLabel ?? `More ${item.label} pages`)}
          aria-expanded={expanded}
          aria-controls={submenuId}
          onClick={() => setExpandedOverride(!expanded)}
        >
          {submenuOnly && (
            <>
              <Icon className="app-header-drawer__item-icon" aria-hidden="true" />
              <span className="app-header-drawer__item-label">{item.label}</span>
            </>
          )}
          <ChevronDown className="app-header-drawer__chevron" aria-hidden="true" />
        </button>
      </div>
      <div
        id={submenuId}
        className="app-header-drawer__submenu"
        data-expanded={expanded ? '' : undefined}
        inert={!expanded}
        aria-hidden={expanded ? undefined : true}
      >
        <div className="app-header-drawer__submenu-clip">
          <div className="app-header-drawer__sublist">
            {children.map((entry) => (
              <DrawerDestination key={entry.id} item={entry} onSelect={onSelect} nested />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Global navigation drawer rendered on a native modal
 * `<dialog>` so Escape, backdrop click, background inertness, and focus
 * restoration work uniformly across every user-facing page.
 */
export function AppHeaderMobileDrawer({
  open,
  onClose,
  primary,
  signedIn,
  theme,
  onToggleTheme,
  onOpenSearch,
  showGuestCta = false,
  onStartRoom,
  hasSidebarNav = false,
  sidebarKind = 'course-shelf',
  onOpenCourseSidebar,
}: AppHeaderMobileDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const pointerOnBackdrop = useRef(false);

  // The trap also hands focus back to the opener when the drawer closes.
  useFocusTrap(open, panelRef, {
    onEscape: onClose,
    restoreFocusSelector: '[aria-controls="app-header-mobile-drawer"]',
  });

  // Closing unmounts the dialog (see below), so only opening needs work here.
  useEffect(() => {
    const el = dialogRef.current;
    if (!open || !el || el.open) return;
    if (typeof el.showModal === 'function') el.showModal();
    else el.setAttribute('open', '');
  }, [open]);

  if (!open) return null;

  const coreItems = primary.filter((item) => item.tier !== 'secondary');
  const secondaryItems = primary.filter((item) => item.tier === 'secondary');

  const activate = (item: NavItem) => {
    onClose();
    item.onSelect();
  };

  const openSearch = () => {
    dialogRef.current?.close?.();
    onClose();
    onOpenSearch?.();
  };

  return (
    <dialog
      ref={dialogRef}
      id="app-header-mobile-drawer"
      className="app-header-drawer"
      aria-label="Global navigation"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (
          !onOpenSearch ||
          event.defaultPrevented ||
          !(event.metaKey || event.ctrlKey) ||
          event.key.toLowerCase() !== 'k'
        )
          return;
        event.preventDefault();
        openSearch();
      }}
      onPointerDown={(event) => {
        pointerOnBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (pointerOnBackdrop.current && event.target === event.currentTarget) onClose();
        pointerOnBackdrop.current = false;
      }}
    >
      <div ref={panelRef} className="app-header-drawer__panel">
        <div className="app-header-drawer__head">
          <div className="app-header-drawer__brand">
            <EagleMark className="h-5 w-5 shrink-0" />
            <div className="app-header-drawer__brand-text">
              <BrandWordmark suffix="Bits" className="app-header-drawer__wordmark" />
            </div>
          </div>
          <button
            type="button"
            className="app-header-drawer__close"
            onClick={onClose}
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav className="app-header-drawer__nav" aria-label="Primary menu">
          <section
            className="app-header-drawer__section"
            aria-label="Core Memory and Interview Prep"
          >
            <div className="app-header-drawer__section-label">Memory Language &amp; Prep</div>
            <div className="app-header-drawer__list">
              {coreItems.map((item) => (
                <DrawerNavItem key={item.id} item={item} onSelect={activate} />
              ))}

              {hasSidebarNav && onOpenCourseSidebar && (
                <button
                  type="button"
                  className="app-header-drawer__item app-header-drawer__item--shelf"
                  onClick={() => {
                    onClose();
                    onOpenCourseSidebar();
                  }}
                >
                  {sidebarKind === 'apps' ? (
                    <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <FolderTree className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span className="app-header-drawer__item-label">
                    {sidebarKind === 'apps' ? 'All apps' : 'Browse course shelf & topics'}
                  </span>
                </button>
              )}
            </div>
          </section>

          {secondaryItems.length > 0 && (
            <>
              <hr className="app-header-drawer__sep" />
              <section
                className="app-header-drawer__section"
                aria-label="Supporting Modules and Career"
              >
                <div className="app-header-drawer__section-label">Supporting Modules</div>
                <div className="app-header-drawer__list">
                  {secondaryItems.map((item) => (
                    <DrawerNavItem key={item.id} item={item} onSelect={activate} />
                  ))}
                </div>
              </section>
            </>
          )}
        </nav>

        <div className="app-header-drawer__footer">
          <div className="app-header-drawer__utilities">
            {onOpenSearch && (
              <button type="button" className="app-header-drawer__utility" onClick={openSearch}>
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Search</span>
              </button>
            )}
            <button type="button" className="app-header-drawer__utility" onClick={onToggleTheme}>
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{theme === 'dark' ? 'Light theme' : 'Dark theme'}</span>
            </button>
          </div>

          {!signedIn && showGuestCta && onStartRoom && (
            <button
              type="button"
              className="app-header-drawer__cta"
              onClick={() => {
                onClose();
                onStartRoom();
              }}
            >
              <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{PRIMARY_CTA}</span>
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
