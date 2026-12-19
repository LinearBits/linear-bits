import { Suspense, lazy, useEffect, useId, useMemo, useState, type ComponentType } from 'react';
import {
  CalendarClock,
  Compass,
  FolderKanban,
  LayoutGrid,
  MessageSquare,
  MessagesSquare,
  Radio,
  Users,
} from 'lucide-react';
import { DialogHeader, SectionedDialog } from '@linearbits/design/ui/SectionedDialog';
import {
  formatTimerCountdown,
  selectUnreadChatCount,
  useCollabBridgeStore,
  type CollabHubTab,
  type CollabToolkitPanelProps,
} from '@/store/collab';
import { RoomShareTab } from './RoomShareTab';
import { PeopleAccessTab } from './PeopleAccessTab';
import { ChatFeedTab } from './ChatFeedTab';
import { CommentsTab } from './CommentsTab';
import { ToolkitBoardsTab } from './ToolkitBoardsTab';
import './collab-hub.css';

interface HubSectionDef {
  id: CollabHubTab;
  label: string;
  Icon: typeof Radio;
}

const HUB_GROUPS: readonly {
  id: string;
  label: string;
  items: readonly HubSectionDef[];
}[] = [
  {
    id: 'workspace',
    label: 'Workspace',
    items: [
      { id: 'overview', label: 'Overview', Icon: Compass },
      { id: 'boards', label: 'Boards & rooms', Icon: FolderKanban },
      { id: 'scheduling', label: 'Scheduling', Icon: CalendarClock },
    ],
  },
  {
    id: 'live',
    label: 'Live session',
    items: [
      { id: 'room', label: 'Room & share', Icon: Radio },
      { id: 'people', label: 'People & access', Icon: Users },
      { id: 'chat', label: 'Chat & feed', Icon: MessagesSquare },
      { id: 'comments', label: 'Comments', Icon: MessageSquare },
    ],
  },
  {
    id: 'tools',
    label: 'Tools',
    items: [{ id: 'tools', label: 'Toolkit & saved', Icon: LayoutGrid }],
  },
];

const ALL_HUB_ITEMS: readonly HubSectionDef[] = HUB_GROUPS.flatMap((g) => g.items);

function SlotLoading({ label }: { label: string }) {
  return (
    <div className="collab-hub__slot-loading" role="status">
      {label}
    </div>
  );
}

