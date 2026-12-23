/** @linear-anim/runtime — viz runtime singleton for Linear Pad animations. */

// Core contract + playback
export { CANVAS_MODES, definePlugin, isCanvasMode, normalizeCanvasMode } from './core/types';
export type {
  CanvasMode,
  CanvasModeParam,
  Difficulty,
  EditableField,
  Frame,
  InspectorProps,
  Move,
  PanelProps,
  PluginCode,
  PluginMeta,
  PluginTab,
  PluginTabMode,
  PluginViewProps,
  PluginWire,
  PluginWires,
  ProblemPlugin,
  QuizChoice,
  QuizQuestion,
  RunnerCase,
  RunnerCaseComparator,
  RunnerJsonValue,
  SampleInput,
  Tone,
  Verdict,
  VizTransition,
} from './core/types';
export { usePlayer } from './core/usePlayer';
export type { Player } from './core/usePlayer';
export { defineEffect } from './core/effectTypes';
export type { EffectCategory, EffectPlugin, InputBuilderKind } from './core/effectTypes';
export type { AnimationMeta, ProblemMeta } from './loader';

// Boards
export {
  ArrayBars,
  ArrayRow,
  GraphBoard,
  GridBoard,
  NaryTreeBoard,
  QueueTape,
  TreeBoard,
  resolveGridCellSize,
} from './board';
export type {
  ArrayBarsProps,
  ArrayPointer,
  ArrayRowProps,
  BarTone,
  GraphBoardProps,
  GridBoardProps,
  NaryNode,
  NaryTreeBoardProps,
  NodeBadgeData,
  NodeBadgeProp,
  NodeBadgeTone,
  QueueTapeProps,
  TreeBoardProps,
} from './board';

// Shared viz kit / recorders
export { createRecorder, type Recorder } from './shared/createRecorder';
export {
  createPrepRecorder,
  mergeState,
  at,
  railItem,
  type PrepRecorder,
  type LoosePartial,
} from './shared/strictHelpers';
export {
  CharCell,
  CollapsibleDetails,
  DpCell,
  DpHeader,
  ExprToken,
  PathDisplay,
  RailGroup,
  RailResult,
  RailSection,
  RailStack,
  RailStat,
  RailSteps,
  RailSubsection,
  VizBoard,
  VizCaption,
  VizEmpty,
  VizHint,
  VizInspector,
  VizStage,
  VizStat,
  VizStatGroup,
  VizStatRow,
  VizStatStrip,
  VizTree,
  VizValue,
  captionFromMove,
  resolveRailRootIcon,
  resolveRailRootTone,
  useFrameState,
} from './shared/vizKit';
export type {
  RailRootTone,
  RailStackItem,
  RailStep,
  StatKVInput,
  TreeNode,
  VizBoardProps,
} from './shared/vizKit';
export { vizText, vizPad } from './shared/vizTokens';
export { verdictAlwaysOk, verdictLastFrameTone } from './shared/verdictKit';
export { createGraphRecorder, recordGraphBfs } from './shared/graphRecord';
export type { GraphEmit, GraphRecordState } from './shared/graphRecord';
export { createGridRecorder, recordDpFill, recordGridBfs } from './shared/gridRecord';
export type { GridEmit, GridRecordState } from './shared/gridRecord';
export {
  createTreeRecorder,
  leftChild,
  nodeValue,
  parent,
  recordTreeDfs,
  rightChild,
} from './shared/treeRecord';
export type { LevelOrderTree, TreeEmit, TreeWalkState } from './shared/treeRecord';
export {
  circleLayout,
  forceDirectedLayout,
  gridLayout,
  hierarchicalDagLayout,
  layeredLayout,
} from './shared/graphLayout';
export type { ForceLayoutOptions } from './shared/graphLayout';
export {
  createInsertionSortRecorder,
  createSelectionSortRecorder,
  createSortRecorder,
} from './shared/sortRecorder';
export type {
  InsertionSortState,
  SelectionSortState,
  SortEmit,
  SortInput,
  SortState,
} from './shared/sortRecorder';
export { SortInspector } from './shared/sortInspector';
export type { SortInspectorOptions, SortInspectorState } from './shared/sortInspector';
export { GraphInspector, GraphStatRow } from './shared/graphInspector';
export {
  ArrayPatternInspector,
  ArrayPatternView,
  createArrayRecorder,
} from './shared/arrayPatterns';
export type { ArrayPatternViewProps } from './shared/arrayPatterns';
export { exponentBitStrings, toBitNumbers, toBitStrings } from './shared/bitUtils';
export {
  DualHeapBoard,
  maxHeapPop,
  maxHeapPush,
  medianFromHeaps,
  minHeapPop,
  minHeapPopGeneric,
  minHeapPush,
  minHeapPushGeneric,
} from './shared/dualHeapBoard';
export type { DualHeapBoardProps } from './shared/dualHeapBoard';
export { recordDualHeapMedian } from './shared/dualHeapMedianRecord';
export type { DualHeapMedianOptions, DualHeapMedianState } from './shared/dualHeapMedianRecord';
export { withInspectorNotes } from './shared/withInspectorNotes';
export type { InspectorNoteSection } from './shared/withInspectorNotes';
export {
  IconBit,
  IconBranch,
  IconBucket,
  IconDup,
  IconFileTree,
  IconFlag,
  IconFocus,
  IconGhost,
  IconMap,
  IconOrder,
  IconPath,
  IconPhase,
  IconQueue,
  IconRange,
  IconSpark,
  IconStack,
  IconXor,
} from './shared/vizIcons';
export {
  wireTeachingStack,
  codePiecesFromSource,
  definePluginView,
  makeCasesPanel,
  makeQuizPanel,
  makeSimulatePanel,
  practicePanelUsesView,
  replacePracticePanelView,
  type PracticeBundle,
  type TeachingStackConfig,
  type TeachingStackResult,
  type WorkedCase,
} from './shared/pluginKit';

// Code pieces
export {
  splitCodeIntoPieces,
  mergeBraceOnlyPieces,
  foldLeadingCloseBraces,
  stripPreamblePieces,
  assembleDraft,
  joinPieces,
  resolveCodePieces,
  preambleForPieces,
  capToMaxPieces,
  isBraceOnlyPiece,
  isPreambleOnlyPiece,
  MIN_REASSEMBLE_PIECES,
  MAX_PIECES,
  type CodePiece,
} from './code/codePieces';

// Utils
export { cn } from './utils/cn';

// Effects (transform pipeline; UI controls stay in learning app)
export {
  EFFECTS,
  getEffect,
  isKnownEffectId,
  applyEffect,
  effectTraceSnippet,
  fastEffect,
  slowEffect,
  reverseEffect,
  palindromeEffect,
  lateEffect,
  maskEffect,
  plyEffect,
  adsrEffect,
  type FastData,
  type SlowData,
  type ReverseData,
  type PalindromeData,
  type LateData,
  type MaskData,
  type PlyData,
  type AdsrData,
  type EffectDataMap,
} from './effects/registry';

export { STRUDEL_NODE_W } from './design/tokens';
