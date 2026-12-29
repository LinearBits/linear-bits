import {
  ContrastIcon,
  LogInIcon,
  MoonIcon,
  PaletteIcon,
  ShieldIcon,
  SunIcon,
  TypeIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { ProfileCharacterAvatar } from '@/shell/ProfileCharacterAvatar';
import {
  colorBlindPaletteActionLabel,
  colorBlindPaletteStateTitle,
  COLOR_BLIND_PALETTE_LABEL,
  MORE_CONTRAST_LABEL,
} from '@/lib/chrome/appearanceLabels';
import type { ActiveProductMode } from '@/lib/navigation/productMode';
import { authStrings as s } from '../strings';
import { AccountMenuSubmenu } from './AccountMenuRows';

const GUEST_DESCRIPTION: Record<ActiveProductMode, string> = {
  learn:
    'Every Easy problem and lesson opens without signing in, and your progress saves in this browser. Sign in free to open every Medium and Hard problem and keep bookmarks and tags; Pro syncs your learning across devices.',
  jobs: 'Sign in to track applications, save résumés, and sync your job search across devices.',
  erp: 'Sign in to open your company workspaces, manage roles, and save settings across devices.',
};

/** Names the year when it is not this one: an annual plan renews on today's month and day. */
function formatPeriodEnd(iso: string): string {
  const end = new Date(iso);
  return end.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(end.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
  });
}

export function AuthUserMenuIdentity({
  mode = 'learn',
  signedIn,
  profile,
  impersonating,
  billingEnabled,
  accountPlanLabel,
  heldPlan,
  adminRole,
  planHidden,
  offerPro,
  onClose,
  onEnterPricing,
  onRequestSignIn,
}: {
  mode?: ActiveProductMode;
  signedIn: boolean;
  profile: {
    avatar_seed?: string | null;
    display_name: string;
    email?: string | null;
    current_period_end?: string | null;
    subscription_status?: string | null;
  } | null;
  impersonating: boolean;
  billingEnabled: boolean;
  accountPlanLabel: string;
  heldPlan: string;
  adminRole: string | null;
  planHidden: boolean;
  offerPro: boolean;
  onClose: () => void;
  onEnterPricing: () => void;
  onRequestSignIn?: () => void;
}) {
  return (
    <div className="account-menu__identity">
      {signedIn && profile ? (
        <>
          <ProfileCharacterAvatar
            seed={profile.avatar_seed ?? ''}
            name={profile.display_name}
            size={30}
            className="account-menu__avatar"
            editable={!impersonating}
          />
          <div className="account-menu__who">
            <p className="account-menu__name">{profile.display_name}</p>
            {profile.email ? <p className="account-menu__email">{profile.email}</p> : null}
            {billingEnabled ? (
              <div
                className="mt-1 flex items-center gap-1.5"
                data-testid="account-subscription-pill"
              >
                <span className="inline-flex items-center gap-1 rounded-full border border-edge/80 px-2 py-0.5 text-[length:var(--fs-tight)] font-semibold text-ink2">
                  <span
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      accountPlanLabel !== 'Free' ? 'bg-accent' : 'bg-ink/40',
                    )}
                  />
                  {accountPlanLabel}
                  {profile.current_period_end && (heldPlan === 'pro' || heldPlan === 'starter') ? (
                    <span className="opacity-75 font-normal">
                      ·{' '}
                      {['active', 'trialing'].includes(profile.subscription_status ?? '')
                        ? 'Renews'
                        : 'Access until'}{' '}
                      {formatPeriodEnd(profile.current_period_end)}
                    </span>
                  ) : null}
                </span>
              </div>
            ) : null}
          </div>
          {adminRole ? (
            <span className="account-menu__badge">
              <ShieldIcon className="h-3 w-3" aria-hidden />{' '}
              {adminRole === 'owner' ? 'Platform admin' : adminRole}
            </span>
          ) : null}
          {planHidden ? <p className="account-menu__email">{s.planHiddenWhileViewingAs}</p> : null}
          {offerPro ? (
            <button
              tabIndex={0}
              type="button"
              className="account-menu__cta"
              onClick={() => {
                onClose();
                onEnterPricing();
              }}
            >
              Become Pro
            </button>
          ) : null}
        </>
      ) : (
        <>
          <span className="account-menu__avatar account-menu__avatar--guest" aria-hidden>
            <LogInIcon className="h-4 w-4" />
          </span>
          <div className="account-menu__who">
            <p className="account-menu__name">Browsing as a guest</p>
            <p className="account-menu__email account-menu__email--wrap">
              {GUEST_DESCRIPTION[mode]}
            </p>
          </div>
          {onRequestSignIn ? (
            <button
              tabIndex={0}
              type="button"
              className="account-menu__cta"
              onClick={() => {
                onClose();
                onRequestSignIn();
              }}
            >
              {s.signIn}
            </button>
          ) : null}
        </>
      )}
    </div>
  );
}

