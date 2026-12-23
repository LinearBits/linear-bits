import { registerPanelNodeBodyRenderer } from '@/core/panelNodeRegistry';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { PanelNodeBody } from './PanelNodeBody';

/** Register panel bodies when the workspace/canvas mounts — not at app entry. */
export function ensurePanelNodeRegistered(runtime?: AppRuntime): void {
  registerPanelNodeBodyRenderer(PanelNodeBody, runtime);
}
