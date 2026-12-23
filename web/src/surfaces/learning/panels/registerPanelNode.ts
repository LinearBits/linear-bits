import { registerPanelNodeBodyRenderer } from '@/core/panelNodeRegistry';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { PanelNodeBody } from './PanelNodeBody';

/** Register panel bodies when the workspace/canvas mounts — not at app entry. */
export function ensurePanelNodeRegistered(runtime: AppRuntime = currentAppRuntime()): void {
  registerPanelNodeBodyRenderer(PanelNodeBody, runtime);
}
