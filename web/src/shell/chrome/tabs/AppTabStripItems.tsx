import {
  memo,
  useMemo,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { countLabel } from '@/lib/utils/plural';
import type { DraggableSyntheticListeners } from '@dnd-kit/core';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ChevronDown, ChevronRight, Pin, X } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import type { AppTab } from './appTabsStore';
import { GROUP_DRAG_PREFIX, type TabGroupSegment } from './tabGroup';
import { tabIconForUrl, tabPageForUrl, tabSurfaceKindLabel } from './tabIcon';
import { usePlanLockedPage } from './usePlanLockedPage';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { tabSurfaceKindForUrl } from './tabIdentity';

const CHIP = 'app-tab-group__chip px-2 py-1.5 font-semibold';

export type ItemLookup = (id: string) => { kind: string } | undefined;

/** Latest strip commands. One object so memoized tabs are not invalidated by new closures. */
export type StripActions = {
  activate: (tab: AppTab) => void;
  closeTab: (key: string) => void;
  togglePin: (key: string) => void;
  tabMenu: (event: MouseEvent, key: string) => void;
  tabKeyDown: (event: KeyboardEvent<HTMLDivElement>, key: string) => void;
  toggleGroup: (segment: TabGroupSegment) => void;
  closeGroup: (id: string) => void;
  groupMenu: (event: MouseEvent, id: string) => void;
  groupKeyDown: (event: KeyboardEvent<HTMLButtonElement>, id: string) => void;
};

export const SortableTab = memo(function SortableTab({
  tab,
  active,
  actions,
  getItem,
}: {
  tab: AppTab;
  active: boolean;
  actions: StripActions;
  getItem: ItemLookup;
}) {
  // `attributes` is deliberately not spread: it carries keyboard-drag wiring that
  // would override role="tab" and claim the Enter/Space this button needs.
  // Listeners go on first so the strip's own key handler keeps Arrow/Home/End.
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: tab.key,
  });
  const surface = useMemo(() => tabSurfaceKindForUrl(tab.url, getItem), [tab.url, getItem]);
  const Icon = useMemo(() => tabIconForUrl(tab.url, getItem), [tab.url, getItem]);
  const page = useMemo(() => tabPageForUrl(tab.url, getItem), [tab.url, getItem]);
  const planLocked = usePlanLockedPage(page);

  return (
    <div
      ref={setNodeRef}
      role="tab"
      aria-selected={active}
      tabIndex={active ? 0 : -1}
      data-tab-key={tab.key}
      data-active={active}
      data-pinned={tab.pinned}
      data-tab-kind={surface}
      data-dragging={isDragging || undefined}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      title={`${tab.title} · ${tabSurfaceKindLabel(surface)}${tab.pinned ? ' · pinned' : ''} · double-click to ${tab.pinned ? 'unpin' : 'pin'}`}
      {...listeners}
      onClick={() => actions.activate(tab)}
      onDoubleClick={() => actions.togglePin(tab.key)}
      onContextMenu={(event) => actions.tabMenu(event, tab.key)}
      onAuxClick={(event) => {
        // Middle click closes, the way it does on a browser tab.
        if (event.button !== 1) return;
        event.preventDefault();
        actions.closeTab(tab.key);
      }}
      onKeyDown={(event) => {
        if ((event.key === 'Enter' || event.key === ' ') && event.target === event.currentTarget) {
          event.preventDefault();
          actions.activate(tab);
          return;
        }
        actions.tabKeyDown(event, tab.key);
      }}
      className="app-tab"
    >
      <span
        className={cn(
          chromeText.sm,
          'app-tab__hit tracking-[-0.01em]',
          active ? 'font-semibold' : 'font-medium',
        )}
      >
        {tab.pinned ? <Pin className="app-tab__pin size-3 shrink-0" aria-hidden /> : null}
        <ProLockGlyph locked={planLocked}>
          <Icon className="app-tab__kind size-3.5 shrink-0" aria-hidden />
        </ProLockGlyph>
        <span className="app-tab__title">{tab.title}</span>
        {planLocked ? <span className="sr-only">{PRO_LOCK_SR_SUFFIX}</span> : null}
      </span>
      <span
        className="app-tab__close"
        aria-hidden="true"
        title={`Close ${tab.title}`}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          actions.closeTab(tab.key);
        }}
        onDoubleClick={(event) => event.stopPropagation()}
        onContextMenu={(event) => event.stopPropagation()}
        onAuxClick={(event) => event.stopPropagation()}
      >
        <X className="size-3" aria-hidden />
      </span>
    </div>
  );
});

