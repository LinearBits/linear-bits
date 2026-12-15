/** @linear-anim/runtime — viz runtime singleton for Linear Pad animations. */

// Core contract + playback
export * from './core/types';
export * from './core/usePlayer';
export * from './core/effectTypes';
export type { AnimationMeta, ProblemMeta } from './loader';

// Boards
export * from './board';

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
export * from './shared/vizKit';
export { vizText, vizPad } from './shared/vizTokens';
export * from './shared/verdictKit';
export * from './shared/graphRecord';
export * from './shared/gridRecord';
export * from './shared/treeRecord';
export * from './shared/graphLayout';
export * from './shared/sortRecorder';
export * from './shared/sortInspector';
export * from './shared/graphInspector';
export * from './shared/arrayPatterns';
export * from './shared/bitUtils';
export * from './shared/dualHeapBoard';
export * from './shared/dualHeapMedianRecord';
export * from './shared/withInspectorNotes';
export * from './shared/vizIcons';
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
