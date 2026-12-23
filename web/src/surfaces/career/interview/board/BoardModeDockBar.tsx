import { useRef, type RefObject } from 'react';
import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import type { BoardModeDefinition, DockTabSpec } from './boardModeRegistry';
import { useChromeMenu } from './IdeaBoardInfoPopover';
import { MenuItem, menuKeyDown } from './IdeaNodeActionMenu';

export interface DockTabCluster {
  id: string;
  label: string;
  tabIds: readonly string[];
}

export interface BoardModeDockBarProps {
  mode: BoardModeDefinition;
  tabs: readonly DockTabSpec[];
  activeTab: DockTabSpec | undefined;
  activeTabId: string;
  clusters: readonly DockTabCluster[];
  minimized: boolean;
  hasModeSwitcher: boolean;
  modeMenuOpen: boolean;
  panelsMenuOpen: boolean;
  barRef: RefObject<HTMLDivElement | null>;
  modeButtonRef: RefObject<HTMLButtonElement | null>;
  onToggleModeMenu: () => void;
  onSetPanelsMenuOpen: (next: boolean | ((open: boolean) => boolean)) => void;
  onSelectTab: (tabId: string) => void;
  onSetCollapsed: (collapsed: boolean) => void;
}

export function BoardModeDockBar({
  mode,
  tabs,
  activeTab,
  activeTabId,
  clusters,
  minimized,
  hasModeSwitcher,
  modeMenuOpen,
  panelsMenuOpen,
  barRef,
  modeButtonRef,
  onToggleModeMenu,
  onSetPanelsMenuOpen,
  onSelectTab,
  onSetCollapsed,
}: BoardModeDockBarProps) {
  const panelsButtonRef = useRef<HTMLButtonElement>(null);
  const panelsMenuRef = useRef<HTMLDivElement>(null);
  const closePanelsMenu = useChromeMenu(
    panelsMenuOpen,
    () => onSetPanelsMenuOpen(false),
    panelsMenuRef,
    panelsButtonRef,
  );

  return (
    <>
      {/* Compact bottom bar with a grouped panel picker. */}
      <div ref={barRef} className="pinned-dock__console-bar">
        {/* Mode pill: switches mode when the host can, else names it. */}
        <button
          tabIndex={0}
          ref={modeButtonRef}
          type="button"
          onClick={() => {
            onSetPanelsMenuOpen(false);
            if (hasModeSwitcher) onToggleModeMenu();
          }}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-surface-2/70 text-text border border-border/60 transition-colors',
            hasModeSwitcher
              ? 'cursor-pointer hover:bg-surface-3/80 hover:border-accent/40'
              : 'cursor-default',
          )}
          title={hasModeSwitcher ? 'Switch board mode' : undefined}
          aria-expanded={hasModeSwitcher ? modeMenuOpen : undefined}
          aria-haspopup={hasModeSwitcher ? 'menu' : undefined}
        >
          <mode.icon size={13} className="text-accent" />
          <span>{mode.label}</span>
          {hasModeSwitcher ? (
            <ChevronUpIcon
              size={11}
              className={cn('text-text-muted transition-transform', modeMenuOpen && 'rotate-180')}
            />
          ) : null}
        </button>

        {activeTab ? (
          <button
            tabIndex={0}
            ref={panelsButtonRef}
            type="button"
            className="pinned-dock__panel-picker"
            aria-label={
              tabs.length === 1
                ? `${minimized ? 'Open' : 'Close'} ${activeTab.label}`
                : `Choose ${mode.label} panel; current ${activeTab.label}`
            }
            aria-haspopup={tabs.length > 1 ? 'menu' : undefined}
            aria-expanded={tabs.length > 1 ? panelsMenuOpen : !minimized}
            onClick={() => {
              if (modeMenuOpen) onToggleModeMenu();
              if (tabs.length === 1) onSetCollapsed(!minimized);
              else onSetPanelsMenuOpen((open) => !open);
            }}
          >
            <activeTab.icon size={13} className="text-accent" />
            <span>{activeTab.label}</span>
            {tabs.length > 1 ? <ChevronUpIcon size={11} className="text-text-3" /> : null}
          </button>
        ) : null}

        {/* Quick minimize / close toggle */}
        {tabs.length > 1 ? (
          <button
            tabIndex={0}
            type="button"
            className="pinned-dock__icon-btn ml-1"
            onClick={() => onSetCollapsed(!minimized)}
            aria-label={minimized ? 'Expand dock' : 'Collapse dock'}
            title={minimized ? 'Expand' : 'Collapse'}
          >
            {minimized ? <ChevronUpIcon size={14} /> : <ChevronDownIcon size={14} />}
          </button>
        ) : null}
      </div>
      {tabs.length > 1 && panelsMenuOpen ? (
        <div
          ref={panelsMenuRef}
          role="menu"
          aria-label={`${mode.label} panels`}
          className="idea-menu pinned-dock__panels-menu"
          onKeyDown={(event) => {
            menuKeyDown(event);
            event.stopPropagation();
          }}
          onPointerDown={(event) => event.stopPropagation()}
        >
          {clusters.map((cluster) => {
            const clusterTabs = tabs.filter((tab) => cluster.tabIds.includes(tab.id));
            if (!clusterTabs.length) return null;
            return (
              <div key={cluster.id} role="group" aria-label={cluster.label}>
                <div className="idea-menu__heading">{cluster.label}</div>
                {clusterTabs.map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <MenuItem
                      key={tab.id}
                      icon={<Icon size={14} />}
                      label={tab.label}
                      checked={tab.id === activeTabId}
                      onSelect={() => {
                        closePanelsMenu();
                        onSelectTab(tab.id);
                        onSetCollapsed(false);
                      }}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
      ) : null}
    </>
  );
}
