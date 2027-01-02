import {
  Suspense,
  lazy,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentType,
} from 'react';
import {
  CalendarClockIcon,
  CompassIcon,
  FolderKanbanIcon,
  LayoutGridIcon,
  MessageSquareIcon,
  MessagesSquareIcon,
  RadioIcon,
  UsersIcon,
} from 'lucide-react';
import { SidePanel } from '@linearbits/design/ui/SidePanel';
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
  Icon: typeof RadioIcon;
}

const WORKSPACE_ITEMS: readonly HubSectionDef[] = [
  { id: 'overview', label: 'Overview', Icon: CompassIcon },
  { id: 'boards', label: 'Boards & rooms', Icon: FolderKanbanIcon },
  { id: 'scheduling', label: 'Scheduling', Icon: CalendarClockIcon },
];

const SESSION_ITEMS: readonly HubSectionDef[] = [
  { id: 'room', label: 'Room & share', Icon: RadioIcon },
  { id: 'people', label: 'People & access', Icon: UsersIcon },
  { id: 'chat', label: 'Chat & feed', Icon: MessagesSquareIcon },
  { id: 'comments', label: 'Comments', Icon: MessageSquareIcon },
  { id: 'tools', label: 'Toolkit & saved', Icon: LayoutGridIcon },
];

const ALL_HUB_ITEMS: readonly HubSectionDef[] = [...WORKSPACE_ITEMS, ...SESSION_ITEMS];

function SlotLoading({ label }: { label: string }) {
  return (
    <div className="collab-hub__slot-loading" role="status">
      {label}
    </div>
  );
}

export function CollabHubModal() {
  const titleId = useId();
  const mainRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [hubTab]);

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
  // Avoid redundant "Active on Collaboration" when already on the /interviews shell.
  const surfaceTitle =
    surface?.title && surface.title !== 'Collaboration' ? surface.title : undefined;

  const renderNavItem = ({ id, label, Icon }: HubSectionDef) => {
    const idx = ALL_HUB_ITEMS.findIndex((item) => item.id === id);
    const count = badgeFor(id);
    const selected = hubTab === id;
    return (
      <button
        key={id}
        id={`${titleId}-tab-${id}`}
        type="button"
        role="tab"
        aria-selected={selected}
        aria-controls={`${titleId}-panel-${id}`}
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
  };

  const renderPanel = () => {
    if (hubTab === 'overview') {
      if (LazyOverview) {
        return (
          <Suspense fallback={<SlotLoading label="Loading overview…" />}>
            <LazyOverview onCloseHub={closeHub} />
          </Suspense>
        );
      }
      return <RoomShareTab onCloseHub={closeHub} />;
    }
    if (hubTab === 'boards') {
      if (LazyBoards) {
        return (
          <Suspense fallback={<SlotLoading label="Loading boards…" />}>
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
          <p className="m-0 text-xs text-ink3">Loading scheduling…</p>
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
    <SidePanel
      open={hubOpen}
      onClose={closeHub}
      side="right"
      size="large"
      expandable
      className="collab-hub__sheet"
      bodyClassName="collab-hub__sheet-body"
      leading={
        <span className="collab-hub__title-icon" aria-hidden>
          <UsersIcon size={15} />
        </span>
      }
      title={
        <span className="collab-hub__title-row">
          <span className="collab-hub__title-text">Collaboration</span>
          {summary.isCollaborating && summary.room ? (
            <span className="collab-hub__live-chip">
              <span className="collab-hub__live-dot" aria-hidden />
              <span className="font-mono">{summary.room}</span>
            </span>
          ) : null}
          {surfaceTitle ? <span className="collab-hub__context-chip">{surfaceTitle}</span> : null}
        </span>
      }
      headerActions={
        <kbd className="collab-hub__kbd" aria-label="Shortcut Command Shift L">
          ⌘⇧L
        </kbd>
      }
    >
      <div className="collab-hub__layout">
        <aside className="collab-hub__sidebar">
          <nav className="collab-hub__nav" role="tablist" aria-label="Collaboration sections">
            <div className="collab-hub__nav-group" role="presentation">
              <span className="collab-hub__nav-group-label" aria-hidden>
                Workspace
              </span>
              {WORKSPACE_ITEMS.map(renderNavItem)}
            </div>
            <div className="collab-hub__nav-divider" role="separator" />
            <div className="collab-hub__nav-group" role="presentation">
              <span className="collab-hub__nav-group-label" aria-hidden>
                Live session
              </span>
              {SESSION_ITEMS.map(renderNavItem)}
            </div>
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
            <span className="truncate text-[11px] font-medium text-ink2 tabular-nums">
              {summary.isCollaborating && summary.room
                ? [
                    summary.room,
                    summary.role === 'host'
                      ? 'Host'
                      : summary.role === 'spectator'
                        ? 'Viewer'
                        : 'Guest',
                    timerText,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : summary.isConnecting
                  ? 'Connecting…'
                  : 'Solo'}
            </span>
          </div>
        </aside>

        <div
          ref={mainRef}
          id={`${titleId}-panel-${hubTab}`}
          aria-labelledby={`${titleId}-tab-${hubTab}`}
          className="collab-hub__main"
          role="tabpanel"
        >
          {renderPanel()}
        </div>
      </div>
    </SidePanel>
  );
}
