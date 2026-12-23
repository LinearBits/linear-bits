import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { createRuntimeToken } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { ChevronRightIcon } from 'lucide-react';
import { formatKeys } from './IdeaBoardInfoPopover';
import type { IdeaNodeAction, IdeaNodeActionGroup } from './ideaNodeTypes';
import './idea-board-menu.css';

const GROUP_ORDER: IdeaNodeActionGroup[] = [
  'edit',
  'convert',
  'create',
  'session',
  'team',
  'app',
  'share',
  'page',
];
const GROUP_LABEL: Record<IdeaNodeActionGroup, string> = {
  edit: 'Card',
  convert: 'Turn into',
  create: 'Build out',
  session: 'Session',
  team: 'Team',
  app: 'Open in app',
  share: 'Share',
  page: 'Move to page',
};
/** A secondary group this long folds behind one row, so a menu stays a glance long. */
const FOLD_AT = 3;
/** The group someone opened last opens again next time, on any card within this runtime. */
const LAST_OPEN_GROUP_TOKEN = createRuntimeToken<{ value: IdeaNodeActionGroup | null }>(
  'career/idea-node-action-last-group',
);

/** Actions bucketed by group in display order; empty groups dropped. */
function groupNodeActions(
  actions: readonly IdeaNodeAction[],
  labels: Partial<Record<IdeaNodeActionGroup, string>> = {},
): { group: IdeaNodeActionGroup; label: string; items: IdeaNodeAction[] }[] {
  return GROUP_ORDER.map((group) => ({
    group,
    label: labels[group] ?? GROUP_LABEL[group],
    items: actions.filter((action) => action.group === group && !action.danger),
  })).filter((entry) => entry.items.length > 0);
}

/**
 * Menu items for a card's actions; used by the toolbar overflow and the
 * right-click menu. The card's own group stays open; longer secondary groups
 * fold behind a row that opens in place (→ / Enter open it, ← closes it).
 */
