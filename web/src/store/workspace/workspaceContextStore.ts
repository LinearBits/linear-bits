import { createContext } from 'react';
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

export const WorkspaceAppearanceContext = createContext<WorkspaceAppearanceCtx | null>(null);
export const WorkspaceChromeContext = createContext<WorkspaceChromeCtx | null>(null);
export const WorkspaceNavigationContext = createContext<WorkspaceNavigationCtx | null>(null);
export const WorkspaceNavigationActionsContext =
  createContext<WorkspaceNavigationActionsCtx | null>(null);
/** Canvas HUD (selection count, undo/redo, edge/bg prefs) — split from the chrome
 *  context so a selection change re-renders only the toolbar/sidebar/settings. */
export const WorkspaceCanvasHudContext = createContext<CanvasHudProps | null>(null);
/** Canvas-published APIs — each in its own context so a canvas (re)publish
 *  re-renders only its readers, not every chrome consumer. */
export const WorkspaceCanvasAddContext = createContext<CanvasAddPanel | null>(null);
export const WorkspaceCanvasProjectContext = createContext<CanvasProjectApi | null>(null);
export const WorkspaceCanvasInterviewContext = createContext<CanvasInterviewControls | null>(null);
