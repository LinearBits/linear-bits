/**
 * Layout barrel — re-exports presets, wiring, algorithms, and edge styles.
 * Canvas layout/edge preference data + types live in `@/lib/canvas/layoutPrefs`.
 * `./layoutGraph` (dagre/ELK) is deliberately absent: every panel node loads this
 * barrel, and only the canvas frame builders need the graph engines.
 */
export {
  type LayoutPreset,
  type LayoutVisualizeOptions,
  type BgVariant,
  type EdgePathType,
  type EdgeOpts,
} from '@/lib/canvas/layoutPrefs';

export { SIDEBAR_ONLY_PANELS } from '../../../../core/panelRegistry';

export { layoutCap, layoutFixedWidth, CANVAS_MARGIN } from '../tokens';

export {
  LAYOUT_PRESET_META,
  MULTI_INSTANCE_PANELS,
  NAMED_LAYOUT_PRESETS,
  NAMED_LAYOUT_PRESET_META,
  STANDALONE_ADDABLE_PANELS,
  STANDALONE_INTERVIEW_CANVAS_KEY,
  defaultNodeIds,
  isMultiInstancePanel,
  isSideTab,
  modeNodeIds,
  presetRemoved,
  resolveNamedLayoutPreset,
  standaloneNodeIds,
  tabInMode,
} from './layoutPresets';
export type { NamedLayoutPreset } from './layoutPresets';
export {
  VIZ_INPUT_HANDLE,
  buildEdges,
  buildNodes,
  edgesForKind,
  kindTitle,
  nextPracticePanel,
  nodeForKind,
  sidePanelTabs,
} from './layoutWiring';
export {
  PROBLEM_BOARD_ZOOM,
  STUDIO_STAGE_KINDS,
  isDockedProblemBoard,
  isProblemBoard,
  layoutStudioCanvas,
  layoutVisualizeCanvas,
} from './layoutAlgorithms';
export type { LayoutDir } from './layoutAlgorithms';
export {
  ACCENTS,
  EDGE_LABEL_NONE,
  FIT_PADDING,
  FIT_PADDING_FOCUS,
  FIT_PADDING_VIEW,
  connectionLineType,
  edgeConnectionLabel,
  styleEdges,
} from './edgeStyles';
export {
  applyCanvasSnap,
  fillPresetOptions,
  orderForTiling,
  regionRect,
  tileCanvasNodes,
  tileCells,
  visibleFlowRect,
} from './canvasSnap';
export type { CanvasFillPreset, CanvasSnapRegion, FlowRect, TileOptions } from './canvasSnap';
