import { useContext } from 'react';
import type {
  CanvasAddPanel,
  CanvasHudProps,
  CanvasInterviewControls,
  CanvasProjectApi,
} from './workspace';
import type {
  WorkspaceAppearanceCtx,
  WorkspaceChromeCtx,
  WorkspaceNavigationActionsCtx,
  WorkspaceNavigationCtx,
} from './workspaceContextTypes';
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

const MISSING = 'useWorkspace hooks must be used inside <WorkspaceProvider>';

export function useWorkspaceAppearance(): WorkspaceAppearanceCtx {
  const ctx = useContext(WorkspaceAppearanceContext);
  if (!ctx) throw new Error(MISSING);
  return ctx;
}

/** Appearance for surfaces that may mount outside the workspace shell; null there. */
export function useOptionalWorkspaceAppearance(): WorkspaceAppearanceCtx | null {
  return useContext(WorkspaceAppearanceContext);
}

export function useWorkspaceChrome(): WorkspaceChromeCtx {
  const ctx = useContext(WorkspaceChromeContext);
  if (!ctx) throw new Error(MISSING);
  return ctx;
}

/** Chrome for surfaces that may mount outside the workspace shell; null there. */
export function useOptionalWorkspaceChrome(): WorkspaceChromeCtx | null {
  return useContext(WorkspaceChromeContext);
}

/** The mounted canvas's HUD, or null when no canvas has published one. */
export function useWorkspaceCanvasHud(): CanvasHudProps | null {
  return useContext(WorkspaceCanvasHudContext);
}

/** The mounted canvas's add-panel API, or null when no canvas has published one. */
export function useWorkspaceCanvasAdd(): CanvasAddPanel | null {
  return useContext(WorkspaceCanvasAddContext);
}

/** The mounted canvas's project-state API, or null when no canvas has published one. */
export function useWorkspaceCanvasProject(): CanvasProjectApi | null {
  return useContext(WorkspaceCanvasProjectContext);
}

/** The interview session controls, or null when no interview bridge has published them. */
export function useWorkspaceCanvasInterview(): CanvasInterviewControls | null {
  return useContext(WorkspaceCanvasInterviewContext);
}

export function useWorkspaceNavigation(): WorkspaceNavigationCtx {
  const ctx = useContext(WorkspaceNavigationContext);
  if (!ctx) throw new Error(MISSING);
  return ctx;
}

/** Stable navigation action callbacks — never re-renders on route/item/filter state changes. */
export function useWorkspaceNavigationActions(): WorkspaceNavigationActionsCtx {
  const ctx = useContext(WorkspaceNavigationActionsContext);
  if (!ctx) throw new Error(MISSING);
  return ctx;
}

/**
 * Navigation for surfaces that may mount OUTSIDE the workspace shell — a route
 * rendered on its own, a component under test. Returns null instead of
 * throwing, so a single upsell button cannot take the whole page down with it.
 */
export function useOptionalWorkspaceNavigation(): WorkspaceNavigationCtx | null {
  return useContext(WorkspaceNavigationContext);
}

/** Focused selector for the workspace reading/layout direction ('LR' | 'TB'). */
export function useWorkspaceDir(): WorkspaceChromeCtx['dir'] {
  return useWorkspaceChrome().dir;
}

/** Focused selector for whether the viewport is mobile-sized. */
export function useWorkspaceIsMobile(): boolean {
  return useWorkspaceChrome().isMobile;
}

/** Focused selector for whether the canvas is in presentation/embed mode. */
export function useWorkspacePresent(): boolean {
  return useWorkspaceChrome().present;
}

/** Focused selector for whether the right sidebar is open. */
export function useWorkspaceRightOpen(): boolean {
  return useWorkspaceChrome().rightOpen;
}

/** Focused selector for whether the canvas is focused (chrome retracted). */
export function useWorkspaceFocusCanvas(): boolean {
  return useWorkspaceChrome().focusCanvas;
}

/** Focused selector for the active side panel tab id. */
export function useWorkspaceSidePanelTab(): string | null {
  return useWorkspaceChrome().sidePanelTab;
}

/** Focused selector for the active theme ('dark' | 'light'). */
export function useWorkspaceTheme(): WorkspaceAppearanceCtx['theme'] {
  return useWorkspaceAppearance().theme;
}

/** Focused selector for the active density. */
export function useWorkspaceDensity(): WorkspaceAppearanceCtx['density'] {
  return useWorkspaceAppearance().density;
}

/** Focused selector for the active palette ('default' | 'cb'). */
export function useWorkspacePalette(): WorkspaceAppearanceCtx['palette'] {
  return useWorkspaceAppearance().palette;
}

/** Focused selector for the workspace tweak flags. */
export function useWorkspaceTweaks(): WorkspaceAppearanceCtx['tweaks'] {
  return useWorkspaceAppearance().tweaks;
}
