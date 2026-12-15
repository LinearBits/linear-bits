import { Background, BackgroundVariant } from '@xyflow/react';

/** Shared dot grid for Learn Studio and workspace canvases. Color comes from `.algo-canvas` CSS. */
export const CANVAS_DOT_GRID = {
  variant: BackgroundVariant.Dots,
  gap: 20,
  size: 1,
} as const;

export function CanvasDotBackground() {
  return <Background {...CANVAS_DOT_GRID} />;
}
