/**
 * Bordered list of rows that each open something: media, text, status, and an
 * overflow menu that stays outside the row's own link or button.
 *
 * Adapted from Supabase Studio `apps/studio/components/ui/Resource` (Apache-2.0).
 */
import { ChevronRightIcon, MoreVerticalIcon } from 'lucide-react';
import type { HTMLAttributes, ReactElement, ReactNode } from 'react';
import { cn } from './cn';
import { PopoverMenuPanel, popoverMenuItemClass, usePopoverMenu } from './popoverMenu';
import { focusRing } from './typography';

export type ResourceListProps = HTMLAttributes<HTMLUListElement>;

export function ResourceList({ className, ...props }: ResourceListProps) {
  return (
    <ul
      data-slot="resource-list"
      {...props}
      className={cn(
        'm-0 flex list-none flex-col divide-y divide-border-default overflow-hidden rounded-[var(--radius)] border border-border-default bg-surface-100 p-0',
        className,
      )}
    />
  );
}

export interface ResourceAction {
  readonly label: string;
  readonly onClick: () => void;
  readonly destructive?: boolean | undefined;
}

export interface ResourceItemProps {
  readonly media?: ReactNode;
  readonly meta?: ReactNode;
  readonly description?: ReactNode;
  readonly children: ReactNode;
  readonly actions?: readonly ResourceAction[] | undefined;
  readonly href?: string | undefined;
  readonly onClick?: (() => void) | undefined;
  /** Draws the row with the app's router link instead of a plain anchor. */
  readonly renderLink?:
    | ((props: { className: string; children: ReactNode }) => ReactElement)
    | undefined;
  readonly className?: string | undefined;
}

export function ResourceItem({
  media,
  meta,
  description,
  children,
  actions,
  href,
  onClick,
  renderLink,
  className,
}: ResourceItemProps) {
  const opens = Boolean(href || onClick || renderLink);
  const rowClass = cn(
    'group/resource flex min-w-0 flex-1 items-center gap-3 px-4 py-2.5 text-start text-sm text-ink no-underline',
    opens && cn(focusRing, 'transition-colors hover:bg-surface-200 motion-reduce:transition-none'),
    className,
  );
  const body = (
    <>
      {media}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{children}</span>
        {description ? (
          <span className="block truncate text-xs text-ink3">{description}</span>
        ) : null}
      </span>
      {meta ? <span className="shrink-0 text-xs text-ink3">{meta}</span> : null}
      {opens && !actions?.length ? (
        <ChevronRightIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-ink3 transition-transform group-hover/resource:translate-x-0.5 motion-reduce:transition-none rtl:-scale-x-100"
        />
      ) : null}
    </>
  );
  return (
    <li className="flex min-w-0 items-center">
      {renderLink ? (
        renderLink({ className: rowClass, children: body })
      ) : href ? (
        <a href={href} className={rowClass}>
          {body}
        </a>
      ) : onClick ? (
        <button type="button" tabIndex={0} onClick={onClick} className={rowClass}>
          {body}
        </button>
      ) : (
        <div className={rowClass}>{body}</div>
      )}
      {actions?.length ? <ResourceActions actions={actions} /> : null}
    </li>
  );
}

function ResourceActions({ actions }: { readonly actions: readonly ResourceAction[] }) {
  const menu = usePopoverMenu({ align: 'right', width: 180 });
  return (
    <>
      <button
        ref={menu.anchorRef}
        type="button"
        tabIndex={0}
        aria-label="More actions"
        aria-haspopup="menu"
        aria-expanded={menu.open}
        onClick={menu.toggle}
        className={cn(
          focusRing,
          'me-2 grid size-8 shrink-0 place-items-center rounded-[var(--radius)] text-ink3 transition-colors hover:bg-surface-200 hover:text-ink motion-reduce:transition-none pointer-coarse:size-11',
        )}
      >
        <MoreVerticalIcon aria-hidden="true" className="size-4" />
      </button>
      <PopoverMenuPanel menu={menu} role="menu" aria-label="More actions" className="py-1">
        {actions.map((action) => (
          <button
            key={action.label}
            type="button"
            tabIndex={0}
            role="menuitem"
            onClick={() => {
              menu.close();
              action.onClick();
            }}
            className={cn(popoverMenuItemClass(), action.destructive && 'text-bad hover:text-bad')}
          >
            {action.label}
          </button>
        ))}
      </PopoverMenuPanel>
    </>
  );
}
