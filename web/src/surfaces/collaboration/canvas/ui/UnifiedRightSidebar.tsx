import { useCallback, useEffect, useMemo, type ReactNode } from 'react';
import {
  Eye,
  GraduationCap,
  Play,
  PanelRight,
  PanelRightClose,
  Activity,
  Paintbrush,
  Sliders,
  SlidersHorizontal,
  MoreHorizontal,
  Users,
} from 'lucide-react';
import {
  useWorkspaceAppearance,
  useWorkspaceCanvasHud,
  useWorkspaceChrome,
  useWorkspaceNavigation,
  type RightSidebarTab,
} from '@/store/workspace';
import type { CanvasMode } from '../../../../core';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import {
  CollapsedRailButton,
  SIDEBAR_W,
  SIDEBAR_WIDE_W,
  SIDEBAR_RAIL_W,
  SidebarSection,
  SidebarTabBar,
  MobileDrawer,
  SECTION_MAX,
} from '../../../../shell/SidebarShell';
import { CHROME_BTN_MD } from '../../../../shell/chromeMetrics';
import { useCanvasStatic, useCanvasFrame } from '../CanvasContext';
import { CanvasActionsBody, CanvasPropsBody, PanelsBody } from './canvasChromeBodies';
import { TransportBar } from './TransportBar';
import { NodePropertiesBody, useHasSelectedPanel } from './NodePropertiesBody';
import { panelAccent } from '@/core/panelAccent';
import { nodeIcon } from '@/components/shared/nodeui/panelIcons';
import { Chip, RADIUS_CTRL } from '@/components/shared/nodeui';
import { chromeText } from '../../../../shell/chromeUi';
import { sidePanelTabs } from '../layout/layout';
import { widgetsForTab } from '../widgets/registry';
import { WidgetSection } from '../widgets/WidgetSection';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab';

const MODES: { id: CanvasMode; label: string; icon: ReactNode }[] = [
  { id: 'visualize', label: 'Visualize', icon: <Eye className="h-3 w-3" /> },
  { id: 'learn', label: 'Learn', icon: <GraduationCap className="h-3 w-3" /> },
];

const TAB_LABELS: Record<RightSidebarTab, string> = {
  analysis: 'Analysis',
  canvas: 'Canvas',
  selection: 'Selection',
  collab: 'Collaborate',
  more: 'More',
};

// The widget registry is a static array, so each tab's filtered, sorted list is built once.
const ANALYSIS_TAB_WIDGETS = widgetsForTab('analysis');
const COLLAB_TAB_WIDGETS = widgetsForTab('collab');
const MORE_TAB_WIDGETS = widgetsForTab('more');

/** The sidebar's only frame reader: a playback tick re-renders this chip, not the sidebar. */
function StepChip() {
  const { frames, player } = useCanvasFrame();
  return (
    <Chip
      tone="accent"
      mono
      className={cn('right-sidebar-panel__step !px-1 !py-px', chromeText.xs)}
    >
      {frames.length ? `${player.index + 1} / ${frames.length}` : '0'}
    </Chip>
  );
}

function PluginTabSectionBody({ tabId }: { tabId: string }) {
  const { plugin } = useCanvasStatic();
  const { theme, density } = useWorkspaceAppearance();
  const { mode } = useWorkspaceNavigation();
  const tab = sidePanelTabs(plugin, mode).find((t) => t.id === tabId);
  if (!tab) return null;
  const Panel = tab.Panel;
  const isPractice = tab.mode === 'practice' || tab.mode === 'learn';

  return (
    <div className={cn('plugin-panel px-[var(--hpad)]', isPractice && 'practice')}>
      <Panel theme={theme} density={density === 'ultra' ? 'compact' : density} />
    </div>
  );
}

