import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { Link2Icon, LogOutIcon, TrophyIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { resolveAdminRole } from '@linearbits/shared/permissions';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { effectivePlanId, planHeldDuringOutage } from '@/platform/api/billingApi';
import { useStaffAccess } from '@/store/billing/staffAccess';
import { PROFILE_CHARACTER_PICKER_ATTR } from '@/shell/profileCharacter';
import { useWorkspaceAppearance, useWorkspaceNavigation } from '@/store/workspace';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import {
  productModeForPathname,
  profilePathForMode,
  rememberProfileOriginMode,
} from '@/lib/navigation/productMode';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { useAppPathname, useAppSearch } from '@/lib/navigation/useAppLocation';
import { useTokens } from '@/hooks/useTokens';
import { useNavRegistry } from '@/shell/navRegistryContext';
import { useSidebarCarriesMap } from '@/shell/sidebarViewer';
import { useHeaderNavHidden, useHeaderThemeHidden } from '@/lib/chrome/unifiedRail';
import { COMPACT_HEADER_PRIMARY_IDS, useHeaderSmallScreen } from '@/shell/AppHeaderContext';
import { formatAuthError } from './formatAuthError';
import { authStrings as s } from './strings';
import { useAuth } from '@/platform/session/authContext';
import {
  buildAccountMenuSections,
  LEARN_RAIL_NAV_IDS,
  type AccountMenuSection,
} from './accountMenuSections';
import {
  ACCOUNT_SECTION_ICON,
  AccountMenuRow,
  AccountMenuSubmenu,
} from './components/AccountMenuRows';
import { ConnectAccounts } from './components/ConnectAccounts';
import { AuthUserMenuAppearance, AuthUserMenuIdentity } from './components/AuthUserMenuSections';
import { computeAnchoredStyle, useIsMobile } from './usePopoverAnchor';
import { VIEWPORT_MARGIN } from './authValidation';
import './auth-user-menu.css';

/**
 * Account details and destinations that do not already appear in the header.
 */
export function AuthUserMenu({
  open,
  onClose,
  anchorRef,
  onOpenProfile,
  onRequestSignIn,
}: {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<HTMLElement | null>;
  onOpenProfile?: () => void;
  /** Guest panel's primary call to action — opens the sign-in popover. */
  onRequestSignIn?: () => void;
}) {
  const { profile, signOut, isAnonymous, impersonating, authCallbackError, providers } = useAuth();
  const signedIn = Boolean(profile) && !isAnonymous;
  const adminRole = resolveAdminRole(profile);
  const { theme, setTheme, palette, setPalette, contrast, setContrast } = useWorkspaceAppearance();
  const { enterPricing } = useWorkspaceNavigation();
  const billingEnabled = useFeatureFlag('billing');
  const tokens = useTokens();
  const pathname = useAppPathname();
  const search = useAppSearch();
  const productMode = productModeForPathname(pathname, search);
  const staff = useStaffAccess();
  const entitlements = useOptionalEntitlements();
  const planUnconfirmed = entitlements?.meError === true;
  const planHidden = entitlements?.meHidden === true;
  const planStillUnread = planPayloadUnread(entitlements);
  const profilePlan = effectivePlanId(
    profile?.plan_id,
    profile?.subscription_status,
    profile?.current_period_end,
  );
  const heldPlan = planHidden
    ? profilePlan
    : planHeldDuringOutage(
        planUnconfirmed || planStillUnread,
        entitlements?.effectivePlanId,
        profilePlan,
      );
  const accountPlanLabel = staff
    ? 'Staff'
    : heldPlan === 'pro'
      ? 'Pro'
      : heldPlan === 'starter'
        ? 'Starter'
        : 'Free';
  const offerPro =
    signedIn &&
    billingEnabled &&
    productMode === 'learn' &&
    tokens.available &&
    !tokens.unlimited &&
    !staff &&
    heldPlan !== 'pro' &&
    !planUnconfirmed &&
    !planHidden &&
    !planStillUnread;
  // Empty when the menu renders outside the app frame (a standalone route, a
  // test): identity, appearance, and sign out still work without the map.
  const nav = useNavRegistry();
  const sidebarCarriesMap = useSidebarCarriesMap();
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const isMobile = useIsMobile();
  const compactHeader = useHeaderSmallScreen();
  // A rail replaced the header pills (the unified rail, Jobs, the ERP home):
  // every pill's destination lives here instead.
  const headerNavHidden = useHeaderNavHidden();
  const headerThemeHidden = useHeaderThemeHidden();
  const [anchoredStyle, setAnchoredStyle] = useState<Pick<CSSProperties, 'top' | 'right'> | null>(
    null,
  );
  const [connectError, setConnectError] = useState<string | null>(null);
  const [signOutError, setSignOutError] = useState<false | 'sync' | 'other'>(false);
  // Sign-out flushes unsynced work first, which can take a moment; a second
  // click meanwhile started a second flush and logout behind the first.
  const [signingOut, setSigningOut] = useState(false);
  const signingOutRef = useRef(false);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());

  const sections = useMemo((): AccountMenuSection[] => {
    const visibleHeaderItems = headerNavHidden
      ? []
      : compactHeader
        ? nav.primary.filter((item) => COMPACT_HEADER_PRIMARY_IDS.has(item.id))
        : nav.primary;
    const isLearn = productMode === 'learn';
    // The appearance rows above already switch the theme.
    const excludeIds = new Set<string>(['theme']);
    if (isLearn && headerNavHidden) {
      for (const id of LEARN_RAIL_NAV_IDS) excludeIds.add(id);
    }
    for (const item of visibleHeaderItems) {
      excludeIds.add(item.id);
      for (const sub of item.menu ?? []) {
        excludeIds.add(sub.id);
      }
    }

    const built = buildAccountMenuSections({
      primary: isLearn
        ? headerNavHidden
          ? nav.primary
          : compactHeader
            ? nav.primary.filter((item) => !COMPACT_HEADER_PRIMARY_IDS.has(item.id))
            : []
        : [],
      sidebar: isLearn ? nav.sidebar : [],
      groups: nav.groups,
      excludeIds,
      signedIn,
      sidebarCarriesMap,
      mode: productMode,
    });
    return built
      .map((section) => {
        if (section.id !== 'account') return section;
        // Avoid repeating Pricing in the account group when the identity header
        // already displays the Become Pro button.
        let items = offerPro
          ? section.items.filter((item) => item.id !== 'pricing')
          : section.items;
        if (!isLearn) {
          items = items.map((item) =>
            item.id === 'profile'
              ? {
                  ...item,
                  onSelect: () => {
                    rememberProfileOriginMode(productMode);
                    navigateToAppUrl(profilePathForMode(productMode));
                  },
                }
              : item,
          );
        }
        if (
          isLearn &&
          onOpenProfile &&
          !items.some((item) => item.id === 'profile' || item.id === 'profile-stats')
        ) {
          items = [
            ...items,
            {
              id: 'profile-stats',
              label: s.profileStats,
              icon: TrophyIcon,
              active: false,
              onSelect: onOpenProfile,
            },
          ];
        }
        return items === section.items ? section : { ...section, items };
      })
      .filter((section) => section.items.length > 0);
  }, [
    nav,
    signedIn,
    onOpenProfile,
    offerPro,
    compactHeader,
    headerNavHidden,
    sidebarCarriesMap,
    productMode,
  ]);
  const sectionsRef = useRef(sections);
  sectionsRef.current = sections;
  const sectionItemCount = sections.reduce((total, section) => total + section.items.length, 0);

  const canConnect =
    signedIn &&
    !impersonating &&
    (providers.google.enabled || providers.github.enabled || providers.phone.enabled);
  const isOpen = useCallback((id: string) => expanded.has(id), [expanded]);
  const toggle = useCallback((id: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    setConnectError(authCallbackError ? formatAuthError(authCallbackError) : null);
    // Nothing has failed yet this time: without this the previous attempt's
    // "could not sign out" alert greeted every later open of the menu.
    setSignOutError(false);
    setExpanded(
      new Set(
        sectionsRef.current
          .filter((section) => section.submenu && section.items.some((item) => item.active))
          .map((section) => section.id),
      ),
    );
  }, [open, authCallbackError]);

  useLayoutEffect(() => {
    if (!open || isMobile || !anchorRef.current || !menuRef.current) {
      setAnchoredStyle(null);
      return;
    }

    const updatePosition = () => {
      const anchor = anchorRef.current;
      const panel = menuRef.current;
      if (!anchor || !panel) return;
      const next = computeAnchoredStyle(anchor, panel);
      setAnchoredStyle((current) =>
        current?.top === next.top && current?.right === next.right ? current : next,
      );
    };

    const frame = createAnimationFrameScheduler(updatePosition);
    updatePosition();
    window.addEventListener('resize', frame.schedule, { passive: true });
    window.addEventListener('scroll', frame.schedule, { capture: true, passive: true });
    return () => {
      window.removeEventListener('resize', frame.schedule);
      window.removeEventListener('scroll', frame.schedule, true);
      frame.cancel();
    };
  }, [open, isMobile, anchorRef, profile, signedIn, sectionItemCount, canConnect, expanded.size]);

  useFocusTrap(open, menuRef, {
    onEscape: onClose,
    restoreFocusRef: anchorRef,
    initialFocusSelector: '[data-account-menu-item]',
  });

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || anchorRef.current?.contains(t)) return;
      if (t instanceof Element && t.closest(`[${PROFILE_CHARACTER_PICKER_ATTR}]`)) return;
      onClose();
    };
    document.addEventListener('mousedown', onDoc);
    return () => {
      document.removeEventListener('mousedown', onDoc);
    };
  }, [open, onClose, anchorRef]);

  /** Roving arrow-key travel over every row, the way a menu is expected to move. */
  const onKeyDown = useCallback((event: ReactKeyboardEvent<HTMLDivElement>) => {
    const { key } = event;
    if (
      event.target instanceof Element &&
      event.target.closest(`[${PROFILE_CHARACTER_PICKER_ATTR}]`)
    ) {
      return;
    }
    if (key === 'ArrowRight' || key === 'ArrowLeft') {
      const target = event.target instanceof HTMLElement ? event.target : null;
      const head = target?.closest<HTMLElement>('[data-account-submenu-head]');
      if (head) {
        const opened = head.getAttribute('aria-expanded') === 'true';
        if (key === 'ArrowRight' && !opened) {
          event.preventDefault();
          head.click();
        } else if (key === 'ArrowLeft' && opened) {
          event.preventDefault();
          head.click();
        }
        return;
      }
      // ArrowLeft moves the caret in the phone/code fields of a submenu.
      if (key === 'ArrowLeft' && !isEditableTarget(event.target)) {
        const body = target?.closest('[data-account-submenu-body]');
        const parentHead = body?.previousElementSibling;
        if (parentHead instanceof HTMLElement) {
          event.preventDefault();
          parentHead.focus();
        }
        return;
      }
    }
    if (key !== 'ArrowDown' && key !== 'ArrowUp' && key !== 'Home' && key !== 'End') return;
    const root = menuRef.current;
    if (!root) return;
    const fromInput = event.target instanceof HTMLInputElement;
    // Home/End belong to the caret while the filter box has focus.
    if (fromInput && (key === 'Home' || key === 'End')) return;
    const rows = Array.from(root.querySelectorAll<HTMLElement>('[data-account-menu-item]'));
    if (!rows.length) return;
    event.preventDefault();
    const current = rows.indexOf(document.activeElement as HTMLElement);
    let next: number;
    if (key === 'Home') next = 0;
    else if (key === 'End') next = rows.length - 1;
    else if (key === 'ArrowDown') next = current < 0 ? 0 : (current + 1) % rows.length;
    else next = current <= 0 ? rows.length - 1 : current - 1;
    rows[next]?.focus();
  }, []);

  if (!open || typeof document === 'undefined') return null;

  const handleSignOut = (force = false) => {
    if (signingOutRef.current) return;
    signingOutRef.current = true;
    setSigningOut(true);
    void signOut(force ? { force: true } : undefined)
      .then((result) => {
        // Keep the menu open on failure so the user sees they are still
        // signed in rather than getting a silently half-cleared session.
        if (result.error) {
          setSignOutError(result.error === 'sign-out-sync-failed' ? 'sync' : 'other');
          return;
        }
        onClose();
      })
      .catch((err) => {
        reportCrash(err, { where: 'auth-sign-out' });
        setSignOutError('other');
      })
      .finally(() => {
        signingOutRef.current = false;
        setSigningOut(false);
      });
  };

  const renderSection = (section: AccountMenuSection) => {
    const rows = section.items.map((item) => (
      <AccountMenuRow key={item.id} item={item} onNavigate={onClose} />
    ));
    // Keep the study and discovery groups visible even when only one feature
    // is enabled; account and support can collapse to a direct row.
    if (
      !section.submenu ||
      (section.items.length < 2 && section.id !== 'study' && section.id !== 'explore')
    ) {
      return (
        <div
          key={section.id}
          className="account-menu__section"
          role="group"
          aria-label={section.label}
        >
          {rows}
        </div>
      );
    }
    return (
      <AccountMenuSubmenu
        key={section.id}
        id={`${menuId}-${section.id}`}
        label={section.label}
        icon={ACCOUNT_SECTION_ICON[section.id]}
        open={isOpen(section.id)}
        onToggle={() => toggle(section.id)}
        current={section.items.some((item) => item.active)}
      >
        {rows}
      </AccountMenuSubmenu>
    );
  };

  return createPortal(
    <div
      ref={menuRef}
      role="dialog"
      aria-modal="true"
      aria-label="Account menu"
      style={
        isMobile ? undefined : (anchoredStyle ?? { top: VIEWPORT_MARGIN, right: VIEWPORT_MARGIN })
      }
      data-analytics-sensitive="true"
      onKeyDown={onKeyDown}
      className={cn('auth-user-menu account-menu ph-no-capture', isMobile && 'account-menu--sheet')}
    >
      <AuthUserMenuIdentity
        mode={productMode}
        signedIn={signedIn}
        profile={profile}
        impersonating={Boolean(impersonating)}
        billingEnabled={billingEnabled}
        accountPlanLabel={accountPlanLabel}
        heldPlan={heldPlan}
        adminRole={adminRole}
        planHidden={planHidden}
        offerPro={offerPro}
        onClose={onClose}
        onEnterPricing={enterPricing}
        {...(onRequestSignIn ? { onRequestSignIn } : {})}
      />

      <div className="account-menu__scroll">
        {sections
          .filter((section) => section.id !== 'account' && section.id !== 'support')
          .map(renderSection)}

        <div className="account-menu__chrome">
          {sections
            .filter((section) => section.id === 'account' || section.id === 'support')
            .map(renderSection)}

          <AuthUserMenuAppearance
            menuId={menuId}
            open={isOpen('appearance')}
            onToggle={() => toggle('appearance')}
            compactHeader={
              signedIn ||
              compactHeader ||
              headerThemeHidden ||
              (productMode === 'learn' && headerNavHidden)
            }
            theme={theme}
            setTheme={setTheme}
            palette={palette}
            setPalette={setPalette}
            contrast={contrast}
            setContrast={setContrast}
          />

          {canConnect ? (
            <AccountMenuSubmenu
              id={`${menuId}-connect`}
              label="Sign-in methods"
              icon={Link2Icon}
              open={isOpen('connect')}
              onToggle={() => toggle('connect')}
            >
              <ConnectAccounts hideHeading onError={setConnectError} onDone={onClose} />
            </AccountMenuSubmenu>
          ) : null}
        </div>
      </div>

      {connectError ? (
        <p role="alert" className="account-menu__alert">
          {connectError}
        </p>
      ) : null}
      {signOutError ? (
        <p role="alert" className="account-menu__alert">
          {s.signOutFailed}
          {signOutError === 'sync' ? (
            <>
              {' '}
              {s.signOutAnywayHint}{' '}
              <button
                tabIndex={signingOut ? -1 : 0}
                type="button"
                className="font-semibold underline"
                disabled={signingOut}
                onClick={() => handleSignOut(true)}
              >
                {s.signOutAnyway}
              </button>
            </>
          ) : null}
        </p>
      ) : null}

      {signedIn ? (
        <div className="account-menu__foot">
          <button
            tabIndex={signingOut ? -1 : 0}
            type="button"
            className="account-menu__row account-menu__row--danger"
            data-account-menu-item=""
            aria-busy={signingOut || undefined}
            disabled={signingOut}
            onClick={() => handleSignOut()}
          >
            <span className="account-menu__row-icon" aria-hidden>
              <LogOutIcon className="h-4 w-4" />
            </span>
            <span className="account-menu__row-label">{s.signOut}</span>
          </button>
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
