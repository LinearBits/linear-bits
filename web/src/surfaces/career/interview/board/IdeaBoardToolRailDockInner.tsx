import { rovingKeyDown } from '@/lib/utils/rovingFocus';
import type {
  CSSProperties,
  ComponentType,
  KeyboardEvent as ReactKeyboardEvent,
  RefObject,
} from 'react';
import { PanelRightCloseIcon, PinIcon, PlusIcon } from 'lucide-react';
import type * as Y from 'yjs';
import { Tooltip } from '@linearbits/design/components';
import { toolkitTool, type ToolkitToolConfig, type ToolkitToolId } from '../toolkit/toolkitCatalog';
import type { useToolkitStoreOptional } from '../toolkit/toolkitStore';
import type { ToolkitSession } from '../toolkit/useToolkitSession';
import { openToolPanel, toggleToolPanel } from './boardToolRail';
import {
  BoardDockInfoTab,
  BoardDockLayersTab,
  BoardDockLiveTab,
  BoardDockViewTab,
  type IdeaBoardDockExtras,
} from './IdeaBoardDockTabs';
import { BoardDockToolsLauncher } from './IdeaBoardDockToolsLauncher';
import { RailButton } from './IdeaBoardToolRailParts';
import { ToolPanel } from './IdeaBoardToolPanel';
import { slotOf } from './useIdeaBoardToolRailState';

export type DockTab = 'tools' | 'view' | 'layers' | 'live' | 'info';

export interface DockTabDef {
  id: DockTab;
  label: string;
  icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean }>;
}

const stopCanvas = (event: { stopPropagation: () => void }) => event.stopPropagation();

interface IdeaBoardToolRailDockInnerProps {
  dockTabs: readonly DockTabDef[];
  activeTab: DockTab;
  setActiveTab: (tab: DockTab) => void;
  peeking: boolean;
  onPinFromPeek: () => void;
  onCollapseDock: () => void;
  railRef: RefObject<HTMLDivElement | null>;
  order: readonly ToolkitToolId[];
  store: NonNullable<ReturnType<typeof useToolkitStoreOptional>>;
  open: ToolkitToolId | null;
  personalPins: readonly ToolkitToolId[];
  rawPersonalPins: readonly ToolkitToolId[];
  sharedPins: readonly ToolkitToolId[];
  hiddenTools: ReadonlySet<string>;
  unread: ReadonlySet<ToolkitToolId>;
  spotlit: ToolkitToolId | null;
  picking: DOMRect | null;
  setPicking: (updater: (value: DOMRect | null) => DOMRect | null) => void;
  onRailMenu: (tool: ToolkitToolId, x: number, y: number) => void;
  onKeyNav: (event: ReactKeyboardEvent<HTMLButtonElement>) => void;
  hasOpenTool: boolean;
  openTool: ToolkitToolConfig | undefined;
  session: ToolkitSession;
  doc: Y.Doc | null;
  shared: boolean;
  canEdit: boolean;
  facilitator: boolean;
  advertised: string | null;
  closeTool: () => void;
  togglePin: (tool: ToolkitToolId) => void;
  toggleShared: (tool: ToolkitToolId) => void;
  showEveryone: (tool: ToolkitToolId) => void;
  onOpenFull: (tool: ToolkitToolId) => void;
  dropResults: (tool: ToolkitToolConfig) => void;
  dragResults: (tool: ToolkitToolConfig, data: DataTransfer) => boolean;
  start: () => void;
  resolvedDockExtras: IdeaBoardDockExtras | undefined;
}

