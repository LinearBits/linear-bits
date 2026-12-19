import { useId } from 'react';
import { LayoutGrid, MessageSquare, MessagesSquare, Radio, Users } from 'lucide-react';
import { DialogHeader, SectionedDialog } from '@linearbits/design/ui/SectionedDialog';
import { selectUnreadChatCount, useCollabBridgeStore, type CollabHubTab } from '@/store/collab';
import { RoomShareTab } from './RoomShareTab';
import { PeopleAccessTab } from './PeopleAccessTab';
import { ChatFeedTab } from './ChatFeedTab';
import { CommentsTab } from './CommentsTab';
import { ToolkitBoardsTab } from './ToolkitBoardsTab';
import './collab-hub.css';

const HUB_SECTIONS: readonly {
  id: CollabHubTab;
  label: string;
  Icon: typeof Radio;
}[] = [
  { id: 'room', label: 'Room & Share', Icon: Radio },
  { id: 'people', label: 'People & Access', Icon: Users },
  { id: 'chat', label: 'Chat & Feed', Icon: MessagesSquare },
  { id: 'comments', label: 'Comments', Icon: MessageSquare },
  { id: 'tools', label: 'Toolkit & Boards', Icon: LayoutGrid },
];

export function CollabHubModal() {
  const titleId = useId();
  const hubOpen = useCollabBridgeStore((s) => s.hubOpen);
  const hubTab = useCollabBridgeStore((s) => s.hubTab);
  const closeHub = useCollabBridgeStore((s) => s.closeHub);
  const setHubTab = useCollabBridgeStore((s) => s.setHubTab);
  const summary = useCollabBridgeStore((s) => s.summary);
  const surface = useCollabBridgeStore((s) => s.surface);
  const unreadChat = useCollabBridgeStore(selectUnreadChatCount);

  if (!hubOpen) return null;

  const badgeFor = (id: CollabHubTab): number => {
    if (id === 'people') return summary.peers.length;
    if (id === 'chat') return unreadChat;
    if (id === 'comments') return summary.openCommentCount;
    return 0;
  };

  return (
    <SectionedDialog
      open={hubOpen}
      onClose={closeHub}
      size="large"
      labelledBy={titleId}
      className="collab-hub__dialog max-w-3xl"
    >
      <DialogHeader
        id={titleId}
        title={
          <span className="inline-flex items-center gap-2">
            <span>Collaboration Hub</span>
            {summary.isCollaborating && summary.room ? (
              <span className="collab-hub__tag">
                <span className="size-2 rounded-full bg-good" aria-hidden />
                {summary.room}
              </span>
            ) : null}
          </span>
        }
        description={
          surface?.title
            ? `Active on ${surface.title}`
            : 'Unified workspace sharing, live people, chat, comments, and tools (⌘⇧L)'
        }
        onClose={closeHub}
      />

      <div className="collab-hub__layout">
        <nav className="collab-hub__nav" role="tablist" aria-label="Collaboration sections">
          {HUB_SECTIONS.map(({ id, label, Icon }, idx) => {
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
                    nextIdx = (idx + 1) % HUB_SECTIONS.length;
                  } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
                    nextIdx = (idx - 1 + HUB_SECTIONS.length) % HUB_SECTIONS.length;
                  } else if (e.key === 'Home') {
                    nextIdx = 0;
                  } else if (e.key === 'End') {
                    nextIdx = HUB_SECTIONS.length - 1;
                  }
                  if (nextIdx === null) return;
                  e.preventDefault();
                  const nextTab = HUB_SECTIONS[nextIdx]!.id;
                  setHubTab(nextTab);
                  document.getElementById(`${titleId}-tab-${nextTab}`)?.focus();
                }}
              >
                <Icon size={14} aria-hidden />
                <span>{label}</span>
                {count > 0 ? <span className="collab-hub__nav-badge">{count}</span> : null}
              </button>
            );
          })}
        </nav>

        <div
          id={`${titleId}-panel-${hubTab}`}
          aria-labelledby={`${titleId}-tab-${hubTab}`}
          className="collab-hub__main"
          role="tabpanel"
        >
          {hubTab === 'room' ? <RoomShareTab onCloseHub={closeHub} /> : null}
          {hubTab === 'people' ? <PeopleAccessTab onCloseHub={closeHub} /> : null}
          {hubTab === 'chat' ? <ChatFeedTab /> : null}
          {hubTab === 'comments' ? <CommentsTab /> : null}
          {hubTab === 'tools' ? <ToolkitBoardsTab onCloseHub={closeHub} /> : null}
        </div>
      </div>
    </SectionedDialog>
  );
}