const GroupChipLabel = memo(function GroupChipLabel({ segment }: { segment: TabGroupSegment }) {
  const Chevron = segment.collapsed ? ChevronRight : ChevronDown;
  return (
    <>
      <Chevron className="size-3 shrink-0 opacity-90" aria-hidden />
      <span className="max-w-[10rem] truncate">{segment.title}</span>
      {segment.collapsed ? (
        <span className="app-tab-group__count tabular-nums">{segment.tabs.length}</span>
      ) : null}
    </>
  );
});

function groupChipProps(segment: TabGroupSegment) {
  const count = segment.tabs.length;
  return {
    type: 'button' as const,
    // Expanded chips stay in the roving set so keyboard users can collapse
    // a group the same way they expanded it.
    'data-tab-group-chip': '',
    'aria-expanded': !segment.collapsed,
    'aria-label': `${segment.title} tab group, ${count} ${count === 1 ? 'tab' : 'tabs'}`,
    title: segment.collapsed
      ? `${segment.title} · ${countLabel(count, 'tab')} · click to expand · middle-click to close`
      : `${segment.title} · click to collapse`,
    className: cn(chromeText.sm, CHIP),
  };
}

const GroupShell = memo(function GroupShell({
  segment,
  hasActive,
  children,
  nodeRef,
  style,
  dragging,
}: {
  segment: TabGroupSegment;
  hasActive: boolean;
  children: ReactNode;
  nodeRef?: (node: HTMLElement | null) => void;
  style?: CSSProperties;
  dragging?: boolean;
}) {
  return (
    <div
      ref={nodeRef ?? null}
      role="presentation"
      data-tab-group={segment.id}
      data-collapsed={segment.collapsed}
      data-has-active={hasActive}
      style={{ '--tab-group': segment.color, ...style } as CSSProperties}
      className="app-tab-group"
      data-dragging={dragging || undefined}
    >
      {children}
    </div>
  );
});

function GroupChipButton({
  segment,
  hasActive,
  actions,
  listeners,
}: {
  segment: TabGroupSegment;
  hasActive: boolean;
  actions: StripActions;
  listeners?: DraggableSyntheticListeners;
}) {
  return (
    <button
      {...groupChipProps(segment)}
      {...listeners}
      // The folded chip is the only stop when it still holds the open page.
      // Expanded chips stay out of the page tab order; arrows reach them.
      tabIndex={segment.collapsed && hasActive ? 0 : -1}
      onClick={() => actions.toggleGroup(segment)}
      onContextMenu={(event) => actions.groupMenu(event, segment.id)}
      onKeyDown={(event) => actions.groupKeyDown(event, segment.id)}
      onAuxClick={(event) => {
        if (event.button !== 1) return;
        event.preventDefault();
        actions.closeGroup(segment.id);
      }}
    >
      <GroupChipLabel segment={segment} />
    </button>
  );
}

/** A collapsed group is one block on the strip, so it also drags as one. */
export const CollapsedGroup = memo(function CollapsedGroup({
  segment,
  hasActive,
  actions,
}: {
  segment: TabGroupSegment;
  hasActive: boolean;
  actions: StripActions;
}) {
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `${GROUP_DRAG_PREFIX}${segment.id}`,
  });

  return (
    <GroupShell
      segment={segment}
      hasActive={hasActive}
      nodeRef={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      {...(isDragging ? { dragging: true } : {})}
    >
      <GroupChipButton
        segment={segment}
        hasActive={hasActive}
        actions={actions}
        listeners={listeners}
      />
    </GroupShell>
  );
});

export const ExpandedGroup = memo(function ExpandedGroup({
  segment,
  hasActive,
  activeKey,
  actions,
  getItem,
}: {
  segment: TabGroupSegment;
  hasActive: boolean;
  activeKey: string | null;
  actions: StripActions;
  getItem: ItemLookup;
}) {
  return (
    <GroupShell segment={segment} hasActive={hasActive}>
      <GroupChipButton segment={segment} hasActive={hasActive} actions={actions} />
      {segment.tabs.map((tab) => (
        <SortableTab
          key={tab.key}
          tab={tab}
          active={tab.key === activeKey}
          actions={actions}
          getItem={getItem}
        />
      ))}
    </GroupShell>
  );
});
