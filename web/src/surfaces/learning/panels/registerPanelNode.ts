import { registerPanelNodeBodyRenderer } from '@/core/panelNodeRegistry';
import { once } from '@/lib/utils/pureMemo';
import { PanelNodeBody } from './PanelNodeBody';

/** Register panel bodies when the workspace/canvas mounts — not at app entry. */
export const ensurePanelNodeRegistered: () => void = once(() =>
  registerPanelNodeBodyRenderer(PanelNodeBody),
);