export function IdeaNodeActionItems({
  actions,
  onDone,
  headings = true,
  labels,
}: {
  actions: readonly IdeaNodeAction[];
  onDone: () => void;
  headings?: boolean;
  /** Rename groups for non-card owners (a section's "edit" group is "Section"). */
  labels?: Partial<Record<IdeaNodeActionGroup, string>> | undefined;
}): ReactNode {
  const runtime = useAppRuntime();
  const lastGroup = runtime.get(LAST_OPEN_GROUP_TOKEN, () => ({ value: null }));
  const [open, setOpen] = useState<IdeaNodeActionGroup | null>(lastGroup.value);
  const toggle = (group: IdeaNodeActionGroup, next = open !== group) => {
    lastGroup.value = next ? group : null;
    setOpen(lastGroup.value);
  };
  const danger = actions.filter((action) => action.danger);
  return (
    <>
      {groupNodeActions(actions, labels).map(({ group, label, items }) =>
        group !== 'edit' && items.length >= FOLD_AT ? (
          <div key={group} className="idea-menu__group" role="group" aria-label={label}>
            <FoldRow
              label={label}
              count={items.length}
              expanded={open === group}
              onToggle={(next) => toggle(group, next)}
            />
            {open === group ? (
              <div
                className="idea-menu__fold"
                onKeyDown={(event) => {
                  if (event.key !== 'ArrowLeft') return;
                  event.preventDefault();
                  event.stopPropagation();
                  toggle(group, false);
                  event.currentTarget.parentElement
                    ?.querySelector<HTMLElement>('.idea-menu__fold-row')
                    ?.focus();
                }}
              >
                {items.map((action) => (
                  <NodeActionItem key={action.id} action={action} onDone={onDone} />
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <div key={group} className="idea-menu__group" role="group" aria-label={label}>
            {headings ? <div className="idea-menu__group-label">{label}</div> : null}
            {items.map((action) => (
              <NodeActionItem key={action.id} action={action} onDone={onDone} />
            ))}
          </div>
        ),
      )}
      {danger.length ? (
        <div className="idea-menu__group" role="group">
          {danger.map((action) => (
            <NodeActionItem key={action.id} action={action} onDone={onDone} />
          ))}
        </div>
      ) : null}
    </>
  );
}

/** The row a folded group hides behind. */
function FoldRow({
  label,
  count,
  expanded,
  onToggle,
}: {
  label: string;
  count: number;
  expanded: boolean;
  onToggle: (next: boolean) => void;
}) {
  return (
    <button
      tabIndex={0}
      type="button"
      role="menuitem"
      className="idea-menu__item idea-menu__fold-row"
      aria-expanded={expanded}
      onClick={(event) => {
        event.stopPropagation();
        onToggle(!expanded);
      }}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        event.stopPropagation();
        const next = event.key === 'ArrowRight';
        onToggle(next);
        if (next) {
          // Land on the first item once the group has rendered.
          const row = event.currentTarget;
          requestAnimationFrame(() =>
            row.parentElement
              ?.querySelector<HTMLElement>('.idea-menu__fold [role^="menuitem"]:not(:disabled)')
              ?.focus(),
          );
        }
      }}
    >
      <span className="idea-menu__icon">
        <ChevronRightIcon size={14} className="idea-menu__fold-chevron" aria-hidden />
      </span>
      <span className="idea-menu__text">
        <strong>{label}</strong>
      </span>
      <span className="idea-menu__count" aria-hidden>
        {count}
      </span>
    </button>
  );
}

/** Arrow / Home / End move focus between a menu's enabled items. */
export function menuKeyDown(event: KeyboardEvent<HTMLElement>): void {
  const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
  if (!keys.includes(event.key)) return;
  const items = [
    ...event.currentTarget.querySelectorAll<HTMLElement>(
      '[role^="menuitem"]:not(:disabled), select:not(:disabled)',
    ),
  ];
  if (!items.length) return;
  event.preventDefault();
  event.stopPropagation();
  const at = items.indexOf(document.activeElement as HTMLElement);
  const next =
    event.key === 'Home' || (at < 0 && event.key === 'ArrowDown')
      ? 0
      : event.key === 'End' || at < 0
        ? items.length - 1
        : (at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
  items[next]?.focus();
}

/** One menu row: icon, label, optional shortcut. Every board menu renders rows with this. */
export function MenuItem({
  icon,
  label,
  shortcut,
  danger,
  disabled,
  checked,
  onSelect,
}: {
  icon: ReactNode;
  label: string;
  shortcut?: string | undefined;
  danger?: boolean | undefined;
  disabled?: boolean | undefined;
  /** A toggle row (menuitemcheckbox) when set. */
  checked?: boolean | undefined;
  onSelect: () => void;
}) {
  const toggle = checked !== undefined;
  return (
    <button
      tabIndex={disabled ? -1 : 0}
      type="button"
      role={toggle ? 'menuitemcheckbox' : 'menuitem'}
      className="idea-menu__item"
      data-danger={danger || undefined}
      aria-checked={toggle ? checked : undefined}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
      }}
    >
      <span className="idea-menu__icon">{icon}</span>
      <span className="idea-menu__text">
        <strong>{label}</strong>
      </span>
      {shortcut ? <kbd className="idea-menu__kbd">{formatKeys(shortcut)}</kbd> : null}
    </button>
  );
}

function NodeActionItem({ action, onDone }: { action: IdeaNodeAction; onDone: () => void }) {
  const Icon = action.icon;
  return (
    <MenuItem
      icon={
        <Icon size={14} fill={action.active && action.id === 'focus' ? 'currentColor' : 'none'} />
      }
      label={action.label}
      shortcut={action.shortcut}
      danger={action.danger}
      disabled={action.disabled}
      checked={action.active}
      onSelect={() => {
        action.run();
        onDone();
      }}
    />
  );
}