function RightCollapsedRail({
  onExpand,
  onOpenTab,
  pluginTabs,
  onOpenPluginTab,
  pluginActiveId,
  selectionActive,
  collabActive,
  showTransport,
  layout = 'column',
}: {
  onExpand: () => void;
  onOpenTab: (tab: RightSidebarTab) => void;
  pluginTabs: { id: string; label: string }[];
  onOpenPluginTab: (tabId: string) => void;
  pluginActiveId: string | null;
  selectionActive: boolean;
  collabActive: boolean;
  showTransport: boolean;
  layout?: 'column' | 'row';
}) {
  const btn = `grid ${CHROME_BTN_MD} place-items-center text-ink3 transition-colors hover:bg-panel2 hover:text-ink ${RADIUS_CTRL}`;

  return (
    <div
      className={cn(
        'unified-right-sidebar right-sidebar-rail flex shrink-0 items-center gap-px bg-panel',
        layout === 'row' ? 'h-8 flex-row px-0.5' : 'h-full flex-col border-l border-edge py-1',
      )}
      style={layout === 'row' ? undefined : { width: SIDEBAR_RAIL_W }}
    >
      <Tooltip label="Expand sidebar (Cmd+])" side="left">
        <button
          type="button"
          onClick={onExpand}
          aria-label="Expand sidebar"
          className={cn(btn, 'active:scale-95')}
        >
          <PanelRight className="h-3 w-3" />
        </button>
      </Tooltip>
      <CollapsedRailButton
        title="Analysis"
        ariaLabel="Open analysis"
        onClick={() => onOpenTab('analysis')}
      >
        <Activity className="h-3 w-3" style={{ color: panelAccent('replay') }} />
      </CollapsedRailButton>
      <CollapsedRailButton
        title="Canvas"
        ariaLabel="Open canvas settings"
        onClick={() => onOpenTab('canvas')}
      >
        <Sliders className="h-3 w-3" />
      </CollapsedRailButton>
      {!showTransport && (
        <CollapsedRailButton
          title="Transport"
          ariaLabel="Open transport"
          onClick={() => onOpenTab('canvas')}
        >
          <Play className="h-3 w-3" />
        </CollapsedRailButton>
      )}
      <CollapsedRailButton
        title="Selection"
        ariaLabel="Open selection properties"
        onClick={() => onOpenTab('selection')}
        active={selectionActive}
      >
        <Paintbrush className="h-3 w-3" />
      </CollapsedRailButton>
      <CollapsedRailButton
        title="Collaborate"
        ariaLabel="Open collaboration"
        onClick={() => onOpenTab('collab')}
        active={collabActive}
      >
        <Users className={cn('h-3 w-3', collabActive && 'text-good')} />
      </CollapsedRailButton>
      {pluginTabs.map((t) => (
        <CollapsedRailButton
          key={t.id}
          title={t.label}
          ariaLabel={`Open ${t.label}`}
          onClick={() => onOpenPluginTab(t.id)}
          active={pluginActiveId === t.id}
        >
          <span className="grid h-3 w-3 place-items-center">{nodeIcon(t.id)}</span>
        </CollapsedRailButton>
      ))}
      <CollapsedRailButton
        title="More"
        ariaLabel="Open more settings"
        onClick={() => onOpenTab('more')}
      >
        <MoreHorizontal className="h-3 w-3" />
      </CollapsedRailButton>
    </div>
  );
}

const STORAGE_TAB_KEY = 'linear_right_sidebar_tab';

/**
 * Docked right sidebar. The Analysis, Collaborate and More tabs are assembled
 * from the widget registry (see ./widgets) so features plug in without touching
 * this file; the Canvas and Selection tabs stay bespoke.
 */
