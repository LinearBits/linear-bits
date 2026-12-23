import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';

/** Joined toolbar buttons — single border, shared height. */
export function ToolbarGroup({
  children,
  className,
  title,
}: {
  children: ReactNode;
  className?: string;
  title?: string;
}) {
  return (
    <div
      className={cn(
        'toolbar-group inline-flex shrink-0 overflow-hidden rounded-md border border-edge bg-panel2/40 shadow-sm',
        className,
      )}
      {...(title ? { role: 'group', 'aria-label': title } : {})}
    >
      {children}
    </div>
  );
}

export function ToolbarGroupBtn({
  active,
  className,
  children,
  title,
  'aria-label': ariaLabel,
  ...rest
}: { active?: boolean; children?: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const accessibleName = ariaLabel ?? title;
  // A menu item states its toggle with `aria-checked` (set by the caller) instead.
  const isMenuItem = typeof rest.role === 'string' && rest.role.startsWith('menuitem');
  const button = (
    <button
      type="button"
      // Expose toggle state to assistive tech (blind/vim/diff toggles are on/off buttons).
      tabIndex={0}
      {...(typeof active === 'boolean' && !isMenuItem ? { 'aria-pressed': active } : {})}
      {...(accessibleName !== undefined ? { 'aria-label': accessibleName } : {})}
      className={cn(
        'toolbar-group-btn nodrag inline-flex h-6 min-w-6 items-center justify-center gap-1 border-r border-edge px-1.5 transition-colors',
        chromeText.xs,
        active
          ? 'toolbar-group-btn--active bg-accentbg text-accent'
          : 'toolbar-group-btn--idle text-ink2 hover:bg-panel2 hover:text-ink',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
  // The group's joined-border look is finished by theme.css, which strips the
  // trailing border from the group's last child (button or tooltip wrapper).
  return title ? <Tooltip label={title}>{button}</Tooltip> : button;
}