export function AuthUserMenuAppearance({
  menuId,
  open,
  onToggle,
  compactHeader,
  theme,
  setTheme,
  palette,
  setPalette,
  contrast,
  setContrast,
}: {
  menuId: string;
  open: boolean;
  onToggle: () => void;
  compactHeader: boolean;
  theme: 'light' | 'dark';
  setTheme: (value: 'light' | 'dark') => void;
  palette: 'default' | 'cb';
  setPalette: (value: 'default' | 'cb') => void;
  contrast: 'standard' | 'more';
  setContrast: (value: 'standard' | 'more') => void;
}) {
  return (
    <AccountMenuSubmenu
      id={`${menuId}-appearance`}
      label="Appearance"
      icon={PaletteIcon}
      open={open}
      onToggle={onToggle}
    >
      {compactHeader ? (
        <div className="account-menu__segment" role="group" aria-label="Theme">
          {(['light', 'dark'] as const).map((value) => (
            <button
              tabIndex={0}
              key={value}
              type="button"
              data-account-menu-item=""
              aria-pressed={theme === value}
              onClick={() => setTheme(value)}
              className={cn(
                'account-menu__segment-btn',
                theme === value && 'account-menu__segment-btn--on',
              )}
            >
              {value === 'light' ? (
                <SunIcon className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <MoonIcon className="h-3.5 w-3.5" aria-hidden />
              )}
              {value === 'light' ? 'Light' : 'Dark'}
            </button>
          ))}
        </div>
      ) : null}
      <button
        tabIndex={0}
        type="button"
        className="account-menu__row"
        data-account-menu-item=""
        role="switch"
        aria-checked={palette === 'cb'}
        aria-label={colorBlindPaletteActionLabel(palette === 'cb')}
        title={colorBlindPaletteStateTitle(palette === 'cb')}
        onClick={() => setPalette(palette === 'cb' ? 'default' : 'cb')}
      >
        <span className="account-menu__row-icon" aria-hidden>
          <ContrastIcon className="h-4 w-4" />
        </span>
        <span className="account-menu__row-label">{COLOR_BLIND_PALETTE_LABEL}</span>
        <span
          className={cn('account-menu__switch', palette === 'cb' && 'account-menu__switch--on')}
          aria-hidden
        />
      </button>
      <button
        tabIndex={0}
        type="button"
        className="account-menu__row"
        data-account-menu-item=""
        role="switch"
        aria-checked={contrast === 'more'}
        onClick={() => setContrast(contrast === 'more' ? 'standard' : 'more')}
      >
        <span className="account-menu__row-icon" aria-hidden>
          <TypeIcon className="h-4 w-4" />
        </span>
        <span className="account-menu__row-label">{MORE_CONTRAST_LABEL}</span>
        <span
          className={cn('account-menu__switch', contrast === 'more' && 'account-menu__switch--on')}
          aria-hidden
        />
      </button>
    </AccountMenuSubmenu>
  );
}
