import { rovingKeyDown } from '@/lib/utils/rovingFocus';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIcon,
  EyeIcon,
  GraduationCapIcon,
  InfoIcon,
  LayersIcon,
  PaintbrushIcon,
  PanelRightCloseIcon,
  PinIcon,
  PinOffIcon,
  RadioIcon,
  SlidersIcon,
  SlidersHorizontalIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import {
  CanvasEdgeDockPanel,
  CanvasEdgeTriggerPill,
  useDockResize,
  useHoverExpandDock,
} from '@/components/shared/canvasEdgeDock';
import {
  useWorkspaceAppearance,
  useWorkspaceCanvasHud,
  useWorkspaceChrome,
  useWorkspaceNavigation,
  type RightSidebarTab,
} from '@/store/workspace';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import type { CanvasMode } from '../../../../core';
import { cn } from '@/lib/utils/cn';
import {
  SIDEBAR_W,
  SIDEBAR_WIDE_W,
  SidebarSection,
  MobileDrawer,
  SECTION_MAX,
} from '../../../../shell/SidebarShell';
import { CHROME_BTN_MD } from '../../../../shell/chromeMetrics';
import { useCanvasStatic, useCanvasFrame } from '../CanvasContext';
import { CanvasActionsBody, CanvasPropsBody, PanelsBody } from './canvasChromeBodies';
import { HeaderDockToggle } from './HeaderDockToggle';
import { TransportBar } from './TransportBar';
import { NodePropertiesBody, useHasSelectedPanel } from './NodePropertiesBody';
import { RightSidebarLayersTab } from './RightSidebarLayersTab';
import { RightSidebarLiveTab } from './RightSidebarLiveTab';
import { RightSidebarShortcutsTab } from './RightSidebarShortcutsTab';
import { RightSidebarViewControls } from './RightSidebarViewControls';
import { nodeIcon } from '@/components/shared/nodeui/panelIcons';
import { Chip, RADIUS_CTRL } from '@/components/shared/nodeui';
import { chromeText } from '../../../../shell/chromeUi';
import { sidePanelTabs } from '../layout/layout';
import { widgetsForTab } from '../widgets/registry';
import { WidgetSection } from '../widgets/WidgetSection';

const MODES: { id: CanvasMode; label: string; icon: ReactNode }[] = [
  { id: 'visualize', label: 'Visualize', icon: <EyeIcon className="h-3 w-3" /> },
  { id: 'learn', label: 'Learn', icon: <GraduationCapIcon className="h-3 w-3" /> },
];

const TAB_LABELS: Record<RightSidebarTab, string> = {
  analysis: 'Tools',
  canvas: 'Canvas',
  selection: 'Inspect',
  layers: 'Layers',
  live: 'Live',
  more: 'Info',
};

const DOCK_MIN_W = 312;
const DOCK_DEFAULT_W = 344;
const DOCK_MAX_W = 480;
const VALID_TABS: readonly RightSidebarTab[] = [
  'analysis',
  'canvas',
  'selection',
  'layers',
  'live',
  'more',
];

const STORAGE_TAB_KEY = 'linear_right_sidebar_tab';
const STORAGE_WIDTH_KEY = 'linear_right_sidebar_width';
// The widget registry is a static array, so each tab's filtered, sorted list is built once.
const ANALYSIS_TAB_WIDGETS = widgetsForTab('analysis');
const MORE_TAB_WIDGETS = widgetsForTab('more');

function readSavedWidth(): number {
  try {
    const raw = Number(localStorage.getItem(STORAGE_WIDTH_KEY));
    if (Number.isFinite(raw) && raw >= DOCK_MIN_W && raw <= DOCK_MAX_W) return Math.round(raw);
  } catch {
    // Storage unavailable
  }
  return Math.max(DOCK_DEFAULT_W, SIDEBAR_W);
}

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

/**
 * Docked & hover-peek right sidebar for CanvasStage.
 *
 * Collapses to a single flush right-edge trigger pill showing live status,
 * selection hint, and open comment count. Hovering peeks the full tabbed
 * inspector open with zero layout shift; clicking or pressing Cmd+] pins it
 * docked so it reserves space beside the canvas.
 */
