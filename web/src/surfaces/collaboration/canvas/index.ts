/**
 * Public canvas shell API — cross-feature imports should use `@/surfaces/collaboration/canvas`
 * instead of deep paths under `shell/canvas/**`.
 */

// Context (re-exported from lib/canvas via CanvasContext.tsx)
export {
  CanvasStaticContext,
  CanvasStaticProvider,
  CanvasFrameProvider,
  CanvasActionsProvider,
  useCanvasStatic,
  useCanvasFrame,
  useCanvasActions,
  useCanvasActionsOptional,
  DEFAULT_LAYOUT_VISUALIZE_OPTIONS,
  type CanvasStatic,
  type CanvasActions,
} from './CanvasContext';

// Collab is deliberately NOT re-exported here — import it from its own
// '@/surfaces/collaboration/collab/*' module. This barrel is the entry every panel body, notebook
// masthead and gallery card reaches for one context hook or one design primitive,
// and re-exporting collab put Yjs (~125 KiB raw) in the static closure of all ~80
// of them, including surfaces that render no canvas at all.

// Layout
export { LAYOUT_PRESET_META } from './layout/layout';

// Frame. The canvas frame builders are not re-exported: they pull dagre and the
// interview board layouts, and their only callers (CanvasStage and its hooks)
// import './frame' directly.
export { stepExampleInput } from './frame/exampleInputNav';

// Nodes
// PanelNode is not re-exported: it pulls @xyflow. Its one consumer
// (StudioCanvasInner) imports './nodes/PanelNode' directly.
export type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';

// Tokens
export { NODE_W, vizWireGap, vizMinWidth } from './ui/canvasTokens';

// Panel UI primitives (canvas-facing entry; shared Chip/Meter/Pill live in @/design/components)
export {
  Banner,
  Btn,
  CheckRow,
  Chip,
  ControlsAccordion,
  DefRow,
  EmptyState,
  FIT_VIEW_DURATION_MS,
  Field,
  Hint,
  Label,
  Meter,
  MiniTabs,
  Option,
  PanelBody,
  PanelHeader,
  PanelHeaderAction,
  PanelHeaderActions,
  PanelHeaderGrip,
  PanelHeaderIcon,
  PanelHeaderMenu,
  PanelHeaderMeta,
  PanelHeaderTitle,
  Pill,
  RADIUS_CTRL,
  RADIUS_SHELL,
  Row,
  SearchInput,
  Section,
  Spark,
  Stat,
  StatGrid,
  TextArea,
  TextInput,
  VizFitBox,
  computeVizFitLayout,
  difficultyTone,
  nodeIconGlyph,
  nodeText,
  nodeTextWrap,
  resolveMeasureSize,
  resolveVizStageMeasureSize,
} from '@/components/shared/nodeui';
export type {
  HeaderDensity,
  PanelHeaderActionVariant,
  PanelHeaderMenuItem,
} from '@/components/shared/nodeui';

// Drag alignment + arrange helpers (shared by CanvasStage and the Learn Studio board)
export { getHelperLines, type AlignmentGuides } from './layout/alignmentGuides';
export { applyAlign, applyDistribute, type AlignKind } from './layout/align';

// TransportBar / MobileTransportSheet reach collab through the shared transport;
// their consumers deep-import so this barrel stays free of Yjs.
export { ShareUrlPopover } from './ui/ShareUrlPopover';
export { SaveProjectDialog } from './ui/SaveProjectDialog';
