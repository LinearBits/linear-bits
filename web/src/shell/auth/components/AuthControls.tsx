import type { KeyboardEvent, ReactNode } from 'react';
import { LockIcon, PhoneIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { authStrings as s } from '../strings';
import type { AuthTab, LoginMethod } from '../authValidation';

function navigateAuthTabs(event: KeyboardEvent<HTMLDivElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const { key, currentTarget, target } = event;
  if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(key)) return;
  const tabs = Array.from(currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const index = tabs.findIndex((tab) => tab === target);
  if (index === -1) return;
  event.preventDefault();
  const reverse = getComputedStyle(currentTarget).direction === 'rtl';
  const delta = (key === 'ArrowRight') !== reverse ? 1 : -1;
  const next =
    key === 'Home'
      ? 0
      : key === 'End'
        ? tabs.length - 1
        : (index + delta + tabs.length) % tabs.length;
  if (next !== index) {
    tabs[next]?.focus();
    tabs[next]?.click();
  }
}

export function AuthTabList({ tab, onSwitch }: { tab: AuthTab; onSwitch: (tab: AuthTab) => void }) {
  const active = tab === 'signup' ? 'signup' : 'login';
  return (
    <div
      role="tablist"
      onKeyDown={navigateAuthTabs}
      aria-label="Account mode"
      className="auth-tab-list mb-3 grid grid-cols-2 gap-1 rounded-md border border-border-default bg-surface-75 p-0.5"
    >
      {(['login', 'signup'] as const).map((id) => (
        <TabChip key={id} active={active === id} onClick={() => onSwitch(id)}>
          {id === 'login' ? s.logIn : s.signUp}
        </TabChip>
      ))}
    </div>
  );
}

export function LoginMethodList({
  method,
  onSwitch,
}: {
  method: LoginMethod;
  onSwitch: (method: LoginMethod) => void;
}) {
  const items = [
    ['password', LockIcon, s.passwordMethod],
    ['phone', PhoneIcon, s.phoneMethod],
  ] as const;
  return (
    <div
      role="tablist"
      onKeyDown={navigateAuthTabs}
      aria-label={s.signInMethod}
      className="auth-tab-list mb-3 grid grid-cols-2 gap-1 rounded-md border border-border-default bg-surface-75 p-0.5"
    >
      {items.map(([id, Icon, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={method === id}
          tabIndex={method === id ? 0 : -1}
          onClick={() => onSwitch(id)}
          className={cn(
            'inline-flex min-h-[2rem] items-center justify-center gap-1.5 rounded text-xs font-semibold transition',
            method === id
              ? 'bg-surface-100 text-ink shadow-theme-sm ring-1 ring-border-default'
              : 'text-foreground-lighter hover:text-ink',
          )}
        >
          <Icon className="h-3.5 w-3.5" />
          {label}
        </button>
      ))}
    </div>
  );
}

function TabChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      tabIndex={active ? 0 : -1}
      onClick={onClick}
      className={cn(
        'auth-tab-chip inline-flex min-h-[2rem] items-center justify-center rounded-md px-2.5 text-[0.8125rem] font-semibold transition-colors duration-200',
        'outline-none focus-visible:ring-2 focus-visible:ring-accent/30 focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--panel2)]',
        active
          ? 'auth-tab-chip--active bg-surface-100 text-ink shadow-theme-sm ring-1 ring-border-default'
          : 'text-foreground-lighter hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}

export function PasswordStrengthMeter({ strength }: { strength: 'weak' | 'fair' | 'strong' }) {
  const bars = strength === 'weak' ? 1 : strength === 'fair' ? 2 : 4;
  const tone =
    strength === 'weak' ? 'bg-bad' : strength === 'fair' ? 'bg-[var(--edge-active)]' : 'bg-good';
  return (
    <div className="auth-password-strength mt-1.5 space-y-1.5">
      <div className="auth-password-strength__bars flex gap-1" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={cn(
              'auth-password-strength__bar h-1 flex-1 rounded-full transition-colors',
              i < bars ? tone : 'bg-edge/60',
            )}
          />
        ))}
      </div>
      <p className="auth-password-strength__label text-[0.6875rem] text-ink3">
        {s.passwordStrength[strength]}
      </p>
    </div>
  );
}
