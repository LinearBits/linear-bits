import type { CSSProperties, ReactNode } from 'react';
import { ChevronRightIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import type { NavItem } from './navItems';
import { ROW, ROW_CURRENT, ROW_IDLE, ROW_TRAIL, TWISTY } from './appSidebarRow';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';

/**
 * One rung of the tree: owns the depth indent and the guide rails drawn to its
 * left, so every row type (destination, course, topic, section) lines up on the
 * same ladder regardless of which component renders the row itself.
 */
export function TreeNode({
  depth,
  className,
  children,
}: {
  depth: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn('app-sidebar__node flex items-stretch gap-px', className)}
      style={{ '--tree-depth': depth } as CSSProperties}
    >
      {children}
    </div>
  );
}

/** Trailing disclosure control — rows keep their icons on one left edge. */
export function Twisty({
  expanded,
  onToggle,
  controlsId,
  label,
}: {
  expanded: boolean;
  onToggle: () => void;
  controlsId: string;
  /** Object of the action, e.g. `Arrays & Hashing topics`. */
  label: string;
}) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      // Only reference the panel while it exists — a dangling idref is worse
      // than none for assistive tech.
      tabIndex={0}
      {...(expanded ? { 'aria-controls': controlsId } : {})}
      aria-label={`${expanded ? 'Collapse' : 'Expand'} ${label}`}
      onClick={onToggle}
      className={TWISTY}
    >
      <ChevronRightIcon
        className={cn('transition-transform', expanded && 'rotate-90')}
        strokeWidth={2.25}
        aria-hidden
      />
    </button>
  );
}

/** Dot standing in for an icon on leaf rows, sized to the icon column. */
export function LeafBullet() {
  return <span className="app-sidebar__leaf-bullet" aria-hidden />;
}

export function NavRow({
  item,
  trailing,
  current,
  rail,
}: {
  item: NavItem;
  trailing?: ReactNode;
  /** Overrides aria-current so only the most specific row in a nested set carries it. */
  current?: boolean | undefined;
  /** Rail presentation: the label is CSS-hidden, so it moves to a tooltip. */
  rail?: boolean | undefined;
}) {
  const Icon = item.icon;
  const isCurrent = current ?? item.active;
  const rowClass = cn(ROW, isCurrent ? ROW_CURRENT : item.active ? ROW_TRAIL : ROW_IDLE);
  const rowLabel = item.planLocked ? `${item.label}${PRO_LOCK_SR_SUFFIX}` : item.label;
  // `data-active` marks the trail to the current page. The expanded tree can say
  // that with accent text, but the rail hides labels — there the row itself has
  // to carry it, and this is the hook those styles hang on.
  const content = (
    <>
      <ProLockGlyph locked={item.planLocked}>
        <Icon className="shrink-0" strokeWidth={1.85} aria-hidden />
      </ProLockGlyph>
      <span className="app-sidebar__label min-w-0 flex-1 truncate">{item.label}</span>
      {/* Hidden on the rail, where the label is CSS-hidden and a lone badge
          would be meaningless; the row's tooltip still names the destination. */}
      {trailing}
    </>
  );
  if (item.href) {
    // External destination — native anchor keeps middle-click / new-tab intact.
    return (
      <a
        href={item.href}
        data-sidebar-destination
        data-active={item.active ? 'true' : undefined}
        // Named explicitly because the rail hides the label text in CSS.
        aria-label={rowLabel}
        title={rail ? rowLabel : undefined}
        className={rowClass}
      >
        {content}
      </a>
    );
  }
  return (
    <button
      tabIndex={0}
      type="button"
      data-sidebar-destination
      data-active={item.active ? 'true' : undefined}
      onClick={item.onSelect}
      onPointerEnter={item.onWarm}
      onFocus={item.onWarm}
      aria-label={rowLabel}
      title={rail ? rowLabel : undefined}
      aria-current={isCurrent ? 'page' : undefined}
      className={rowClass}
    >
      {content}
    </button>
  );
}