export function UnifiedRightSidebar({
  part = 'all',
  locked,
  onToggleLock,
}: {
  /** `rail` is the compact header toggle. `panel` is the edge pill + drawer. `all` is both. */
  part?: 'all' | 'rail' | 'panel';
  locked?: boolean | undefined;
  onToggleLock?: (() => void) | undefined;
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
  const showGlobalTransport = present || (mode === 'visualize' && tweaks.controls);

  const pluginTabs = useMemo(() => sidePanelTabs(plugin, mode), [plugin, mode]);
  const hasPlugin = pluginTabs.length > 0;
  const selectionActive = useHasSelectedPanel();
  const isLive = Boolean(collab?.isCollaborating);
  const openCommentCount = (collab?.comments ?? []).filter((c) => !c.resolved).length;

  const [dockWidth, setDockWidth] = useState<number>(readSavedWidth);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const panelId = useId();

  const { resizingRef, resizeHandleProps } = useDockResize({
    width: dockWidth,
    min: DOCK_MIN_W,
    max: DOCK_MAX_W,
    onWidthChange: setDockWidth,
    onWidthCommit: (next) => {
      try {
        localStorage.setItem(STORAGE_WIDTH_KEY, String(next));
      } catch {
        // Storage unavailable
      }
    },
  });

  const handleEscapePinned = useCallback(() => setRightOpen(false), [setRightOpen]);

  const hoverDock = useHoverExpandDock({
    pinned: rightOpen,
    setPinned: setRightOpen,
    triggerRef,
    panelRef,
    hoverEnabled: !isMobile && !present,
    busyRef: resizingRef,
    onEscapePinned: handleEscapePinned,
  });

  // Restore saved right-sidebar tab on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_TAB_KEY) as RightSidebarTab | null;
      if (saved && VALID_TABS.includes(saved)) {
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

  // Keyboard shortcut Cmd+] / Ctrl+] to toggle pinned sidebar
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

  const sidebarTabs = useMemo(
    () =>
      [
        { id: 'analysis' as const, label: 'Tools', icon: <ActivityIcon className="h-3 w-3" /> },
        { id: 'canvas' as const, label: 'Canvas', icon: <SlidersIcon className="h-3 w-3" /> },
        {
          id: 'selection' as const,
          label: 'Inspect',
          icon: <PaintbrushIcon className="h-3 w-3" />,
        },
        { id: 'layers' as const, label: 'Layers', icon: <LayersIcon className="h-3 w-3" /> },
        { id: 'live' as const, label: 'Live', icon: <RadioIcon className="h-3 w-3" /> },
        { id: 'more' as const, label: 'Info', icon: <InfoIcon className="h-3 w-3" /> },
      ] satisfies { id: RightSidebarTab; label: string; icon: ReactNode }[],
    [],
  );

  if (!canvasHud) return null;

  if (part === 'rail') {
    return <HeaderDockToggle open={rightOpen} onToggle={() => setRightOpen(!rightOpen)} />;
  }

  const effectiveWidth = wide ? Math.max(dockWidth, SIDEBAR_WIDE_W) : dockWidth;

  const panelBody = (
    <div className="unified-right-sidebar right-sidebar-panel flex h-full min-h-0 flex-col overflow-clip text-ink">
      <header className="right-sidebar-panel__header flex shrink-0 flex-wrap items-center gap-[var(--gap)] border-b border-border-default bg-surface-75 px-[var(--hpad)] py-[var(--gap)]">
        <span
          className={cn(
            'right-sidebar-panel__title min-w-0 flex-1 truncate font-semibold leading-tight text-ink',
            chromeText.xs,
          )}
        >
          {TAB_LABELS[rightTab]}
        </span>
        <StepChip />
        <div className="right-sidebar-panel__modes order-last hidden min-w-0 basis-full items-center gap-0.5 sm:flex [&_svg]:size-3">
          {MODES.map((m) => (
            <button
              tabIndex={0}
              key={m.id}
              type="button"
              aria-pressed={mode === m.id}
              onClick={() => switchMode(m.id)}
              className={cn(
                chromeText.xs,
                `right-sidebar-panel__mode flex min-h-[var(--row)] flex-1 items-center justify-center gap-0.5 px-1 py-0 font-medium transition-colors ${RADIUS_CTRL}`,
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
        {!isMobile ? (
          <Tooltip
            label={hoverDock.peeking ? 'Pin panel open (Cmd+])' : 'Collapse to edge button (Cmd+])'}
          >
            <button
              tabIndex={0}
              type="button"
              onClick={hoverDock.peeking ? hoverDock.pinFromPeek : () => setRightOpen(false)}
              aria-label={hoverDock.peeking ? 'Pin sidebar' : 'Collapse sidebar'}
              className={cn(
                'right-sidebar-panel__collapse grid shrink-0 place-items-center text-ink3 transition-all active:scale-95 hover:bg-panel2 hover:text-ink',
                CHROME_BTN_MD,
                RADIUS_CTRL,
                hoverDock.peeking && 'text-accent',
              )}
            >
              {hoverDock.peeking ? (
                <PinIcon className="h-3 w-3" />
              ) : (
                <PanelRightCloseIcon className="h-3 w-3" />
              )}
            </button>
          </Tooltip>
        ) : (
          <Tooltip label="Close sidebar">
            <button
              tabIndex={0}
              type="button"
              onClick={() => setRightOpen(false)}
              aria-label="Collapse sidebar"
              className={cn(
                'right-sidebar-panel__collapse grid shrink-0 place-items-center text-ink3 transition-all active:scale-95 hover:bg-panel2 hover:text-ink',
                CHROME_BTN_MD,
                RADIUS_CTRL,
              )}
            >
              <PinOffIcon className="h-3 w-3" />
            </button>
          </Tooltip>
        )}
      </header>

      <div
        role="tablist"
        aria-label="Canvas inspector tabs"
        onKeyDown={(event) => rovingKeyDown(event, '[role="tab"]', { orientation: 'horizontal' })}
        data-compact-tabs="true"
        className="canvas-edge-dock__tabs"
      >
        {sidebarTabs.map((tab) => {
          const active = rightTab === tab.id;
          return (
            <button
              tabIndex={active ? 0 : -1}
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleTabChange(tab.id)}
              className="canvas-edge-dock__tab"
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.id === 'live' && openCommentCount > 0 ? (
                <span className="rounded-full bg-accentbg px-1 font-mono text-[10px] font-semibold text-accent">
                  {openCommentCount}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div
        className={cn(
          'right-sidebar-panel__body ws-scroll min-h-0 flex-1 overflow-y-auto py-1.5',
          chromeText.sm,
        )}
      >
        {rightTab === 'analysis' && (
          <div className="right-sidebar-panel__stack flex flex-col gap-1">
            {ANALYSIS_TAB_WIDGETS.map((w) => (
              <WidgetSection key={w.id} widget={w} />
            ))}
            <section className="border-t border-edge px-[var(--hpad)] pt-2">
              <p className={cn('mb-[var(--gap)] font-medium text-ink2', chromeText.xs)}>
                Quick actions
              </p>
              <CanvasActionsBody />
            </section>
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
          <div className="right-sidebar-panel__canvas-tab flex flex-col gap-2.5">
            {!showGlobalTransport && (
              <section className="px-[var(--hpad)]">
                <p className={cn('mb-[var(--gap)] font-medium text-ink2', chromeText.xs)}>
                  Transport
                </p>
                <TransportBar compact />
              </section>
            )}
            <RightSidebarViewControls locked={locked} onToggleLock={onToggleLock} />
            <section className="border-t border-edge pt-2">
              <p
                className={cn(
                  'mb-[var(--gap)] flex items-center gap-[var(--gap)] px-[var(--hpad)] font-medium text-ink2',
                  chromeText.xs,
                )}
              >
                <SlidersIcon className="h-3 w-3" />
                Style &amp; Layout
              </p>
              <CanvasPropsBody hud={canvasHud} compact />
            </section>
            <section className="border-t border-edge pt-2">
              <p
                className={cn(
                  'mb-[var(--gap)] flex items-center gap-[var(--gap)] px-[var(--hpad)] font-medium text-ink2',
                  chromeText.xs,
                )}
              >
                <SlidersHorizontalIcon className="h-3 w-3" />
                Panels
              </p>
              <PanelsBody />
            </section>
          </div>
        )}

        {rightTab === 'selection' && <NodePropertiesBody />}

        {rightTab === 'layers' && <RightSidebarLayersTab />}

        {rightTab === 'live' && <RightSidebarLiveTab />}

        {rightTab === 'more' && (
          <div className="flex flex-col gap-2">
            <RightSidebarShortcutsTab />
            <div className="border-t border-edge pt-1">
              {MORE_TAB_WIDGETS.map((w) => (
                <WidgetSection key={w.id} widget={w} />
              ))}
            </div>
            <div className="flex gap-0.5 px-[var(--hpad)] pt-1 sm:hidden [&_svg]:size-3">
              {MODES.map((m) => (
                <button
                  tabIndex={0}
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
    return !rightOpen ? (
      <CanvasEdgeTriggerPill
        ref={triggerRef}
        icon={<SlidersHorizontalIcon className="h-4 w-4" />}
        label="Open canvas controls"
        live={isLive}
        unreadCount={openCommentCount}
        expanded={false}
        controlsId={panelId}
        onClick={hoverDock.onTriggerClick}
      />
    ) : (
      <MobileDrawer
        side="right"
        label={TAB_LABELS[rightTab]}
        width={wide ? 'min(90vw, 380px)' : 'min(90vw, 320px)'}
        onClose={() => setRightOpen(false)}
      >
        {panelBody}
      </MobileDrawer>
    );
  }

  return (
    <>
      {hoverDock.mode !== 'pinned' ? (
        <CanvasEdgeTriggerPill
          ref={triggerRef}
          icon={
            selectionActive ? (
              <PaintbrushIcon className="h-4 w-4 text-accent" />
            ) : (
              <SlidersHorizontalIcon className="h-4 w-4" />
            )
          }
          label="Open canvas controls and tools (hover to preview, click to pin)"
          live={isLive}
          unreadCount={openCommentCount}
          expanded={hoverDock.isOpen}
          peekOffset={hoverDock.peeking ? effectiveWidth : undefined}
          controlsId={panelId}
          onClick={hoverDock.onTriggerClick}
          onPointerEnter={hoverDock.onHoverEnter}
          onPointerLeave={hoverDock.onHoverLeave}
        />
      ) : null}
      {hoverDock.mode !== 'collapsed' ? (
        <CanvasEdgeDockPanel
          ref={panelRef}
          id={panelId}
          mode={hoverDock.mode}
          width={effectiveWidth}
          label={`${TAB_LABELS[rightTab]} inspector`}
          resizeHandleProps={resizeHandleProps}
          onPointerEnter={hoverDock.onHoverEnter}
          onPointerLeave={hoverDock.onHoverLeave}
          onBlur={hoverDock.onPanelFocusOut}
        >
          {panelBody}
        </CanvasEdgeDockPanel>
      ) : null}
    </>
  );
}