export function IdeaBoardToolRailDockInner({
  dockTabs,
  activeTab,
  setActiveTab,
  peeking,
  onPinFromPeek,
  onCollapseDock,
  railRef,
  order,
  store,
  open,
  personalPins,
  rawPersonalPins,
  sharedPins,
  hiddenTools,
  unread,
  spotlit,
  picking,
  setPicking,
  onRailMenu,
  onKeyNav,
  hasOpenTool,
  openTool,
  session,
  doc,
  shared,
  canEdit,
  facilitator,
  advertised,
  closeTool,
  togglePin,
  toggleShared,
  showEveryone,
  onOpenFull,
  dropResults,
  dragResults,
  start,
  resolvedDockExtras,
}: IdeaBoardToolRailDockInnerProps) {
  return (
    <div
      className="idea-board-edge-dock__inner"
      onContextMenu={stopCanvas}
      onDoubleClick={stopCanvas}
    >
      <header className="idea-board-edge-dock__head">
        <div
          role="tablist"
          aria-label="Board dock tabs"
          onKeyDown={(event) => rovingKeyDown(event, '[role="tab"]', { orientation: 'horizontal' })}
          className="canvas-edge-dock__tabs"
        >
          {dockTabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                tabIndex={activeTab === tab.id ? 0 : -1}
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className="canvas-edge-dock__tab"
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon size={12} aria-hidden />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
        <Tooltip label={peeking ? 'Pin dock open' : 'Collapse dock'} side="left">
          <button
            tabIndex={0}
            type="button"
            className="idea-board-edge-dock__pin"
            aria-label={peeking ? 'Pin dock open' : 'Collapse dock'}
            onClick={peeking ? onPinFromPeek : onCollapseDock}
          >
            {peeking ? (
              <PinIcon size={14} aria-hidden />
            ) : (
              <PanelRightCloseIcon size={14} aria-hidden />
            )}
          </button>
        </Tooltip>
      </header>

      {activeTab === 'tools' ? (
        <div className="idea-board-edge-dock__tools">
          <div
            ref={railRef}
            className="idea-tool-rail idea-tool-rail--inline"
            data-empty={order.length === 0 || undefined}
            role="toolbar"
            aria-orientation="horizontal"
            aria-label="Pinned tools"
            onContextMenu={stopCanvas}
            onDoubleClick={stopCanvas}
          >
            {order.length === 0 ? (
              <span className="idea-tool-rail__empty-hint">Pinned tools</span>
            ) : (
              order.map((id) => {
                const tool = toolkitTool(id);
                if (!tool) return null;
                return (
                  <RailButton
                    key={id}
                    tool={tool}
                    slotState={store.states[slotOf(id)]}
                    hasStore
                    open={open === id}
                    pinned={rawPersonalPins.includes(id) || sharedPins.includes(id)}
                    sharedPin={sharedPins.includes(id)}
                    unread={unread.has(id)}
                    spotlit={spotlit === id}
                    peek={false}
                    onToggle={toggleToolPanel}
                    onMenu={onRailMenu}
                    onKeyNav={onKeyNav}
                  />
                );
              })
            )}
            <Tooltip label="Pin a tool" side="bottom" disabled={!!picking}>
              <button
                tabIndex={0}
                type="button"
                className="idea-tool-rail__add"
                aria-label="Pin a tool"
                aria-haspopup="dialog"
                aria-expanded={!!picking}
                onClick={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  setPicking((value) => (value ? null : rect));
                }}
                onKeyDown={onKeyNav}
              >
                <PlusIcon size={15} aria-hidden />
              </button>
            </Tooltip>
          </div>

          {hasOpenTool && openTool ? (
            <div
              className="idea-tool-panel idea-tool-panel--docked"
              role="region"
              aria-label={`${openTool.title} panel`}
              data-tool={openTool.id}
              style={{ ['--tool-accent' as string]: openTool.accent } as CSSProperties}
            >
              <ToolPanel
                tool={openTool}
                room={store.room}
                session={session}
                personalPin={rawPersonalPins.includes(openTool.id)}
                sharedPin={sharedPins.includes(openTool.id)}
                shared={shared && !!doc && canEdit}
                facilitator={facilitator}
                advertised={advertised}
                onClose={closeTool}
                onTogglePin={() => togglePin(openTool.id)}
                onToggleShared={() => toggleShared(openTool.id)}
                onShowEveryone={() => showEveryone(openTool.id)}
                onOpenFull={() => onOpenFull(openTool.id)}
                onDropResults={() => dropResults(openTool)}
                onDragResults={(data) => dragResults(openTool, data)}
                onStart={start}
              />
            </div>
          ) : (
            <div className="idea-board-edge-dock__scroll ws-scroll">
              <BoardDockToolsLauncher
                personalPins={personalPins}
                sharedPins={sharedPins}
                hiddenTools={hiddenTools}
                onOpenTool={(tool) => openToolPanel(tool)}
                onTogglePin={togglePin}
              />
            </div>
          )}
        </div>
      ) : null}

      {activeTab === 'view' && resolvedDockExtras ? (
        <div className="idea-board-edge-dock__scroll ws-scroll">
          <BoardDockViewTab extras={resolvedDockExtras} />
        </div>
      ) : null}

      {activeTab === 'layers' && resolvedDockExtras ? (
        <div className="idea-board-edge-dock__scroll ws-scroll">
          <BoardDockLayersTab extras={resolvedDockExtras} />
        </div>
      ) : null}

      {activeTab === 'live' && resolvedDockExtras ? (
        <div className="idea-board-edge-dock__scroll ws-scroll">
          <BoardDockLiveTab extras={resolvedDockExtras} />
        </div>
      ) : null}

      {activeTab === 'info' && resolvedDockExtras ? (
        <div className="idea-board-edge-dock__scroll ws-scroll">
          <BoardDockInfoTab extras={resolvedDockExtras} />
        </div>
      ) : null}
    </div>
  );
}
