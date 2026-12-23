import { useState } from 'react';
import { ArrowLeftIcon, PinIcon, PinOffIcon } from 'lucide-react';
import type { CollabToolkitPanelProps } from '@/store/collab';
import { useCollabBridgeStore } from '@/store/collab';
import {
  TOOLKIT_CATALOG,
  TOOLKIT_SECTIONS,
  TOOLKIT_SHARING_COPY,
  toolkitTool,
  type ToolkitToolId,
} from './toolkitCatalog';
import { TOOLKIT_TOOLS } from './toolkitRegistry';
import { ToolkitRoomScope } from './toolkitRoom';
import { ToolkitStoreScope, useToolkitStoreOptional } from './toolkitStore';
import { ToolkitToolView } from './ToolkitToolView';
import { requestToolPanel, useRailAvailable, useToolPin } from '../board/boardToolRail';
import { AdmissionRoster } from '../console/AdmissionRoster';
import { CollabOverviewPanel } from '../hub/CollabOverviewPanel';
import { CollabBoardsPanel } from '../hub/CollabBoardsPanel';
import { CollabSchedulingPanel } from '../hub/CollabSchedulingPanel';
import './toolkit.css';

export const AdmissionQueue = AdmissionRoster;
export const OverviewPanel = CollabOverviewPanel;
export const BoardsPanel = CollabBoardsPanel;
export const SchedulingPanel = CollabSchedulingPanel;

function PinToRailAction({ tool, onDone }: { tool: ToolkitToolId; onDone?: () => void }) {
  const railAvailable = useRailAvailable();
  const { pinned } = useToolPin(tool);
  if (!railAvailable) return null;
  return (
    <button
      tabIndex={0}
      type="button"
      className="collab-hub__btn-ghost"
      onClick={(event) => {
        event.stopPropagation();
        requestToolPanel(tool, { pin: !pinned });
        onDone?.();
      }}
      title={pinned ? 'Unpin or open on board rail' : 'Pin tool to board rail'}
    >
      {pinned ? <PinOffIcon size={13} aria-hidden /> : <PinIcon size={13} aria-hidden />}
      {pinned ? 'On rail' : 'Pin to rail'}
    </button>
  );
}

function CollabToolkitHubPanelInner({ onCloseHub }: CollabToolkitPanelProps) {
  const [selectedTool, setSelectedTool] = useState<ToolkitToolId | null>(null);
  const surfaceKind = useCollabBridgeStore((s) => s.surface?.surface);
  const railAvailable = useRailAvailable();
  const activeConfig = selectedTool ? toolkitTool(selectedTool) : undefined;

  if (activeConfig) {
    const ActiveIcon = activeConfig.icon;
    return (
      <div className="collab-hub__toolkit-active">
        <div className="collab-hub__toolkit-bar">
          <button
            tabIndex={0}
            type="button"
            className="collab-hub__btn-ghost"
            onClick={() => setSelectedTool(null)}
          >
            <ArrowLeftIcon size={14} aria-hidden /> All tools
          </button>
          <span className="collab-hub__toolkit-title">
            <ActiveIcon size={14} aria-hidden style={{ color: activeConfig.accent }} />
            <span>{activeConfig.title}</span>
            <span className="collab-hub__tag">{TOOLKIT_SHARING_COPY[activeConfig.shared]}</span>
          </span>
          {railAvailable && (surfaceKind === 'interview' || surfaceKind === 'study-board') ? (
            <PinToRailAction tool={activeConfig.id} onDone={onCloseHub} />
          ) : null}
        </div>
        <div className="collab-hub__toolkit-body">
          <ToolkitToolView tool={activeConfig.id} active embedded />
        </div>
      </div>
    );
  }

  return (
    <div className="collab-hub__toolkit-grid-wrap">
      {TOOLKIT_SECTIONS.map((section) => {
        const items = section.tools
          .map((id) => TOOLKIT_CATALOG.find((t) => t.id === id))
          .filter((t): t is (typeof TOOLKIT_CATALOG)[number] => Boolean(t));
        return (
          <div key={section.id} className="collab-hub__toolkit-section">
            <div className="collab-hub__section-head">
              <div>
                <h4 className="collab-hub__section-title">{section.title}</h4>
                <p className="collab-hub__section-sub">{section.blurb}</p>
              </div>
            </div>
            <div className="collab-hub__toolkit-cards">
              {items.map((tool) => {
                const Icon = tool.icon;
                return (
                  <div
                    key={tool.id}
                    className="collab-hub__tool-card"
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedTool(tool.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedTool(tool.id);
                      }
                    }}
                  >
                    <div className="collab-hub__tool-card-top">
                      <span
                        className="collab-hub__tool-icon"
                        style={{ color: tool.accent, background: `${tool.accent}18` }}
                      >
                        <Icon size={15} aria-hidden />
                      </span>
                      <div className="collab-hub__tool-meta">
                        <span className="collab-hub__tool-name">{tool.title}</span>
                        <span className="collab-hub__tag">{TOOLKIT_SHARING_COPY[tool.shared]}</span>
                      </div>
                    </div>
                    <p className="collab-hub__tool-desc">{tool.description}</p>
                    {railAvailable ? (
                      <div className="collab-hub__tool-actions">
                        <PinToRailAction tool={tool.id} />
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Interactive Session Toolkit panel embedded lazily inside Collaboration Hub.
 * Reuses the board's existing `ToolkitRoomScope` + `ToolkitStoreScope` when mounted,
 * or creates a scoped toolkit store on any non-board page.
 */
export default function CollabToolkitHubPanel(props: CollabToolkitPanelProps) {
  const existingStore = useToolkitStoreOptional();
  if (existingStore) {
    return <CollabToolkitHubPanelInner {...props} />;
  }
  return (
    <ToolkitRoomScope>
      <ToolkitStoreScope tools={TOOLKIT_TOOLS}>
        <CollabToolkitHubPanelInner {...props} />
      </ToolkitStoreScope>
    </ToolkitRoomScope>
  );
}
