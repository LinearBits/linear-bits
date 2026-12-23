import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { Columns2Icon } from 'lucide-react';
import type { ScratchItem } from '@/store/persistence/multiScratchStore';
import type { ScratchType } from '@/store/persistence/scratchTemplates';

/** Archived pads leave every other filter and stay readable under Archived. */
export type TypeFilter = 'all' | 'archived' | ScratchType;

export const TYPE_ORDER: readonly ScratchType[] = ['markdown', 'code', 'whiteboard'];
export const TYPE_FILTERS: readonly { key: TypeFilter; label: string; none: string }[] = [
  { key: 'all', label: 'All', none: 'No pads yet.' },
  { key: 'code', label: 'Code', none: 'No code pads yet.' },
  { key: 'whiteboard', label: 'Boards', none: 'No whiteboards yet.' },
  { key: 'markdown', label: 'Notes', none: 'No note pads yet.' },
];

export function matchesQuery(scratch: ScratchItem, needle: string): boolean {
  if (!needle) return true;
  return (
    scratch.title.toLowerCase().includes(needle) ||
    scratch.type.includes(needle) ||
    scratch.tags.some((tag) => tag.toLowerCase().includes(needle)) ||
    Boolean(scratch.problemTitle?.toLowerCase().includes(needle)) ||
    Boolean(scratch.lesson?.lessonTitle?.toLowerCase().includes(needle))
  );
}

/** Roving focus across every row in the navigator, library and pads alike. */
export function focusSiblingItem(from: HTMLElement, key: string): boolean {
  const root = from.closest('[data-scratch-nav]');
  if (!root) return false;
  const tabs = Array.from(root.querySelectorAll<HTMLElement>('[data-nav-item]'));
  const index = tabs.indexOf(from);
  if (index === -1 || tabs.length === 0) return false;
  const last = tabs.length - 1;
  const next =
    key === 'ArrowDown'
      ? index === last
        ? 0
        : index + 1
      : key === 'ArrowUp'
        ? index === 0
          ? last
          : index - 1
        : key === 'Home'
          ? 0
          : key === 'End'
            ? last
            : -1;
  if (next === -1) return false;
  tabs[next]?.focus();
  return true;
}

function PaneBadge({ pane }: { pane: number }) {
  return (
    <>
      <span
        className={`scratch-nav__pane scratch-nav__pane--${pane + 1}`}
        title={`In pane ${pane + 1}`}
        aria-hidden="true"
      >
        {pane + 1}
      </span>
      <span className="sr-only">, in pane {pane + 1}</span>
    </>
  );
}

export function NavRow({
  domId,
  name,
  label,
  editor,
  icon,
  meta,
  pane,
  selected,
  multiPane,
  tabIndex,
  onOpen,
  onOpenToSide,
  onKeyDown,
  onContextMenu,
  onDoubleClick,
  actions,
  title,
}: {
  /** Unique per navigator: the page and the drawer can both be mounted. */
  domId: string;
  /** The plain name, for the row's action labels. */
  name: string;
  label: ReactNode;
  /** Replaces the tab while the learner renames it. */
  editor?: ReactNode | undefined;
  icon: ReactNode;
  meta?: ReactNode;
  pane: number;
  selected: boolean;
  multiPane: boolean;
  tabIndex: number;
  onOpen: () => void;
  onOpenToSide: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLButtonElement>) => void;
  onContextMenu?: (event: MouseEvent) => void;
  onDoubleClick?: (() => void) | undefined;
  actions?: ReactNode;
  title?: string;
}) {
  return (
    <li
      className="scratch-nav__row"
      data-selected={selected ? 'true' : undefined}
      data-open={pane !== -1 ? 'true' : undefined}
      onContextMenu={onContextMenu}
    >
      {editor ? (
        <span className="scratch-nav__tab scratch-nav__tab--editing">
          {icon}
          {editor}
        </span>
      ) : (
        <button
          type="button"
          id={domId}
          data-nav-item
          aria-current={selected ? 'true' : undefined}
          tabIndex={tabIndex}
          className="scratch-nav__tab"
          title={title}
          onClick={onOpen}
          onDoubleClick={onDoubleClick}
          onKeyDown={(event) => {
            if (
              !event.altKey &&
              ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) &&
              focusSiblingItem(event.currentTarget, event.key)
            ) {
              event.preventDefault();
              return;
            }
            onKeyDown?.(event);
          }}
        >
          {icon}
          <span className="scratch-nav__label">{label}</span>
          {meta}
          {multiPane && pane !== -1 ? <PaneBadge pane={pane} /> : null}
        </button>
      )}
      {/* The row's own actions follow it in Tab order only while it is the
          roving row; elsewhere they stay one click away. */}
      <span className="scratch-nav__actions">
        <button
          type="button"
          className="scratch-nav__action"
          aria-label={`Open ${name} to the side`}
          title="Open to the side"
          tabIndex={tabIndex}
          onClick={onOpenToSide}
        >
          <Columns2Icon aria-hidden="true" />
        </button>
        {actions}
      </span>
    </li>
  );
}
