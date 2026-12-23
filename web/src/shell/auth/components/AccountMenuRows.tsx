import type { ReactNode } from 'react';
import {
  ChevronRightIcon,
  CompassIcon,
  GraduationCapIcon,
  HelpCircleIcon,
  UserIcon,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import {
  PRO_LOCK_HOST,
  PRO_LOCK_SR_SUFFIX,
  ProLockBadge,
} from '@linearbits/design/components/ProLockBadge';
import type { AccountSectionId, NavItem } from '../accountMenuSections';

export const ACCOUNT_SECTION_ICON: Record<AccountSectionId, LucideIcon> = {
  study: GraduationCapIcon,
  explore: CompassIcon,
  account: UserIcon,
  support: HelpCircleIcon,
};

/** One destination row. Anchors for href destinations, buttons for in-app navigation. */
export function AccountMenuRow({ item, onNavigate }: { item: NavItem; onNavigate: () => void }) {
  const Icon = item.icon;
  const shared = {
    className: cn('account-menu__row', item.active && 'account-menu__row--active'),
    'data-account-menu-item': '',
    onPointerEnter: item.onWarm,
    onFocus: item.onWarm,
    'aria-current': item.active ? ('page' as const) : undefined,
  };
  const body = (
    <>
      <span className={cn('account-menu__row-icon', item.planLocked && PRO_LOCK_HOST)} aria-hidden>
        <Icon className="h-4 w-4" />
        {item.planLocked ? <ProLockBadge /> : null}
      </span>
      <span className="account-menu__row-text">
        <span className="account-menu__row-label">
          {item.label}
          {item.planLocked ? <span className="sr-only">{PRO_LOCK_SR_SUFFIX}</span> : null}
        </span>
      </span>
    </>
  );

  if (item.href) {
    return (
      <a href={item.href} onClick={onNavigate} {...shared}>
        {body}
      </a>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        // Close first: a destination that remounts the shell should not paint
        // one frame with the menu still floating over it.
        onNavigate();
        item.onSelect();
      }}
      tabIndex={0}
      {...shared}
    >
      {body}
    </button>
  );
}

export function AccountMenuSubmenu({
  id,
  label,
  icon: Icon,
  open,
  onToggle,
  current,
  children,
}: {
  id: string;
  label: string;
  icon: LucideIcon;
  open: boolean;
  onToggle: () => void;
  /** A nested destination is the open page — keep the head marked while closed. */
  current?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="account-menu__submenu" role="group" aria-label={label}>
      <button
        tabIndex={0}
        type="button"
        id={`${id}-head`}
        className={cn(
          'account-menu__row account-menu__submenu-head',
          current && !open && 'account-menu__submenu-head--current',
        )}
        data-account-menu-item=""
        data-account-submenu-head=""
        aria-expanded={open}
        aria-controls={open ? `${id}-body` : undefined}
        onClick={onToggle}
      >
        <span className="account-menu__row-icon" aria-hidden>
          <Icon className="h-4 w-4" />
        </span>
        <span className="account-menu__row-label">{label}</span>
        <ChevronRightIcon
          className={cn('account-menu__caret h-3.5 w-3.5', open && 'account-menu__caret--open')}
          aria-hidden
        />
      </button>
      {open ? (
        <div id={`${id}-body`} className="account-menu__submenu-body" data-account-submenu-body="">
          {children}
        </div>
      ) : null}
    </div>
  );
}
