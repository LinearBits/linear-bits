/**
 * Re-exports canvas context types and providers for the shell.
 * Plugin code should import hooks from `lib/canvasContext` and `lib/canvasActions`.
 */
export {
  CanvasStaticContext,
  CanvasFrameContext,
  useCanvasStatic,
  useCanvasFrame,
  type CanvasStatic,
  type CanvasFrame,
} from '@/lib/canvas/canvasContext';

export {
  useCanvasActions,
  useCanvasActionsOptional,
  DEFAULT_LAYOUT_VISUALIZE_OPTIONS,
  type CanvasActions,
} from '@/lib/canvas/canvasActions';

import { CanvasStaticContext, CanvasFrameContext } from '@/lib/canvas/canvasContext';
import { CanvasActionsContext } from '@/lib/canvas/canvasActions';

export const CanvasStaticProvider = CanvasStaticContext.Provider;
export const CanvasFrameProvider = CanvasFrameContext.Provider;
export const CanvasActionsProvider = CanvasActionsContext.Provider;
