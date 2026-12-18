import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Profile } from '@linearbits/shared';
import { readShareFromUrl } from '@/store/navigation/shareState';
import {
  closeOverlay,
  openOverlay,
  readOverlayParam,
  updateOverlay,
  useOverlayParam,
} from '@/lib/navigation/overlayRoute';
import { useIsMobile } from '@/lib/utils/useMediaQuery';
import { workspaceSessionMeta } from '@/lib/session';
import {
  readStorageDefaults,
  type CanvasAddPanel,
  type CanvasHudProps,
  type CanvasInterviewControls,
  type CanvasProjectApi,
  type LayoutDir,
  type WorkspaceDefaults,
} from './workspace';
import type { SettingsTab } from './workspaceContextTypes';
import {
  WorkspaceAppearanceContext,
  WorkspaceCanvasAddContext,
  WorkspaceCanvasHudContext,
  WorkspaceCanvasInterviewContext,
  WorkspaceCanvasProjectContext,
  WorkspaceChromeContext,
  WorkspaceNavigationActionsContext,
  WorkspaceNavigationContext,
} from './workspaceContextStore';
import { useAppearanceState } from './useAppearanceState';
import { useChromeState } from './useChromeState';
import { redirectLegacyMemoryPathname } from './navigation/routeHelpers';
import { useAppNavigation } from './useAppNavigation';

function loadDefaults(): Partial<WorkspaceDefaults> {
  return readStorageDefaults();
}

function isSettingsTab(value: string | null): value is SettingsTab {
  if (value === 'appearance' || value === 'profile') return true;
  return typeof value === 'string' && /^[a-z][a-z0-9-]*$/.test(value);
}

/**
 * Composes appearance, chrome, and navigation domains into three focused contexts.
 * Each domain lives in its own hook; this provider is the integrator.
 */
export function WorkspaceProvider({
  children,
  profile = null,
}: {
  children: ReactNode;
  profile?: Profile | null;
}) {
  const [savedDefaults] = useState(loadDefaults);
  const [shared] = useState(() => {
    redirectLegacyMemoryPathname();
    return readShareFromUrl();
  });
  const isMobile = useIsMobile();

  const [fitCanvasSignal, setFitCanvasSignal] = useState(0);
  const requestFitCanvas = useCallback(() => setFitCanvasSignal((n) => n + 1), []);

  const appearance = useAppearanceState(shared, savedDefaults);
  const initialDir: LayoutDir = shared?.dir === 'TB' ? 'TB' : 'LR';
  const chrome = useChromeState({ requestFitCanvas, isMobile, initialDir });
  const nav = useAppNavigation(shared, profile);

  const session = useMemo(
    () => workspaceSessionMeta({ mode: nav.mode, problemFocused: nav.problemFocused }),
    [nav.mode, nav.problemFocused],
  );

  const [canvasAdd, setCanvasAdd] = useState<CanvasAddPanel | null>(null);
  const [canvasProject, setCanvasProject] = useState<CanvasProjectApi | null>(null);
  const [canvasHud, setCanvasHud] = useState<CanvasHudProps | null>(null);
  const [canvasInterview, setCanvasInterview] = useState<CanvasInterviewControls | null>(null);
  // `?settings={tab}`: a refresh reopens the dialog on its tab; Back closes it.
  const settingsParam = useOverlayParam('settings');
  const lastSettingsTab = useRef<SettingsTab>('appearance');
  const settingsOpen = settingsParam !== null;
  const settingsTab: SettingsTab = isSettingsTab(settingsParam)
    ? settingsParam
    : lastSettingsTab.current;
  const openSettings = useCallback((tab: SettingsTab = 'appearance') => {
    lastSettingsTab.current = tab;
    openOverlay('settings', tab);
  }, []);
  const setSettingsOpen = useCallback((next: boolean) => {
    if (next) openOverlay('settings', lastSettingsTab.current);
    else closeOverlay('settings');
  }, []);
  const setSettingsTab = useCallback((tab: SettingsTab) => {
    lastSettingsTab.current = tab;
    if (readOverlayParam('settings') !== null) updateOverlay({ settings: tab });
  }, []);
  const [tracePreviewOpen, setTracePreviewOpen] = useState(false);
  const [mobileTransportOpen, setMobileTransportOpen] = useState(false);

  const appearanceValue = useMemo(() => appearance, [appearance]);

  const chromeValue = useMemo(
    () => ({
      ...chrome,
      setCanvasAdd,
      setCanvasProject,
      setCanvasHud,
      setCanvasInterview,
      settingsOpen,
      setSettingsOpen,
      settingsTab,
      setSettingsTab,
      openSettings,
      tracePreviewOpen,
      setTracePreviewOpen,
      mobileTransportOpen,
      setMobileTransportOpen,
      fitCanvasSignal,
      requestFitCanvas,
      isMobile,
    }),
    [
      chrome,
      settingsOpen,
      setSettingsOpen,
      settingsTab,
      setSettingsTab,
      openSettings,
      tracePreviewOpen,
      mobileTransportOpen,
      fitCanvasSignal,
      requestFitCanvas,
      isMobile,
    ],
  );

  const navigationValue = useMemo(
    () => ({
      ...nav,
      session,
    }),
    [nav, session],
  );

  const navigationActionsValue = useMemo(() => {
    const {
      mode: _mode,
      activeItemId: _activeItemId,
      activeTopicId: _activeTopicId,
      activeTrackId: _activeTrackId,
      activeCategoryId: _activeCategoryId,
      route: _route,
      canvasVariant: _canvasVariant,
      problemSourceNotice: _problemSourceNotice,
      problemFocused: _problemFocused,
      hubPage: _hubPage,
      ...actions
    } = nav;
    return actions;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `guardedActions` inside `nav` is stable; state fields are stripped above
  }, [nav.openProblem, nav.enterBrowse, nav.goHome, nav.enterCourseMap, nav.navigateToAppUrl]);

  return (
    <WorkspaceAppearanceContext.Provider value={appearanceValue}>
      <WorkspaceChromeContext.Provider value={chromeValue}>
        <WorkspaceCanvasHudContext.Provider value={canvasHud}>
          <WorkspaceCanvasAddContext.Provider value={canvasAdd}>
            <WorkspaceCanvasProjectContext.Provider value={canvasProject}>
              <WorkspaceCanvasInterviewContext.Provider value={canvasInterview}>
                <WorkspaceNavigationActionsContext.Provider value={navigationActionsValue}>
                  <WorkspaceNavigationContext.Provider value={navigationValue}>
                    {children}
                  </WorkspaceNavigationContext.Provider>
                </WorkspaceNavigationActionsContext.Provider>
              </WorkspaceCanvasInterviewContext.Provider>
            </WorkspaceCanvasProjectContext.Provider>
          </WorkspaceCanvasAddContext.Provider>
        </WorkspaceCanvasHudContext.Provider>
      </WorkspaceChromeContext.Provider>
    </WorkspaceAppearanceContext.Provider>
  );
}