export function UnifiedRightSidebar({
  part = 'all',
}: {
  /** `rail` is the icon strip. `panel` is the open drawer. `all` is the docked sidebar. */
  part?: 'all' | 'rail' | 'panel';
} = {}) {
  const {
    rightOpen,
    setRightOpen,
    rightTab,
    setRightTab,
    present,
    sidePanelTab,
    setSidePanelTab,
    setRightWide,
    isMobile,
  } = useWorkspaceChrome();
  const canvasHud = useWorkspaceCanvasHud();
  const { mode, setMode, enterCanvas, setProblemFocused } = useWorkspaceNavigation();
  const { tweaks } = useWorkspaceAppearance();
  const { plugin } = useCanvasStatic();
  const collab = useCanvasCollabOptional();
  const collabActive = collab?.isCollaborating ?? false;
  const showGlobalTransport = present || (mode === 'visualize' && tweaks.controls);

  const pluginTabs = useMemo(() => sidePanelTabs(plugin, mode), [plugin, mode]);
  const hasPlugin = pluginTabs.length > 0;
  const pluginActiveId =
    sidePanelTab && pluginTabs.some((t) => t.id === sidePanelTab) ? sidePanelTab : null;
  const selectionActive = useHasSelectedPanel();

  // Restore saved right-sidebar tab on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_TAB_KEY) as RightSidebarTab | null;
      if (saved && ['analysis', 'canvas', 'selection', 'collab', 'more'].includes(saved)) {
        setRightTab(saved);
      }
    } catch {
      // Storage unavailable
    }
  }, [setRightTab]);

  const handleTabChange = useCallback(
    (tab: RightSidebarTab) => {
      setRightTab(tab);
      try {
        localStorage.setItem(STORAGE_TAB_KEY, tab);
      } catch {
        // Storage unavailable
      }
    },
    [setRightTab],
  );

  // Keyboard shortcut Cmd+] / Ctrl+] to toggle sidebar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ']') {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
        ) {
          return;
        }
        e.preventDefault();
        setRightOpen(!rightOpen);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [rightOpen, setRightOpen]);

  const switchMode = useCallback(
    (m: CanvasMode) => {
      if (m === 'visualize') enterCanvas();
      else if (m === 'learn') {
        setMode('learn');
        setProblemFocused(true);
      } else setMode(m);
    },
    [enterCanvas, setMode, setProblemFocused],
  );

  const anyPluginOpen = pluginTabs.some((t) => sidePanelTab === t.id);
  const wide = rightTab === 'analysis' && anyPluginOpen && hasPlugin;

  useEffect(() => {
    setRightWide(wide);
  }, [wide, setRightWide]);

  useEffect(() => {
    if (sidePanelTab && hasPlugin) {
      setRightOpen(true);
      setRightTab('analysis');
    }
  }, [sidePanelTab, hasPlugin, setRightOpen, setRightTab]);

  const expand = (tab: RightSidebarTab = 'analysis', pluginTabId?: string) => {
    setRightOpen(true);
    handleTabChange(tab);
    if (pluginTabId) setSidePanelTab(pluginTabId);
  };

  const openPluginTab = (tabId: string) => expand('analysis', tabId);

  const sidebarTabs = useMemo(
    () =>
      [
        { id: 'analysis' as const, label: 'Analysis', icon: <Activity className="h-3 w-3" /> },
        { id: 'canvas' as const, label: 'Canvas', icon: <Sliders className="h-3 w-3" /> },
        { id: 'selection' as const, label: 'Selection', icon: <Paintbrush className="h-3 w-3" /> },
        {
          id: 'collab' as const,
          label: 'Collab',
          icon: <Users className={cn('h-3 w-3', collabActive && 'text-good')} />,
        },
        { id: 'more' as const, label: 'More', icon: <MoreHorizontal className="h-3 w-3" /> },
      ] satisfies { id: RightSidebarTab; label: string; icon: ReactNode }[],
    [collabActive],
  );

  if (!canvasHud) return null;

  if (part === 'panel' && !rightOpen) return null;

  if (!rightOpen || part === 'rail') {
    return (
      <RightCollapsedRail
        onExpand={() => expand()}
        onOpenTab={(tab) => expand(tab)}
        pluginTabs={pluginTabs}
        onOpenPluginTab={openPluginTab}
        pluginActiveId={pluginActiveId}
        selectionActive={selectionActive}
        collabActive={collabActive}
        showTransport={showGlobalTransport}
        layout={part === 'rail' ? 'row' : 'column'}
      />
    );
  }

  const panel = (
    <div
      className={cn(
        'unified-right-sidebar right-sidebar-panel flex h-full flex-col overflow-clip bg-panel text-ink',
        isMobile ? 'w-full' : 'shrink-0 border-l border-edge',
      )}
      style={isMobile ? undefined : { width: wide ? SIDEBAR_WIDE_W : SIDEBAR_W }}
    >
      <header className="right-sidebar-panel__header flex shrink-0 items-center gap-[var(--gap)] border-b border-edge px-[var(--hpad)] py-[var(--gap)]">
        <span
          className={cn(
            'right-sidebar-panel__title min-w-0 flex-1 truncate font-semibold leading-tight text-ink',
            chromeText.xs,
          )}
        >
          {TAB_LABELS[rightTab]}
        </span>
        <StepChip />
        <div className="right-sidebar-panel__modes hidden min-w-0 flex-1 items-center justify-end gap-0.5 sm:flex [&_svg]:size-3">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={mode === m.id}
              onClick={() => switchMode(m.id)}
              className={cn(
                chromeText.xs,
                `right-sidebar-panel__mode flex min-h-[var(--row)] items-center justify-center gap-0.5 px-1 py-0 font-medium transition-colors ${RADIUS_CTRL}`,
                mode === m.id
                  ? 'right-sidebar-panel__mode--active bg-accent text-[var(--accent-contrast)] shadow-sm'
                  : 'text-ink2 hover:bg-panel2 hover:text-ink',
              )}
            >
              {m.icon}
              <span className="truncate">{m.label}</span>
            </button>
          ))}
        </div>
        <Tooltip label="Collapse sidebar (Cmd+])">
          <button
            type="button"
            onClick={() => setRightOpen(false)}
            aria-label="Collapse sidebar"
            className={cn(
              'right-sidebar-panel__collapse grid shrink-0 place-items-center text-ink3 transition-all active:scale-95 hover:bg-panel2 hover:text-ink',
              CHROME_BTN_MD,
              RADIUS_CTRL,
            )}
          >
            <PanelRightClose className="h-2.5 w-2.5" />
          </button>
        </Tooltip>
      </header>

      <SidebarTabBar tabs={sidebarTabs} active={rightTab} onTab={handleTabChange} />

      <div
        className={cn(
          'right-sidebar-panel__body ws-scroll min-h-0 flex-1 overflow-y-auto py-1',
          chromeText.sm,
        )}
      >
        {rightTab === 'analysis' && (
          <div className="right-sidebar-panel__stack flex flex-col">
            {ANALYSIS_TAB_WIDGETS.map((w) => (
              <WidgetSection key={w.id} widget={w} />
            ))}

            {pluginTabs.map((t) => {
              const open = sidePanelTab === t.id;
              return (
                <SidebarSection
                  key={t.id}
                  icon={<span className="grid h-3 w-3 place-items-center">{nodeIcon(t.id)}</span>}
                  title={t.label}
                  open={open}
                  onToggle={() => setSidePanelTab(sidePanelTab === t.id ? null : t.id)}
                  maxHeightClass={SECTION_MAX.plugin}
                >
                  {open && <PluginTabSectionBody tabId={t.id} />}
                </SidebarSection>
              );
            })}
          </div>
        )}

        {rightTab === 'canvas' && canvasHud && (
          <div className="right-sidebar-panel__canvas-tab flex flex-col gap-2 px-[var(--hpad)]">
            {!showGlobalTransport && (
              <section>
                <p className={cn('mb-[var(--gap)] font-medium text-ink2', chromeText.xs)}>
                  Transport
                </p>
                <TransportBar compact />
              </section>
            )}
            <section>
              <p
                className={cn(
                  'mb-[var(--gap)] flex items-center gap-[var(--gap)] font-medium text-ink2',
                  chromeText.xs,
                )}
              >
                <Sliders className="h-3 w-3" />
                Properties
              </p>
              <CanvasPropsBody hud={canvasHud} compact />
            </section>
            <section>
              <p className={cn('mb-[var(--gap)] font-medium text-ink2', chromeText.xs)}>Actions</p>
              <CanvasActionsBody />
            </section>
            <section>
              <p
                className={cn(
                  'mb-[var(--gap)] flex items-center gap-[var(--gap)] font-medium text-ink2',
                  chromeText.xs,
                )}
              >
                <SlidersHorizontal className="h-3 w-3" />
                Panels
              </p>
              <PanelsBody />
            </section>
          </div>
        )}

        {rightTab === 'selection' && <NodePropertiesBody />}

        {rightTab === 'collab' && (
          <div className="flex flex-col">
            {COLLAB_TAB_WIDGETS.map((w) => (
              <WidgetSection key={w.id} widget={w} />
            ))}
          </div>
        )}

        {rightTab === 'more' && (
          <div className="flex flex-col">
            {MORE_TAB_WIDGETS.map((w) => (
              <WidgetSection key={w.id} widget={w} />
            ))}

            <div className="flex gap-0.5 px-[var(--hpad)] pt-1 sm:hidden [&_svg]:size-3">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={mode === m.id}
                  onClick={() => switchMode(m.id)}
                  className={cn(
                    chromeText.sm,
                    `flex min-h-[var(--row)] flex-1 items-center justify-center gap-0.5 px-1 py-0 font-medium transition-colors ${RADIUS_CTRL}`,
                    mode === m.id
                      ? 'bg-accent text-[var(--accent-contrast)] shadow-sm'
                      : 'text-ink2 hover:bg-panel2 hover:text-ink',
                  )}
                >
                  {m.icon}
                  <span className="truncate">{m.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <MobileDrawer
        side="right"
        label={TAB_LABELS[rightTab]}
        width={wide ? 'min(86vw, 360px)' : 'min(86vw, 300px)'}
        onClose={() => setRightOpen(false)}
      >
        {panel}
      </MobileDrawer>
    );
  }
  return panel;
}