export function CollabHubModal() {
  const titleId = useId();
  const hubOpen = useCollabBridgeStore((s) => s.hubOpen);
  const hubTab = useCollabBridgeStore((s) => s.hubTab);
  const closeHub = useCollabBridgeStore((s) => s.closeHub);
  const setHubTab = useCollabBridgeStore((s) => s.setHubTab);
  const summary = useCollabBridgeStore((s) => s.summary);
  const surface = useCollabBridgeStore((s) => s.surface);
  const toolkitPanelLoader = useCollabBridgeStore((s) => s.toolkitPanelLoader);
  const unreadChat = useCollabBridgeStore(selectUnreadChatCount);

  const [now, setNow] = useState(() => Date.now());
  const timerRunning = Boolean(summary.timer?.running && summary.timer.endsAt != null);
  useEffect(() => {
    if (!hubOpen || !timerRunning) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hubOpen, timerRunning]);

  const LazyOverview = useMemo(() => {
    if (!toolkitPanelLoader) return null;
    return lazy(async () => {
      const mod = await toolkitPanelLoader();
      const Fallback: ComponentType<CollabToolkitPanelProps> = () => null;
      return { default: mod.OverviewPanel ?? Fallback };
    });
  }, [toolkitPanelLoader]);

  const LazyBoards = useMemo(() => {
    if (!toolkitPanelLoader) return null;
    return lazy(async () => {
      const mod = await toolkitPanelLoader();
      const Fallback: ComponentType<CollabToolkitPanelProps> = () => null;
      return { default: mod.BoardsPanel ?? Fallback };
    });
  }, [toolkitPanelLoader]);

  const LazyScheduling = useMemo(() => {
    if (!toolkitPanelLoader) return null;
    return lazy(async () => {
      const mod = await toolkitPanelLoader();
      const Fallback: ComponentType<CollabToolkitPanelProps> = () => null;
      return { default: mod.SchedulingPanel ?? Fallback };
    });
  }, [toolkitPanelLoader]);

  if (!hubOpen) return null;

  const badgeFor = (id: CollabHubTab): number => {
    if (id === 'people') return summary.peers.length;
    if (id === 'chat') return unreadChat;
    if (id === 'comments') return summary.openCommentCount;
    return 0;
  };

  const timerText = formatTimerCountdown(summary.timer, now);
  const activeMeta = ALL_HUB_ITEMS.find((item) => item.id === hubTab);
  const headerDescription = surface?.title
    ? `Active on ${surface.title}`
    : activeMeta?.id === 'scheduling'
      ? 'Booking links, availability, and upcoming sessions'
      : 'Start, join, schedule, and coordinate in one place';

  const renderPanel = () => {
    if (hubTab === 'overview') {
      if (LazyOverview) {
        return (
          <Suspense fallback={<SlotLoading label="Loading collaboration overview…" />}>
            <LazyOverview onCloseHub={closeHub} />
          </Suspense>
        );
      }
      return <RoomShareTab onCloseHub={closeHub} />;
    }
    if (hubTab === 'boards') {
      if (LazyBoards) {
        return (
          <Suspense fallback={<SlotLoading label="Loading boards & rooms…" />}>
            <LazyBoards onCloseHub={closeHub} />
          </Suspense>
        );
      }
      return <ToolkitBoardsTab onCloseHub={closeHub} />;
    }
    if (hubTab === 'scheduling') {
      if (LazyScheduling) {
        return (
          <Suspense fallback={<SlotLoading label="Loading scheduling…" />}>
            <LazyScheduling onCloseHub={closeHub} />
          </Suspense>
        );
      }
      return (
        <div className="collab-hub__card">
          <h4 className="collab-hub__section-title">Scheduling</h4>
          <p className="m-0 text-xs text-ink3">
            Scheduling opens automatically once the workspace finishes loading.
          </p>
        </div>
      );
    }
    if (hubTab === 'room') return <RoomShareTab onCloseHub={closeHub} />;
    if (hubTab === 'people') return <PeopleAccessTab onCloseHub={closeHub} />;
    if (hubTab === 'chat') return <ChatFeedTab />;
    if (hubTab === 'comments') return <CommentsTab />;
    return <ToolkitBoardsTab onCloseHub={closeHub} />;
  };

  return (
    <SectionedDialog
      open={hubOpen}
      onClose={closeHub}
      size="xlarge"
      labelledBy={titleId}
      className="collab-hub__dialog"
    >
      <DialogHeader
        id={titleId}
        className="collab-hub__header"
        title={
          <span className="collab-hub__title-row">
            <span className="collab-hub__title-icon" aria-hidden>
              <Users size={15} />
            </span>
            <span className="collab-hub__title-text">Collaboration</span>
            {summary.isCollaborating && summary.room ? (
              <span className="collab-hub__live-chip">
                <span className="collab-hub__live-dot" aria-hidden />
                <span className="font-mono">{summary.room}</span>
              </span>
            ) : null}
            <kbd className="collab-hub__kbd" aria-label="Shortcut Command Shift L">
              ⌘⇧L
            </kbd>
          </span>
        }
        description={headerDescription}
        onClose={closeHub}
      />

      <div className="collab-hub__layout">
        <aside className="collab-hub__sidebar">
          <nav className="collab-hub__nav" role="tablist" aria-label="Collaboration sections">
            {HUB_GROUPS.map((group) => (
              <div key={group.id} className="collab-hub__nav-group" role="presentation">
                <span className="collab-hub__nav-group-label" aria-hidden="true">
                  {group.label}
                </span>
                {group.items.map(({ id, label, Icon }) => {
                  const idx = ALL_HUB_ITEMS.findIndex((item) => item.id === id);
                  const count = badgeFor(id);
                  const selected = hubTab === id;
                  const tabId = `${titleId}-tab-${id}`;
                  const panelId = `${titleId}-panel-${id}`;
                  return (
                    <button
                      key={id}
                      id={tabId}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      aria-controls={panelId}
                      tabIndex={selected ? 0 : -1}
                      className="collab-hub__nav-item"
                      onClick={() => setHubTab(id)}
                      onKeyDown={(e) => {
                        let nextIdx: number | null = null;
                        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
                          nextIdx = (idx + 1) % ALL_HUB_ITEMS.length;
                        } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
                          nextIdx = (idx - 1 + ALL_HUB_ITEMS.length) % ALL_HUB_ITEMS.length;
                        } else if (e.key === 'Home') {
                          nextIdx = 0;
                        } else if (e.key === 'End') {
                          nextIdx = ALL_HUB_ITEMS.length - 1;
                        }
                        if (nextIdx === null) return;
                        e.preventDefault();
                        const nextTab = ALL_HUB_ITEMS[nextIdx]!.id;
                        setHubTab(nextTab);
                        document.getElementById(`${titleId}-tab-${nextTab}`)?.focus();
                      }}
                    >
                      <Icon size={14} className="shrink-0" aria-hidden />
                      <span className="truncate">{label}</span>
                      {count > 0 ? <span className="collab-hub__nav-badge">{count}</span> : null}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="collab-hub__sidebar-status">
            <span
              className={
                summary.isCollaborating
                  ? 'collab-hub__status-dot collab-hub__status-dot--live'
                  : summary.isConnecting
                    ? 'collab-hub__status-dot collab-hub__status-dot--connecting'
                    : 'collab-hub__status-dot'
              }
              aria-hidden
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-medium text-ink">
                {summary.isCollaborating && summary.room
                  ? summary.room
                  : summary.isConnecting
                    ? 'Connecting…'
                    : 'Solo workspace'}
              </div>
              <div className="truncate text-[11px] text-ink3 tabular-nums">
                {summary.isCollaborating
                  ? [
                      summary.role === 'host'
                        ? 'Host'
                        : summary.role === 'spectator'
                          ? 'Viewer'
                          : 'Guest',
                      timerText,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : 'Press ⌘⇧L anytime'}
              </div>
            </div>
          </div>
        </aside>

        <div
          id={`${titleId}-panel-${hubTab}`}
          aria-labelledby={`${titleId}-tab-${hubTab}`}
          className="collab-hub__main"
          role="tabpanel"
        >
          {renderPanel()}
        </div>
      </div>
    </SectionedDialog>
  );
}
