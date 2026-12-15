import { memo } from 'react';
import { Controls } from '@xyflow/react';
import { useWorkspaceNavigation, useWorkspacePresent } from '@/store/workspace';

/** Native XYFlow zoom/fit controls — bottom-left on the canvas. */
export const CanvasFloatingHud = memo(function CanvasFloatingHud() {
  const present = useWorkspacePresent();
  const { mode } = useWorkspaceNavigation();
  if (present || mode !== 'visualize') return null;

  return (
    <Controls
      position="bottom-left"
      showInteractive={false}
      className="canvas-floating-hud !bottom-[calc(var(--chrome-bottom,0px)+8px)] !left-2 !m-0"
    />
  );
});
